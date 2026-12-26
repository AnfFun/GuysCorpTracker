// Ready messages for the chat with a buyer, in the order a deal goes. One text per case; the batches themselves are
// written by the AH batch helper. `{key}` in a text is a field the partner fills in before copying.

export interface Field {
  key: string;
  label: string;
  /** What the field starts with; empty when it differs every time. */
  value?: string;
}
export interface Script {
  title: string;
  text: string;
  fields?: Field[];
}

export const SCRIPTS: { stage: string; scripts: Script[] }[] = [
  {
    stage: 'Start',
    scripts: [
      {
        title: 'First questions',
        text: `Hi! Thanks for writing. To plan your order, please tell me:
- your character's level
- how much gold you have on you
- whether you already have items listed on the AH

If you need to buy items first, I'll cover what you spend on them.`,
      },
      {
        title: 'Two ways to do it',
        text: `There are two ways to do it:
1. Epic: you buy one epic BoE and relist it at the price I give you. It's faster, but you need enough gold to buy it.
2. Green items: you buy and relist several batches of cheap items. It takes longer, but you need little gold.

In both cases I buy everything from you and cover what you spend on the items. Which one suits you?`,
      },
      {
        title: 'Green items, step by step',
        text: `Here's how it works:
1. I send you a batch: which items to buy on the AH and what price to relist them at.
2. You buy them, relist them and write me here. Then I send the next batch.
3. After the last batch I buy everything from you, one by one.

One item goes for up to {cap}g, so the number of batches depends on your order. What you spend on the items is covered, you get it back.`,
        fields: [{ key: 'cap', label: 'Max per item, g', value: '35' }],
      },
      {
        title: 'Epic, step by step',
        text: `Here's how it works:
1. I find an epic BoE at the market price, for example 150g.
2. You buy it and relist it at the price I give you, for example 650g.
3. I buy it from you: you get 500g plus the 150g you spent.

For a bigger order we can use several epics.`,
      },
      {
        title: 'Returning buyer',
        text: `Hi, good to see you again! We can do it the same way as last time, or faster with an epic if you have enough gold on you. How much gold do you have now?`,
      },
    ],
  },
  {
    stage: 'Questions and limits',
    scripts: [
      { title: 'Gold on hand', text: `How much gold do you have on you right now? I need it to know your budget for buying the items.` },
      {
        title: 'Too much for the level',
        text: `Sorry, {asked}g is too much for level {level}. The most I can do at this level is {max}g. Would that work for you?`,
        fields: [{ key: 'asked', label: 'They want, g' }, { key: 'level', label: 'Level' }, { key: 'max', label: 'Max, g' }],
      },
      {
        title: 'Price limit for blue items',
        text: `For blue items I go up to {cap}g each, a higher price is risky. To reach your amount, we can add more items from the AH, and I'll cover what you spend on them. How much gold do you have on you?`,
        fields: [{ key: 'cap', label: 'Max per item, g', value: '35' }],
      },
      { title: 'AH cut', text: `The AH takes 5% of every sale. I can cover it, so you get the full amount.` },
      {
        title: 'Is it safe?',
        text: `I can't guarantee that you won't get any restrictions, nobody can. I think this method is the safest one: everything goes through the AH, with no direct trade between our accounts.`,
      },
    ],
  },
  {
    stage: 'During the deal',
    scripts: [
      { title: 'Order received', text: `Thanks for the order! I'm looking for items now, give me a few minutes.` },
      {
        title: 'List what they already have',
        text: `Please list your {item} at {price}g each and write me when it's done. Then I'll tell you what to buy next and what price to relist it at.`,
        fields: [{ key: 'item', label: 'Item' }, { key: 'price', label: 'Each at, g' }],
      },
      {
        title: 'Epic found',
        text: `I found an epic: please buy {item} for {buy}g and relist it at {sell}g. Is that okay for you? Write me when it's listed.`,
        fields: [{ key: 'item', label: 'Item' }, { key: 'buy', label: 'Buy for, g' }, { key: 'sell', label: 'Relist at, g' }],
      },
      { title: 'Waiting for a batch', text: `Please write me when you've bought and relisted the items, and I'll go on.` },
      {
        title: 'Buying everything out',
        text: `That's everything, thanks! Now I'm buying your items out one by one, it takes up to {minutes} minutes. You don't have to wait, I'll write you when I'm done.`,
        fields: [{ key: 'minutes', label: 'Minutes', value: '20' }],
      },
    ],
  },
  {
    stage: 'Finish',
    scripts: [
      { title: 'All bought', text: `I've bought everything out. Please confirm the order when you're ready. Thanks for your patience, and have fun!` },
    ],
  },
];

export type Values = Record<string, string>;

/** The text cut at its fields; a field that is still empty has no `value`. */
export function pieces({ text, fields = [] }: Script, values: Values): { text: string; missing: boolean }[] {
  return text.split(/(\{\w+\})/).filter(Boolean).map((part) => {
    const field = fields.find((f) => part === `{${f.key}}`);
    if (!field) return { text: part, missing: false };
    const value = (values[field.key] ?? field.value ?? '').trim();
    return value ? { text: value, missing: false } : { text: field.label.replace(/, g$/, ''), missing: true };
  });
}
