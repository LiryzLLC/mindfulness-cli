import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ConfigError,
  ConfigMissingError,
  SAMPLE_CONFIG,
  loadConfig,
  parseConfig,
} from '../src/store/config.js';

const ROUTINES = `
routines:
  - name: Reset
    tasks:
      - Breathe
`;

describe('parseConfig', () => {
  it('reads the sample config', () => {
    const config = parseConfig(SAMPLE_CONFIG);
    expect(config.schedule).toEqual({ kind: 'every', minutes: 30 });
    expect(config.activeHours).toEqual({ start: 540, end: 1380 });
    expect(config.snoozeMinutes).toBe(5);
    expect(config.sound).toBe('default');
    expect(config.routines.map((routine) => routine.name)).toEqual(['Reset', 'Exercise']);
    expect(config.routines[0]?.tasks[2]).toEqual({
      text: 'What am I doing right now?',
      log: true,
    });
  });

  it('uses defaults for everything except routines', () => {
    const config = parseConfig(ROUTINES);
    expect(config.schedule).toEqual({ kind: 'every', minutes: 30 });
    expect(config.activeHours).toEqual({ start: 0, end: 0 });
    expect(config.snoozeMinutes).toBe(5);
    expect(config.sound).toBe('default');
  });

  it('reads fixed minutes of each hour', () => {
    const config = parseConfig(`schedule:\n  at: [55, 25, 25]\n${ROUTINES}`);
    expect(config.schedule).toEqual({ kind: 'at', minutes: [25, 55] });
  });

  it('reads active hours that end at midnight', () => {
    const config = parseConfig(`active_hours:\n  start: "09:00"\n  end: "24:00"\n${ROUTINES}`);
    expect(config.activeHours).toEqual({ start: 540, end: 1440 });
  });

  it('reads sound off, also when YAML turns it into false', () => {
    expect(parseConfig(`sound: off\n${ROUTINES}`).sound).toBe('off');
    expect(parseConfig(`sound: false\n${ROUTINES}`).sound).toBe('off');
  });

  it('has no hooks unless the config sets them', () => {
    expect(parseConfig(SAMPLE_CONFIG).hooks).toEqual({});
    expect(parseConfig(ROUTINES).hooks).toEqual({});
    expect(parseConfig(`hooks:\n${ROUTINES}`).hooks).toEqual({});
  });

  it('reads one command for each event', () => {
    const config = parseConfig(`hooks:\n  bell: say "Time to check in"\n  skipped:\n${ROUTINES}`);
    expect(config.hooks).toEqual({ bell: 'say "Time to check in"' });
  });

  it('reads the hooks of the sample config once their "# " is removed', () => {
    const start = SAMPLE_CONFIG.indexOf('# hooks:');
    const text = SAMPLE_CONFIG.slice(0, start) + SAMPLE_CONFIG.slice(start).replace(/^# /gm, '');
    expect(parseConfig(text).hooks).toEqual({
      bell: 'say "Time to check in"',
      done: 'echo "$MINDFUL_TIME $MINDFUL_ROUTINE" >> ~/routines.txt',
    });
  });

  it.each([
    ['', 'The file is empty.'],
    ['routines: [', 'not valid YAML'],
    ['schedule:\n  every: 30\n', 'routines must list at least one routine.'],
    [`schedule:\n  every: 30\n  at: [5]\n${ROUTINES}`, 'exactly one of'],
    [`schedule:\n  every: 0\n${ROUTINES}`, 'schedule.every'],
    [`schedule:\n  at: [75]\n${ROUTINES}`, 'schedule.at'],
    [`active_hours:\n  start: nine\n  end: "23:00"\n${ROUTINES}`, 'active_hours.start'],
    [`snooze_minutes: 0\n${ROUTINES}`, 'snooze_minutes'],
    [`hooks: say hello\n${ROUTINES}`, 'hooks must list events'],
    [`hooks:\n  bel: say hello\n${ROUTINES}`, 'hooks.bel is not an event'],
    [`hooks:\n  bell: [say, hello]\n${ROUTINES}`, 'hooks.bell must be one command'],
    ['routines:\n  - name: Reset\n', 'needs at least one task'],
    ['routines:\n  - tasks: [a]\n', 'needs a name'],
    [
      'routines:\n  - name: A\n    tasks: [a]\n  - name: a\n    tasks: [b]\n',
      'Two routines are named',
    ],
    [
      `schedule:\n  every: 1440\nactive_hours:\n  start: "09:00"\n  end: "23:00"\n${ROUTINES}`,
      'never falls inside the active hours',
    ],
  ])('T10: explains what is wrong in %j', (text, message) => {
    expect(() => parseConfig(text)).toThrow(ConfigError);
    expect(() => parseConfig(text)).toThrow(message);
  });
});

describe('loadConfig', () => {
  it('says how to create a config when there is none', () => {
    const file = path.join(os.tmpdir(), `mindfulness-missing-${process.pid}`, 'config.yaml');
    expect(() => loadConfig(file)).toThrow(ConfigMissingError);
    expect(() => loadConfig(file)).toThrow('mindfulness-cli init');
  });

  it('names the file when the config is broken', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mindfulness-config-'));
    const file = path.join(dir, 'config.yaml');
    fs.writeFileSync(file, 'routines: nothing\n');
    expect(() => loadConfig(file)).toThrow(`Config error in ${file}`);
  });
});
