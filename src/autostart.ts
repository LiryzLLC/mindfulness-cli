import fs from 'node:fs';
import path from 'node:path';

export interface AutostartContext {
  platform: NodeJS.Platform;
  /** The user's home folder. */
  home: string;
  /** The folder that holds the config and the history. */
  appHome: string;
  /** The Node.js program that runs the app. */
  nodePath: string;
  /** The app's entry script. */
  cliPath: string;
  env: Record<string, string | undefined>;
}

export interface AutostartFile {
  path: string;
  content: string;
  mode?: number;
}

const LABEL = 'mindfulness-cli.autostart';

function shellQuote(text: string): string {
  return `'${text.replace(/'/g, `'\\''`)}'`;
}

function xmlEscape(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function desktopQuote(text: string): string {
  return `"${text.replace(/(["`$\\])/g, '\\$1')}"`;
}

/**
 * The files that make the app start at login. On every system the app opens
 * in a terminal window; it does not run hidden.
 */
export function autostartFiles(context: AutostartContext): AutostartFile[] {
  const { platform, home, appHome, nodePath, cliPath, env } = context;

  if (platform === 'darwin') {
    const script = path.posix.join(appHome, 'start.command');
    const plist = path.posix.join(home, 'Library', 'LaunchAgents', `${LABEL}.plist`);
    return [
      {
        path: script,
        mode: 0o755,
        content: `#!/bin/sh\nexec ${shellQuote(nodePath)} ${shellQuote(cliPath)}\n`,
      },
      {
        path: plist,
        content: [
          '<?xml version="1.0" encoding="UTF-8"?>',
          '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">',
          '<plist version="1.0">',
          '<dict>',
          '  <key>Label</key>',
          `  <string>${LABEL}</string>`,
          '  <key>ProgramArguments</key>',
          '  <array>',
          '    <string>/usr/bin/open</string>',
          '    <string>-a</string>',
          '    <string>Terminal</string>',
          `    <string>${xmlEscape(script)}</string>`,
          '  </array>',
          '  <key>RunAtLoad</key>',
          '  <true/>',
          '</dict>',
          '</plist>',
          '',
        ].join('\n'),
      },
    ];
  }

  if (platform === 'win32') {
    const appData = env['APPDATA'] || path.win32.join(home, 'AppData', 'Roaming');
    const file = path.win32.join(
      appData,
      'Microsoft',
      'Windows',
      'Start Menu',
      'Programs',
      'Startup',
      'mindfulness-cli.cmd',
    );
    return [
      {
        path: file,
        content: `@echo off\r\nstart "mindfulness-cli" "${nodePath}" "${cliPath}"\r\n`,
      },
    ];
  }

  const configHome = env['XDG_CONFIG_HOME'] || path.posix.join(home, '.config');
  return [
    {
      path: path.posix.join(configHome, 'autostart', 'mindfulness-cli.desktop'),
      content: [
        '[Desktop Entry]',
        'Type=Application',
        'Name=mindfulness-cli',
        'Comment=A mindfulness bell for your terminal',
        `Exec=${desktopQuote(nodePath)} ${desktopQuote(cliPath)}`,
        'Terminal=true',
        'X-GNOME-Autostart-enabled=true',
        '',
      ].join('\n'),
    },
  ];
}

export function enableAutostart(context: AutostartContext): string[] {
  const files = autostartFiles(context);
  for (const file of files) {
    fs.mkdirSync(path.dirname(file.path), { recursive: true });
    fs.writeFileSync(file.path, file.content, { encoding: 'utf8', mode: file.mode });
    if (file.mode !== undefined) fs.chmodSync(file.path, file.mode);
  }
  return files.map((file) => file.path);
}

export function disableAutostart(context: AutostartContext): string[] {
  const removed: string[] = [];
  for (const file of autostartFiles(context)) {
    if (fs.existsSync(file.path)) {
      fs.rmSync(file.path);
      removed.push(file.path);
    }
  }
  return removed;
}

export function autostartEnabled(context: AutostartContext): boolean {
  return autostartFiles(context).every((file) => fs.existsSync(file.path));
}
