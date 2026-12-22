import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { hookEnv, runHook } from '../src/hooks.js';

const TIME = '2026-12-08T11:00:00+09:00';

/** A command that runs a line of JavaScript, so that it works in every shell. */
function node(script: string): string {
  return `"${process.execPath}" -e "${script}"`;
}

/** Waits until the file has text, because a hook runs on its own. */
async function textOf(file: string): Promise<string> {
  for (let i = 0; i < 250; i++) {
    const text = fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '';
    if (text !== '') return text;
    await new Promise((done) => setTimeout(done, 20));
  }
  throw new Error(`${file} was not written.`);
}

describe('hookEnv', () => {
  it('gives a bell its event and time only', () => {
    expect(hookEnv('bell', { time: TIME })).toEqual({
      MINDFUL_EVENT: 'bell',
      MINDFUL_TIME: TIME,
    });
  });

  it('gives a finished routine its name, counts and log', () => {
    const details = { time: TIME, routine: 'Reset', tasksDone: 0, tasksTotal: 3, log: 'reading "mail"' };
    expect(hookEnv('done', details)).toEqual({
      MINDFUL_EVENT: 'done',
      MINDFUL_TIME: TIME,
      MINDFUL_ROUTINE: 'Reset',
      MINDFUL_TASKS_DONE: '0',
      MINDFUL_TASKS_TOTAL: '3',
      MINDFUL_LOG: 'reading "mail"',
    });
  });

  it('gives a snoozed bell its minutes', () => {
    expect(hookEnv('snoozed', { time: TIME, snoozeMinutes: 10 })).toMatchObject({
      MINDFUL_SNOOZE_MINUTES: '10',
    });
  });
});

describe('runHook', () => {
  it('runs the command with the details of the bell', async () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'mindfulness-hook-')), 'out.txt');
    const script = "require('fs').writeFileSync(process.env.OUT, process.env.MINDFUL_LOG)";
    const log = 'a "quoted" log; $(not a command)';
    runHook(node(script), { OUT: file, MINDFUL_LOG: log }, () => {});
    expect(await textOf(file)).toBe(log);
  });

  it('does not wait for a slow command', () => {
    const before = Date.now();
    runHook(node('setTimeout(() => {}, 3000)'), {}, () => {});
    expect(Date.now() - before).toBeLessThan(1500);
  });

  it('reports a command that fails, and does not throw', async () => {
    const reason = await new Promise<string>((done) => {
      runHook(node('process.exit(3)'), {}, done);
    });
    expect(reason).toBe('exit code 3');
  });

  it('reports a command that does not exist', async () => {
    const reason = await new Promise<string>((done) => {
      runHook('mindfulness-no-such-command', {}, done);
    });
    expect(reason).toContain('exit code');
  });
});
