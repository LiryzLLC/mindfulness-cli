import fs from 'node:fs';
import path from 'node:path';
import type { BellRecord, BellResponse } from '../types.js';

const RESPONSES: readonly BellResponse[] = ['done', 'skipped', 'snoozed'];

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Local time with offset, for example 2026-12-08T11:30:00+09:00. */
export function toLocalIso(date: Date): string {
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? '+' : '-';
  const abs = Math.abs(offset);
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
  );
}

function toLine(record: BellRecord): string {
  return JSON.stringify({
    time: record.time,
    response: record.response,
    routine: record.routine,
    tasks_done: record.tasksDone,
    tasks_total: record.tasksTotal,
    log: record.log,
    snooze_minutes: record.snoozeMinutes,
  });
}

function fromLine(line: string): BellRecord | null {
  let data: unknown;
  try {
    data = JSON.parse(line);
  } catch {
    return null;
  }
  if (typeof data !== 'object' || data === null) return null;
  const raw = data as Record<string, unknown>;
  const time = raw['time'];
  const response = raw['response'];
  if (typeof time !== 'string' || Number.isNaN(Date.parse(time))) return null;
  if (!RESPONSES.includes(response as BellResponse)) return null;
  const record: BellRecord = { time, response: response as BellResponse };
  if (typeof raw['routine'] === 'string') record.routine = raw['routine'];
  if (typeof raw['tasks_done'] === 'number') record.tasksDone = raw['tasks_done'];
  if (typeof raw['tasks_total'] === 'number') record.tasksTotal = raw['tasks_total'];
  if (typeof raw['log'] === 'string') record.log = raw['log'];
  if (typeof raw['snooze_minutes'] === 'number') record.snoozeMinutes = raw['snooze_minutes'];
  return record;
}

/**
 * Adds one line to the history file. The file is only ever appended to,
 * and each line is written in one call, so a crash cannot lose earlier bells.
 */
export function appendRecord(file: string, record: BellRecord): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, toLine(record) + '\n', 'utf8');
}

/** Creates an empty history file if there is none, so it exists before the first bell. */
export function ensureHistoryFile(file: string): void {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.closeSync(fs.openSync(file, 'a'));
}

/** Reads the history. Lines that cannot be read are left out. */
export function readRecords(file: string): BellRecord[] {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw error;
  }
  const records: BellRecord[] = [];
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    const record = fromLine(line);
    if (record) records.push(record);
  }
  return records;
}

export function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

export function recordsOn(records: BellRecord[], day: Date): BellRecord[] {
  return records.filter((record) => sameDay(new Date(record.time), day));
}

export interface Counts {
  done: number;
  skipped: number;
  snoozed: number;
  /** How many times each routine was done. */
  routines: Record<string, number>;
}

export function countRecords(records: BellRecord[]): Counts {
  const counts: Counts = { done: 0, skipped: 0, snoozed: 0, routines: {} };
  for (const record of records) {
    counts[record.response] += 1;
    if (record.response === 'done' && record.routine) {
      counts.routines[record.routine] = (counts.routines[record.routine] ?? 0) + 1;
    }
  }
  return counts;
}

function localDate(year: number, month: number, day: number): Date | null {
  const date = new Date(year, month - 1, day);
  const valid =
    date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day;
  return valid ? date : null;
}

/**
 * Reads the DATE argument of --summarize: today, yesterday, YYMMDD, YYYYMMDD,
 * YYYY-MM-DD, or any other date that JavaScript can read.
 */
export function parseDay(input: string | undefined, now: Date): Date | null {
  const text = (input ?? 'today').trim().toLowerCase();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (text === '' || text === 'today') return today;
  if (text === 'yesterday') {
    return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  }
  let match = /^(\d{2})(\d{2})(\d{2})$/.exec(text);
  if (match) return localDate(2000 + Number(match[1]), Number(match[2]), Number(match[3]));
  match = /^(\d{4})(\d{2})(\d{2})$/.exec(text);
  if (match) return localDate(Number(match[1]), Number(match[2]), Number(match[3]));
  match = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(text);
  if (match) return localDate(Number(match[1]), Number(match[2]), Number(match[3]));
  const parsed = new Date(input ?? '');
  if (Number.isNaN(parsed.getTime())) return null;
  return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}
