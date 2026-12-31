import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

// The assistant against the real model. It spends API credits, so it runs only when asked: npm run test:trial
const key = /^ANTHROPIC_API_KEY=(.+)$/m.exec(readFileSync('.dev.vars', 'utf8'))?.[1];

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/assistant/trial/*.trial.ts'],
    maxConcurrency: 6,
    testTimeout: 90_000,
    env: { ...(key && { ANTHROPIC_API_KEY: key }) },
  },
});
