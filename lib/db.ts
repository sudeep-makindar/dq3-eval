import { neon } from '@neondatabase/serverless';

/**
 * Tiny query layer. DATABASE_URL:
 *   postgres://… (Neon)        → Neon serverless driver over HTTPS (fast from Vercel)
 *   pglite://data/pglite       → embedded Postgres in a local folder (tests / offline laptop)
 */
export type Stmt = { text: string; params?: unknown[] };
type Row = Record<string, unknown>;

type Driver = {
  query: (text: string, params?: unknown[]) => Promise<Row[]>;
  transaction: (stmts: Stmt[]) => Promise<void>;
};

let driver: Promise<Driver> | null = null;

function connect(): Promise<Driver> {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error('DATABASE_URL is not set');
  if (url.startsWith('pglite://')) {
    return (async () => {
      const { PGlite } = await import('@electric-sql/pglite');
      const db = new PGlite(url.slice('pglite://'.length));
      return {
        query: async (text, params) => (await db.query<Row>(text, params ?? [])).rows,
        transaction: async (stmts) => {
          await db.transaction(async (tx) => {
            for (const s of stmts) await tx.query(s.text, s.params ?? []);
          });
        },
      };
    })();
  }
  const sql = neon(url);
  return Promise.resolve({
    query: (text, params) => sql.query(text, params ?? []) as Promise<Row[]>,
    transaction: async (stmts) => {
      await sql.transaction(stmts.map((s) => sql.query(s.text, s.params ?? [])));
    },
  });
}

const get = () => (driver ??= connect());

export async function q<T = Row>(text: string, params?: unknown[]): Promise<T[]> {
  return (await (await get()).query(text, params)) as T[];
}

/** Several statements, all-or-nothing. */
export async function tx(stmts: Stmt[]) {
  if (stmts.length) await (await get()).transaction(stmts);
}
