#!/usr/bin/env node
import { createRequire } from 'node:module';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { render } from 'ink';
import { HELP, autostartCommand, initCommand, summarizeCommand, type Result } from './commands.js';
import { runHook } from './hooks.js';
import { openFile, ringBell } from './notifier.js';
import { appHome, configFile, historyFile } from './paths.js';
import { ConfigError, loadConfig } from './store/config.js';
import { App } from './ui/App.js';

function version(): string {
  const require = createRequire(import.meta.url);
  return (require('../package.json') as { version: string }).version;
}

function finish(result: Result): never {
  (result.code === 0 ? process.stdout : process.stderr).write(result.out + '\n');
  process.exit(result.code);
}

async function runApp(): Promise<void> {
  let config;
  try {
    config = loadConfig(configFile());
  } catch (error) {
    if (error instanceof ConfigError) finish({ code: 1, out: error.message });
    throw error;
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    finish({ code: 1, out: 'mindfulness-cli needs an interactive terminal.' });
  }
  const app = render(
    <App
      config={config}
      configFile={configFile()}
      historyFile={historyFile()}
      ring={ringBell}
      openFile={openFile}
      runHook={runHook}
    />,
  );
  await app.waitUntilExit();
}

async function main(args: string[]): Promise<void> {
  const [first, second] = args;

  if (first === undefined) return runApp();
  if (first === '--help' || first === '-h' || first === 'help') finish({ code: 0, out: HELP });
  if (first === '--version' || first === '-v') finish({ code: 0, out: version() });
  if (first === 'init') finish(initCommand(configFile()));
  if (first === '--summarize' || first.startsWith('--summarize=')) {
    const day = first.includes('=') ? first.slice(first.indexOf('=') + 1) : args.slice(1).join(' ');
    finish(summarizeCommand(historyFile(), day === '' ? undefined : day, new Date()));
  }
  if (first === 'autostart') {
    finish(
      autostartCommand(second, {
        platform: process.platform,
        home: os.homedir(),
        appHome: appHome(),
        nodePath: process.execPath,
        cliPath: fileURLToPath(import.meta.url),
        env: process.env,
      }),
    );
  }
  finish({ code: 2, out: `Unknown command "${first}".\n\n${HELP}` });
}

await main(process.argv.slice(2));
