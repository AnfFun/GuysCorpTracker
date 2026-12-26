/** What a buyer calls an item, by a word in its name. The first match wins. */
const THINGS: [RegExp, string][] = [
  [/legging|pants|trousers|legguard|legplate|kilt|breeches|britches|leggings/i, 'leggings'],
  [/mantle|shoulder|spaulder|pauldron|amice|epaulet|shoulderpad|monnion/i, 'shoulders'],
  [/vambrace|bracer|wrist|cuff|bindings/i, 'bracers'],
  [/belt|girdle|sash|cord|waist/i, 'belts'],
  [/boot|sandal|shoe|tread|greave|sabaton|footpad|slipper|footwrap/i, 'boots'],
  [/glove|gauntlet|handguard|grip|mitt|handwrap|fist/i, 'gloves'],
  [/helm|\bhat\b|\bcap\b|hood|circlet|crown|headband|bandana|headwrap|turban|coif|skullcap|visor|mask|cowl|headpiece|diadem/i, 'helms'],
  [/robe|vest|tunic|chestpiece|breastplate|jerkin|hauberk|chestguard|harness|raiment|armor|shirt|jacket|brigandine|cuirass/i, 'chests'],
  [/cloak|cape|shroud|drape/i, 'cloaks'],
  [/\b(ring|band|loop|signet)\b/i, 'rings'],
  [/necklace|choker|pendant|amulet|collar/i, 'necklaces'],
  [/shield|buckler|aegis|bulwark|defender/i, 'shields'],
  [/sword|blade|claymore|cutlass|scimitar|rapier|saber/i, 'swords'],
  [/axe|cleaver|reaver/i, 'axes'],
  [/mace|hammer|maul|club|bludgeon|scepter/i, 'maces'],
  [/staff|stave|pole|quarterstaff/i, 'staves'],
  [/dagger|knife|dirk|stiletto|kris|shiv/i, 'daggers'],
  [/bow|longbow|shortbow|crossbow/i, 'bows'],
  [/gun|rifle|blunderbuss|musket/i, 'guns'],
  [/wand|rod/i, 'wands'],
  [/spear|halberd|glaive|polearm|lance|pike/i, 'polearms'],
];

export function thingFor(name: string): string {
  const base = name.replace(/\s+of\s+.*$/i, '');
  return THINGS.find(([re]) => re.test(base))?.[1] ?? 'items';
}

const pick = <T,>(a: T[]): T => a[Math.floor(Math.random() * a.length)];

export type Wording = ReturnType<typeof newWording>;

/** One way to say everything in a message, picked at random, so the messages don't read like a form. */
export function newWording() {
  return {
    verb: pick(['buy out these', 'buy out all these', 'buy all these', 'buy out these']),
    put: pick(['put them under', 'place them under', 'put them under']),
    priceStyle: pick(['gs', 'gs', 'dec']),
    pay: pick(["you'll pay", "you'll pay", "you'll spend"]),
    total: pick(['total will be', 'Total will be']),
    spent: pick(["you'll have spent {pay} in all", "your spend so far is {pay}", "all together you'll have spent {pay}"]),
    // first message, before the first batch: their spend is covered, and they write after each batch
    cover: pick([
      "don't worry, everything you spend on the items is covered",
      "everything you spend on the items is covered, you'll get it back",
      "you'll get back all the gold you spend on the items",
    ]),
    ask: pick([
      "after you buy out and repost each batch, write me here and I'll prepare the next one",
      "once you've bought and reposted a batch, just write me in the chat and I'll send the next one",
      "please write me here every time you buy and repost a batch, then I'll prepare the next one",
    ]),
    intro: pick([
      "I'll write the batches of items one by one ({batches}) until we reach around {lo}-{hi}g in total",
      "I'll send the batches one by one, {batches}, until we get to around {lo}-{hi}g in total",
      "I'll write you the batches one at a time until we reach around {lo}-{hi}g in total, {batches}",
    ]),
    done: pick([
      "that will be enough :) I'm starting to buy them out",
      "that's the last batch, I'm starting to buy everything out",
      "that will be enough! I'm starting to buy it all",
    ]),
  };
}
