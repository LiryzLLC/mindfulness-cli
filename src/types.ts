/** When the bell rings: on a fixed interval, or at fixed minutes of each hour. */
export type Schedule =
  | { kind: 'every'; minutes: number }
  | { kind: 'at'; minutes: number[] };

/**
 * Minutes since midnight. `start` is included and `end` is not.
 * Equal values mean the whole day. `start` may be later than `end`
 * for hours that cross midnight.
 */
export interface ActiveHours {
  start: number;
  end: number;
}

export interface Task {
  text: string;
  /** A log task asks for one line of text instead of a tick. */
  log: boolean;
}

export interface Routine {
  name: string;
  tasks: Task[];
}

/** Something that can run a command of the user. */
export type HookEvent = 'bell' | BellResponse;

export interface Config {
  schedule: Schedule;
  activeHours: ActiveHours;
  snoozeMinutes: number;
  /** "default", "off", the name of a system sound, or the path of a sound file. */
  sound: string;
  routines: Routine[];
  /** The shell command for each event that has one. */
  hooks: Partial<Record<HookEvent, string>>;
}

export type BellResponse = 'done' | 'skipped' | 'snoozed';

/** One line of the history file: a bell, or a note written with /log (saved as done). */
export interface BellRecord {
  /** Local time with offset, for example 2026-12-08T11:30:00+09:00. */
  time: string;
  response: BellResponse;
  /** The routine that was done, for example "Exercise". A note written with /log uses "Log". */
  routine?: string;
  tasksDone?: number;
  tasksTotal?: number;
  log?: string;
  snoozeMinutes?: number;
}
