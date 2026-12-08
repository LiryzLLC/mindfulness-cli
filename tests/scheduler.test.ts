import { describe, expect, it } from 'vitest';
import {
  nextBell,
  pause,
  resolve,
  snooze,
  startEngine,
  tick,
  upcoming,
  type ScheduleConfig,
} from '../src/scheduler.js';

/** A local time on 8 December 2026. */
function at(hours: number, minutes = 0, seconds = 0, day = 8): Date {
  return new Date(2026, 11, day, hours, minutes, seconds);
}

const every30: ScheduleConfig = {
  schedule: { kind: 'every', minutes: 30 },
  activeHours: { start: 9 * 60, end: 23 * 60 },
};

describe('nextBell', () => {
  it('T4: rings at the set interval, counted from midnight', () => {
    expect(nextBell(at(10, 1), every30)).toEqual(at(10, 30));
    expect(nextBell(at(10, 30), every30)).toEqual(at(11, 0));
    expect(nextBell(at(10, 29, 59), every30)).toEqual(at(10, 30));
  });

  it('T5: rings at fixed minutes of each hour', () => {
    const config: ScheduleConfig = {
      schedule: { kind: 'at', minutes: [25, 55] },
      activeHours: { start: 0, end: 0 },
    };
    expect(nextBell(at(10, 0), config)).toEqual(at(10, 25));
    expect(nextBell(at(10, 25), config)).toEqual(at(10, 55));
    expect(nextBell(at(10, 56), config)).toEqual(at(11, 25));
  });

  it('T1 and T2: rings inside the active hours only', () => {
    expect(nextBell(at(8, 0), every30)).toEqual(at(9, 0));
    expect(nextBell(at(22, 10), every30)).toEqual(at(22, 30));
    // 23:00 is the end of the active hours and is not included.
    expect(nextBell(at(22, 30), every30)).toEqual(at(9, 0, 0, 9));
  });

  it('T3: handles active hours that cross midnight', () => {
    const night: ScheduleConfig = {
      schedule: { kind: 'every', minutes: 60 },
      activeHours: { start: 22 * 60, end: 2 * 60 },
    };
    expect(nextBell(at(22, 30), night)).toEqual(at(23, 0));
    expect(nextBell(at(23, 30), night)).toEqual(at(0, 0, 0, 9));
    expect(nextBell(at(0, 30, 0, 9), night)).toEqual(at(1, 0, 0, 9));
    // 02:00 is not included, so the next bell is at 22:00.
    expect(nextBell(at(1, 30, 0, 9), night)).toEqual(at(22, 0, 0, 9));
  });

  it('respects a time before which no bell may ring', () => {
    expect(nextBell(at(10, 1), every30, at(11, 10))).toEqual(at(11, 30));
    expect(nextBell(at(10, 1), every30, at(11, 30))).toEqual(at(11, 30));
  });
});

describe('engine', () => {
  it('rings once when the bell is due and waits for an answer', () => {
    let state = startEngine(at(10, 1), every30);
    expect(new Date(state.nextBellAt)).toEqual(at(10, 30));

    expect(tick(state, at(10, 29, 55), every30).ring).toBe(false);

    const first = tick(state, at(10, 30, 2), every30);
    expect(first.ring).toBe(true);
    state = first.state;

    // The bell is still unanswered at 11:00: no second bell.
    expect(tick(state, at(11, 0, 5), every30).ring).toBe(false);

    state = resolve(state, at(11, 4), every30);
    expect(state.pendingSince).toBeNull();
    expect(new Date(state.nextBellAt)).toEqual(at(11, 30));
  });

  it('T6: a snoozed bell comes back, and the regular schedule continues', () => {
    let state = tick(startEngine(at(10, 1), every30), at(10, 30), every30).state;
    state = snooze(state, at(10, 30, 10), 5, every30);
    expect(new Date(upcoming(state))).toEqual(at(10, 35, 10));
    expect(new Date(state.nextBellAt)).toEqual(at(11, 0));

    expect(tick(state, at(10, 34), every30).ring).toBe(false);
    const again = tick(state, at(10, 35, 12), every30);
    expect(again.ring).toBe(true);

    state = resolve(again.state, at(10, 36), every30);
    expect(new Date(upcoming(state))).toEqual(at(11, 0));
  });

  it('a regular bell that comes before the snooze ends replaces it', () => {
    let state = tick(startEngine(at(10, 1), every30), at(10, 30), every30).state;
    state = snooze(state, at(10, 30), 45, every30);
    const regular = tick(state, at(11, 0, 1), every30);
    expect(regular.ring).toBe(true);
    expect(regular.state.snoozeUntil).toBeNull();
  });

  it('T9: sleeping through three bells gives one bell on wake', () => {
    let state = startEngine(at(10, 1), every30);
    // Bells at 10:30, 11:00 and 11:30 pass while the computer sleeps.
    const wake = tick(state, at(11, 40), every30);
    expect(wake.ring).toBe(true);
    state = wake.state;
    expect(tick(state, at(11, 40, 5), every30).ring).toBe(false);

    state = resolve(state, at(11, 41), every30);
    expect(new Date(state.nextBellAt)).toEqual(at(12, 0));
    expect(tick(state, at(11, 41, 5), every30).ring).toBe(false);
  });

  it('stays quiet when the computer wakes outside the active hours', () => {
    const state = startEngine(at(22, 10), every30);
    const wake = tick(state, at(2, 0, 0, 9), every30);
    expect(wake.ring).toBe(false);
    expect(new Date(wake.state.nextBellAt)).toEqual(at(9, 0, 0, 9));
  });

  it('pause holds the bells back', () => {
    let state = startEngine(at(10, 1), every30);
    state = pause(state, at(10, 5), 60, every30);
    expect(new Date(state.nextBellAt)).toEqual(at(11, 30));
    expect(tick(state, at(10, 30, 1), every30).ring).toBe(false);
    expect(tick(state, at(11, 0, 1), every30).ring).toBe(false);
    expect(tick(state, at(11, 30, 1), every30).ring).toBe(true);
  });
});
