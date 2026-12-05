// catalog.js — the engraved atlas itself: 36 worlds, 144 landing sites,
// 72 named discoveries, 12 comet storms, 8 harbors, 24 refits and the
// contract board. Everything is generated from one fixed seed so every
// voyage sails the same charted sea, and every name is original.

export const WORLD_COUNT = 36;
export const SITES_PER_WORLD = 4;
export const SITE_COUNT = WORLD_COUNT * SITES_PER_WORLD; // 144
export const DISCOVERIES_PER_WORLD = 2;
export const DISCOVERY_COUNT = WORLD_COUNT * DISCOVERIES_PER_WORLD; // 72
export const STORM_COUNT = 12;
export const HARBOR_COUNT = 8;
export const REFIT_COUNT = 24;
export const CHART_COUNT = 12;
export const VOYAGE_DAYS = 60;
export const MAP_WIDTH = 4600;
export const MAP_HEIGHT = 3400;

const WORLD_NAMES = [
  'Vesperine', 'Calderra', 'Ondine Reach', 'Tessell', 'Marisol Deep', 'Aurumbrel',
  'Kestrel Minor', 'The Brine Choir', 'Halcyon Verge', 'Ostrovane', 'Pellucid', 'Gloamharbor',
  'Saffron Drift', 'Ithaca of Tides', 'Corvidae', 'Lumen Shoals', 'Vantablue', 'Meridian Fall',
  'The Salt Observatory', 'Quillon', 'Rimegarden', 'Solace Anvil', 'Ternwater', 'Umbra Kelp',
  'Velourine', 'Widow’s Lantern', 'Xanthic Reef', 'Ysolde', 'Zephyrine', 'Amberlock',
  'Brackenstar', 'Cindervale', 'Drowned Astrolabe', 'Eiderdown', 'Fenlight', 'Galatea Minor',
];

// [deep sea, band, bright accent, atmosphere rim] — ink, copper, teal, ivory.
const PLANET_PALETTES = [
  ['#14506b', '#1f7a8c', '#39e6c3', '#7df0d4'],
  ['#6b3414', '#a85a24', '#f0b26b', '#ffd9a0'],
  ['#27356e', '#3d55a8', '#9db8ff', '#c9d8ff'],
  ['#4d2a5e', '#7a4391', '#e3a6ff', '#f2ccff'],
  ['#14532d', '#1f7a4d', '#7be382', '#c2f5c8'],
  ['#71303a', '#a84a54', '#ffb3a0', '#ffd9cc'],
  ['#5e5414', '#93851f', '#f2e06b', '#fff3a6'],
  ['#173f5e', '#256b8c', '#6bd5f2', '#bdefff'],
];

const HARBOR_WORLD_INDEXES = [2, 7, 11, 16, 20, 25, 30, 33];
const CHART_WORLD_INDEXES = [0, 4, 8, 10, 13, 17, 21, 23, 26, 28, 31, 34];

export const SITE_TYPES = [
  { kind: 'ruin', label: 'Tide Ruin', glyph: '⌂' },
  { kind: 'garden', label: 'Glass Garden', glyph: '✿' },
  { kind: 'wreck', label: 'Comet Wreck', glyph: '⚓' },
  { kind: 'vent', label: 'Singing Vent', glyph: '♨' },
  { kind: 'observatory', label: 'Old Observatory', glyph: '◎' },
  { kind: 'cache', label: 'Survey Cache', glyph: '▣' },
];

const DISCOVERY_EPITHETS = [
  'a bell that rings in vacuum', 'fossil rain frozen mid-fall',
  'a forest of glass sails', 'the tide-line of a vanished sea',
  'moths that navigate by comet light', 'a staircase descending into warm dark',
  'crystals that hum the harbor hymn', 'footprints older than the atlas',
  'a river flowing uphill to the sky', 'the shadow of a moon that is not there',
  'a choir of vent-whistles', 'seeds that sprout only in starlight',
  'an anchor chained to nothing', 'mirrors angled at a dead star',
  'a garden planted in perfect spirals', 'ice that remembers every landing',
  'a lighthouse buried to its lamp', 'tide pools full of tiny moons',
];

const SITE_NAME_PARTS = [
  'First Landing', 'the Broken Arch', 'Widow’s Steps', 'the Copper Field',
  'Low Lantern', 'the Singing Hollow', 'Cartographer’s Cairn', 'the Drowned Gate',
  'Ember Terrace', 'the Quiet Dock', 'Salt Chapel', 'the Turning Stones',
];

// Small deterministic PRNG (mulberry32) so the atlas never changes between runs.
export function makeSeededRandom(seed) {
  let state = seed >>> 0;
  return function nextRandom() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function buildLandingSites(world, random) {
  const sites = [];
  for (let i = 0; i < SITES_PER_WORLD; i++) {
    const type = SITE_TYPES[(world.id * 2 + i * 3) % SITE_TYPES.length];
    sites.push({
      id: `${world.id}:${i}`,
      worldId: world.id,
      index: i,
      kind: type.kind,
      label: type.label,
      glyph: type.glyph,
      name: SITE_NAME_PARTS[(world.id + i * 5) % SITE_NAME_PARTS.length],
      // Rover-track position along the surface, 0..1 of the drive.
      track: 0.14 + i * 0.24 + random() * 0.05,
      holdsDiscovery: i < DISCOVERIES_PER_WORLD,
      holdsChart: world.hasChart && i === 2,
      hazard: type.kind === 'vent' || type.kind === 'wreck',
    });
  }
  return sites;
}

function buildWorldDiscoveries(world) {
  const found = [];
  for (let i = 0; i < DISCOVERIES_PER_WORLD; i++) {
    const epithet = DISCOVERY_EPITHETS[(world.id * 2 + i * 7) % DISCOVERY_EPITHETS.length];
    found.push({
      id: `d${world.id}-${i}`,
      worldId: world.id,
      siteIndex: i,
      title: `${world.name}: ${epithet}`,
    });
  }
  return found;
}

export function buildWorldCatalog() {
  const random = makeSeededRandom(1410);
  const worlds = [];
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 6; col++) {
      const id = row * 6 + col;
      const world = {
        id,
        name: WORLD_NAMES[id],
        x: 520 + col * 700 + (random() - 0.5) * 240,
        y: 460 + row * 520 + (random() - 0.5) * 200,
        radius: 96 + random() * 68,
        palette: PLANET_PALETTES[id % PLANET_PALETTES.length],
        ringed: id % 3 === 0,
        moonCount: id % 4 === 1 ? 2 : id % 2,
        bandSeed: random() * 100,
        isHarbor: HARBOR_WORLD_INDEXES.includes(id),
        hasChart: CHART_WORLD_INDEXES.includes(id),
        harborName: HARBOR_WORLD_INDEXES.includes(id)
          ? `${WORLD_NAMES[id].replace(/^The /, '')} Harbor`
          : null,
        gravity: 0.55 + random() * 0.7,
        weather: ['calm airs', 'copper rain', 'slow aurora', 'brine fog', 'clear dark'][id % 5],
      };
      world.sites = buildLandingSites(world, random);
      world.discoveries = buildWorldDiscoveries(world);
      worlds.push(world);
    }
  }
  return worlds;
}

// Comet currents: luminous ribbons strung between neighbouring worlds.
// Flow alternates so the atlas always offers a choice — ride with the
// tide, cross it and pay in shear, or fight it and pay in fuel.
export function buildCurrentNetwork(worlds) {
  const random = makeSeededRandom(77003);
  const currents = [];
  const addCurrent = (fromId, toId) => {
    const from = worlds[fromId];
    const to = worlds[toId];
    const midX = (from.x + to.x) / 2;
    const midY = (from.y + to.y) / 2;
    const dx = to.x - from.x;
    const dy = to.y - from.y;
    const length = Math.hypot(dx, dy) || 1;
    const bend = (random() - 0.5) * 340;
    currents.push({
      id: currents.length,
      fromId,
      toId,
      ax: from.x, ay: from.y,
      bx: to.x, by: to.y,
      cx: midX + (-dy / length) * bend,
      cy: midY + (dx / length) * bend,
      strength: 0.75 + random() * 0.65,
      width: 52 + random() * 30,
      flowSign: currents.length % 2 === 0 ? 1 : -1,
      name: `${from.name.split(' ')[0]}–${to.name.split(' ')[0]} Current`,
    });
  };
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 5; col++) addCurrent(row * 6 + col, row * 6 + col + 1);
  }
  for (let col = 0; col < 6; col += 2) {
    for (let row = 0; row < 5; row++) {
      if ((row + col) % 2 === 0) addCurrent(row * 6 + col, (row + 1) * 6 + col);
    }
  }
  // Two long diagonal “royal tides” that reward a bold route.
  addCurrent(0, 14);
  addCurrent(21, 35);
  return currents;
}

export function buildStormCatalog() {
  const random = makeSeededRandom(9917);
  const names = [
    'the Copper Maelstrom', 'Widow’s Gyre', 'the Singing Squall', 'Ember Vortex',
    'the Glass Hurricane', 'Tern’s Revenge', 'the Slow Thunder', 'Brine Cyclone',
    'the Lantern Eater', 'Aurora Shear', 'the Hollow Tempest', 'Saltfire Gyre',
  ];
  const storms = [];
  for (let i = 0; i < STORM_COUNT; i++) {
    storms.push({
      id: i,
      name: names[i],
      x: 700 + random() * (MAP_WIDTH - 1400),
      y: 600 + random() * (MAP_HEIGHT - 1200),
      radius: 150 + random() * 90,
      driftPhase: random() * Math.PI * 2,
      driftRadius: 60 + random() * 90,
      spin: 0.5 + random() * 0.8,
    });
  }
  return storms;
}

// 24 refits: eight shipwright lines, three tiers each. Every refit changes
// a real number in the simulation (see refitModifiers in state.js).
export const REFITS = [
  { id: 'sail-1', line: 'Comet Sails', tier: 1, name: 'Canvas Tide-Sail', cost: 30, desc: '+25% push from comet currents' },
  { id: 'sail-2', line: 'Comet Sails', tier: 2, name: 'Copperweave Sails', cost: 70, desc: '+55% push from comet currents' },
  { id: 'sail-3', line: 'Comet Sails', tier: 3, name: 'Living Comet Rig', cost: 140, desc: '+95% current push, shear halved' },
  { id: 'tank-1', line: 'Fuel Tanks', tier: 1, name: 'Auxiliary Bladders', cost: 30, desc: '+40 maximum fuel' },
  { id: 'tank-2', line: 'Fuel Tanks', tier: 2, name: 'Brine-Distilled Tanks', cost: 70, desc: '+90 maximum fuel' },
  { id: 'tank-3', line: 'Fuel Tanks', tier: 3, name: 'Comet-Ice Condenser', cost: 140, desc: '+160 fuel, scoops ice while riding' },
  { id: 'engine-1', line: 'Engines', tier: 1, name: 'Tuned Lantern Drive', cost: 35, desc: '+20% thrust, 10% thriftier' },
  { id: 'engine-2', line: 'Engines', tier: 2, name: 'Twin Copper Bells', cost: 80, desc: '+45% thrust, 20% thriftier' },
  { id: 'engine-3', line: 'Engines', tier: 3, name: 'Heart-of-the-Tide Engine', cost: 150, desc: '+75% thrust, 32% thriftier' },
  { id: 'hull-1', line: 'Hull', tier: 1, name: 'Riveted Storm Plating', cost: 35, desc: '+35 maximum hull' },
  { id: 'hull-2', line: 'Hull', tier: 2, name: 'Engraved Aegis Hull', cost: 80, desc: '+80 hull, storm damage −30%' },
  { id: 'hull-3', line: 'Hull', tier: 3, name: 'Harborforged Keel', cost: 150, desc: '+140 hull, storm damage −55%' },
  { id: 'scan-1', line: 'Scanner', tier: 1, name: 'Wide-Aperture Lens', cost: 30, desc: '+45% scan radius' },
  { id: 'scan-2', line: 'Scanner', tier: 2, name: 'Tide-Chart Astrolabe', cost: 75, desc: '+90% scan radius, charts marked' },
  { id: 'scan-3', line: 'Scanner', tier: 3, name: 'Oracle of Currents', cost: 145, desc: 'Scan reveals shortcuts + storms' },
  { id: 'rover-1', line: 'Rover', tier: 1, name: 'Long-Leg Rover', cost: 30, desc: '+35% rover speed, higher hops' },
  { id: 'rover-2', line: 'Rover', tier: 2, name: 'Surveyor’s Six-Wheeler', cost: 70, desc: '+70% rover speed, +salvage' },
  { id: 'rover-3', line: 'Rover', tier: 3, name: 'Dune-Ship Tender', cost: 135, desc: 'Rover flies the dunes, rich salvage' },
  { id: 'crew-1', line: 'Crew', tier: 1, name: 'Lantern-Lit Mess', cost: 25, desc: 'Morale drains half as fast' },
  { id: 'crew-2', line: 'Crew', tier: 2, name: 'Harbor Choir Berths', cost: 60, desc: 'Morale holds; discoveries lift it' },
  { id: 'crew-3', line: 'Crew', tier: 3, name: 'The Captain’s Table', cost: 120, desc: 'Crew thrives: +fuel thrift, +morale' },
  { id: 'chart-1', line: 'Chart Room', tier: 1, name: 'Brass Route Table', cost: 30, desc: 'Forecasts show exact fuel + days' },
  { id: 'chart-2', line: 'Chart Room', tier: 2, name: 'Living Ink Atlas', cost: 75, desc: 'Autopilot rides currents for you' },
  { id: 'chart-3', line: 'Chart Room', tier: 3, name: 'The Tideborne Codex', cost: 145, desc: 'Every harbor + chart inked in' },
];

export function buildContractBoard(worlds) {
  const pick = (index) => worlds[index].name;
  return [
    { id: 'c-scan', title: `Scan ${pick(4)} and report its sites`, kind: 'scan', worldId: 4, reward: 45, done: false },
    { id: 'c-chart', title: `Recover the tide chart of ${pick(8)}`, kind: 'chart', worldId: 8, reward: 90, done: false },
    { id: 'c-harbor', title: `Light the harbor at ${pick(11)}`, kind: 'harbor', worldId: 11, reward: 80, done: false },
    { id: 'c-land', title: `Land on ${pick(14)} and survey two sites`, kind: 'sites', worldId: 14, need: 2, reward: 60, done: false },
    { id: 'c-disc', title: 'Log five discoveries in the codex', kind: 'discoveries', need: 5, reward: 70, done: false },
    { id: 'c-ride', title: 'Ride comet currents for 900 leagues', kind: 'ride', need: 900, reward: 65, done: false },
    { id: 'c-storm', title: `Scan inside ${'the Copper Maelstrom'} and live`, kind: 'stormscan', reward: 85, done: false },
    { id: 'c-salvage', title: 'Bank 250 salvage from the deep', kind: 'salvage', need: 250, reward: 75, done: false },
    { id: 'c-far', title: `Reach far ${pick(35)} at the atlas edge`, kind: 'reach', worldId: 35, reward: 110, done: false },
  ];
}
