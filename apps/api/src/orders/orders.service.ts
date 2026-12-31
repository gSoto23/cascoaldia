import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import {
  type Catalog,
  type Order,
  type OrderInput,
  type Orders,
  type OwnEquipment,
  type Person,
  type ReplacementInput,
  sizeKindOf,
  sizeKindsOf,
} from '@radarepp/schema';
import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import type { Manager } from '../access/access.service.js';
import { Database, type Transaction } from '../db/database.js';
import { EquipmentService } from '../equipment/equipment.service.js';
import { PeopleService } from '../people/people.service.js';
import { addDays, dayOf, today } from '../today.js';
import { orderItems, orderPeople, orders, replacements } from './schema.js';

/** The screen shows only the last ones. */
const LAST = 50;

const SIZES = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL'];

/** From small to large, and shoe numbers in their order. */
const bySize = (a: { size: string }, b: { size: string }) =>
  SIZES.indexOf(a.size.toUpperCase()) - SIZES.indexOf(b.size.toUpperCase()) ||
  a.size.localeCompare(b.size, 'es', { numeric: true });

const key = (...parts: string[]) => parts.join(' ');

interface Situation {
  people: Person[];
  equipment: Catalog['equipment'];
  /** By person and thing. */
  ordered: Set<string>;
  asked: Map<
    string,
    Omit<typeof replacements.$inferSelect, 'companyId' | 'createdAt'> & { at: Date }
  >;
}

@Injectable()
export class OrdersService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(PeopleService) private readonly people: PeopleService,
    @Inject(EquipmentService) private readonly equipment: EquipmentService,
  ) {}

  async list(companyId: string, days: number): Promise<Orders> {
    const situation = await this.situation(companyId);
    const needs = this.needs(situation, days);
    const done = await this.database.withCompany(companyId, (tx) => this.read(tx));
    return {
      replacements: this.askedFor(situation),
      needs: needs.map(({ equipment, sizes, unsized }) => ({
        equipmentId: equipment.id,
        name: equipment.name,
        picture: equipment.picture,
        sized: equipment.sized,
        unsized: unsized.length,
        sizes: sizes.map(({ size, needed, ordered }) => ({
          size,
          needed: needed.length,
          ordered,
        })),
      })),
      unsized: situation.people.flatMap(({ id, name }) => {
        const items = needs.filter(({ unsized }) => unsized.includes(id));
        const kinds = sizeKindsOf(items.map(({ equipment }) => equipment));
        return kinds.length > 0 ? [{ id, name, kinds }] : [];
      }),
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
    const situation = await this.situation(companyId);
    const needs = this.needs(situation, days);
    const names = new Map(situation.equipment.map((item) => [item.id, item.name]));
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

  /** For the profile of a worker, inside its transaction. */
  async ownEquipment(tx: Transaction, person: Person): Promise<OwnEquipment[]> {
    if (person.kind !== 'plant') return [];
    const { ordered, asked } = await this.pending(tx, person.id);
    return (await this.equipment.items(tx)).flatMap(({ id, name, picture, sized }) => {
      const own = person.equipment.find((one) => one.id === id);
      if (!own) return [];
      const last = asked.get(key(person.id, id));
      const replacement = !last
        ? 'none'
        : last.refusedAt
          ? 'refused'
          : ordered.has(key(person.id, id))
            ? 'ordered'
            : 'asked';
      return [{ id, name, picture, sized, expiresOn: own.expiresOn, replacement }];
    });
  }

  /** What someone asked to replace, and what was ordered for them. */
  async askedBy(tx: Transaction, personId: string) {
    const names = new Map((await this.equipment.items(tx)).map(({ id, name }) => [id, name]));
    const asked = await tx
      .select({
        equipmentId: replacements.equipmentId,
        reason: replacements.reason,
        at: replacements.createdAt,
      })
      .from(replacements)
      .where(eq(replacements.personId, personId))
      .orderBy(desc(replacements.createdAt));
    const ordered = await tx
      .select({ equipmentId: orderPeople.equipmentId, at: orders.createdAt })
      .from(orderPeople)
      .innerJoin(orders, eq(orders.id, orderPeople.orderId))
      .where(eq(orderPeople.personId, personId))
      .orderBy(desc(orders.createdAt));
    const named = <T extends { equipmentId: string }>(rows: T[]) =>
      rows.map((row) => ({ ...row, name: names.get(row.equipmentId) ?? '' }));
    return { asked: named(asked), ordered: named(ordered) };
  }

  /** Only of what they have. Asking again before receiving it changes nothing. */
  async askReplacement(
    companyId: string,
    personId: string,
    { equipmentId, reason }: ReplacementInput,
  ): Promise<void> {
    await this.database.withCompany(companyId, async (tx) => {
      const own = await this.ownEquipment(tx, await this.people.record(tx, personId));
      const item = own.find((one) => one.id === equipmentId);
      if (!item?.expiresOn) throw new BadRequestException();
      if (item.replacement === 'asked' || item.replacement === 'ordered') return;
      await tx.insert(replacements).values({ personId, equipmentId, reason });
    });
  }

  async refuseReplacement(companyId: string, id: string): Promise<void> {
    const saved = await this.database.withCompany(companyId, (tx) =>
      tx
        .update(replacements)
        .set({ refusedAt: new Date() })
        .where(eq(replacements.id, id))
        .returning({ id: replacements.id }),
    );
    if (saved.length === 0) throw new NotFoundException();
  }

  /** The people of the plant, and what they wait for. Contractors bring their own. */
  private async situation(companyId: string): Promise<Situation> {
    const { people } = await this.people.list(companyId);
    return this.database.withCompany(companyId, async (tx) => ({
      people: people.filter((person) => person.kind === 'plant'),
      equipment: await this.equipment.items(tx),
      ...(await this.pending(tx)),
    }));
  }

  private askedFor({ people, equipment, ordered, asked }: Situation): Orders['replacements'] {
    const byId = new Map(people.map((person) => [person.id, person]));
    const oldestFirst = [...asked.values()].sort((a, b) => a.at.getTime() - b.at.getTime());
    return oldestFirst.flatMap(({ id, personId, equipmentId, reason, at, refusedAt }) => {
      const person = byId.get(personId);
      const item = equipment.find((one) => one.id === equipmentId);
      // They may have left, or have a position that no longer needs it.
      if (refusedAt || !item || !person?.equipment.some((own) => own.id === equipmentId)) return [];
      return [
        {
          id,
          person: { id: personId, name: person.name, photoId: person.photoId },
          equipment: { id: equipmentId, name: item.name },
          reason,
          askedOn: dayOf(at),
          ordered: ordered.has(key(personId, equipmentId)),
        },
      ];
    });
  }

  /** What each thing lacks by size, with the people who wait for it. */
  private needs({ people, equipment, ordered: waiting, asked }: Situation, days: number) {
    const until = addDays(today(), days);

    return equipment.flatMap((item) => {
      const lacking = people
        .flatMap((person) => {
          const own = person.equipment.find(({ id }) => id === item.id);
          if (!own) return [];
          const last = asked.get(key(person.id, item.id));
          // It no longer serves, whatever its date says.
          if (last && !last.refusedAt) return [{ ...person, expiresOn: '' }];
          // What lasts until that same day still has to be replaced by then.
          if (own.expiresOn && own.expiresOn > until) return [];
          return [{ ...person, expiresOn: own.expiresOn ?? '' }];
        })
        .sort((a, b) => a.expiresOn.localeCompare(b.expiresOn));
      if (lacking.length === 0) return [];
      const kind = sizeKindOf(item);
      const isOrdered = (person: Person) => waiting.has(key(person.id, item.id));
      const unsized = lacking.filter((person) => kind && !person.sizes[kind] && !isOrdered(person));
      const groups = Map.groupBy(
        lacking.filter((person) => !unsized.includes(person)),
        (person) => (kind && person.sizes[kind]) ?? '',
      );
      return [
        {
          equipment: item,
          unsized: unsized.map((person) => person.id),
          sizes: [...groups]
            .map(([size, group]) => {
              const needed = group.filter((person) => !isOrdered(person));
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

  /** What was ordered or asked for, by person and thing, and was not handed out since. */
  private async pending(tx: Transaction, personId?: string) {
    const received = new Map(
      (await this.equipment.handedOut(tx, personId)).map((row) => [
        key(row.personId, row.equipmentId),
        row.at,
      ]),
    );
    const waits = (row: { personId: string; equipmentId: string; at: Date }) =>
      (received.get(key(row.personId, row.equipmentId))?.getTime() ?? 0) < row.at.getTime();

    const ordered = await tx
      .select({
        personId: orderPeople.personId,
        equipmentId: orderPeople.equipmentId,
        at: orders.createdAt,
      })
      .from(orderPeople)
      .innerJoin(orders, eq(orders.id, orderPeople.orderId))
      .where(
        and(isNull(orders.cancelledAt), personId ? eq(orderPeople.personId, personId) : undefined),
      );
    const asked = await tx
      .select({
        id: replacements.id,
        personId: replacements.personId,
        equipmentId: replacements.equipmentId,
        reason: replacements.reason,
        at: replacements.createdAt,
        refusedAt: replacements.refusedAt,
      })
      .from(replacements)
      .where(personId ? eq(replacements.personId, personId) : undefined)
      .orderBy(replacements.createdAt);
    return {
      ordered: new Set(ordered.filter(waits).map((row) => key(row.personId, row.equipmentId))),
      // The last one of each decides.
      asked: new Map(asked.filter(waits).map((row) => [key(row.personId, row.equipmentId), row])),
    };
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
