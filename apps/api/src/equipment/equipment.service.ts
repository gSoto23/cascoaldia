import { BadRequestException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type {
  Catalog,
  CheckInput,
  Delivery,
  DeliveryInput,
  EquipmentInput,
  PositionInput,
  Range,
} from '@radarepp/schema';
import { and, desc, eq, inArray, isNull, type SQL } from 'drizzle-orm';
import type { Manager } from '../access/access.service.js';
import { Database, type Transaction } from '../db/database.js';
import { explain } from '../db/errors.js';
import { FilesService } from '../files/files.service.js';
import { cleanSignature } from '../files/images.js';
import { addDays, daysBetween, today } from '../today.js';
import {
  deliveries,
  deliveryCorrections,
  deliveryItems,
  equipment,
  positionEquipment,
  positions,
} from './schema.js';

/** Dates by person and then by equipment. */
export type Expirations = Map<string, Map<string, string>>;

export type PersonDelivery = Delivery & { personId: string };

@Injectable()
export class EquipmentService {
  constructor(
    @Inject(Database) private readonly database: Database,
    @Inject(FilesService) private readonly files: FilesService,
  ) {}

  catalog(companyId: string): Promise<Catalog> {
    return this.database.withCompany(companyId, async (tx) => ({
      equipment: await this.items(tx),
      positions: await this.positions(tx),
    }));
  }

  items(tx: Transaction): Promise<Catalog['equipment']> {
    return tx.select(fields).from(equipment).orderBy(equipment.name);
  }

  async positions(tx: Transaction): Promise<Catalog['positions']> {
    const found = await tx
      .select({ id: positions.id, name: positions.name })
      .from(positions)
      .orderBy(positions.name);
    const needs = await tx.select().from(positionEquipment);
    const byPosition = Map.groupBy(needs, (need) => need.positionId);
    return found.map((position) => ({
      ...position,
      equipmentIds: (byPosition.get(position.id) ?? []).map((need) => need.equipmentId),
    }));
  }

  /** Finds positions by name, ignoring case, and creates the ones that do not exist. */
  async positionsByName(tx: Transaction, names: string[]) {
    const key = (name: string) => name.toLocaleLowerCase('es');
    const ids = new Map((await tx.select().from(positions)).map((p) => [key(p.name), p.id]));
    const missing = [
      ...new Map(names.filter((n) => !ids.has(key(n))).map((n) => [key(n), n])).values(),
    ];
    if (missing.length > 0) {
      const added = await tx
        .insert(positions)
        .values(missing.map((name) => ({ name })))
        .returning();
      for (const position of added) ids.set(key(position.name), position.id);
    }
    return { created: missing, idOf: (name: string) => ids.get(key(name)) ?? '' };
  }

  async saveEquipment(companyId: string, input: EquipmentInput, id?: string): Promise<string> {
    const [saved] = await this.database
      .withCompany(companyId, (tx) =>
        id
          ? tx.update(equipment).set(input).where(eq(equipment.id, id)).returning()
          : tx.insert(equipment).values(input).returning(),
      )
      .catch(explain('NAME_TAKEN'));
    if (!saved) throw new NotFoundException();
    return saved.id;
  }

  savePosition(
    companyId: string,
    { name, equipmentIds }: PositionInput,
    id?: string,
  ): Promise<string> {
    return this.database
      .withCompany(companyId, async (tx) => {
        const [saved] = id
          ? await tx.update(positions).set({ name }).where(eq(positions.id, id)).returning()
          : await tx.insert(positions).values({ name }).returning();
        if (!saved) throw new NotFoundException();
        await this.requireEquipment(tx, equipmentIds);
        await tx.delete(positionEquipment).where(eq(positionEquipment.positionId, saved.id));
        if (equipmentIds.length > 0) {
          await tx
            .insert(positionEquipment)
            .values(equipmentIds.map((equipmentId) => ({ positionId: saved.id, equipmentId })));
        }
        return saved.id;
      })
      .catch(explain('NAME_TAKEN'));
  }

  /** The last delivery of each thing decides, unless it was corrected. */
  async expirations(tx: Transaction, personId?: string): Promise<Expirations> {
    const result: Expirations = new Map();
    for (const row of await this.handedOut(tx, personId)) {
      const dates = result.get(row.personId) ?? new Map<string, string>();
      result.set(row.personId, dates.set(row.equipmentId, row.expiresOn));
    }
    return result;
  }

  /** What counts of every delivery and check. The newest comes last. */
  handedOut(tx: Transaction, personId?: string) {
    return tx
      .select({
        personId: deliveries.personId,
        equipmentId: deliveryItems.equipmentId,
        expiresOn: deliveryItems.expiresOn,
        at: deliveries.createdAt,
      })
      .from(deliveryItems)
      .innerJoin(deliveries, eq(deliveries.id, deliveryItems.deliveryId))
      .leftJoin(deliveryCorrections, eq(deliveryCorrections.deliveryId, deliveries.id))
      .where(
        and(
          isNull(deliveryCorrections.deliveryId),
          personId ? eq(deliveries.personId, personId) : undefined,
        ),
      )
      .orderBy(deliveries.createdAt);
  }

  history(tx: Transaction, personId: string): Promise<PersonDelivery[]> {
    return this.read(tx, eq(deliveries.personId, personId));
  }

  /** What was signed between two days, up to a number of deliveries. */
  signedBetween(tx: Transaction, range: Range, limit: number): Promise<PersonDelivery[]> {
    return this.read(
      tx,
      and(eq(deliveries.kind, 'delivered'), daysBetween(deliveries.deliveredOn, range)),
      limit,
    );
  }

  private async read(tx: Transaction, where?: SQL, limit?: number): Promise<PersonDelivery[]> {
    const found = await tx
      .select({
        id: deliveries.id,
        personId: deliveries.personId,
        kind: deliveries.kind,
        deliveredOn: deliveries.deliveredOn,
        deliveredBy: deliveries.deliveredBy,
        reason: deliveryCorrections.reason,
        correctedBy: deliveryCorrections.correctedBy,
      })
      .from(deliveries)
      .leftJoin(deliveryCorrections, eq(deliveryCorrections.deliveryId, deliveries.id))
      .where(where)
      .orderBy(desc(deliveries.createdAt))
      .limit(limit ?? 100_000);
    const items = await tx
      .select()
      .from(deliveryItems)
      .where(
        inArray(
          deliveryItems.deliveryId,
          found.map((delivery) => delivery.id),
        ),
      )
      .orderBy(deliveryItems.name);
    const itemsOf = Map.groupBy(items, (item) => item.deliveryId);
    return found.map(({ reason, correctedBy, ...delivery }) => ({
      ...delivery,
      items: (itemsOf.get(delivery.id) ?? []).map(({ name, expiresOn }) => ({ name, expiresOn })),
      correction: reason !== null && correctedBy !== null ? { reason, correctedBy } : null,
    }));
  }

  async deliver(manager: Manager, input: DeliveryInput): Promise<void> {
    const signature = await cleanSignature(Buffer.from(input.signature, 'base64'));
    const key = `${manager.companyId}/signatures/${input.id}.png`;
    const day = today();
    await this.record(
      manager,
      { ...input, kind: 'delivered', signature: key },
      (item) => addDays(day, item.lifeDays),
      // Inside the transaction: without its signature, the delivery does not exist.
      () => this.files.save(key, signature, 'image/png'),
    );
  }

  /** The people module calls it, once it knows the person is a contractor. */
  async check(
    manager: Manager,
    personId: string,
    { validUntil, ...input }: CheckInput,
  ): Promise<void> {
    if (validUntil < today()) throw new BadRequestException();
    await this.record(
      manager,
      { ...input, personId, kind: 'checked', signature: null },
      () => validUntil,
    );
  }

  private async record(
    manager: Manager,
    input: Omit<DeliveryInput, 'signature'> &
      Pick<typeof deliveries.$inferSelect, 'kind' | 'signature'>,
    expiresOn: (item: typeof equipment.$inferSelect) => string,
    finish?: () => Promise<void>,
  ): Promise<void> {
    const { equipmentIds, ...entry } = input;
    await this.database
      .withCompany(manager.companyId, async (tx) => {
        const items = await this.requireEquipment(tx, equipmentIds);
        const [saved] = await tx
          .insert(deliveries)
          .values({ ...entry, deliveredOn: today(), deliveredBy: manager.name })
          .onConflictDoNothing()
          .returning({ id: deliveries.id });
        if (!saved) {
          // The phone sent it again after losing the answer: the first one stands.
          const [first] = await tx
            .select({ personId: deliveries.personId })
            .from(deliveries)
            .where(eq(deliveries.id, input.id));
          if (first?.personId !== input.personId) throw new BadRequestException();
          return;
        }
        await tx.insert(deliveryItems).values(
          items.map((item) => ({
            deliveryId: input.id,
            equipmentId: item.id,
            name: item.name,
            expiresOn: expiresOn(item),
          })),
        );
        await finish?.();
      })
      .catch(explain('NAME_TAKEN'));
  }

  async signature(companyId: string, id: string): Promise<Buffer> {
    const [found] = await this.database.withCompany(companyId, (tx) =>
      tx.select({ key: deliveries.signature }).from(deliveries).where(eq(deliveries.id, id)),
    );
    if (!found?.key) throw new NotFoundException();
    return this.files.read(found.key);
  }

  async correct(manager: Manager, deliveryId: string, reason: string): Promise<void> {
    await this.database.withCompany(manager.companyId, async (tx) => {
      const found = await tx
        .select({ id: deliveries.id })
        .from(deliveries)
        .where(eq(deliveries.id, deliveryId));
      if (found.length === 0) throw new NotFoundException();
      await tx
        .insert(deliveryCorrections)
        .values({ deliveryId, reason, correctedBy: manager.name })
        .onConflictDoNothing();
    });
  }

  private async requireEquipment(tx: Transaction, ids: string[]) {
    const wanted = [...new Set(ids)];
    const found = await tx.select().from(equipment).where(inArray(equipment.id, wanted));
    if (found.length !== wanted.length) throw new BadRequestException();
    return found;
  }
}

const fields = {
  id: equipment.id,
  name: equipment.name,
  picture: equipment.picture,
  lifeDays: equipment.lifeDays,
  sized: equipment.sized,
  doTip: equipment.doTip,
  dontTip: equipment.dontTip,
};
