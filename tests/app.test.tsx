import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { render } from 'ink-testing-library';
import { afterEach, describe, expect, it } from 'vitest';
import type { Bell } from '../src/notifier.js';
import { parseConfig } from '../src/store/config.js';
import { readRecords } from '../src/store/history.js';
import { App } from '../src/ui/App.js';

const config = parseConfig(`
schedule:
  every: 30
active_hours:
  start: "09:00"
  end: "23:00"
snooze_minutes: 5
routines:
  - name: Reset
    tasks:
      - Three slow breaths
      - log: What am I doing right now?
  - name: Exercise
    tasks:
      - 10 push-ups
      - 10 sit-ups
hooks:
  bell: bell-command
  done: done-command
  skipped: skipped-command
`);

const ENTER = '\r';
const DOWN = '\u001B[B';
const ESC = '\u001B';
const CTRL_S = '\u0013';

function wait(ms = 60): Promise<void> {
  return new Promise((done) => setTimeout(done, ms));
}

const cleanups: Array<() => void> = [];
afterEach(() => {
  for (const cleanup of cleanups.splice(0)) cleanup();
});

/** Starts the app with a clock that the test moves by hand. */
function start(hours: number, minutes: number, seconds = 0) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mindfulness-app-'));
  const historyFile = path.join(dir, 'history.jsonl');
  let clock = new Date(2026, 11, 8, hours, minutes, seconds);
  const rings: Bell[] = [];
  const opened: string[] = [];
  const hooks: Array<{ command: string; env: Record<string, string>; fail: (reason: string) => void }> = [];
  const app = render(
    <App
      config={config}
      configFile={path.join(dir, 'config.yaml')}
      historyFile={historyFile}
      ring={(bell) => rings.push(bell)}
      openFile={(file) => opened.push(file)}
      runHook={(command, env, fail) => hooks.push({ command, env, fail })}
      now={() => clock}
      tickMs={10}
    />,
  );
  cleanups.push(() => app.unmount());
  return {
    rings,
    opened,
    hooks,
    configFile: path.join(dir, 'config.yaml'),
    historyFile,
    frame: () => app.lastFrame() ?? '',
    setClock: async (h: number, m: number, s = 0) => {
      clock = new Date(2026, 11, 8, h, m, s);
      await wait();
    },
    press: async (keys: string) => {
      app.stdin.write(keys);
      await wait();
    },
  };
}

describe('App', () => {
  it('shows the countdown while it waits', async () => {
    const app = start(10, 48);
    await wait();
    expect(app.frame()).toContain('mindfulness-cli');
    expect(app.frame()).toContain('active 09:00–23:00 · every 30 min');
    expect(app.frame()).toContain('next bell 11:00 (in 12 min) · today: 0 done, 0 skipped');
    expect(app.rings).toHaveLength(0);
  });

  it('rings once, and a picked routine is saved with its log line', async () => {
    const app = start(10, 59, 30);
    await app.setClock(11, 0, 1);
    expect(app.frame()).toContain('11:00  Bell');
    expect(app.frame()).toContain('Pick a routine');
    expect(app.rings).toEqual([
      { title: 'mindfulness-cli', message: 'Time to check in. Pick a routine.', sound: 'default' },
    ]);

    await app.press(ENTER);
    expect(app.frame()).toContain('11:00  Reset');
    expect(app.frame()).toContain('[ ] Three slow breaths');

    await app.press(' ');
    expect(app.frame()).toContain('[x] Three slow breaths');
    await app.press('reviewing a pull request');
    await app.setClock(11, 3);
    await app.press(ENTER);

    expect(readRecords(app.historyFile)).toEqual([
      {
        time: expect.stringContaining('2026-12-08T11:00:01'),
        response: 'done',
        routine: 'Reset',
        tasksDone: 2,
        tasksTotal: 2,
        log: 'reviewing a pull request',
      },
    ]);
    expect(app.frame()).toContain('11:00  ✓ Reset      2/2 tasks   "reviewing a pull request"');
    expect(app.frame()).toContain('next bell 11:30');
    expect(app.frame()).toContain('today: 1 done, 0 skipped');
    expect(app.rings).toHaveLength(1);
  });

  it('skip is saved and the next bell comes at the regular time', async () => {
    const app = start(10, 59, 30);
    await app.setClock(11, 0);
    await app.press('x');
    expect(readRecords(app.historyFile)).toMatchObject([{ response: 'skipped' }]);
    expect(app.frame()).toContain('11:00  » skipped');
    expect(app.frame()).toContain('next bell 11:30');
  });

  it('snooze brings the bell back after the snooze time', async () => {
    const app = start(10, 59, 30);
    await app.setClock(11, 0);
    await app.press('s');
    expect(readRecords(app.historyFile)).toMatchObject([{ response: 'snoozed', snoozeMinutes: 5 }]);
    expect(app.frame()).toContain('next bell 11:05');

    await app.setClock(11, 4);
    expect(app.frame()).not.toContain('Pick a routine');
    await app.setClock(11, 5, 1);
    expect(app.frame()).toContain('11:05  Bell');
    expect(app.rings).toHaveLength(2);
  });

  it('picks the second routine with the arrow key and counts unticked tasks', async () => {
    const app = start(10, 59, 30);
    await app.setClock(11, 0);
    await app.press(DOWN);
    await app.press(ENTER);
    expect(app.frame()).toContain('11:00  Exercise');
    await app.press(' ');
    await app.press(ENTER);
    expect(readRecords(app.historyFile)).toMatchObject([
      { response: 'done', routine: 'Exercise', tasksDone: 1, tasksTotal: 2 },
    ]);
  });

  it('one bell after the computer slept through three', async () => {
    const app = start(10, 1);
    await app.setClock(11, 40);
    expect(app.frame()).toContain('11:40  Bell');
    await wait(100);
    expect(app.rings).toHaveLength(1);
    await app.press('x');
    await wait(100);
    expect(app.rings).toHaveLength(1);
    expect(app.frame()).toContain('next bell 12:00');
  });

  it('answers commands typed on the input line', async () => {
    const app = start(10, 48);
    await app.press('/routines');
    await app.press(ENTER);
    expect(app.frame()).toContain('Reset: Three slow breaths · What am I doing right now?');

    await app.press('/pause 60');
    await app.press(ENTER);
    expect(app.frame()).toContain('Paused for 60 min. Next bell 12:00.');
    await app.setClock(11, 0, 1);
    expect(app.frame()).not.toContain('Pick a routine');

    await app.press('/nonsense');
    await app.press(ENTER);
    expect(app.frame()).toContain('Unknown command /nonsense');
  });

  it('takes /snooze with its own number of minutes while a bell rings', async () => {
    const app = start(10, 59, 30);
    await app.setClock(11, 0);
    await app.press('/snooze 10');
    await app.press(ENTER);
    expect(readRecords(app.historyFile)).toMatchObject([{ response: 'snoozed', snoozeMinutes: 10 }]);
    expect(app.frame()).toContain('next bell 11:10');
  });

  it('saves text typed without a slash as a log, with no reply', async () => {
    const app = start(10, 48);
    await app.press('reading mail');
    await app.press(ENTER);
    expect(readRecords(app.historyFile)).toEqual([
      {
        time: expect.stringContaining('2026-12-08T10:48:00'),
        response: 'done',
        routine: 'Log',
        tasksDone: 1,
        tasksTotal: 1,
        log: 'reading mail',
      },
    ]);
    expect(app.frame()).toContain('10:48  ✓ Log        1/1 tasks   "reading mail"');
    expect(app.frame()).not.toContain('Type / for commands, for example');
  });

  it('runs a command only when it starts with a slash', async () => {
    const app = start(10, 48);
    await app.press('routines');
    await app.press(ENTER);
    expect(app.frame()).not.toContain('Reset: Three slow breaths');
    expect(readRecords(app.historyFile)).toMatchObject([{ routine: 'Log', log: 'routines' }]);

    await app.press('/routines');
    await app.press(ENTER);
    expect(app.frame()).toContain('Reset: Three slow breaths');
  });

  it('/config opens the config file', async () => {
    const app = start(10, 48);
    await app.press('/config');
    await app.press(ENTER);
    expect(app.opened).toEqual([app.configFile]);
    expect(app.frame()).toContain('Changes take effect after a restart.');
  });

  it('runs the bell hook, then the done hook with what was done', async () => {
    const app = start(10, 59, 30);
    await app.setClock(11, 0);
    expect(app.hooks.map((hook) => hook.command)).toEqual(['bell-command']);
    expect(app.hooks[0]?.env).toEqual({
      MINDFUL_EVENT: 'bell',
      MINDFUL_TIME: expect.stringContaining('2026-12-08T11:00:00'),
    });

    await app.press(ENTER);
    await app.press(' ');
    await app.press('reading mail');
    await app.press(ENTER);
    expect(app.hooks.map((hook) => hook.command)).toEqual(['bell-command', 'done-command']);
    expect(app.hooks[1]?.env).toMatchObject({
      MINDFUL_EVENT: 'done',
      MINDFUL_ROUTINE: 'Reset',
      MINDFUL_TASKS_DONE: '2',
      MINDFUL_TASKS_TOTAL: '2',
      MINDFUL_LOG: 'reading mail',
    });
  });

  it('runs the skipped hook, and nothing for an event without a hook', async () => {
    const app = start(10, 59, 30);
    await app.setClock(11, 0);
    await app.press('s');
    await app.setClock(11, 5, 1);
    await app.press('x');
    expect(app.hooks.map((hook) => hook.command)).toEqual([
      'bell-command',
      'bell-command',
      'skipped-command',
    ]);
  });

  it('runs no hook for a log, because no bell was answered', async () => {
    const app = start(10, 48);
    await app.press('reading mail');
    await app.press(ENTER);
    expect(readRecords(app.historyFile)).toMatchObject([{ response: 'done', routine: 'Log' }]);
    expect(app.hooks).toEqual([]);
  });

  it('says once that a hook failed, and the bell still works', async () => {
    const app = start(10, 59, 30);
    await app.setClock(11, 0);
    app.hooks[0]?.fail('exit code 127');
    app.hooks[0]?.fail('exit code 127');
    await wait();
    expect(app.frame().split('The "bell" hook failed (exit code 127).')).toHaveLength(2);
    await app.press('x');
    expect(readRecords(app.historyFile)).toMatchObject([{ response: 'skipped' }]);
  });

  it('creates an empty history file when it starts', async () => {
    const app = start(10, 48);
    await wait();
    expect(fs.readFileSync(app.historyFile, 'utf8')).toBe('');
  });

  it('/log opens a nano-style screen and saves the lines', async () => {
    const app = start(10, 48);
    await app.press('/log');
    await app.press(ENTER);
    expect(app.frame()).toContain('10:48  Log');
    expect(app.frame()).toContain('What am I doing right now?');
    expect(app.frame()).toContain('^S save');

    await app.press('reading mail');
    await app.press(ENTER);
    await app.press('then the review!');
    await app.press('\u007F');
    expect(app.frame()).toContain('then the review_');
    await app.press(CTRL_S);

    expect(readRecords(app.historyFile)).toEqual([
      {
        time: expect.stringContaining('2026-12-08T10:48:00'),
        response: 'done',
        routine: 'Log',
        tasksDone: 1,
        tasksTotal: 1,
        log: 'reading mail\nthen the review',
      },
    ]);
    expect(app.frame()).toContain('10:48  ✓ Log        1/1 tasks   "reading mail / then the');
    expect(app.frame()).toContain('today: 1 done, 0 skipped');
  });

  it('esc leaves /log without saving, and an empty log is not saved', async () => {
    const app = start(10, 48);
    await app.press('/log');
    await app.press(ENTER);
    await app.press('draft');
    await app.press(ESC);
    expect(app.frame()).not.toContain('10:48  Log');
    expect(app.frame()).toContain('next bell 11:00');

    await app.press('/log');
    await app.press(ENTER);
    await app.press(CTRL_S);
    expect(app.frame()).toContain('Nothing was written, so the log was not saved.');
    expect(readRecords(app.historyFile)).toEqual([]);
  });

  it('a bell that comes due while writing a log rings after the log is saved', async () => {
    const app = start(10, 59, 30);
    await app.press('/log');
    await app.press(ENTER);
    await app.press('focused');
    await app.setClock(11, 0, 1);
    expect(app.frame()).toContain('focused_');
    expect(app.rings).toHaveLength(0);

    await app.press(CTRL_S);
    await wait();
    expect(app.frame()).toContain('11:00  Bell');
    expect(app.rings).toHaveLength(1);
  });

  it('/log waits until the ringing bell is answered', async () => {
    const app = start(10, 59, 30);
    await app.setClock(11, 0);
    await app.press('/log');
    await app.press(ENTER);
    expect(app.frame()).toContain('Answer the bell first, then use /log.');
  });

  it('shows the bells of today again after a restart', async () => {
    const first = start(10, 59, 30);
    await first.setClock(11, 0);
    await first.press('x');

    let clock = new Date(2026, 11, 8, 11, 10);
    const second = render(
      <App
        config={config}
        configFile="config.yaml"
        historyFile={first.historyFile}
        now={() => clock}
        tickMs={10}
      />,
    );
    cleanups.push(() => second.unmount());
    await wait();
    expect(second.lastFrame()).toContain('11:00  » skipped');
    expect(second.lastFrame()).toContain('today: 0 done, 1 skipped');
    clock = new Date(2026, 11, 8, 11, 11);
  });
});
