import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  autostartEnabled,
  autostartFiles,
  type AutostartContext,
} from '../src/autostart.js';
import { autostartCommand, initCommand, summarizeCommand } from '../src/commands.js';
import { loadConfig } from '../src/store/config.js';
import { appendRecord, toLocalIso } from '../src/store/history.js';

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'mindfulness-commands-'));
}

describe('init', () => {
  it('creates a config that the app can read, and never overwrites one', () => {
    const file = path.join(tempDir(), 'home', 'config.yaml');
    const first = initCommand(file);
    expect(first.code).toBe(0);
    expect(loadConfig(file).routines).toHaveLength(2);

    fs.writeFileSync(file, 'routines:\n  - name: Mine\n    tasks: [one]\n');
    const second = initCommand(file);
    expect(second.code).toBe(1);
    expect(second.out).toContain('already exists');
    expect(loadConfig(file).routines[0]?.name).toBe('Mine');
  });

  it('says why the config could not be created, with exit code 1', () => {
    const blocker = path.join(tempDir(), 'not-a-folder');
    fs.writeFileSync(blocker, '');
    const result = initCommand(path.join(blocker, 'config.yaml'));
    expect(result.code).toBe(1);
    expect(result.out).toContain(`Could not create the config at ${path.join(blocker, 'config.yaml')}: `);
  });
});

describe('--summarize', () => {
  it('prints the summary of the chosen day', () => {
    const file = path.join(tempDir(), 'history.jsonl');
    const now = new Date(2026, 11, 8, 12, 0);
    appendRecord(file, { time: toLocalIso(new Date(2026, 11, 7, 15, 0)), response: 'skipped' });
    appendRecord(file, {
      time: toLocalIso(new Date(2026, 11, 8, 10, 0)),
      response: 'done',
      routine: 'Reset',
      tasksDone: 3,
      tasksTotal: 3,
    });

    expect(summarizeCommand(file, undefined, now).out).toContain('bells: 1 · done 1');
    expect(summarizeCommand(file, 'yesterday', now).out).toContain('bells: 1 · done 0 · skipped 1');
    expect(summarizeCommand(file, '261206', now).out).toBe('No bells recorded on 2026-12-06.');

    const bad = summarizeCommand(file, 'someday', now);
    expect(bad.code).toBe(2);
    expect(bad.out).toContain('Cannot read the date');
  });

  it('says why the history could not be read, with exit code 1', () => {
    const folder = tempDir();
    const result = summarizeCommand(folder, undefined, new Date(2026, 11, 8, 12, 0));
    expect(result.code).toBe(1);
    expect(result.out).toContain(`Could not read the history file ${folder}: `);
  });
});

describe('autostart', () => {
  const base = {
    home: '/home/sam',
    appHome: '/home/sam/.mindfulness-cli',
    nodePath: '/usr/bin/node',
    cliPath: '/opt/mindfulness-cli/dist/cli.js',
    env: {},
  };

  it('macOS opens a terminal window at login', () => {
    const files = autostartFiles({ ...base, platform: 'darwin' });
    expect(files.map((file) => file.path)).toEqual([
      '/home/sam/.mindfulness-cli/start.command',
      '/home/sam/Library/LaunchAgents/mindfulness-cli.autostart.plist',
    ]);
    expect(files[0]?.content).toBe(
      "#!/bin/sh\nexec '/usr/bin/node' '/opt/mindfulness-cli/dist/cli.js'\n",
    );
    expect(files[0]?.mode).toBe(0o755);
    expect(files[1]?.content).toContain('<key>RunAtLoad</key>');
    expect(files[1]?.content).toContain('<string>/home/sam/.mindfulness-cli/start.command</string>');
  });

  it('Windows uses the Startup folder', () => {
    const files = autostartFiles({
      platform: 'win32',
      home: 'C:\\Users\\sam',
      appHome: 'C:\\Users\\sam\\.mindfulness-cli',
      nodePath: 'C:\\Program Files\\nodejs\\node.exe',
      cliPath: 'C:\\apps\\mindfulness-cli\\dist\\cli.js',
      env: { APPDATA: 'C:\\Users\\sam\\AppData\\Roaming' },
    });
    expect(files).toHaveLength(1);
    expect(files[0]?.path).toBe(
      'C:\\Users\\sam\\AppData\\Roaming\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\mindfulness-cli.cmd',
    );
    expect(files[0]?.content).toContain(
      'start "mindfulness-cli" "C:\\Program Files\\nodejs\\node.exe" "C:\\apps\\mindfulness-cli\\dist\\cli.js"',
    );
  });

  it('Linux uses an autostart entry that opens a terminal', () => {
    const files = autostartFiles({ ...base, platform: 'linux' });
    expect(files[0]?.path).toBe('/home/sam/.config/autostart/mindfulness-cli.desktop');
    expect(files[0]?.content).toContain('Terminal=true');
    expect(files[0]?.content).toContain(
      'Exec="/usr/bin/node" "/opt/mindfulness-cli/dist/cli.js"',
    );
  });

  // Use this computer's own path style, so that the files can really be written.
  function localContext(home: string): AutostartContext {
    return {
      platform: process.platform === 'win32' ? 'win32' : 'linux',
      home,
      appHome: path.join(home, '.mindfulness-cli'),
      nodePath: process.execPath,
      cliPath: path.join(home, 'cli.js'),
      env: {},
    };
  }

  it('turns start on login on and off', () => {
    const context = localContext(tempDir());

    expect(autostartCommand('status', context).out).toBe('Start on login is off.');
    expect(autostartCommand('on', context).code).toBe(0);
    expect(autostartEnabled(context)).toBe(true);
    expect(autostartCommand('status', context).out).toBe('Start on login is on.');

    expect(autostartCommand('off', context).out).toContain('Start on login is off.');
    expect(autostartEnabled(context)).toBe(false);
    expect(autostartCommand('off', context).out).toBe('Start on login was already off.');
    expect(autostartCommand('sometimes', context).code).toBe(2);
  });

  it('says why start on login could not be turned on or off, with exit code 1', () => {
    const blocker = path.join(tempDir(), 'not-a-folder');
    fs.writeFileSync(blocker, '');
    const on = autostartCommand('on', localContext(blocker));
    expect(on.code).toBe(1);
    expect(on.out).toContain('Could not turn start on login on: ');

    const context = localContext(tempDir());
    for (const file of autostartFiles(context)) fs.mkdirSync(file.path, { recursive: true });
    const off = autostartCommand('off', context);
    expect(off.code).toBe(1);
    expect(off.out).toContain('Could not turn start on login off: ');
  });
});
