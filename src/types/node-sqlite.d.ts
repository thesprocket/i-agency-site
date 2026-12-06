/**
 * Типы для встроенного модуля node:sqlite (Node.js 22.5+). В @types/node 20 их нет,
 * поэтому описываем только то, чем пользуемся (src/lib/server/db.ts).
 */
declare module "node:sqlite" {
  type SQLValue = null | number | bigint | string | Uint8Array;
  type Row = Record<string, SQLValue>;
  interface RunResult {
    changes: number | bigint;
    lastInsertRowid: number | bigint;
  }
  export class StatementSync {
    run(...params: SQLValue[]): RunResult;
    get(...params: SQLValue[]): Row | undefined;
    all(...params: SQLValue[]): Row[];
  }
  export class DatabaseSync {
    constructor(path: string, options?: { open?: boolean; readOnly?: boolean; timeout?: number });
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}
