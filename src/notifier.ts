import { spawn } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import notifier from 'node-notifier';

export interface Bell {
  title: string;
  message: string;
  /** "default", "off", the name of a system sound, or the path of a sound file. */
  sound: string;
}

export interface SoundPlan {
  /** The value for the notification's own sound option. */
  notificationSound: boolean | string;
  /** A program that plays a sound file, when one is needed. */
  command: { file: string; args: string[] } | null;
  /** Ring the terminal bell as well. */
  terminalBell: boolean;
}

const AUDIO_FILE = /\.(aiff?|wav|mp3|m4a|ogg|oga|flac|caf)$/i;

export function looksLikeFile(sound: string): boolean {
  return AUDIO_FILE.test(sound) || sound.includes('/') || sound.includes('\\');
}

function expandHome(file: string): string {
  return file.startsWith('~') ? path.join(os.homedir(), file.slice(1)) : file;
}

/** Decides how the sound is played on each operating system. */
export function soundPlan(sound: string, platform: NodeJS.Platform): SoundPlan {
  if (sound === 'off') {
    return { notificationSound: false, command: null, terminalBell: false };
  }

  if (looksLikeFile(sound)) {
    const file = expandHome(sound);
    if (platform === 'darwin') {
      return { notificationSound: false, command: { file: 'afplay', args: [file] }, terminalBell: false };
    }
    if (platform === 'win32') {
      const script = `(New-Object Media.SoundPlayer '${file.replace(/'/g, "''")}').PlaySync()`;
      return {
        notificationSound: false,
        command: { file: 'powershell', args: ['-NoProfile', '-Command', script] },
        terminalBell: false,
      };
    }
    return { notificationSound: false, command: { file: 'paplay', args: [file] }, terminalBell: false };
  }

  if (platform === 'darwin') {
    // macOS accepts the name of a system sound, for example "Glass".
    return {
      notificationSound: sound === 'default' ? true : sound,
      command: null,
      terminalBell: false,
    };
  }
  if (platform === 'win32') {
    return { notificationSound: true, command: null, terminalBell: false };
  }
  // The Linux notification has no sound of its own.
  return { notificationSound: false, command: null, terminalBell: true };
}

export interface NotifierDeps {
  platform: NodeJS.Platform;
  notify: (options: { title: string; message: string; sound: boolean | string }) => void;
  run: (file: string, args: string[]) => void;
  writeBell: () => void;
}

const systemDeps: NotifierDeps = {
  platform: process.platform,
  notify: (options) => {
    // A failed notification must never stop the app: the bell is also on screen.
    notifier.notify({ ...options, wait: false }, () => {});
  },
  run: (file, args) => {
    const child = spawn(file, args, { stdio: 'ignore' });
    child.on('error', () => {});
    child.unref();
  },
  writeBell: () => {
    process.stderr.write('\u0007');
  },
};

/** The program that opens a file in the app the operating system uses for it. */
export function openCommand(file: string, platform: NodeJS.Platform): { file: string; args: string[] } {
  if (platform === 'darwin') return { file: 'open', args: [file] };
  // The empty argument is the window title that `start` expects before the file.
  if (platform === 'win32') return { file: 'cmd', args: ['/c', 'start', '', file] };
  return { file: 'xdg-open', args: [file] };
}

/** Opens a file, for example the config, in its default app. Never throws. */
export function openFile(file: string, deps: NotifierDeps = systemDeps): void {
  const command = openCommand(file, deps.platform);
  try {
    deps.run(command.file, command.args);
  } catch {
    // The path is also shown on screen, so the user can open it by hand.
  }
}

/** Sends the desktop notification and plays the sound. Never throws. */
export function ringBell(bell: Bell, deps: NotifierDeps = systemDeps): void {
  const plan = soundPlan(bell.sound, deps.platform);
  try {
    deps.notify({ title: bell.title, message: bell.message, sound: plan.notificationSound });
  } catch {
    // The bell card on screen is still shown.
  }
  if (plan.command) {
    try {
      deps.run(plan.command.file, plan.command.args);
    } catch {
      // No sound is better than a crash.
    }
  }
  if (plan.terminalBell) deps.writeBell();
}
