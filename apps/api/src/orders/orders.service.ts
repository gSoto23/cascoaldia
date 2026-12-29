import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { Order, OrderInput, Orders } from '@radarepp/schema';
import { desc, eq, inArray, isNull } from 'drizzle-orm';
import type { Manager } from '../access/access.service.js';
import { Database, type Transaction } from '../db/database.js';
import { EquipmentService } from '../equipment/equipment.service.js';
import { PeopleService } from '../people/people.service.js';
import { addDays, dayOf, today } from '../today.js';
import { orderItems, orderPeople, orders } from './schema.js';

/** The screen shows only the last ones. */
const LAST = 50;

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];

/** From small to large, and shoe numbers in their order. */
const bySize = (a: { size: string }, b: { size: string }) =>
  SIZES.indexOf(a.size.toUpperCase()) - SIZES.indexOf(b.size.toUpperCase()) ||
  a.size.localeCompare(b.size, 'es', { numeric: true });

const key = (...parts: string[]) => parts.join(' ');

@Injectable()
export class OrdersService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(EquipmentService) private readonly equipment: EquipmentService,
  ) {}

  async list(companyId: string, days: number): Promise<Orders> {
    const needs = await this.needs(companyId, days);
    const done = await this.database.withCompany(companyId, (tx) => this.read(tx));
    return {
      needs: needs.map(({ equipment, sizes }) => ({
        equipmentId: equipment.id,
        name: equipment.name,
        picture: equipment.picture,
        sizes: sizes.map(({ size, needed, ordered }) => ({
          size,
          needed: needed.length,
          ordered,
        })),
      })),
      orders: done,
    };
  }

  async one(companyId: string, id: string): Promise<Order> {
    const [found] = await this.database.withCompany(companyId, (tx) => this.read(tx, id));
    if (!found) throw new NotFoundException();
    return found;
  }

  /**
   * Remembers who each thing was asked for. When the manager asks for less than what is needed,
   * those who have waited longest go first, and the rest stays in the list.
   */
  async add({ companyId, name }: Manager, { id, days, items }: OrderInput): Promise<void> {
    const needs = await this.needs(companyId, days);
    const { equipment } = await this.equipment.catalog(companyId);
    const names = new Map(equipment.map((item) => [item.id, item.name]));
    if (items.some((item) => !names.has(item.equipmentId))) throw new BadRequestException();
    const covered = items.flatMap(({ equipmentId, size, quantity }) => {
      const need = needs.find((one) => one.equipment.id === equipmentId);
      const waiting = need?.sizes.find((one) => one.size === size)?.needed ?? [];
      return waiting.slice(0, quantity).map((personId) => ({ orderId: id, equipmentId, personId }));
    });
    await this.database.withCompany(companyId, async (tx) => {
      const saved = await tx
        .insert(orders)
        .values({ id, orderedBy: name })
        .onConflictDoNothing()
        .returning({ id: orders.id });
      // The phone sent it again after losing the answer: the first one stands.
      if (saved.length === 0) return;
      await tx
        .insert(orderItems)
        .values(
          items.map((item) => ({ ...item, orderId: id, name: names.get(item.equipmentId) ?? '' })),
        );
      if (covered.length > 0) await tx.insert(orderPeople).values(covered);
    });
  }

  /** It was never sent, or it never came: its people go back to the list. */
  async cancel(companyId: string, id: string): Promise<void> {
    const saved = await this.database.withCompany(companyId, (tx) =>
      tx
        .update(orders)
        .set({ cancelledAt: new Date() })
        .where(eq(orders.id, id))
        .returning({ id: orders.id }),
    );
    if (saved.length === 0) throw new NotFoundException();
  }

  /** What each thing lacks by size, with the people who wait for it. */
  private async needs(companyId: string, days: number) {
    const until = addDays(today(), days);
    const { people } = await this.people.list(companyId);
    const { equipment } = await this.equipment.catalog(companyId);
    const waiting = await this.database.withCompany(companyId, (tx) => this.waiting(tx));

    return equipment.flatMap((item) => {
      const lacking = people
        .filter((person) => person.kind === 'plant')
        .flatMap((person) => {
          const own = person.equipment.find(({ id }) => id === item.id);
          // What lasts until that same day still has to be replaced by then.
          if (!own || (own.expiresOn && own.expiresOn > until)) return [];
          return [{ ...person, expiresOn: own.expiresOn ?? '' }];
        })
        .sort((a, b) => a.expiresOn.localeCompare(b.expiresOn));
      if (lacking.length === 0) return [];
      const groups = Map.groupBy(lacking, (person) => (item.sized ? (person.size ?? '') : ''));
      return [
        {
          equipment: item,
          sizes: [...groups]
            .map(([size, group]) => {
              const needed = group.filter((person) => !waiting.has(key(person.id, item.id)));
              return {
                size,
                needed: needed.map((person) => person.id),
                ordered: group.length - needed.length,
              };
            })
            .sort(bySize),
        },
      ];
    });
  }

  /** Who has something ordered and has not received it since. */
  private async waiting(tx: Transaction): Promise<Set<string>> {
    const received = new Map(
      (await this.equipment.handedOut(tx)).map((row) => [
        key(row.personId, row.equipmentId),
        row.at,
      ]),
    );
    const asked = await tx
      .select({
        personId: orderPeople.personId,
        equipmentId: orderPeople.equipmentId,
        at: orders.createdAt,
      })
      .from(orderPeople)
      .innerJoin(orders, eq(orders.id, orderPeople.orderId))
      .where(isNull(orders.cancelledAt));
    return new Set(
      asked
        .map(({ personId, equipmentId, at }) => ({ id: key(personId, equipmentId), at }))
        .filter(({ id, at }) => (received.get(id)?.getTime() ?? 0) < at.getTime())
        .map(({ id }) => id),
    );
  }

  private async read(tx: Transaction, id?: string): Promise<Order[]> {
    const found = await tx
      .select()
      .from(orders)
      .where(id ? eq(orders.id, id) : undefined)
      .orderBy(desc(orders.createdAt))
      .limit(LAST);
    const items = await tx
      .select()
      .from(orderItems)
      .where(
        inArray(
          orderItems.orderId,
          found.map((order) => order.id),
        ),
      )
      .orderBy(orderItems.name);
    return found.map((order) => ({
      id: order.id,
      orderedOn: dayOf(order.createdAt),
      orderedBy: order.orderedBy,
      cancelled: order.cancelledAt !== null,
      items: items
        .filter((item) => item.orderId === order.id)
        .sort((a, b) => a.name.localeCompare(b.name, 'es') || bySize(a, b))
        .map(({ name, size, quantity }) => ({ name, size, quantity })),
    }));
  }
}
