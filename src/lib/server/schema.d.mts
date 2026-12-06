import type { DatabaseSync } from "node:sqlite";
export declare const MIGRATIONS: string[];
export declare function migrate(db: DatabaseSync): void;
export declare const BRIEF_RETENTION_MONTHS: number;
export declare function purgeOldBriefs(db: DatabaseSync, nowMs?: number): number;
