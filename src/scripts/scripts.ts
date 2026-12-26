// Ready messages for the chat with a buyer: one text per case, grouped by the stage of a deal. The partners edit them on
// the page. In a body {Price} is a field to fill in before copying, and {Minutes=20} is one with a starting value.

export const STAGES = [
  { value: 'start', label: 'Start' },
  { value: 'questions', label: 'Questions and limits' },
  { value: 'deal', label: 'During the deal' },
  { value: 'finish', label: 'Finish' },
] as const;
export type Stage = (typeof STAGES)[number]['value'];

export interface Script {
  id: string;
  stage: Stage;
  title: string;
  body: string;
  position: number;
}

/** Whether a script has every word of the query in its title or text. */
export const matches = (s: Script, query: string): boolean => {
  const text = `${s.title} ${s.body}`.toLowerCase();
  return query.toLowerCase().split(/\s+/).every((w) => text.includes(w));
};

export type Values = Record<string, string>;

const FIELD = /(\{[^{}\n]+\})/;
const read = (part: string): { label: string; start: string } | null => {
  if (!FIELD.test(part)) return null;
  const [label, ...start] = part.slice(1, -1).split('=');
  return label.trim() ? { label: label.trim(), start: start.join('=').trim() } : null;
};

/** The fields of a text with what they start with, each once, in the order they come. */
export function fieldsOf(body: string): Values {
  const out: Values = {};
  for (const f of body.split(FIELD).map(read)) if (f) out[f.label] ||= f.start;
  return out;
}

/** The text cut at its fields; one that is still empty shows its label and is `missing`. */
export function pieces(body: string, values: Values): { text: string; missing: boolean }[] {
  const start = fieldsOf(body);
  return body.split(FIELD).filter(Boolean).map((part) => {
    const f = read(part);
    if (!f) return { text: part, missing: false };
    const value = (values[f.label] ?? start[f.label]).trim();
    return { text: value || f.label, missing: !value };
  });
}
