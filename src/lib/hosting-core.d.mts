import type { DatabaseSync } from "node:sqlite";

export type HostingStatus = "active" | "soon" | "overdue" | "pending" | "none" | "nodate";
export type ReminderItem = {
  siteId: number;
  projectId: number;
  projectTitle: string;
  clientLogin: string;
  domain: string;
  timewebLogin: string;
  paidUntil: string;
  left: number;
};
export type ReminderPlan = { remind: (ReminderItem & { days: number })[]; expiring: ReminderItem[]; overdue: ReminderItem[] };

export declare const SOON_DAYS: number;
export declare const DEFAULT_REMIND_DAYS: number[];
export declare function mskToday(nowMs?: number): string;
export declare function isIsoDate(s: unknown): s is string;
export declare function daysLeft(paidUntil: string, nowMs?: number): number;
export declare function hostingStatus(
  site: { timewebLogin: string; pendingLogin: string; paidUntil: string | null },
  nowMs?: number,
): HostingStatus;
export declare const STATUS_LABELS: Record<HostingStatus, string>;
export declare const STATUS_ORDER: HostingStatus[];
export declare function fmtDMY(iso: string | null): string;
export declare function parseRemindDays(raw?: unknown): number[];
export declare function dueReminder(left: number, days: number[]): number | null;
export declare function normalizeTimewebLogin(raw: unknown): string | null;
export declare function normalizeDomain(raw: unknown): string | null;
export declare function safeHttpsUrl(raw: unknown, fallback?: string): string;
export declare function planReminders(db: DatabaseSync, nowMs?: number, days?: number[]): ReminderPlan;
export declare function markReminders(db: DatabaseSync, plan: ReminderPlan, nowMs?: number): void;
