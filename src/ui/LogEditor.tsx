import { useState } from 'react';
import { Box, Text, useInput } from 'ink';
import { hhmm } from '../format.js';
import { WIDTH } from './cards.js';

/** The question at the top of the log screen. */
export const LOG_PROMPT = 'What am I doing right now?';

interface LogEditorProps {
  at: Date;
  /** Gets the text with its lines joined by "\n", trimmed. */
  onSave: (text: string) => void;
  onCancel: () => void;
}

/** The /log screen: a small editor in the style of nano, with its keys listed at the bottom. */
export function LogEditor({ at, onSave, onCancel }: LogEditorProps) {
  const [lines, setLines] = useState<string[]>(['']);

  useInput((char, key) => {
    if (key.ctrl && char === 's') return onSave(lines.join('\n').trim());
    if (key.escape || (key.ctrl && char === 'x')) return onCancel();
    if (key.return) return setLines((current) => [...current, '']);
    if (key.backspace || key.delete) {
      return setLines((current) => {
        const last = current[current.length - 1] ?? '';
        if (last === '' && current.length > 1) return current.slice(0, -1);
        return [...current.slice(0, -1), last.slice(0, -1)];
      });
    }
    if (char && !key.ctrl && !key.meta) {
      // Pasted text may hold several lines.
      const pieces = char.split(/\r\n|\r|\n/);
      setLines((current) => [
        ...current.slice(0, -1),
        (current[current.length - 1] ?? '') + pieces[0],
        ...pieces.slice(1),
      ]);
    }
  });

  return (
    <Box flexDirection="column" borderStyle="single" width={WIDTH} paddingX={1}>
      <Text bold>{hhmm(at)}  Log</Text>
      <Text dimColor>{LOG_PROMPT}</Text>
      <Text> </Text>
      {lines.map((line, index) => (
        <Text key={index} wrap="wrap">
          {line}
          {index === lines.length - 1 ? '_' : ''}
        </Text>
      ))}
      <Text> </Text>
      <Text dimColor>^S save    enter new line    ^X/esc cancel</Text>
    </Box>
  );
}
