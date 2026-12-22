import { useEffect, useRef, useState } from 'react';
import { Box, Text, useApp, useInput } from 'ink';
import { countdown, countsLine, describeSchedule, hhmm, recordLine } from '../format.js';
import { hookEnv } from '../hooks.js';
import type { Bell } from '../notifier.js';
import {
  pause,
  resolve,
  snooze,
  startEngine,
  tick,
  upcoming,
  type EngineState,
} from '../scheduler.js';
import {
  appendRecord,
  ensureHistoryFile,
  readRecords,
  recordsOn,
  toLocalIso,
} from '../store/history.js';
import type { BellRecord, Config, HookEvent, Routine } from '../types.js';
import { BellCard, RoutineCard, WIDTH } from './cards.js';
import { LogEditor } from './LogEditor.js';

export interface AppProps {
  config: Config;
  configFile: string;
  historyFile: string;
  /** Sends the desktop notification and plays the sound. */
  ring?: (bell: Bell) => void;
  /** Opens a file in its default app. */
  openFile?: (file: string) => void;
  /** Runs a hook command. It must not wait for the command or throw. */
  runHook?: (command: string, env: Record<string, string>, onFail: (reason: string) => void) => void;
  /** The clock. Tests replace it. */
  now?: () => Date;
  /** How often the clock is checked, in milliseconds. */
  tickMs?: number;
}

type FeedItem = { kind: 'record'; record: BellRecord } | { kind: 'note'; text: string };

interface RoutineMode {
  name: 'routine';
  at: Date;
  routine: Routine;
  cursor: number;
  done: boolean[];
  log: string[];
}

type Mode =
  | { name: 'waiting' }
  | { name: 'bell'; at: Date; selected: number }
  | RoutineMode
  | { name: 'log'; at: Date };

/** How many history lines stay on screen. */
const FEED_LINES = 12;

const COMMANDS = [
  '/snooze 10   ring again in 10 minutes (while a bell is ringing)',
  '/skip        skip the bell that is ringing',
  '/log         write down what you are doing',
  '/pause 60    no bells for 60 minutes',
  '/routines    list your routines',
  '/config      open the config file',
  '/today       show today\'s counts',
  '/quit        leave the app',
].join('\n');

function minutesArg(text: string | undefined, fallback: number): number | null {
  if (text === undefined) return fallback;
  const value = Number(text);
  return Number.isInteger(value) && value >= 1 && value <= 1440 ? value : null;
}

export function App({
  config,
  configFile,
  historyFile,
  ring = () => {},
  openFile = () => {},
  runHook = () => {},
  now = () => new Date(),
  tickMs = 5000,
}: AppProps) {
  const { exit } = useApp();
  const [engine, setEngine] = useState<EngineState>(() => startEngine(now(), config));
  const [mode, setMode] = useState<Mode>({ name: 'waiting' });
  const [feed, setFeed] = useState<FeedItem[]>(() => {
    try {
      ensureHistoryFile(historyFile);
      return recordsOn(readRecords(historyFile), now()).map(
        (record): FeedItem => ({ kind: 'record', record }),
      );
    } catch {
      return [{ kind: 'note', text: `Could not read the history file ${historyFile}.` }];
    }
  });
  const [input, setInput] = useState('');
  const [time, setTime] = useState(() => now().getTime());

  // The timer and the key handler must always see the newest engine state.
  const engineRef = useRef(engine);
  // The timer must see the newest mode too: a bell waits while a log is being written.
  const modeRef = useRef(mode);
  useEffect(() => {
    modeRef.current = mode;
  }, [mode]);
  const updateEngine = (next: EngineState) => {
    engineRef.current = next;
    setEngine(next);
  };

  const say = (text: string) => setFeed((items) => [...items, { kind: 'note', text }]);

  // A hook that keeps failing is reported once, so that it does not fill the screen.
  const failedHooks = useRef(new Set<HookEvent>());
  const fireHook = (event: HookEvent, details: Omit<BellRecord, 'response'>) => {
    const command = config.hooks[event];
    if (command === undefined) return;
    runHook(command, hookEnv(event, details), (reason) => {
      if (failedHooks.current.has(event)) return;
      failedHooks.current.add(event);
      say(`The "${event}" hook failed (${reason}). Try its command in a terminal.`);
    });
  };

  useEffect(() => {
    const timer = setInterval(() => {
      const current = now();
      setTime(current.getTime());
      if (modeRef.current.name === 'log') return;
      const result = tick(engineRef.current, current, config);
      if (result.state !== engineRef.current) updateEngine(result.state);
      if (result.ring) {
        setMode({ name: 'bell', at: current, selected: 0 });
        setInput('');
        ring({
          title: 'mindfulness-cli',
          message: 'Time to check in. Pick a routine.',
          sound: config.sound,
        });
        fireHook('bell', { time: toLocalIso(current) });
      }
    }, tickMs);
    return () => clearInterval(timer);
    // The props do not change while the app runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const todayRecords = feed.flatMap((item) => (item.kind === 'record' ? [item.record] : []));

  const save = (record: BellRecord) => {
    try {
      appendRecord(historyFile, record);
    } catch (error) {
      say(`Could not write the history file: ${(error as Error).message}`);
    }
    setFeed((items) => [...items, { kind: 'record', record }]);
  };

  /** Saves the answer to a bell and runs its hook. */
  const answer = (record: BellRecord) => {
    save(record);
    fireHook(record.response, record);
  };

  const skipBell = (at: Date) => {
    answer({ time: toLocalIso(at), response: 'skipped' });
    updateEngine(resolve(engineRef.current, now(), config));
    setMode({ name: 'waiting' });
  };

  const snoozeBell = (at: Date, minutes: number) => {
    answer({ time: toLocalIso(at), response: 'snoozed', snoozeMinutes: minutes });
    updateEngine(snooze(engineRef.current, now(), minutes, config));
    setMode({ name: 'waiting' });
  };

  const finishRoutine = (current: RoutineMode) => {
    const { routine } = current;
    const answers = routine.tasks.map((task, index) =>
      task.log ? (current.log[index] ?? '').trim() : '',
    );
    const tasksDone = routine.tasks.filter((task, index) =>
      task.log ? answers[index] !== '' : current.done[index] === true,
    ).length;
    const log = answers.filter((answer) => answer !== '').join(' / ');
    answer({
      time: toLocalIso(current.at),
      response: 'done',
      routine: routine.name,
      tasksDone,
      tasksTotal: routine.tasks.length,
      ...(log === '' ? {} : { log }),
    });
    updateEngine(resolve(engineRef.current, now(), config));
    setMode({ name: 'waiting' });
  };

  const saveLog = (at: Date, text: string) => {
    setMode({ name: 'waiting' });
    if (text === '') return say('Nothing was written, so the log was not saved.');
    save({ time: toLocalIso(at), response: 'done', routine: 'Log', tasksDone: 1, tasksTotal: 1, log: text });
  };

  const pickRoutine = (at: Date, index: number) => {
    const routine = config.routines[index];
    if (!routine) return;
    setMode({
      name: 'routine',
      at,
      routine,
      cursor: 0,
      done: routine.tasks.map(() => false),
      log: routine.tasks.map(() => ''),
    });
  };

  const runCommand = (line: string) => {
    const text = line.trim();
    if (text === '') return;
    // Text without a slash is a log, like /log.
    if (!text.startsWith('/')) return saveLog(now(), text);
    const [name = '', arg] = text.slice(1).split(/\s+/);
    switch (name.toLowerCase()) {
      case 'snooze': {
        if (mode.name !== 'bell') return say('/snooze works while a bell is ringing.');
        const minutes = minutesArg(arg, config.snoozeMinutes);
        if (minutes === null) return say('Use /snooze with minutes, for example /snooze 10.');
        return snoozeBell(mode.at, minutes);
      }
      case 'skip':
        if (mode.name !== 'bell') return say('/skip works while a bell is ringing.');
        return skipBell(mode.at);
      case 'pause': {
        if (mode.name === 'bell') return say('Answer the bell first, then use /pause.');
        const minutes = minutesArg(arg, 60);
        if (minutes === null) return say('Use /pause with minutes, for example /pause 60.');
        const current = now();
        const next = pause(engineRef.current, current, minutes, config);
        updateEngine(next);
        return say(`Paused for ${minutes} min. Next bell ${hhmm(new Date(upcoming(next)))}.`);
      }
      case 'log':
        if (mode.name === 'bell') return say('Answer the bell first, then use /log.');
        return setMode({ name: 'log', at: now() });
      case 'routines':
        return say(
          config.routines
            .map((routine) => `${routine.name}: ${routine.tasks.map((task) => task.text).join(' · ')}`)
            .join('\n'),
        );
      case 'config':
        openFile(configFile);
        return say(`Opened ${configFile}\nChanges take effect after a restart.`);
      case 'today':
        return say(`today: ${countsLine(todayRecords)}`);
      case 'help':
        return say(COMMANDS);
      case 'quit':
      case 'exit':
        return exit();
      default:
        return say(`Unknown command /${name}. Type /help for the list.`);
    }
  };

  useInput((char, key) => {
    if (mode.name === 'routine') {
      const { routine, cursor } = mode;
      const task = routine.tasks[cursor];
      const last = cursor === routine.tasks.length - 1;
      if (key.escape) return setMode({ name: 'bell', at: mode.at, selected: 0 });
      if (key.upArrow) return setMode({ ...mode, cursor: Math.max(0, cursor - 1) });
      if (key.downArrow || key.tab) {
        return setMode({ ...mode, cursor: Math.min(routine.tasks.length - 1, cursor + 1) });
      }
      if (key.return) {
        // Enter on a log task in the middle moves on; anywhere else it finishes.
        if (task?.log && !last) return setMode({ ...mode, cursor: cursor + 1 });
        return finishRoutine(mode);
      }
      if (task?.log) {
        const text = mode.log[cursor] ?? '';
        if (key.backspace || key.delete) {
          return setMode({ ...mode, log: mode.log.map((v, i) => (i === cursor ? text.slice(0, -1) : v)) });
        }
        if (char && !key.ctrl && !key.meta) {
          return setMode({ ...mode, log: mode.log.map((v, i) => (i === cursor ? text + char : v)) });
        }
        return;
      }
      if (char === ' ') {
        const ticked = !mode.done[cursor];
        return setMode({
          ...mode,
          done: mode.done.map((v, i) => (i === cursor ? ticked : v)),
          cursor: ticked && !last ? cursor + 1 : cursor,
        });
      }
      return;
    }

    // While a bell is ringing, single keys answer it until a command is typed.
    if (mode.name === 'bell' && input === '') {
      const count = config.routines.length;
      if (key.upArrow || char === 'k') {
        return setMode({ ...mode, selected: (mode.selected + count - 1) % count });
      }
      if (key.downArrow || char === 'j') {
        return setMode({ ...mode, selected: (mode.selected + 1) % count });
      }
      if (key.return) return pickRoutine(mode.at, mode.selected);
      if (char === 's') return snoozeBell(mode.at, config.snoozeMinutes);
      if (char === 'x') return skipBell(mode.at);
      if (/^[1-9]$/.test(char) && Number(char) <= count) {
        return pickRoutine(mode.at, Number(char) - 1);
      }
      // A pasted command arrives as one piece, so keep all of it.
      if (char.startsWith('/')) return setInput(char);
      return;
    }

    if (key.return) {
      const line = input;
      setInput('');
      return runCommand(line);
    }
    if (key.escape) return setInput('');
    if (key.backspace || key.delete) return setInput((text) => text.slice(0, -1));
    if (char && !key.ctrl && !key.meta) return setInput((text) => text + char);
    // The log screen reads the keys itself.
  }, { isActive: mode.name !== 'log' });

  const visible = feed.slice(-FEED_LINES);
  const next = upcoming(engine);
  const status =
    mode.name === 'bell'
      ? `bell ringing since ${hhmm(mode.at)} · today: ${countsLine(todayRecords)}`
      : `next bell ${hhmm(new Date(next))} (${countdown(time, next)}) · today: ${countsLine(todayRecords)}`;

  return (
    <Box flexDirection="column" width={WIDTH}>
      <Box justifyContent="space-between">
        <Text bold> mindfulness-cli</Text>
        <Text dimColor>{describeSchedule(config)}</Text>
      </Box>
      <Text> </Text>
      {visible.map((item, index) =>
        item.kind === 'record' ? (
          <Text key={index} wrap="truncate-end">
            {' '}
            {recordLine(item.record)}
          </Text>
        ) : (
          <Text key={index} dimColor>
            {item.text
              .split('\n')
              .map((line) => ` ${line}`)
              .join('\n')}
          </Text>
        ),
      )}
      {visible.length > 0 && <Text> </Text>}
      {mode.name === 'bell' && (
        <BellCard
          at={mode.at}
          routines={config.routines}
          selected={mode.selected}
          snoozeMinutes={config.snoozeMinutes}
        />
      )}
      {mode.name === 'routine' && (
        <RoutineCard
          at={mode.at}
          routine={mode.routine}
          cursor={mode.cursor}
          done={mode.done}
          log={mode.log}
        />
      )}
      {mode.name === 'log' && (
        <LogEditor
          at={mode.at}
          onSave={(text) => saveLog(mode.at, text)}
          onCancel={() => setMode({ name: 'waiting' })}
        />
      )}
      {mode.name !== 'routine' && mode.name !== 'log' && (
        <>
          <Text> {status}</Text>
          <Box justifyContent="space-between">
            <Text>
              {' > '}
              {input}_
            </Text>
            <Text dimColor>type / for commands</Text>
          </Box>
        </>
      )}
    </Box>
  );
}
