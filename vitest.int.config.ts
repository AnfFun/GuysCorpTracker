import { defineConfig, loadEnv } from 'vite';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.int.test.ts'],
    fileParallelism: false,
    env: loadEnv('development', process.cwd(), 'VITE_'),
  },
});
