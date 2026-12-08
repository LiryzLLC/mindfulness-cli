import type { ActiveHours, Schedule } from './types.js';

const MINUTE = 60_000;

/** A bell that is later than this was slept through. */
const LATE = MINUTE;

export interface ScheduleConfig {
  schedule: Schedule;
  activeHours: ActiveHours;
}

export function minuteOfDay(date: Date): number {
  return date.getHours() * 60 + date.getMinutes();
}

export function isActive(minute: number, hours: ActiveHours): boolean {
  const { start, end } = hours;
  if (start === end) return true;
  if (start < end) return minute >= start && minute < end;
  return minute >= start || minute < end;
}

export function isScheduleMinute(minute: number, schedule: Schedule): boolean {
  if (schedule.kind === 'every') return minute % schedule.minutes === 0;
  return schedule.minutes.includes(minute % 60);
}

/** True when at least one bell of the day falls inside the active hours. */
export function hasBell(config: ScheduleConfig): boolean {
  for (let minute = 0; minute < 1440; minute++) {
    if (isScheduleMinute(minute, config.schedule) && isActive(minute, config.activeHours)) {
      return true;
    }
  }
  return false;
}

/** The first bell strictly after `after`, and not before `notBefore`. */
export function nextBell(after: Date, config: ScheduleConfig, notBefore?: Date): Date {
  let time = Math.floor(after.getTime() / MINUTE) * MINUTE + MINUTE;
  if (notBefore && notBefore.getTime() > time) {
    time = Math.ceil(notBefore.getTime() / MINUTE) * MINUTE;
  }
  // Two days cover every valid schedule; the extra hours cover clock changes.
  for (let i = 0; i < 2 * 1440 + 180; i++, time += MINUTE) {
    const minute = minuteOfDay(new Date(time));
    if (isScheduleMinute(minute, config.schedule) && isActive(minute, config.activeHours)) {
      return new Date(time);
    }
  }
  throw new Error('The schedule never falls inside the active hours.');
}

/** Everything the app remembers about bells. All times are epoch milliseconds. */
export interface EngineState {
  /** The next regular bell. */
  nextBellAt: number;
  /** A snoozed bell rings again at this time. */
  snoozeUntil: number | null;
  /** No regular bell rings before this time. */
  pausedUntil: number | null;
  /** A bell is ringing and has waited for an answer since this time. */
  pendingSince: number | null;
}

function pauseEnd(state: EngineState, now: Date): Date | undefined {
  return state.pausedUntil !== null && state.pausedUntil > now.getTime()
    ? new Date(state.pausedUntil)
    : undefined;
}

export function startEngine(now: Date, config: ScheduleConfig): EngineState {
  return {
    nextBellAt: nextBell(now, config).getTime(),
    snoozeUntil: null,
    pausedUntil: null,
    pendingSince: null,
  };
}

/**
 * Compares the clock with the next bell. Because it looks at the wall clock,
 * a computer that slept through several bells gets one bell on wake.
 */
export function tick(
  state: EngineState,
  now: Date,
  config: ScheduleConfig,
): { state: EngineState; ring: boolean } {
  const time = now.getTime();
  if (state.pendingSince !== null) return { state, ring: false };

  if (state.snoozeUntil !== null && time >= state.snoozeUntil) {
    return { state: { ...state, snoozeUntil: null, pendingSince: time }, ring: true };
  }

  if (time >= state.nextBellAt) {
    const sleptThrough = time - state.nextBellAt > LATE;
    if (sleptThrough && !isActive(minuteOfDay(now), config.activeHours)) {
      // Woke up outside the active hours: stay quiet and wait for the next bell.
      const next = nextBell(now, config, pauseEnd(state, now)).getTime();
      return { state: { ...state, nextBellAt: next }, ring: false };
    }
    return { state: { ...state, snoozeUntil: null, pendingSince: time }, ring: true };
  }

  return { state, ring: false };
}

/** The user finished or skipped the ringing bell. */
export function resolve(state: EngineState, now: Date, config: ScheduleConfig): EngineState {
  return {
    ...state,
    pendingSince: null,
    nextBellAt: nextBell(now, config, pauseEnd(state, now)).getTime(),
  };
}

/** The ringing bell comes back after `minutes`. The regular schedule continues. */
export function snooze(
  state: EngineState,
  now: Date,
  minutes: number,
  config: ScheduleConfig,
): EngineState {
  return {
    ...state,
    pendingSince: null,
    snoozeUntil: now.getTime() + minutes * MINUTE,
    nextBellAt: nextBell(now, config, pauseEnd(state, now)).getTime(),
  };
}

/** No bells for `minutes`. */
export function pause(
  state: EngineState,
  now: Date,
  minutes: number,
  config: ScheduleConfig,
): EngineState {
  const until = now.getTime() + minutes * MINUTE;
  return {
    ...state,
    pausedUntil: until,
    snoozeUntil: null,
    nextBellAt: nextBell(now, config, new Date(until)).getTime(),
  };
}

/** The time of the next bell of any kind. */
export function upcoming(state: EngineState): number {
  return state.snoozeUntil !== null
    ? Math.min(state.snoozeUntil, state.nextBellAt)
    : state.nextBellAt;
}
