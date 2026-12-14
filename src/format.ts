import { countRecords } from './store/history.js';
import type { BellRecord, Config } from './types.js';

function pad(value: number): string {
  return String(value).padStart(2, '0');
}

/** Minutes since midnight as HH:MM. */
export function clock(minutes: number): string {
  return `${pad(Math.floor(minutes / 60))}:${pad(minutes % 60)}`;
}

export function hhmm(date: Date): string {
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function dayLabel(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function describeSchedule(config: Pick<Config, 'schedule' | 'activeHours'>): string {
  const { start, end } = config.activeHours;
  const hours = start === end ? 'all day' : `active ${clock(start)}–${clock(end)}`;
  const when =
    config.schedule.kind === 'every'
      ? `every ${config.schedule.minutes} min`
      : `at ${config.schedule.minutes.map((minute) => `:${pad(minute)}`).join(' ')}`;
  return `${hours} · ${when}`;
}

/** "in 12 min" or "in 2 h 5 min". */
export function countdown(from: number, to: number): string {
  const minutes = Math.max(1, Math.ceil((to - from) / 60_000));
  if (minutes < 60) return `in ${minutes} min`;
  const rest = minutes % 60;
  return rest === 0 ? `in ${minutes / 60} h` : `in ${Math.floor(minutes / 60)} h ${rest} min`;
}

/** One history line, for example `10:00  ✓ Reset      3/3 tasks   "writing tests"`. */
export function recordLine(record: BellRecord): string {
  const time = hhmm(new Date(record.time));
  if (record.response === 'skipped') return `${time}  » skipped`;
  if (record.response === 'snoozed') {
    return `${time}  … snoozed ${record.snoozeMinutes ?? '?'} min`;
  }
  const name = (record.routine ?? '').padEnd(10);
  const tasks = `${record.tasksDone ?? 0}/${record.tasksTotal ?? 0} tasks`;
  // A note from /log can have several lines; keep the history line on one line.
  const log = record.log ? `   "${record.log.split('\n').join(' / ')}"` : '';
  return `${time}  ✓ ${name} ${tasks}${log}`;
}

/** "2 done, 1 skipped". */
export function countsLine(records: BellRecord[]): string {
  const counts = countRecords(records);
  const parts = [`${counts.done} done`, `${counts.skipped} skipped`];
  if (counts.snoozed > 0) parts.push(`${counts.snoozed} snoozed`);
  return parts.join(', ');
}

/** The text that `--summarize` prints for one day. */
export function summaryText(day: Date, records: BellRecord[]): string {
  const label = dayLabel(day);
  if (records.length === 0) return `No bells recorded on ${label}.`;
  const counts = countRecords(records);
  const lines = [
    label,
    `  bells: ${records.length} · done ${counts.done} · skipped ${counts.skipped} · snoozed ${counts.snoozed}`,
  ];
  const routines = Object.entries(counts.routines);
  if (routines.length > 0) {
    lines.push(`  routines: ${routines.map(([name, times]) => `${name} ${times}`).join(', ')}`);
  }
  lines.push('');
  for (const record of records) lines.push(`  ${recordLine(record)}`);
  return lines.join('\n');
}
