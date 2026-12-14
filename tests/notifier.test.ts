import { describe, expect, it } from 'vitest';
import { openCommand, openFile, ringBell, soundPlan, type NotifierDeps } from '../src/notifier.js';

function fakeDeps(platform: NodeJS.Platform) {
  const calls: string[] = [];
  const deps: NotifierDeps = {
    platform,
    notify: (options) => calls.push(`notify sound=${String(options.sound)}`),
    run: (file, args) => calls.push(`run ${file} ${args.join(' ')}`),
    writeBell: () => calls.push('terminal bell'),
  };
  return { calls, deps };
}

const bell = { title: 'mindfulness-cli', message: 'Time to check in.' };

describe('soundPlan', () => {
  it('plays nothing when the sound is off', () => {
    for (const platform of ['darwin', 'win32', 'linux'] as const) {
      expect(soundPlan('off', platform)).toEqual({
        notificationSound: false,
        command: null,
        terminalBell: false,
      });
    }
  });

  it('uses the notification sound on macOS and Windows', () => {
    expect(soundPlan('default', 'darwin').notificationSound).toBe(true);
    expect(soundPlan('Glass', 'darwin').notificationSound).toBe('Glass');
    expect(soundPlan('default', 'win32').notificationSound).toBe(true);
  });

  it('rings the terminal bell on Linux, where the notification is silent', () => {
    expect(soundPlan('default', 'linux')).toEqual({
      notificationSound: false,
      command: null,
      terminalBell: true,
    });
  });

  it('plays a sound file with a program of the operating system', () => {
    expect(soundPlan('/tmp/bell.wav', 'darwin').command).toEqual({
      file: 'afplay',
      args: ['/tmp/bell.wav'],
    });
    expect(soundPlan('/tmp/bell.wav', 'linux').command).toEqual({
      file: 'paplay',
      args: ['/tmp/bell.wav'],
    });
    const windows = soundPlan("C:\\sounds\\it's.wav", 'win32').command;
    expect(windows?.file).toBe('powershell');
    expect(windows?.args.at(-1)).toContain("'C:\\sounds\\it''s.wav'");
  });
});

describe('ringBell', () => {
  it('sends a silent notification when the sound is off', () => {
    const { calls, deps } = fakeDeps('darwin');
    ringBell({ ...bell, sound: 'off' }, deps);
    expect(calls).toEqual(['notify sound=false']);
  });

  it('notifies and plays the file', () => {
    const { calls, deps } = fakeDeps('darwin');
    ringBell({ ...bell, sound: '/tmp/bell.wav' }, deps);
    expect(calls).toEqual(['notify sound=false', 'run afplay /tmp/bell.wav']);
  });

  it('keeps going when the notification fails', () => {
    const { calls, deps } = fakeDeps('linux');
    deps.notify = () => {
      throw new Error('no notification service');
    };
    expect(() => ringBell({ ...bell, sound: 'default' }, deps)).not.toThrow();
    expect(calls).toEqual(['terminal bell']);
  });
});

describe('openFile', () => {
  it('opens the file with the program of each operating system', () => {
    expect(openCommand('/home/sam/config.yaml', 'darwin')).toEqual({ file: 'open', args: ['/home/sam/config.yaml'] });
    expect(openCommand('C:\\config.yaml', 'win32')).toEqual({ file: 'cmd', args: ['/c', 'start', '', 'C:\\config.yaml'] });
    expect(openCommand('/home/sam/config.yaml', 'linux')).toEqual({ file: 'xdg-open', args: ['/home/sam/config.yaml'] });
  });

  it('runs the opener, and keeps going when it fails', () => {
    const { calls, deps } = fakeDeps('linux');
    openFile('/home/sam/config.yaml', deps);
    expect(calls).toEqual(['run xdg-open /home/sam/config.yaml']);

    deps.run = () => {
      throw new Error('no xdg-open');
    };
    expect(() => openFile('/home/sam/config.yaml', deps)).not.toThrow();
  });
});
