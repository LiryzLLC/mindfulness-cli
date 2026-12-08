import os from 'node:os';
import path from 'node:path';

type Env = Record<string, string | undefined>;

/** The folder that holds the config and the history. */
export function appHome(env: Env = process.env): string {
  return env['MINDFULNESS_CLI_HOME'] || path.join(os.homedir(), '.mindfulness-cli');
}

export function configFile(env: Env = process.env): string {
  return path.join(appHome(env), 'config.yaml');
}

export function historyFile(env: Env = process.env): string {
  return path.join(appHome(env), 'history.jsonl');
}
