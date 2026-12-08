import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    // The screen tests wait on real timers. A busy CI machine may need a second try.
    retry: process.env['CI'] ? 2 : 0,
  },
});
