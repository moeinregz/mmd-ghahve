/**
 * SQLite با موتور داخلی Node.js (node:sqlite) — بدون هیچ پکیج native.
 * یعنی موقع نصب چیزی کامپایل یا از GitHub دانلود نمی‌شه و روی هر سرور بیلدی (از جمله سرورهای ایران لیارا) کار می‌کنه.
 * نیاز: Node.js 22.13 به بالا (یا 23.4+، 24+).
 *
 * یک لایه‌ی کوچیک با همون رابط better-sqlite3 که پروژه ازش استفاده می‌کرد: prepare/get/all/run، exec، pragma، transaction.
 * اگه وسط کار خطای «unable to open database file» یا خطای I/O پیش بیاد (مثلاً دیسک دوباره سوار شده)،
 * اتصال یک بار بسته و دوباره باز می‌شه و کوئری تکرار می‌شه.
 */

type Param = string | number | bigint | null | Uint8Array;

export interface Statement {
  get(...params: unknown[]): unknown;
  all(...params: unknown[]): unknown[];
  run(...params: unknown[]): { changes: number | bigint; lastInsertRowid: number | bigint };
}

export interface Database {
  prepare(sql: string): Statement;
  exec(sql: string): void;
  pragma(sql: string): void;
  transaction<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R;
  close(): void;
}

type RawStmt = {
  get(...p: Param[]): unknown;
  all(...p: Param[]): unknown[];
  run(...p: Param[]): { changes: number | bigint; lastInsertRowid: number | bigint };
};
type RawDb = { prepare(sql: string): RawStmt; exec(sql: string): void; close(): void };
type NodeSqlite = { DatabaseSync: new (path: string) => RawDb };

function loadSqlite(): NodeSqlite {
  // getBuiltinModule باعث می‌شه باندلر (webpack) دست به این ماژول نزنه
  const p = process as unknown as { getBuiltinModule?: (id: string) => unknown };
  const mod = p.getBuiltinModule?.("node:sqlite") as NodeSqlite | undefined;
  if (!mod?.DatabaseSync) {
    throw new Error(`این برنامه به Node.js 22.13 یا بالاتر نیاز داره (نسخه‌ی فعلی: ${process.version}).`);
  }
  return mod;
}

// node:sqlite مقدار undefined و boolean قبول نمی‌کنه؛ مثل better-sqlite3 تبدیلشون می‌کنیم
const norm = (params: unknown[]): Param[] =>
  params.map((v) => (v === undefined ? null : typeof v === "boolean" ? (v ? 1 : 0) : (v as Param)));

// ردیف‌ها تو node:sqlite شیء بدون prototype هستن؛ به شیء معمولی تبدیل می‌کنیم (برای ارسال به کامپوننت‌های کلاینت)
const plain = (row: unknown) => (row && typeof row === "object" ? { ...(row as object) } : row);

/** خطاهایی که با باز کردن دوباره‌ی اتصال حل می‌شن: CANTOPEN(14)، IOERR(10)، READONLY_DBMOVED(1032) */
function isReopenable(e: unknown): boolean {
  const err = e as { errcode?: number; message?: string };
  const code = typeof err?.errcode === "number" ? err.errcode : -1;
  const base = code & 0xff;
  return base === 14 || base === 10 || code === 1032 || /unable to open database file|disk I\/O error|readonly database/i.test(err?.message || "");
}

/**
 * @param setup بعد از هر بار باز شدن اتصال اجرا می‌شه (PRAGMAها)
 */
export function openDatabase(file: string, setup?: (exec: (sql: string) => void) => void): Database {
  const { DatabaseSync } = loadSqlite();
  let raw: RawDb = new DatabaseSync(file);
  let generation = 0;
  let depth = 0;
  setup?.((sql) => raw.exec(sql));

  function reopen(reason: unknown) {
    console.warn(`[mamad-ghahve] reopening database after error: ${(reason as Error)?.message}`);
    try {
      raw.close();
    } catch {}
    raw = new DatabaseSync(file);
    generation++;
    setup?.((sql) => raw.exec(sql));
  }

  /** یک بار تلاش دوباره (فقط بیرون از تراکنش؛ وسط تراکنش خطا باید بالا بره تا ROLLBACK بشه) */
  function withRetry<T>(fn: () => T): T {
    try {
      return fn();
    } catch (e) {
      if (depth > 0 || !isReopenable(e)) throw e;
      reopen(e);
      return fn();
    }
  }

  const db: Database = {
    prepare(sql) {
      let st: RawStmt | null = null;
      let stGen = -1;
      const stmt = () => {
        if (!st || stGen !== generation) {
          st = raw.prepare(sql);
          stGen = generation;
        }
        return st;
      };
      return {
        get: (...p) => withRetry(() => plain(stmt().get(...norm(p)))),
        all: (...p) => withRetry(() => stmt().all(...norm(p)).map(plain)),
        run: (...p) => withRetry(() => stmt().run(...norm(p))),
      };
    },
    exec: (sql) => withRetry(() => raw.exec(sql)),
    pragma: (sql) => withRetry(() => raw.exec(`PRAGMA ${sql}`)),
    transaction(fn) {
      return (...args) => {
        // تراکنش تودرتو با SAVEPOINT
        const name = `sp${depth}`;
        if (depth === 0) withRetry(() => raw.exec("BEGIN IMMEDIATE"));
        else raw.exec(`SAVEPOINT ${name}`);
        depth++;
        try {
          const out = fn(...args);
          depth--;
          raw.exec(depth === 0 ? "COMMIT" : `RELEASE ${name}`);
          return out;
        } catch (e) {
          depth--;
          try {
            raw.exec(depth === 0 ? "ROLLBACK" : `ROLLBACK TO ${name}; RELEASE ${name}`);
          } catch {}
          throw e;
        }
      };
    },
    close: () => raw.close(),
  };
  return db;
}
