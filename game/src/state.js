// state.js — one voyage: resources, progress, discovery log, refit
// modifiers, win/lose judgement and save/load. No drawing lives here.

import { buildContractBoard, VOYAGE_DAYS } from './catalog.js';

export const SAVE_KEY = 'tideborne-atlas-voyage-v1';

export function createNewVoyage(worlds) {
  const startWorld = worlds[2]; // Ondine Reach Harbor, first lamp unlit
  return {
    mode: 'flight', // flight | atlas | surface | harbor
    paused: false,
    helpOpen: false,
    outcome: null, // null | 'win' | 'lose'
    outcomeReason: '',
    day: 1,
    dayClock: 0, // seconds of sailing toward the next day
    fuel: 120,
    hull: 100,
    morale: 82,
    salvage: 60,
    chartsRecovered: [], // world ids
    harborsLit: [], // world ids
    discoveriesFound: [], // discovery ids
    sitesSurveyed: [], // site ids
    worldsScanned: [],
    worldsVisited: [startWorld.id],
    refitsOwned: [],
    contracts: buildContractBoard(worlds),
    ship: {
      x: startWorld.x - startWorld.radius - 190,
      y: startWorld.y + 60,
      vx: 46, vy: -14,
      angle: -0.25,
      thrusting: false,
    },
    rover: { track: 0.06, vx: 0, hop: 0, hopVelocity: 0, facing: 1 },
    selectedWorldId: 0, // Vesperine, ringed and chart-bearing
    courseWorldId: null,
    autopilot: false,
    surfaceWorldId: null,
    harborWorldId: null,
    scanPulse: null, // {x, y, age, radius}
    currentStatus: { kind: 'idle', label: 'Drifting between tides', strength: 0 },
    rideLeagues: 0,
    stormScanned: false,
    salvageBanked: 0,
    zoom: 1,
    message: '',
    log: [
      { day: 1, kind: 'chart', text: 'Left Ondine Reach under a copper dawn. Twelve tide charts wait in the deep.' },
      { day: 1, kind: 'note', text: 'The Ondine–Vesperine current runs bright today. Ride it, do not fight it.' },
      { day: 1, kind: 'note', text: 'Eight harbor lamps are dark. Light them all before day 60.' },
    ],
  };
}

// Every refit the player owns folds into these live simulation numbers.
export function refitModifiers(state) {
  const owned = new Set(state.refitsOwned);
  const has = (id) => owned.has(id);
  return {
    currentPush: 1 + (has('sail-1') ? 0.25 : 0) + (has('sail-2') ? 0.3 : 0) + (has('sail-3') ? 0.4 : 0),
    shearResist: has('sail-3') ? 0.5 : 1,
    fuelCap: 120 + (has('tank-1') ? 40 : 0) + (has('tank-2') ? 50 : 0) + (has('tank-3') ? 70 : 0),
    iceScoop: has('tank-3'),
    thrust: 1 + (has('engine-1') ? 0.2 : 0) + (has('engine-2') ? 0.25 : 0) + (has('engine-3') ? 0.3 : 0),
    fuelThrift: (1 - (has('engine-1') ? 0.1 : 0) - (has('engine-2') ? 0.1 : 0) - (has('engine-3') ? 0.12 : 0))
      * (has('crew-3') ? 0.92 : 1),
    hullCap: 100 + (has('hull-1') ? 35 : 0) + (has('hull-2') ? 45 : 0) + (has('hull-3') ? 60 : 0),
    stormResist: 1 - (has('hull-2') ? 0.3 : 0) - (has('hull-3') ? 0.25 : 0),
    scanRadius: 620 * (1 + (has('scan-1') ? 0.45 : 0) + (has('scan-2') ? 0.45 : 0) + (has('scan-3') ? 0.35 : 0)),
    chartsMarked: has('scan-2') || has('chart-3'),
    shortcutsRevealed: has('scan-3'),
    roverSpeed: 1 + (has('rover-1') ? 0.35 : 0) + (has('rover-2') ? 0.35 : 0) + (has('rover-3') ? 0.4 : 0),
    salvageBonus: 1 + (has('rover-2') ? 0.35 : 0) + (has('rover-3') ? 0.45 : 0),
    moraleDrain: has('crew-1') ? 0.5 : 1,
    moraleLift: has('crew-2') ? 4 : 1.5,
    exactForecast: has('chart-1'),
    smartAutopilot: has('chart-2'),
    atlasComplete: has('chart-3'),
  };
}

export function addLogEntry(state, text, kind = 'note') {
  state.log.unshift({ day: Math.floor(state.day), kind, text });
  if (state.log.length > 40) state.log.length = 40;
}

export function grantSalvage(state, amount, reason) {
  const gained = Math.round(amount);
  state.salvage += gained;
  state.salvageBanked += gained;
  if (reason) addLogEntry(state, `+${gained} salvage — ${reason}`, 'salvage');
  return gained;
}

export function checkContractBoard(state, worlds) {
  const completed = [];
  for (const contract of state.contracts) {
    if (contract.done) continue;
    let satisfied = false;
    if (contract.kind === 'scan') satisfied = state.worldsScanned.includes(contract.worldId);
    if (contract.kind === 'chart') satisfied = state.chartsRecovered.includes(contract.worldId);
    if (contract.kind === 'harbor') satisfied = state.harborsLit.includes(contract.worldId);
    if (contract.kind === 'sites') {
      satisfied = state.sitesSurveyed.filter((id) => id.startsWith(`${contract.worldId}:`)).length >= contract.need;
    }
    if (contract.kind === 'discoveries') satisfied = state.discoveriesFound.length >= contract.need;
    if (contract.kind === 'ride') satisfied = state.rideLeagues >= contract.need;
    if (contract.kind === 'stormscan') satisfied = state.stormScanned;
    if (contract.kind === 'salvage') satisfied = state.salvageBanked >= contract.need;
    if (contract.kind === 'reach') satisfied = state.worldsVisited.includes(contract.worldId);
    if (satisfied) {
      contract.done = true;
      completed.push(contract);
      grantSalvage(state, contract.reward, `contract paid: ${contract.title}`);
    }
  }
  return completed;
}

export function judgeVoyageOutcome(state) {
  if (state.outcome) return state.outcome;
  if (state.chartsRecovered.length >= 12 && state.harborsLit.length >= 8) {
    state.outcome = 'win';
    state.outcomeReason = 'All twelve tide charts are inked and every harbor lamp burns. The comet currents carry your name now.';
  } else if (state.hull <= 0) {
    state.outcome = 'lose';
    state.outcomeReason = 'The hull gave way between tides. The atlas keeps a blank page where your ship went down.';
  } else if (state.fuel <= 0 && state.mode === 'flight') {
    state.outcome = 'lose';
    state.outcomeReason = 'Fuel spent, sails slack, no harbor in reach. The currents drift on without you.';
  } else if (state.day > VOYAGE_DAYS) {
    state.outcome = 'lose';
    state.outcomeReason = 'Day 60 closed over the atlas. The unlit harbors go dark for another season.';
  } else if (state.morale <= 0) {
    state.outcome = 'lose';
    state.outcomeReason = 'The crew laid down their charts and would sail no further.';
  }
  return state.outcome;
}

export function saveVoyageToBrowser(state) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

export function loadVoyageFromBrowser(worlds) {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.day !== 'number' || !parsed.ship) return null;
    // Rebuild contracts against the live catalog if an old save lacks them.
    if (!Array.isArray(parsed.contracts)) parsed.contracts = buildContractBoard(worlds);
    parsed.paused = false;
    parsed.helpOpen = false;
    return parsed;
  } catch {
    return null;
  }
}

export function nearestWorldToShip(state, worlds) {
  let best = null;
  let bestDistance = Infinity;
  for (const world of worlds) {
    const distance = Math.hypot(world.x - state.ship.x, world.y - state.ship.y) - world.radius;
    if (distance < bestDistance) {
      bestDistance = distance;
      best = world;
    }
  }
  return { world: best, surfaceDistance: bestDistance };
}
