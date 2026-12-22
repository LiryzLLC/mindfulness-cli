import { spawn } from 'node:child_process';
import type { BellRecord, HookEvent } from './types.js';

/** What a hook command can read about the bell, as environment variables. */
export function hookEnv(
  event: HookEvent,
  details: Omit<BellRecord, 'response'>,
): Record<string, string> {
  const values = {
    MINDFUL_EVENT: event,
    MINDFUL_TIME: details.time,
    MINDFUL_ROUTINE: details.routine,
    MINDFUL_TASKS_DONE: details.tasksDone,
    MINDFUL_TASKS_TOTAL: details.tasksTotal,
    MINDFUL_LOG: details.log,
    MINDFUL_SNOOZE_MINUTES: details.snoozeMinutes,
  };
  const env: Record<string, string> = {};
  for (const [name, value] of Object.entries(values)) {
    if (value !== undefined) env[name] = String(value);
  }
  return env;
}

/**
 * Starts a hook command in the shell and does not wait for it. Never throws.
 * `onFail` gets a short reason when the command could not start or ended with an error.
 */
export function runHook(
  command: string,
  env: Record<string, string>,
  onFail: (reason: string) => void,
): void {
  try {
    // The output is dropped: it would be printed over the screen of the app.
    const child = spawn(command, {
      shell: true,
      stdio: 'ignore',
      windowsHide: true,
      env: { ...process.env, ...env },
    });
    child.on('error', (error) => onFail(error.message));
    child.on('exit', (code, signal) => {
      if (code !== 0) onFail(code === null ? `stopped by ${signal}` : `exit code ${code}`);
    });
    // A slow hook must not keep the app open after /quit.
    child.unref();
  } catch (error) {
    onFail((error as Error).message);
  }
}
