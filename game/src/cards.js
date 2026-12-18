// Lanternfall card catalogue. Every card in the night market is defined
// here as plain data; main.js turns these definitions into live instances.
// kind: 'creature' fights on the board, 'spell' resolves and is discarded.
// keywords: swift (may attack the turn it arrives), guard (enemies must
// attack it before anything else), drain (heals its hero when it strikes).
// onPlay: a small effect script interpreted by the engine in main.js.

export const CARDS = {
  paper_fox: {
    name: 'Paper Fox', kind: 'creature', cost: 1, atk: 2, hp: 1,
    glyph: '✦', hue: 24, keywords: ['swift'],
    text: 'Swift. A folded fox that slips between the stalls.',
  },
  tea_sprite: {
    name: 'Tea Sprite', kind: 'creature', cost: 1, atk: 1, hp: 2,
    glyph: '❧', hue: 130, keywords: ['drain'],
    text: 'Drain. Warm steam, warmer courage.',
  },
  bamboo_guard: {
    name: 'Bamboo Guard', kind: 'creature', cost: 2, atk: 1, hp: 4,
    glyph: '♜', hue: 95, keywords: ['guard'],
    text: 'Guard. It has stood at this gate for ninety festivals.',
  },
  koi_dancer: {
    name: 'Koi Dancer', kind: 'creature', cost: 2, atk: 3, hp: 2,
    glyph: '≈', hue: 8, keywords: [],
    text: 'Her ribbons trace the river the market was built on.',
  },
  ember_moth: {
    name: 'Ember Moth', kind: 'creature', cost: 2, atk: 2, hp: 2,
    glyph: '✧', hue: 38, keywords: [],
    onPlay: { type: 'spark_random', amount: 1 },
    text: 'Arrival: deal 1 damage to a random enemy.',
  },
  stone_lion: {
    name: 'Stone Lion', kind: 'creature', cost: 3, atk: 2, hp: 5,
    glyph: '♞', hue: 210, keywords: ['guard'],
    text: 'Guard. Rain has polished it; nothing has moved it.',
  },
  crane_rider: {
    name: 'Crane Rider', kind: 'creature', cost: 3, atk: 4, hp: 3,
    glyph: '🪽', hue: 190, keywords: ['swift'],
    text: 'Swift. She delivers letters the wind was too slow for.',
  },
  dumpling_golem: {
    name: 'Dumpling Golem', kind: 'creature', cost: 3, atk: 3, hp: 5,
    glyph: '◍', hue: 45, keywords: [],
    text: 'Steamed, seasoned, and extremely difficult to argue with.',
  },
  shadow_puppeteer: {
    name: 'Shadow Puppeteer', kind: 'creature', cost: 4, atk: 3, hp: 4,
    glyph: '☾', hue: 265, keywords: [],
    onPlay: { type: 'summon', card: 'paper_puppet' },
    text: 'Arrival: summon a 1/1 Paper Puppet.',
  },
  paper_puppet: {
    name: 'Paper Puppet', kind: 'creature', cost: 1, atk: 1, hp: 1,
    glyph: '✂', hue: 280, keywords: ['swift'], token: true,
    text: 'Swift. It bows. It always bows.',
  },
  storm_drummer: {
    name: 'Storm Drummer', kind: 'creature', cost: 4, atk: 4, hp: 4,
    glyph: '♫', hue: 225, keywords: [],
    onPlay: { type: 'rally', amount: 1 },
    text: 'Arrival: your other creatures gain +1 attack.',
  },
  moon_rabbit: {
    name: 'Moon Rabbit', kind: 'creature', cost: 4, atk: 3, hp: 6,
    glyph: '☽', hue: 320, keywords: [],
    onPlay: { type: 'heal_hero', amount: 3 },
    text: 'Arrival: restore 3 light to your hero.',
  },
  jade_serpent: {
    name: 'Jade Serpent', kind: 'creature', cost: 5, atk: 6, hp: 5,
    glyph: '§', hue: 155, keywords: ['drain'],
    text: 'Drain. Carved from one stone, awake for one night a year.',
  },
  iron_tortoise: {
    name: 'Iron Tortoise', kind: 'creature', cost: 5, atk: 3, hp: 8,
    glyph: '⬢', hue: 200, keywords: ['guard'],
    text: 'Guard. The oldest stall in the market is built on its back.',
  },
  festival_dragon: {
    name: 'Festival Dragon', kind: 'creature', cost: 6, atk: 7, hp: 7,
    glyph: '龍', hue: 350, keywords: [],
    onPlay: { type: 'spark_all', amount: 2 },
    text: 'Arrival: deal 2 damage to all enemy creatures.',
  },
  firecracker: {
    name: 'Firecracker String', kind: 'spell', cost: 1,
    glyph: '✺', hue: 0, target: 'any',
    onPlay: { type: 'damage', amount: 2 },
    text: 'Deal 2 damage to any target.',
  },
  lantern_blessing: {
    name: 'Lantern Blessing', kind: 'spell', cost: 2,
    glyph: '☀', hue: 48, target: 'none',
    onPlay: { type: 'heal_draw', amount: 4 },
    text: 'Restore 4 light to your hero. Draw a card.',
  },
  gust_fan: {
    name: 'Gust Fan', kind: 'spell', cost: 2,
    glyph: '≋', hue: 175, target: 'none',
    onPlay: { type: 'damage_all_enemy', amount: 1 },
    text: 'Deal 1 damage to all enemy creatures.',
  },
  golden_thread: {
    name: 'Golden Thread', kind: 'spell', cost: 3,
    glyph: '∞', hue: 42, target: 'friendly_creature',
    onPlay: { type: 'buff', atk: 2, hp: 2 },
    text: 'Give a friendly creature +2/+2. Draw a card.',
  },
  second_helping: {
    name: 'Second Helping', kind: 'spell', cost: 2,
    glyph: '♨', hue: 28, target: 'none',
    onPlay: { type: 'draw', amount: 2 },
    text: 'Draw 2 cards. The cook insists.',
  },
  midnight_bell: {
    name: 'Midnight Bell', kind: 'spell', cost: 4,
    glyph: '♪', hue: 250, target: 'any',
    onPlay: { type: 'damage', amount: 4 },
    text: 'Deal 4 damage to any target.',
  },
};

// The player's 26-card market deck: cheap swift openers, a guarded middle,
// and two festival finishers.
export const PLAYER_DECK = [
  'paper_fox', 'paper_fox', 'tea_sprite', 'tea_sprite',
  'bamboo_guard', 'bamboo_guard', 'koi_dancer', 'koi_dancer',
  'ember_moth', 'ember_moth', 'firecracker', 'firecracker',
  'stone_lion', 'crane_rider', 'dumpling_golem', 'dumpling_golem',
  'gust_fan', 'lantern_blessing', 'second_helping', 'golden_thread',
  'shadow_puppeteer', 'storm_drummer', 'moon_rabbit',
  'jade_serpent', 'iron_tortoise', 'festival_dragon',
];

// Three rivals hold the market's three gates. Each has a themed deck,
// more lantern-light than the last, and sharper instincts.
export const RIVALS = [
  {
    name: 'Old Fen', title: 'Keeper of the First Gate', hp: 22, skill: 1,
    glyph: '♟', hue: 95,
    taunt: 'Mind the puddles, child. The market tests everyone.',
    deck: [
      'tea_sprite', 'paper_fox', 'bamboo_guard', 'bamboo_guard',
      'koi_dancer', 'ember_moth', 'firecracker', 'stone_lion',
      'dumpling_golem', 'dumpling_golem', 'gust_fan', 'lantern_blessing',
      'crane_rider', 'shadow_puppeteer', 'moon_rabbit', 'iron_tortoise',
      'paper_fox', 'koi_dancer', 'second_helping', 'storm_drummer',
      'jade_serpent', 'bamboo_guard', 'ember_moth', 'golden_thread',
    ],
  },
  {
    name: 'Madame Vesper', title: 'The Puppetmistress', hp: 26, skill: 2,
    glyph: '☾', hue: 275,
    taunt: 'Every string you pull, darling, I have already tied.',
    deck: [
      'paper_fox', 'paper_fox', 'ember_moth', 'ember_moth',
      'shadow_puppeteer', 'shadow_puppeteer', 'koi_dancer', 'crane_rider',
      'crane_rider', 'firecracker', 'firecracker', 'midnight_bell',
      'storm_drummer', 'jade_serpent', 'gust_fan', 'gust_fan',
      'tea_sprite', 'bamboo_guard', 'dumpling_golem', 'moon_rabbit',
      'second_helping', 'golden_thread', 'iron_tortoise', 'festival_dragon',
    ],
  },
  {
    name: 'The Lantern King', title: 'Sovereign of the Longest Night', hp: 30, skill: 3,
    glyph: '♛', hue: 350,
    taunt: 'One night a year I am awake. You chose poorly.',
    deck: [
      'paper_fox', 'tea_sprite', 'ember_moth', 'koi_dancer',
      'bamboo_guard', 'stone_lion', 'crane_rider', 'dumpling_golem',
      'shadow_puppeteer', 'storm_drummer', 'moon_rabbit', 'jade_serpent',
      'jade_serpent', 'iron_tortoise', 'festival_dragon', 'festival_dragon',
      'firecracker', 'midnight_bell', 'midnight_bell', 'gust_fan',
      'lantern_blessing', 'second_helping', 'golden_thread', 'crane_rider',
    ],
  },
];

export const KEYWORD_LABEL = {
  swift: 'Swift', guard: 'Guard', drain: 'Drain',
};
