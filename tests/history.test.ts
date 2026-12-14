import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { countsLine, recordLine, summaryText } from '../src/format.js';
import {
  appendRecord,
  countRecords,
  parseDay,
  readRecords,
  recordsOn,
  toLocalIso,
} from '../src/store/history.js';
import type { BellRecord } from '../src/types.js';

function tempFile(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mindfulness-history-'));
  return path.join(dir, 'nested', 'history.jsonl');
}

function local(day: number, hours: number, minutes = 0): Date {
  return new Date(2026, 11, day, hours, minutes);
}

const done: BellRecord = {
  time: toLocalIso(local(8, 10)),
  response: 'done',
  routine: 'Reset',
  tasksDone: 3,
  tasksTotal: 3,
  log: 'writing the scheduler tests',
};
const skipped: BellRecord = { time: toLocalIso(local(8, 10, 30)), response: 'skipped' };
const snoozed: BellRecord = {
  time: toLocalIso(local(8, 11)),
  response: 'snoozed',
  snoozeMinutes: 5,
};
const yesterday: BellRecord = {
  time: toLocalIso(local(7, 15)),
  response: 'done',
  routine: 'Exercise',
  tasksDone: 1,
  tasksTotal: 2,
};

describe('history file', () => {
  it('keeps every bell across restarts', () => {
    const file = tempFile();
    expect(readRecords(file)).toEqual([]);
    appendRecord(file, done);
    appendRecord(file, skipped);
    appendRecord(file, snoozed);
    // A new read stands for a restart of the app.
    expect(readRecords(file)).toEqual([done, skipped, snoozed]);
  });

  it('writes one plain JSON object per line', () => {
    const file = tempFile();
    appendRecord(file, done);
    const lines = fs.readFileSync(file, 'utf8').split('\n');
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0] ?? '')).toEqual({
      time: done.time,
      response: 'done',
      routine: 'Reset',
      tasks_done: 3,
      tasks_total: 3,
      log: 'writing the scheduler tests',
    });
  });

  it('a half-written last line does not lose earlier bells', () => {
    const file = tempFile();
    appendRecord(file, done);
    appendRecord(file, skipped);
    fs.appendFileSync(file, '{"time":"2026-12-08T11:0');
    expect(readRecords(file)).toEqual([done, skipped]);
  });
});

describe('summary', () => {
  const all = [yesterday, done, skipped, snoozed];

  it('counts the bells of one day', () => {
    const today = recordsOn(all, local(8, 23));
    expect(today).toEqual([done, skipped, snoozed]);
    expect(countRecords(today)).toEqual({
      done: 1,
      skipped: 1,
      snoozed: 1,
      routines: { Reset: 1 },
    });
    expect(countsLine(today)).toBe('1 done, 1 skipped, 1 snoozed');
    expect(countRecords(recordsOn(all, local(7, 1))).routines).toEqual({ Exercise: 1 });
  });

  it('reads the DATE argument', () => {
    const now = local(8, 12);
    expect(parseDay(undefined, now)).toEqual(local(8, 0));
    expect(parseDay('today', now)).toEqual(local(8, 0));
    expect(parseDay('yesterday', now)).toEqual(local(7, 0));
    expect(parseDay('261207', now)).toEqual(local(7, 0));
    expect(parseDay('20261207', now)).toEqual(local(7, 0));
    expect(parseDay('2026-12-07', now)).toEqual(local(7, 0));
    expect(parseDay('December 7, 2026', now)).toEqual(local(7, 0));
    expect(parseDay('261340', now)).toBeNull();
    expect(parseDay('someday', now)).toBeNull();
  });

  it('formats history lines and the summary', () => {
    expect(recordLine(done)).toBe('10:00  ✓ Reset      3/3 tasks   "writing the scheduler tests"');
    expect(recordLine(skipped)).toBe('10:30  » skipped');
    expect(recordLine(snoozed)).toBe('11:00  … snoozed 5 min');

    const text = summaryText(local(8, 0), [done, skipped, snoozed]);
    expect(text).toContain('2026-12-08');
    expect(text).toContain('bells: 3 · done 1 · skipped 1 · snoozed 1');
    expect(text).toContain('routines: Reset 1');
    expect(summaryText(local(6, 0), [])).toBe('No bells recorded on 2026-12-06.');
  });

  it('keeps a note from /log on one history line', () => {
    const note = { ...done, routine: 'Log', tasksDone: 1, tasksTotal: 1, log: 'reading\nmail' };
    expect(recordLine(note)).toBe('10:00  ✓ Log        1/1 tasks   "reading / mail"');
  });
});
