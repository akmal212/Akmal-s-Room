// Bentuk setelan print, dipakai server dan browser.
export type PrintSettings = { requirePassword: boolean; linkMinutes: number; sessionHours: number };
export type ScheduleMode = "off" | "interval" | "weekly" | "monthly";
export type Schedule = { mode: ScheduleMode; everyDays: number; days: number[]; dates: number[]; time: string };
/** Jawaban server print (Node-RED) di ThinkPad. */
export type PrintServer = { ready: boolean; office: boolean; printer: string; problem: string; schedule: Schedule; lastTest: number };

export const DEFAULT_PRINT_SETTINGS: PrintSettings = { requirePassword: true, linkMinutes: 5, sessionHours: 12 };

const within = (v: unknown, min: number, max: number): v is number => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;

export function parsePrintSettings(input: unknown): PrintSettings | null {
  const s = (input ?? {}) as Partial<PrintSettings>;
  if (typeof s.requirePassword !== "boolean" || !within(s.linkMinutes, 1, 60) || !within(s.sessionHours, 1, 72)) return null;
  return { requirePassword: s.requirePassword, linkMinutes: s.linkMinutes, sessionHours: s.sessionHours };
}
