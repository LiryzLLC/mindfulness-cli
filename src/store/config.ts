import fs from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { hasBell } from '../scheduler.js';
import type { ActiveHours, Config, HookEvent, Routine, Schedule, Task } from '../types.js';

export class ConfigError extends Error {
  override name = 'ConfigError';
}

export class ConfigMissingError extends ConfigError {
  override name = 'ConfigMissingError';
}

export const SAMPLE_CONFIG = `# mindfulness-cli config
# Restart mindfulness-cli after you change this file.

# When the bell rings. Use ONE of the two styles:
#   every: 30        every 30 minutes, counted from midnight (10:00, 10:30, ...)
#   at: [25, 55]     at these minutes of each hour (10:25, 10:55, ...)
schedule:
  every: 30

# The bell rings only inside these hours. The end time itself is not included.
# Hours may cross midnight, for example start "22:00" and end "02:00".
active_hours:
  start: "09:00"
  end: "23:00"

# How long the "s" key snoozes a bell, in minutes.
snooze_minutes: 5

# default, off, the name of a system sound (macOS, for example Glass),
# or the path of a sound file.
sound: default

# Your routines. A task is one line of text.
# A task written as "log: question" asks you to type one line.
routines:
  - name: Reset
    tasks:
      - Three slow breaths
      - Am I on today's plan?
      - log: What am I doing right now?
  - name: Exercise
    tasks:
      - 10 push-ups
      - 10 sit-ups

# Hooks (optional): your own commands, run when something happens.
#   bell       the bell rings
#   done       you finish a routine
#   skipped    you skip a bell
#   snoozed    you snooze a bell
# To use them, remove the "# " in front of "hooks:" and of the lines you want.
# hooks:
#   bell: say "Time to check in"
#   done: echo "$MINDFUL_TIME $MINDFUL_ROUTINE" >> ~/routines.txt
`;

const HOOK_EVENTS: readonly HookEvent[] = ['bell', 'done', 'skipped', 'snoozed'];

function fail(message: string): never {
  throw new ConfigError(message);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseSchedule(value: unknown): Schedule {
  if (value === undefined || value === null) return { kind: 'every', minutes: 30 };
  if (!isRecord(value)) fail('schedule must contain "every" or "at".');
  const every = value['every'];
  const at = value['at'];
  if ((every === undefined) === (at === undefined)) {
    fail('schedule needs exactly one of "every" (minutes) or "at" (minutes of each hour).');
  }
  if (every !== undefined) {
    if (typeof every !== 'number' || !Number.isInteger(every) || every < 1 || every > 1440) {
      fail('schedule.every must be a whole number of minutes between 1 and 1440.');
    }
    return { kind: 'every', minutes: every };
  }
  const list: unknown[] = Array.isArray(at) ? at : [at];
  const minutes = list.filter(
    (n): n is number => typeof n === 'number' && Number.isInteger(n) && n >= 0 && n <= 59,
  );
  if (list.length === 0 || minutes.length !== list.length) {
    fail('schedule.at must list minutes between 0 and 59, for example [25, 55].');
  }
  return { kind: 'at', minutes: [...new Set(minutes)].sort((a, b) => a - b) };
}

function parseClock(value: unknown, key: string): number {
  const text = typeof value === 'string' ? value.trim() : '';
  const match = /^(\d{1,2}):(\d{2})$/.exec(text);
  const hours = Number(match?.[1]);
  const minutes = Number(match?.[2]);
  if (!match || hours > 24 || minutes > 59 || (hours === 24 && minutes !== 0)) {
    fail(`${key} must be a time in quotes, for example "09:00".`);
  }
  return hours * 60 + minutes;
}

function parseActiveHours(value: unknown): ActiveHours {
  if (value === undefined || value === null) return { start: 0, end: 0 };
  if (!isRecord(value)) fail('active_hours must contain "start" and "end".');
  const start = parseClock(value['start'], 'active_hours.start') % 1440;
  const end = parseClock(value['end'], 'active_hours.end');
  return { start, end: end === 1440 && start !== 0 ? 1440 : end % 1440 };
}

function parseSnooze(value: unknown): number {
  if (value === undefined || value === null) return 5;
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1 || value > 120) {
    fail('snooze_minutes must be a whole number between 1 and 120.');
  }
  return value;
}

function parseSound(value: unknown): string {
  if (value === undefined || value === null || value === true) return 'default';
  if (value === false) return 'off';
  if (typeof value === 'string' && value.trim() !== '') return value.trim();
  fail('sound must be "default", "off", the name of a system sound, or the path of a sound file.');
}

function parseTask(value: unknown, where: string): Task {
  if (typeof value === 'string' && value.trim() !== '') {
    return { text: value.trim(), log: false };
  }
  if (isRecord(value) && typeof value['log'] === 'string' && value['log'].trim() !== '') {
    return { text: value['log'].trim(), log: true };
  }
  fail(`${where} must be a line of text, or "log: question" for a task that asks for one line.`);
}

function parseRoutines(value: unknown): Routine[] {
  if (!Array.isArray(value) || value.length === 0) {
    fail('routines must list at least one routine.');
  }
  const seen = new Set<string>();
  return value.map((item: unknown, index) => {
    const where = `Routine ${index + 1}`;
    if (!isRecord(item)) fail(`${where} must have a name and tasks.`);
    const rawName = item['name'];
    if (typeof rawName !== 'string' || rawName.trim() === '') fail(`${where} needs a name.`);
    const name = rawName.trim();
    if (seen.has(name.toLowerCase())) fail(`Two routines are named "${name}".`);
    seen.add(name.toLowerCase());
    const tasks = item['tasks'];
    if (!Array.isArray(tasks) || tasks.length === 0) {
      fail(`Routine "${name}" needs at least one task.`);
    }
    return {
      name,
      tasks: tasks.map((task: unknown, i) => parseTask(task, `Task ${i + 1} of routine "${name}"`)),
    };
  });
}

function parseHooks(value: unknown): Config['hooks'] {
  if (value === undefined || value === null) return {};
  if (!isRecord(value)) fail('hooks must list events, for example "bell: say hello".');
  const hooks: Config['hooks'] = {};
  for (const [name, command] of Object.entries(value)) {
    const event = HOOK_EVENTS.find((known) => known === name);
    if (!event) fail(`hooks.${name} is not an event. Use bell, done, skipped or snoozed.`);
    if (command === null) continue;
    if (typeof command !== 'string' || command.trim() === '') {
      fail(`hooks.${name} must be one command, written as text.`);
    }
    hooks[event] = command.trim();
  }
  return hooks;
}

/** Reads the text of a config file. Throws ConfigError with a message for the user. */
export function parseConfig(text: string): Config {
  let data: unknown;
  try {
    data = parseYaml(text);
  } catch (error) {
    const reason = error instanceof Error ? error.message.split('\n')[0] : String(error);
    fail(`The file is not valid YAML: ${reason}`);
  }
  if (!isRecord(data)) fail('The file is empty.');

  const config: Config = {
    schedule: parseSchedule(data['schedule']),
    activeHours: parseActiveHours(data['active_hours']),
    snoozeMinutes: parseSnooze(data['snooze_minutes']),
    sound: parseSound(data['sound']),
    routines: parseRoutines(data['routines']),
    hooks: parseHooks(data['hooks']),
  };
  if (!hasBell(config)) {
    fail('The schedule never falls inside the active hours, so no bell would ring.');
  }
  return config;
}

export function loadConfig(file: string): Config {
  let text: string;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
      throw new ConfigMissingError(
        `No config found at ${file}. Run "mindfulness-cli init" to create one.`,
      );
    }
    throw new ConfigError(`Cannot read ${file}: ${(error as Error).message}`);
  }
  try {
    return parseConfig(text);
  } catch (error) {
    if (error instanceof ConfigError) {
      throw new ConfigError(`Config error in ${file}: ${error.message}`);
    }
    throw error;
  }
}
