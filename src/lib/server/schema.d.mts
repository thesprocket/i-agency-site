import type { DatabaseSync } from "node:sqlite";
export declare const MIGRATIONS: string[];
export declare function migrate(db: DatabaseSync): void;
