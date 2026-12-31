import type { Transaction } from '../db/database.js';
import type { Cell } from '../reports/report.js';
import { dayOf } from '../today.js';

/** Everyone's name by id, for the rows that only know who. */
export type Names = ReadonlyMap<string, string>;

export interface Page {
  limit: number;
  offset: number;
}

/** One spreadsheet of the copy. Each module writes the ones of its own tables. */
export interface Topic {
  name: string;
  /** What it covers. A test fails when a table is in none. */
  tables: string[];
  columns: [title: string, width: number][];
  /** Always in the same order, and one row for each thing: fewer than the limit is the end. */
  rows: (tx: Transaction, page: Page, names: Names) => Promise<Cell[][]>;
}

/** A file of the store, or a text written for the copy. `path` is where it goes in the copy. */
export type CopyFile = { path: string } & ({ key: string } | { text: string });

export type FileList = (tx: Transaction, companyId: string, names: Names) => Promise<CopyFile[]>;

/** `ana-mora-…`: the name says whose it is, and the id keeps two from being the same. */
export const pathOf = (folder: string, name: string, id: string, extension: string) =>
  `${folder}/${`${name} ${id}`
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-/, '')}.${extension}`;

export const day = (value: string | Date | null): Cell =>
  value ? { day: typeof value === 'string' ? value : dayOf(value) } : '';

export const yes = (value: boolean) => (value ? 'Sí' : 'No');

/** `No cuenta: la hizo otra persona (Karla Méndez)` */
export const noted = (reason: string | null, by: string | null) =>
  reason ? `No cuenta: ${reason} (${by ?? ''})` : '';
