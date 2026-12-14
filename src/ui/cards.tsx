import { Box, Text } from 'ink';
import { hhmm } from '../format.js';
import type { Routine } from '../types.js';

/** Width of the cards and of the screen around them. */
export const WIDTH = 62;

interface BellCardProps {
  at: Date;
  routines: Routine[];
  selected: number;
  snoozeMinutes: number;
}

/** Shown when the bell rings: pick a routine, snooze or skip. */
export function BellCard({ at, routines, selected, snoozeMinutes }: BellCardProps) {
  const nameWidth = Math.max(...routines.map((routine) => routine.name.length)) + 2;
  return (
    <Box flexDirection="column" borderStyle="single" width={WIDTH} paddingX={1}>
      <Text bold>{hhmm(at)}  Bell</Text>
      <Text>Pick a routine</Text>
      {routines.map((routine, index) => (
        <Text key={routine.name} wrap="truncate-end">
          {index === selected ? '❯ ' : '  '}
          <Text bold={index === selected}>{routine.name.padEnd(nameWidth)}</Text>
          <Text dimColor>{routine.tasks.map((task) => task.text).join(' · ')}</Text>
        </Text>
      ))}
      <Text> </Text>
      <Text dimColor>
        enter pick    s snooze {snoozeMinutes} min    x skip
      </Text>
    </Box>
  );
}

interface RoutineCardProps {
  at: Date;
  routine: Routine;
  cursor: number;
  done: boolean[];
  log: string[];
}

/** The checklist of the routine that was picked. */
export function RoutineCard({ at, routine, cursor, done, log }: RoutineCardProps) {
  return (
    <Box flexDirection="column" borderStyle="single" width={WIDTH} paddingX={1}>
      <Text bold>
        {hhmm(at)}  {routine.name}
      </Text>
      {routine.tasks.map((task, index) => {
        const text = log[index] ?? '';
        const ticked = task.log ? text.trim() !== '' : done[index] === true;
        const current = index === cursor;
        return (
          <Box key={index} flexDirection="column">
            <Text wrap="truncate-end">
              {current ? '❯ ' : '  '}[{ticked ? 'x' : ' '}] {task.text}
            </Text>
            {task.log && (current || text !== '') && (
              <Text wrap="truncate-end">
                {'      > '}
                {text}
                {current ? '_' : ''}
              </Text>
            )}
          </Box>
        );
      })}
      <Text> </Text>
      <Text dimColor>space tick    ↑↓ move    enter done    esc back</Text>
    </Box>
  );
}
