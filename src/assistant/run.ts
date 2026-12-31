import { PROPOSE } from './propose';
import { READ } from './read';
import type { ToolAnswer, ToolEnv } from './types';

/** Runs what the model asked for. Whatever goes wrong is an answer it can read: a chat never breaks on a tool. */
export const runTool = (name: string, input: unknown, env: ToolEnv): ToolAnswer => {
  const tool = Object.hasOwn(READ, name) ? READ[name] : Object.hasOwn(PROPOSE, name) ? PROPOSE[name] : undefined;
  if (!tool) return { content: `There is no tool ${name}.`, isError: true };
  try {
    return tool(input, env);
  } catch (e) {
    console.error(`assistant: ${name} failed`, e);
    return { content: 'This did not work because of an error on the site. Tell the person, and suggest doing it on the page.', isError: true };
  }
};
