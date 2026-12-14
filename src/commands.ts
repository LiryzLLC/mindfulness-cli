import fs from 'node:fs';
import path from 'node:path';
import {
  autostartEnabled,
  disableAutostart,
  enableAutostart,
  type AutostartContext,
} from './autostart.js';
import { summaryText } from './format.js';
import { SAMPLE_CONFIG } from './store/config.js';
import { parseDay, readRecords, recordsOn } from './store/history.js';

/** What a command prints and the exit code it ends with. */
export interface Result {
  code: number;
  out: string;
}

export const HELP = `mindfulness-cli: a mindfulness bell for your terminal

Usage
  mindfulness-cli                     Start the app
  mindfulness-cli init                Create a sample config with two example routines
  mindfulness-cli --summarize [DATE]  Print the history summary for one day
                                      DATE: today (default), yesterday, YYMMDD, YYYY-MM-DD
  mindfulness-cli autostart on        Start the app in a terminal window at login
  mindfulness-cli autostart off       Stop starting the app at login
  mindfulness-cli autostart status    Show whether start on login is on
  mindfulness-cli --help              Show this help
  mindfulness-cli --version           Show the version

"mindful" is a shorter name for the same command.`;

/**
 * A file-system error (one with a code such as EACCES) becomes a message and exit code 1.
 * Any other error is a bug, so it is thrown on.
 */
function fileProblem(what: string, error: unknown): Result {
  if (error instanceof Error && typeof (error as NodeJS.ErrnoException).code === 'string') {
    return { code: 1, out: `${what}: ${error.message}` };
  }
  throw error;
}

export function initCommand(configFile: string): Result {
  if (fs.existsSync(configFile)) {
    return { code: 1, out: `A config already exists at ${configFile}. It was not changed.` };
  }
  try {
    fs.mkdirSync(path.dirname(configFile), { recursive: true });
    fs.writeFileSync(configFile, SAMPLE_CONFIG, 'utf8');
  } catch (error) {
    return fileProblem(`Could not create the config at ${configFile}`, error);
  }
  return {
    code: 0,
    out: `Created ${configFile} with two example routines.\nEdit it, then run "mindfulness-cli".`,
  };
}

export function summarizeCommand(
  historyFile: string,
  dayText: string | undefined,
  now: Date,
): Result {
  const day = parseDay(dayText, now);
  if (!day) {
    return {
      code: 2,
      out: `Cannot read the date "${dayText}". Use today, yesterday, YYMMDD or YYYY-MM-DD.`,
    };
  }
  try {
    return { code: 0, out: summaryText(day, recordsOn(readRecords(historyFile), day)) };
  } catch (error) {
    return fileProblem(`Could not read the history file ${historyFile}`, error);
  }
}

export function autostartCommand(action: string | undefined, context: AutostartContext): Result {
  if (action === 'on') {
    let files: string[];
    try {
      files = enableAutostart(context);
    } catch (error) {
      return fileProblem('Could not turn start on login on', error);
    }
    return {
      code: 0,
      out: `Start on login is on. The app opens in a terminal window when you log in.\n${files
        .map((file) => `  wrote ${file}`)
        .join('\n')}`,
    };
  }
  if (action === 'off') {
    let removed: string[];
    try {
      removed = disableAutostart(context);
    } catch (error) {
      return fileProblem('Could not turn start on login off', error);
    }
    return {
      code: 0,
      out:
        removed.length === 0
          ? 'Start on login was already off.'
          : `Start on login is off.\n${removed.map((file) => `  removed ${file}`).join('\n')}`,
    };
  }
  if (action === 'status' || action === undefined) {
    return { code: 0, out: `Start on login is ${autostartEnabled(context) ? 'on' : 'off'}.` };
  }
  return { code: 2, out: 'Use "autostart on", "autostart off" or "autostart status".' };
}
