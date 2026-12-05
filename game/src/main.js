// main.js — TIDEBORNE ATLAS. Ride comet currents through 36 worlds:
// thrust, drift, gravity wells and living tide-ribbons decide fuel,
// time, hull risk and which discoveries are reachable. Recover 12
// tide charts and light 8 harbors within 60 days.

import {
  buildWorldCatalog, buildCurrentNetwork, buildStormCatalog, REFITS,
} from './catalog.js';
import {
  createNewVoyage, refitModifiers, addLogEntry, grantSalvage,
  checkContractBoard, judgeVoyageOutcome, saveVoyageToBrowser,
  loadVoyageFromBrowser, nearestWorldToShip,
} from './state.js';
import {
  findCurrentAtShip, classifyCurrentInteraction, stormThreatAtPoint,
  forecastRoute, bestCurrentToward, pointOnCurrent, tangentOnCurrent,
} from './currents.js';
import {
  makeFlightView, screenToWorld, drawFlightScene, drawAtlasScene, drawHarborScene,
} from './render-space.js';
import { drawSurfaceScene } from './render-surface.js';
import {
  collectPanelElements, renderResourceChips, renderObjectiveCard,
  renderContextCard, renderActionBar, renderDiscoveryLog,
  renderCurrentReadout, renderModeButtons, showToast,
} from './panels.js';
import {
  ensureAudioStarted, toggleAudioMuted, isAudioMuted, playScanPing,
  playDiscoveryChime, playChartFanfare, playHarborBell, playHullGroan,
  playThrustTick, playRoverSurveyBeep, playRefitClank,
} from './audio.js';

const catalog = {
  worlds: buildWorldCatalog(),
  currents: null,
  storms: buildStormCatalog(),
};
catalog.currents = buildCurrentNetwork(catalog.worlds);

const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');
const els = collectPanelElements();

let state = createNewVoyage(catalog.worlds);
let view = { width: 1280, height: 720 };
let visualTime = 0;
let panelTimer = 0;
let groanCooldown = 0;
let thrustTickTimer = 0;
let outcomeShown = false;
let lastAtlasTransform = null;
const keysDown = new Set();
const pointer = { down: false, x: 0, y: 0 };

function modifiers() {
  return refitModifiers(state);
}

function currentForecast() {
  return forecastRoute(
    state, catalog.worlds, catalog.currents, catalog.storms,
    catalog.worlds[state.selectedWorldId], modifiers(), visualTime,
  );
}

function announce(text, kind = 'note', toastMilliseconds = 2600) {
  addLogEntry(state, text, kind);
  showToast(els, text, toastMilliseconds);
  refreshPanels();
}

function afterProgress() {
  const completed = checkContractBoard(state, catalog.worlds);
  for (const contract of completed) {
    showToast(els, `Contract paid: ${contract.title} (+${contract.reward} salvage)`);
    playDiscoveryChime();
  }
  const outcome = judgeVoyageOutcome(state);
  if (outcome && !outcomeShown) {
    outcomeShown = true;
    showOutcomeOverlay(outcome);
  }
  refreshPanels();
}

// ---------------------------------------------------------------- actions

function scanSurroundingSpace() {
  if (state.mode !== 'flight' && state.mode !== 'atlas') return;
  if (state.fuel < 3) {
    showToast(els, 'Too little fuel to scan. Ride a tide to a harbor.');
    return;
  }
  const mods = modifiers();
  state.fuel -= 3;
  state.day += 0.12;
  state.scanPulse = { x: state.ship.x, y: state.ship.y, age: 0, radius: mods.scanRadius };
  playScanPing();
  const newlyScanned = [];
  for (const world of catalog.worlds) {
    const distance = Math.hypot(world.x - state.ship.x, world.y - state.ship.y);
    if (distance < mods.scanRadius + world.radius && !state.worldsScanned.includes(world.id)) {
      state.worldsScanned.push(world.id);
      newlyScanned.push(world);
    }
  }
  const threat = stormThreatAtPoint(catalog.storms, state.ship.x, state.ship.y, visualTime);
  if (threat) {
    state.stormScanned = true;
    addLogEntry(state, `Scanned inside ${threat.storm.name} and lived to ink it.`, 'hazard');
  }
  if (newlyScanned.length) {
    for (const world of newlyScanned) {
      const chartNote = world.hasChart && !state.chartsRecovered.includes(world.id)
        ? ' ◆ A tide chart sleeps there.' : '';
      const hazardSites = world.sites.filter((site) => site.hazard).length;
      addLogEntry(state,
        `Scan revealed ${world.name}: ${world.sites.length} sites, ${hazardSites} hazardous, ${world.weather}.${chartNote}`,
        world.hasChart ? 'chart' : 'note');
    }
    showToast(els, `Scan complete — ${newlyScanned.map((w) => w.name).join(', ')} revealed`);
  } else {
    const shortcut = bestCurrentToward(catalog.currents, state.ship, catalog.worlds[state.selectedWorldId]);
    if (mods.shortcutsRevealed && shortcut && shortcut.alignment > 0.3) {
      announce(`Oracle scan: board the ${shortcut.current.name} — a shortcut tide toward ${catalog.worlds[state.selectedWorldId].name}.`, 'chart');
    } else {
      showToast(els, 'Scan complete — no new worlds in reach. Sail further.');
      addLogEntry(state, 'Scan swept the dark and found only familiar stars.', 'note');
    }
  }
  afterProgress();
}

function landOrDockAtNearestWorld() {
  const nearest = nearestWorldToShip(state, catalog.worlds);
  if (nearest.surfaceDistance > 320) {
    showToast(els, `${nearest.world.name} is too far to land — close within ${Math.round(nearest.surfaceDistance / 10)} leagues.`);
    return;
  }
  const world = nearest.world;
  if (!state.worldsVisited.includes(world.id)) state.worldsVisited.push(world.id);
  if (!state.worldsScanned.includes(world.id)) state.worldsScanned.push(world.id);
  state.selectedWorldId = world.id;
  state.autopilot = false;
  state.ship.vx *= 0.25;
  state.ship.vy *= 0.25;
  if (world.isHarbor) {
    state.mode = 'harbor';
    state.harborWorldId = world.id;
    state.morale = Math.min(100, state.morale + 6);
    playHarborBell();
    announce(`Docked at ${world.harborName}. ${state.harborsLit.includes(world.id) ? 'The lamp burns welcome.' : 'The lamp is dark — light it!'}`, 'chart');
  } else {
    state.mode = 'surface';
    state.surfaceWorldId = world.id;
    state.rover = { track: 0.06, vx: 0, hop: 0, hopVelocity: 0, facing: 1, wheelAngle: 0, slope: 0 };
    state.day += 0.3;
    playHarborBell();
    announce(`Landed on ${world.name} — ${world.weather}. Rover away!`, 'note');
  }
  afterProgress();
}

function liftOffFromSurface() {
  const world = catalog.worlds[state.surfaceWorldId ?? state.selectedWorldId];
  state.mode = 'flight';
  state.ship.x = world.x + world.radius + 170;
  state.ship.y = world.y - 90;
  state.ship.vx = 90;
  state.ship.vy = -40;
  state.fuel = Math.max(0, state.fuel - 4);
  addLogEntry(state, `Lifted off ${world.name} with the hold full of notes.`, 'note');
  showToast(els, `Airborne above ${world.name}`);
  refreshPanels();
}

function departHarbor() {
  const world = catalog.worlds[state.harborWorldId ?? state.selectedWorldId];
  state.mode = 'flight';
  state.ship.x = world.x + world.radius + 190;
  state.ship.y = world.y - 110;
  state.ship.vx = 80;
  state.ship.vy = -30;
  addLogEntry(state, `Cast off from ${world.harborName}. The tide takes the ship.`, 'note');
  showToast(els, `Under way from ${world.harborName}`);
  refreshPanels();
}

function surveyNearestRoverSite() {
  const world = catalog.worlds[state.surfaceWorldId ?? state.selectedWorldId];
  const site = world.sites
    .filter((candidate) => Math.abs(candidate.track - state.rover.track) < 0.04)
    .sort((a, b) => Math.abs(a.track - state.rover.track) - Math.abs(b.track - state.rover.track))[0];
  if (!site) {
    showToast(els, 'No site within rover reach — drive to a labelled ruin, garden, wreck or vent.');
    return;
  }
  if (state.sitesSurveyed.includes(site.id)) {
    showToast(els, `${site.label} already surveyed. The codex remembers.`);
    return;
  }
  const mods = modifiers();
  state.sitesSurveyed.push(site.id);
  state.day += 0.25;
  playRoverSurveyBeep();

  if (site.holdsChart && !state.chartsRecovered.includes(world.id)) {
    state.chartsRecovered.push(world.id);
    grantSalvage(state, 30 * mods.salvageBonus, `chart vault of ${world.name}`);
    state.morale = Math.min(100, state.morale + 8);
    playChartFanfare();
    announce(`◆ TIDE CHART RECOVERED — ${world.name} (${state.chartsRecovered.length}/12)`, 'chart', 3600);
  } else if (site.holdsDiscovery) {
    const discovery = world.discoveries[site.index];
    if (discovery && !state.discoveriesFound.includes(discovery.id)) {
      state.discoveriesFound.push(discovery.id);
    }
    grantSalvage(state, 18 * mods.salvageBonus, site.label.toLowerCase());
    state.morale = Math.min(100, state.morale + mods.moraleLift + 3);
    playDiscoveryChime();
    announce(`Discovery logged: ${discovery ? discovery.title : site.label}`, 'chart', 3400);
  } else if (site.kind === 'cache') {
    const fuelFound = Math.min(modifiers().fuelCap - state.fuel, 26);
    state.fuel += Math.max(0, fuelFound);
    grantSalvage(state, 14 * mods.salvageBonus, 'survey cache');
    announce(`Survey cache opened: +${Math.round(Math.max(0, fuelFound))} fuel, salvage banked.`, 'salvage');
  } else if (site.kind === 'garden') {
    state.morale = Math.min(100, state.morale + 12);
    grantSalvage(state, 12 * mods.salvageBonus, 'glass garden cuttings');
    announce('The glass garden sang the crew back to heart. Morale restored.', 'note');
  } else if (site.kind === 'observatory') {
    for (const other of catalog.worlds) {
      if (Math.hypot(other.x - world.x, other.y - world.y) < 1500 && !state.worldsScanned.includes(other.id)) {
        state.worldsScanned.push(other.id);
      }
    }
    grantSalvage(state, 16 * mods.salvageBonus, 'observatory brass');
    announce('The old observatory charted every world within two tides.', 'chart');
  } else if (site.hazard) {
    state.hull -= 6;
    state.morale = Math.max(0, state.morale - 3);
    grantSalvage(state, 42 * mods.salvageBonus, `rich pickings in the ${site.label.toLowerCase()}`);
    playHullGroan();
    announce(`The ${site.label.toLowerCase()} bit back — hull scarred, hold richer.`, 'hazard');
  } else {
    grantSalvage(state, 24 * mods.salvageBonus, site.label.toLowerCase());
    announce(`${site.label} surveyed at ${site.name}.`, 'salvage');
  }
  afterProgress();
}

function lightCurrentHarbor() {
  const world = catalog.worlds[state.harborWorldId ?? state.selectedWorldId];
  if (state.harborsLit.includes(world.id)) {
    showToast(els, `${world.harborName} already burns bright.`);
    return;
  }
  if (state.salvage < 40) {
    showToast(els, 'Lighting a harbor lamp costs 40 salvage — survey sites or finish a contract.');
    return;
  }
  state.salvage -= 40;
  state.harborsLit.push(world.id);
  state.morale = Math.min(100, state.morale + 10);
  playHarborBell();
  playChartFanfare();
  announce(`⚓ HARBOR LIT — ${world.harborName} (${state.harborsLit.length}/8)`, 'chart', 3600);
  afterProgress();
}

function refuelAtHarbor() {
  const mods = modifiers();
  const missing = Math.floor(mods.fuelCap - state.fuel);
  if (missing <= 0) { showToast(els, 'Tanks already brim-full.'); return; }
  const affordable = Math.min(missing, state.salvage * 2);
  if (affordable <= 0) { showToast(els, 'No salvage to trade for fuel.'); return; }
  const cost = Math.ceil(affordable / 2);
  state.salvage -= cost;
  state.fuel += affordable;
  playRefitClank();
  announce(`Refuelled +${affordable} for ${cost} salvage.`, 'salvage');
  afterProgress();
}

function repairAtHarbor() {
  const mods = modifiers();
  const missing = Math.floor(mods.hullCap - state.hull);
  if (missing <= 0) { showToast(els, 'Hull already sound as a bell.'); return; }
  const affordable = Math.min(missing, Math.floor(state.salvage * 1.5));
  if (affordable <= 0) { showToast(els, 'No salvage to trade for repairs.'); return; }
  const cost = Math.ceil(affordable / 1.5);
  state.salvage -= cost;
  state.hull += affordable;
  playRefitClank();
  announce(`Shipwrights patched +${affordable} hull for ${cost} salvage.`, 'salvage');
  afterProgress();
}

function buyRefit(refitId) {
  const refit = REFITS.find((candidate) => candidate.id === refitId);
  if (!refit || state.mode !== 'harbor') return;
  if (state.refitsOwned.includes(refitId)) return;
  const previousTier = REFITS.find((r) => r.line === refit.line && r.tier === refit.tier - 1);
  if (previousTier && !state.refitsOwned.includes(previousTier.id)) {
    showToast(els, `${refit.name} needs ${previousTier.name} fitted first.`);
    return;
  }
  if (state.salvage < refit.cost) {
    showToast(els, `${refit.name} costs ${refit.cost} salvage — you hold ${state.salvage}.`);
    return;
  }
  state.salvage -= refit.cost;
  state.refitsOwned.push(refitId);
  const mods = modifiers();
  state.fuel = Math.min(state.fuel, mods.fuelCap);
  state.hull = Math.min(state.hull, mods.hullCap);
  playRefitClank();
  announce(`Refit fitted: ${refit.name} — ${refit.desc}.`, 'chart');
  afterProgress();
}

function plotCourseToSelected() {
  state.courseWorldId = state.selectedWorldId;
  const forecast = currentForecast();
  addLogEntry(state,
    `Course plotted to ${forecast.targetWorld.name}: ${forecast.leagues} leagues, ≈${forecast.fuel} fuel, ≈${forecast.days} days.`,
    'note');
  showToast(els, `Course plotted to ${forecast.targetWorld.name} — ${forecast.verdict}`, 3400);
  state.mode = 'flight';
  refreshPanels();
}

function toggleAutopilot() {
  if (state.courseWorldId === null || state.courseWorldId === undefined) {
    state.courseWorldId = state.selectedWorldId;
  }
  state.autopilot = !state.autopilot;
  showToast(els, state.autopilot
    ? `Autopilot riding toward ${catalog.worlds[state.courseWorldId].name}`
    : 'Helm is yours, Captain.');
  refreshPanels();
}

function runAction(actionId) {
  ensureAudioStarted();
  const actions = {
    scan: scanSurroundingSpace,
    land: landOrDockAtNearestWorld,
    liftoff: liftOffFromSurface,
    depart: departHarbor,
    survey: surveyNearestRoverSite,
    light: lightCurrentHarbor,
    refuel: refuelAtHarbor,
    repair: repairAtHarbor,
    plot: plotCourseToSelected,
    autopilot: toggleAutopilot,
    atlas: () => { state.mode = 'atlas'; refreshPanels(); },
    flight: () => { state.mode = 'flight'; refreshPanels(); },
    brake: () => { state.ship.vx *= 0.35; state.ship.vy *= 0.35; },
  };
  if (actions[actionId]) actions[actionId]();
}

function actionsForCurrentMode() {
  const nearest = nearestWorldToShip(state, catalog.worlds);
  if (state.mode === 'atlas') {
    return [
      { id: 'plot', label: `Plot course to ${catalog.worlds[state.selectedWorldId].name}`, primary: true },
      { id: 'scan', label: 'Scan (Q) · 3 fuel' },
      { id: 'flight', label: 'Return to flight (F)' },
      { id: 'autopilot', label: state.autopilot ? 'Autopilot: ON (G)' : 'Autopilot (G)' },
    ];
  }
  if (state.mode === 'surface') {
    return [
      { id: 'survey', label: 'Survey site (E)', primary: true },
      { id: 'liftoff', label: 'Lift off to orbit' },
      { id: 'atlas', label: 'Star Atlas (Tab)' },
    ];
  }
  if (state.mode === 'harbor') {
    const world = catalog.worlds[state.harborWorldId ?? state.selectedWorldId];
    const lit = state.harborsLit.includes(world.id);
    return [
      { id: 'light', label: lit ? '⚓ Lamp lit ✓' : 'Light harbor lamp · 40 salvage', primary: !lit, disabled: lit },
      { id: 'refuel', label: 'Refuel (1 salvage = 2 fuel)' },
      { id: 'repair', label: 'Repair hull' },
      { id: 'depart', label: 'Depart harbor', primary: lit },
    ];
  }
  const canLand = nearest.surfaceDistance <= 320;
  return [
    {
      id: 'land',
      label: canLand
        ? (nearest.world.isHarbor ? `Dock at ${nearest.world.harborName} (E)` : `Land on ${nearest.world.name} (E)`)
        : `Land — ${nearest.world.name} too far`,
      primary: canLand,
      disabled: !canLand,
    },
    { id: 'scan', label: 'Scan (Q) · 3 fuel' },
    { id: 'atlas', label: 'Star Atlas (Tab)' },
    { id: 'autopilot', label: state.autopilot ? 'Autopilot: ON (G)' : 'Autopilot (G)' },
  ];
}

// ---------------------------------------------------------------- physics

function updateFlightPhysics(dt) {
  const mods = modifiers();
  const ship = state.ship;
  let thrustX = 0;
  let thrustY = 0;
  if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) thrustX -= 1;
  if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) thrustX += 1;
  if (keysDown.has('KeyW') || keysDown.has('ArrowUp')) thrustY -= 1;
  if (keysDown.has('KeyS') || keysDown.has('ArrowDown')) thrustY += 1;

  if (pointer.down && state.mode === 'flight') {
    const flightView = makeFlightView(view.width, view.height, state);
    const target = screenToWorld(flightView, pointer.x, pointer.y);
    const dx = target.x - ship.x;
    const dy = target.y - ship.y;
    const length = Math.hypot(dx, dy);
    if (length > 30) {
      thrustX += dx / length;
      thrustY += dy / length;
    }
  }

  if (state.autopilot && state.courseWorldId !== null && state.courseWorldId !== undefined) {
    const target = catalog.worlds[state.courseWorldId];
    const dx = target.x - ship.x;
    const dy = target.y - ship.y;
    const distance = Math.hypot(dx, dy);
    if (distance < target.radius + 240) {
      state.autopilot = false;
      showToast(els, `Arrived off ${target.name} — press E to ${target.isHarbor ? 'dock' : 'land'}.`);
      addLogEntry(state, `Autopilot brought the ship off ${target.name}.`, 'note');
    } else {
      const desiredSpeed = Math.min(300, 90 + distance * 0.16);
      let desiredVx = (dx / distance) * desiredSpeed;
      let desiredVy = (dy / distance) * desiredSpeed;
      if (mods.smartAutopilot) {
        const tide = bestCurrentToward(catalog.currents, ship, target);
        if (tide && tide.alignment > 0.35 && tide.near.distance > 60) {
          desiredVx += (tide.near.point.x - ship.x) * 0.55;
          desiredVy += (tide.near.point.y - ship.y) * 0.55;
        }
      }
      thrustX += Math.max(-1, Math.min(1, (desiredVx - ship.vx) / 130));
      thrustY += Math.max(-1, Math.min(1, (desiredVy - ship.vy) / 130));
    }
  }

  const thrustLength = Math.hypot(thrustX, thrustY);
  ship.thrusting = thrustLength > 0.12 && state.fuel > 0;
  if (ship.thrusting) {
    const power = 168 * mods.thrust;
    ship.vx += (thrustX / thrustLength) * power * dt;
    ship.vy += (thrustY / thrustLength) * power * dt;
    const desiredAngle = Math.atan2(thrustY, thrustX);
    ship.angle = turnTowardAngle(ship.angle, desiredAngle, dt * 5.2);
    thrustTickTimer -= dt;
    if (thrustTickTimer <= 0) {
      playThrustTick();
      thrustTickTimer = 0.14;
    }
  } else if (Math.hypot(ship.vx, ship.vy) > 26) {
    ship.angle = turnTowardAngle(ship.angle, Math.atan2(ship.vy, ship.vx), dt * 2.4);
  }
  if (keysDown.has('Space')) {
    const brake = Math.exp(-2.4 * dt);
    ship.vx *= brake;
    ship.vy *= brake;
  }

  // Comet current: the tide itself pushes, shears or resists.
  const found = findCurrentAtShip(catalog.currents, ship);
  const status = classifyCurrentInteraction(found, ship);
  state.currentStatus = status;
  if (found) {
    const push = 104 * found.current.strength * mods.currentPush;
    ship.vx += found.tangent.x * push * dt;
    ship.vy += found.tangent.y * push * dt;
    // Gentle pull toward the ribbon's heart keeps riders aboard.
    ship.vx += (found.point.x - ship.x) * 0.34 * dt;
    ship.vy += (found.point.y - ship.y) * 0.34 * dt;
    if (status.kind === 'riding') {
      state.rideLeagues += Math.hypot(ship.vx, ship.vy) * dt / 10;
      if (mods.iceScoop) state.fuel = Math.min(mods.fuelCap, state.fuel + dt * 0.55);
    }
    const speed = Math.hypot(ship.vx, ship.vy);
    if (status.kind === 'crossing' && speed > 185) {
      state.hull -= (speed - 185) * 0.011 * mods.shearResist * dt * 8;
      if (groanCooldown <= 0) {
        playHullGroan();
        groanCooldown = 1.4;
        addLogEntry(state, `Shear tore at the hull crossing the ${found.current.name}.`, 'hazard');
      }
    }
  }

  // Fuel burn depends on what the tide is doing to you.
  if (ship.thrusting) {
    const tideFactor = status.kind === 'riding' ? 0.42
      : status.kind === 'fighting' ? 1.75
      : status.kind === 'crossing' ? 1.15 : 1;
    state.fuel = Math.max(0, state.fuel - 2.35 * mods.fuelThrift * tideFactor * dt);
  }

  // Gravity wells: planets bend your drift; the surface is unforgiving.
  for (const world of catalog.worlds) {
    const dx = world.x - ship.x;
    const dy = world.y - ship.y;
    const distance = Math.hypot(dx, dy);
    if (distance > world.radius * 2.9 || distance === 0) continue;
    const pull = world.gravity * 5200 / Math.max(180, distance);
    ship.vx += (dx / distance) * pull * dt;
    ship.vy += (dy / distance) * pull * dt;
    if (distance < world.radius + 30) {
      const impact = Math.hypot(ship.vx, ship.vy);
      const nx = -dx / distance;
      const ny = -dy / distance;
      ship.x = world.x + nx * (world.radius + 32);
      ship.y = world.y + ny * (world.radius + 32);
      const radial = ship.vx * nx + ship.vy * ny;
      ship.vx -= 1.55 * radial * nx;
      ship.vy -= 1.55 * radial * ny;
      ship.vx *= 0.72;
      ship.vy *= 0.72;
      if (impact > 120) {
        state.hull -= (impact - 120) * 0.05;
        playHullGroan();
        addLogEntry(state, `Scraped the upper airs of ${world.name}. Hull scarred.`, 'hazard');
      }
    }
    if (distance < world.radius + 300 && !state.worldsVisited.includes(world.id)) {
      state.worldsVisited.push(world.id);
      addLogEntry(state, `Came within sight of ${world.name} — ${world.weather}.`, 'note');
    }
  }

  // Storms shove and scour.
  const threat = stormThreatAtPoint(catalog.storms, ship.x, ship.y, visualTime);
  if (threat) {
    const dx = ship.x - threat.x;
    const dy = ship.y - threat.y;
    const distance = Math.max(40, Math.hypot(dx, dy));
    ship.vx += (-dy / distance) * 150 * threat.intensity * dt;
    ship.vy += (dx / distance) * 150 * threat.intensity * dt;
    state.hull -= 3.4 * threat.intensity * mods.stormResist * dt;
    state.morale = Math.max(0, state.morale - 0.55 * dt);
    if (groanCooldown <= 0) {
      playHullGroan();
      groanCooldown = 1.6;
      addLogEntry(state, `${threat.storm.name} is scouring the hull — ride out or brake clear!`, 'hazard');
    }
  }

  const drag = Math.exp(-0.07 * dt);
  ship.vx *= drag;
  ship.vy *= drag;
  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > 460) {
    ship.vx = ship.vx / speed * 460;
    ship.vy = ship.vy / speed * 460;
  }
  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;
  ship.x = Math.max(60, Math.min(4540, ship.x));
  ship.y = Math.max(60, Math.min(3340, ship.y));
}

function turnTowardAngle(current, target, maxStep) {
  let difference = target - current;
  while (difference > Math.PI) difference -= Math.PI * 2;
  while (difference < -Math.PI) difference += Math.PI * 2;
  return current + Math.max(-maxStep, Math.min(maxStep, difference));
}

function updateRoverPhysics(dt) {
  const mods = modifiers();
  const rover = state.rover;
  let drive = 0;
  if (keysDown.has('KeyA') || keysDown.has('ArrowLeft')) drive -= 1;
  if (keysDown.has('KeyD') || keysDown.has('ArrowRight')) drive += 1;
  if (drive !== 0) rover.facing = drive;
  const maxSpeed = 0.052 * mods.roverSpeed;
  rover.vx += drive * 0.16 * dt;
  rover.vx *= Math.exp(-3.2 * dt);
  rover.vx = Math.max(-maxSpeed, Math.min(maxSpeed, rover.vx));
  rover.track = Math.max(0.02, Math.min(0.98, rover.track + rover.vx * dt));
  if ((keysDown.has('KeyW') || keysDown.has('ArrowUp') || keysDown.has('Space')) && rover.hop <= 0.5) {
    rover.hopVelocity = 235 * (0.85 + mods.roverSpeed * 0.22);
  }
  if (rover.hopVelocity !== 0 || rover.hop > 0) {
    rover.hop += rover.hopVelocity * dt;
    rover.hopVelocity -= 620 * dt;
    if (rover.hop <= 0) {
      rover.hop = 0;
      rover.hopVelocity = 0;
    }
  }
}

function updateVoyageClock(dt) {
  const mods = modifiers();
  const dayRate = state.mode === 'flight' ? dt / 16
    : state.mode === 'surface' ? dt / 34
    : dt / 70; // atlas and harbor are thinking time
  state.day += dayRate;
  state.morale = Math.max(0, state.morale - dt * 0.011 * mods.moraleDrain
    * (state.mode === 'harbor' ? -2.2 : 1));
  if (state.mode === 'harbor') state.morale = Math.min(100, state.morale);
  if (state.scanPulse) {
    state.scanPulse.age += dt;
    if (state.scanPulse.age > 1.2) state.scanPulse = null;
  }
  groanCooldown = Math.max(0, groanCooldown - dt);
}

// ---------------------------------------------------------------- overlays

const overlay = document.getElementById('overlay');
const overlayTitle = document.getElementById('overlay-title');
const overlayBody = document.getElementById('overlay-body');
const overlayPrimary = document.getElementById('overlay-primary');

function showHelpOverlay() {
  state.helpOpen = true;
  state.paused = true;
  overlayTitle.textContent = 'How to ride the tides';
  overlayBody.innerHTML = `
    <p><b>The voyage:</b> recover <b>12 tide charts</b> and light <b>8 harbor lamps</b>
    across 36 worlds, 144 sites and 72 discoveries — within <b>60 days</b>.</p>
    <h3>Comet currents are the road</h3>
    <ul>
      <li><b>Ride</b> a teal ribbon with its chevrons: free speed, thrifty fuel.</li>
      <li><b>Cross</b> it fast and the shear tears your hull. Cross slow, or brake first.</li>
      <li><b>Fight</b> it and every league costs double fuel. The atlas forecast warns you.</li>
    </ul>
    <h3>Controls</h3>
    <ul>
      <li><b>WASD / arrows</b> thrust (drift is real) · <b>hold mouse</b> to steer · <b>Space</b> brake</li>
      <li><b>Q</b> scan — reveals sites, hazards, charts and shortcuts</li>
      <li><b>E</b> land, dock or survey · <b>Tab</b> star atlas · <b>G</b> autopilot · <b>wheel</b> zoom</li>
      <li>On the surface: <b>A/D</b> drive the rover, <b>W</b> hop, <b>E</b> survey each site</li>
      <li><b>P</b> pause · <b>H</b> help · <b>M</b> sound · <b>F5/F9</b> save/load</li>
    </ul>
    <h3>Harbor life</h3>
    <p>Light lamps for 40 salvage, trade salvage for fuel and repairs, and fit
    <b>24 refits</b> — sails, tanks, engines, hull, scanner, rover, crew and chart room.
    Contracts on the board pay for scans, charts, rides and far reaches.</p>`;
  overlayPrimary.textContent = 'Return to the currents';
  overlay.hidden = false;
}

function showPauseOverlay() {
  overlayTitle.textContent = 'Becalmed — paused';
  overlayBody.innerHTML = `<p>Day ${Math.floor(state.day)} of 60 · ${state.chartsRecovered.length}/12 charts ·
    ${state.harborsLit.length}/8 harbors lit · codex ${state.discoveriesFound.length}/72 discoveries.</p>
    <p>The tides wait for no one — but they will wait for you, Captain.</p>`;
  overlayPrimary.textContent = 'Resume the voyage';
  overlay.hidden = false;
}

function showOutcomeOverlay(outcome) {
  overlayTitle.textContent = outcome === 'win' ? '⚓ THE ATLAS IS LIT' : 'The voyage ends';
  overlayBody.innerHTML = `
    <p>${state.outcomeReason}</p>
    <ul>
      <li>Days sailed: <b>${Math.min(60, Math.floor(state.day))}</b></li>
      <li>Tide charts: <b>${state.chartsRecovered.length}/12</b> · Harbors lit: <b>${state.harborsLit.length}/8</b></li>
      <li>Discoveries logged: <b>${state.discoveriesFound.length}/72</b> · Sites surveyed: <b>${state.sitesSurveyed.length}/144</b></li>
      <li>Leagues ridden on comet currents: <b>${Math.round(state.rideLeagues)}</b> · Refits fitted: <b>${state.refitsOwned.length}/24</b></li>
    </ul>`;
  overlayPrimary.textContent = 'Sail again';
  overlay.hidden = false;
}

function closeOverlay() {
  overlay.hidden = true;
  state.helpOpen = false;
  if (state.outcome) {
    restartVoyage();
    return;
  }
  state.paused = false;
}

function restartVoyage() {
  state = createNewVoyage(catalog.worlds);
  outcomeShown = false;
  overlay.hidden = true;
  showToast(els, 'A new voyage: 12 charts, 8 harbors, 60 days. Ride the tides!', 3400);
  refreshPanels();
}

// ---------------------------------------------------------------- panels

function refreshPanels() {
  const mods = modifiers();
  renderResourceChips(els, state, mods);
  renderObjectiveCard(els, state);
  renderContextCard(
    els, state, catalog, mods,
    state.mode === 'atlas' ? currentForecast() : null,
    nearestWorldToShip(state, catalog.worlds),
    { buyRefit },
  );
  renderActionBar(els, actionsForCurrentMode(), { runAction });
  // Three log lines fill the panel beside a four-button action bar;
  // the surface bar has three buttons, so it shows a fourth line.
  renderDiscoveryLog(els, state, state.mode === 'surface' ? 4 : 3);
  renderCurrentReadout(els, state);
  renderModeButtons(els, state);
}

// ---------------------------------------------------------------- input

window.addEventListener('keydown', (event) => {
  ensureAudioStarted();
  if (event.code === 'Tab') event.preventDefault();
  if (event.code === 'Space') event.preventDefault();
  if (event.code === 'F5') {
    event.preventDefault();
    showToast(els, saveVoyageToBrowser(state) ? 'Voyage saved to the chart room.' : 'Save failed in this browser.');
    return;
  }
  if (event.code === 'F9') {
    event.preventDefault();
    const loaded = loadVoyageFromBrowser(catalog.worlds);
    if (loaded) {
      state = loaded;
      outcomeShown = Boolean(state.outcome);
      showToast(els, 'Saved voyage restored.');
      refreshPanels();
    } else {
      showToast(els, 'No saved voyage found.');
    }
    return;
  }
  if (event.repeat) { keysDown.add(event.code); return; }
  keysDown.add(event.code);

  if (event.code === 'KeyH') { showHelpOverlay(); return; }
  if (event.code === 'KeyM') {
    const muted = toggleAudioMuted();
    els.soundButton.textContent = muted ? 'Sound off' : 'Sound on';
    return;
  }
  if (event.code === 'KeyP' || event.code === 'Escape') {
    if (!overlay.hidden) { closeOverlay(); return; }
    state.paused = !state.paused;
    if (state.paused) showPauseOverlay();
    return;
  }
  if (state.paused || state.outcome) return;

  if (event.code === 'Tab') {
    state.mode = state.mode === 'atlas' ? 'flight' : 'atlas';
    refreshPanels();
  } else if (event.code === 'KeyF') {
    state.mode = 'flight';
    refreshPanels();
  } else if (event.code === 'KeyL') {
    if (state.mode === 'flight') landOrDockAtNearestWorld();
    else if (state.surfaceWorldId !== null) { state.mode = 'surface'; refreshPanels(); }
  } else if (event.code === 'KeyB') {
    if (state.mode === 'flight') landOrDockAtNearestWorld();
    else if (state.harborWorldId !== null) { state.mode = 'harbor'; refreshPanels(); }
  } else if (event.code === 'KeyQ') {
    scanSurroundingSpace();
  } else if (event.code === 'KeyE') {
    if (state.mode === 'flight' || state.mode === 'atlas') landOrDockAtNearestWorld();
    else if (state.mode === 'surface') surveyNearestRoverSite();
    else if (state.mode === 'harbor') lightCurrentHarbor();
  } else if (event.code === 'KeyG') {
    toggleAutopilot();
  } else if (event.code === 'Equal' || event.code === 'NumpadAdd') {
    state.zoom = Math.min(1.5, state.zoom * 1.12);
  } else if (event.code === 'Minus' || event.code === 'NumpadSubtract') {
    state.zoom = Math.max(0.62, state.zoom / 1.12);
  }
});
window.addEventListener('keyup', (event) => keysDown.delete(event.code));
window.addEventListener('blur', () => { keysDown.clear(); pointer.down = false; });

canvas.addEventListener('pointerdown', (event) => {
  ensureAudioStarted();
  pointer.down = true;
  pointer.x = event.clientX;
  pointer.y = event.clientY;
  if (state.mode === 'atlas' && lastAtlasTransform) {
    let best = null;
    let bestDistance = 64;
    for (const world of catalog.worlds) {
      const screen = lastAtlasTransform.toAtlas(world.x, world.y);
      const distance = Math.hypot(screen.x - event.clientX, screen.y - event.clientY);
      if (distance < bestDistance) {
        bestDistance = distance;
        best = world;
      }
    }
    if (best) {
      state.selectedWorldId = best.id;
      playScanPing();
      refreshPanels();
    }
  } else if (state.mode === 'flight') {
    const flightView = makeFlightView(view.width, view.height, state);
    const worldPoint = screenToWorld(flightView, event.clientX, event.clientY);
    for (const world of catalog.worlds) {
      if (Math.hypot(world.x - worldPoint.x, world.y - worldPoint.y) < world.radius + 30) {
        state.selectedWorldId = world.id;
        showToast(els, `${world.name} selected — Tab for the atlas forecast.`);
        refreshPanels();
        break;
      }
    }
  }
});
canvas.addEventListener('pointermove', (event) => {
  pointer.x = event.clientX;
  pointer.y = event.clientY;
});
window.addEventListener('pointerup', () => { pointer.down = false; });
canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  state.zoom = Math.max(0.62, Math.min(1.5, state.zoom * (event.deltaY < 0 ? 1.09 : 0.92)));
}, { passive: false });

document.querySelectorAll('#mode-bar button').forEach((button) => {
  button.addEventListener('click', () => {
    ensureAudioStarted();
    const mode = button.dataset.mode;
    if (mode === 'surface' && state.mode === 'flight') { landOrDockAtNearestWorld(); return; }
    if (mode === 'harbor' && state.mode === 'flight') { landOrDockAtNearestWorld(); return; }
    if (mode === 'surface' && state.surfaceWorldId === null) {
      showToast(els, 'Land on a world first (fly close, press E).');
      return;
    }
    if (mode === 'harbor' && state.harborWorldId === null) {
      showToast(els, 'Dock at a harbor world first (fly close, press E).');
      return;
    }
    state.mode = mode;
    refreshPanels();
  });
});
document.getElementById('btn-save').addEventListener('click', () => {
  showToast(els, saveVoyageToBrowser(state) ? 'Voyage saved to the chart room.' : 'Save failed in this browser.');
});
document.getElementById('btn-load').addEventListener('click', () => {
  const loaded = loadVoyageFromBrowser(catalog.worlds);
  if (loaded) {
    state = loaded;
    outcomeShown = Boolean(state.outcome);
    showToast(els, 'Saved voyage restored.');
    refreshPanels();
  } else {
    showToast(els, 'No saved voyage found.');
  }
});
els.soundButton.addEventListener('click', () => {
  ensureAudioStarted();
  const muted = toggleAudioMuted();
  els.soundButton.textContent = muted ? 'Sound off' : 'Sound on';
});
document.getElementById('btn-help').addEventListener('click', showHelpOverlay);
overlayPrimary.addEventListener('click', closeOverlay);
document.getElementById('overlay-restart').addEventListener('click', restartVoyage);

// ---------------------------------------------------------------- showcase
// A mid-voyage state used for the entry screenshots (?shot=cover etc.):
// the same live simulation, simply sailed further along.

function loadShowcaseVoyage(scene) {
  state.day = 23;
  state.fuel = 86;
  state.hull = 88;
  state.morale = 76;
  state.salvage = 214;
  state.chartsRecovered = [0, 4, 8, 10, 13];
  state.harborsLit = [2, 7, 11];
  state.worldsScanned = [0, 1, 2, 3, 4, 7, 8, 9, 10, 13, 14, 16];
  state.worldsVisited = [0, 1, 2, 4, 5, 6, 7, 8, 11, 13, 14];
  state.refitsOwned = ['sail-1', 'tank-1', 'scan-1', 'rover-1', 'crew-1'];
  state.discoveriesFound = [];
  state.sitesSurveyed = [];
  for (const worldId of [0, 2, 4, 7, 8, 9, 11, 13, 14]) {
    for (const discovery of catalog.worlds[worldId].discoveries) {
      state.discoveriesFound.push(discovery.id);
      state.sitesSurveyed.push(`${worldId}:${discovery.siteIndex}`);
    }
  }
  state.sitesSurveyed.push('0:2', '4:2', '8:2', '10:2', '13:2', '2:3', '11:3');
  state.rideLeagues = 1240;
  state.salvageBanked = 640;
  state.log = [
    { day: 23, kind: 'chart', text: '◆ Tide chart recovered — Ithaca of Tides (5/12). The ink still glows.' },
    { day: 22, kind: 'note', text: 'Discovery: Ithaca of Tides: a river flowing uphill to the sky.' },
    { day: 21, kind: 'chart', text: '⚓ Harbor lit — Gloamharbor (3/8). Bells across the dark.' },
    { day: 20, kind: 'salvage', text: '+42 salvage — rich pickings in the comet wreck.' },
    { day: 19, kind: 'note', text: 'Rode the Vesperine–Calderra current for 96 leagues, fuel barely touched.' },
  ];

  if (scene === 'cover') {
    const current = catalog.currents[0]; // Vesperine → Calderra
    const point = pointOnCurrent(current, 0.40);
    const tangent = tangentOnCurrent(current, 0.40);
    state.mode = 'flight';
    state.ship.x = point.x;
    state.ship.y = point.y;
    state.ship.vx = tangent.x * 190;
    state.ship.vy = tangent.y * 190;
    state.ship.angle = Math.atan2(tangent.y, tangent.x);
    state.ship.thrusting = true;
    state.selectedWorldId = 0;
    state.courseWorldId = 1;
    state.autopilot = false;
    state.zoom = 0.74;
    state.currentStatus = {
      kind: 'riding',
      label: `RIDING ${current.name}`,
      strength: current.strength,
    };
  } else if (scene === 'atlas') {
    state.mode = 'atlas';
    const home = catalog.worlds[7];
    state.ship.x = home.x + 330;
    state.ship.y = home.y + 205;
    state.ship.vx = 60;
    state.ship.vy = -20;
    state.ship.angle = -0.3;
    state.selectedWorldId = 17;
    state.courseWorldId = 17;
  } else if (scene === 'surface') {
    state.mode = 'surface';
    state.surfaceWorldId = 13;
    state.selectedWorldId = 13;
    const site = catalog.worlds[13].sites[1];
    state.rover = {
      track: site.track - 0.045, vx: 0.012, hop: 0, hopVelocity: 0,
      facing: 1, wheelAngle: 1.2, slope: 0,
    };
    // This world's first discovery is found; the second waits ahead.
    state.discoveriesFound = state.discoveriesFound.filter((id) => id !== 'd13-1');
    state.discoveriesFound.push('d15-0');
    state.sitesSurveyed = state.sitesSurveyed.filter((id) => id !== '13:1');
  } else if (scene === 'harbor') {
    state.mode = 'harbor';
    state.harborWorldId = 11;
    state.selectedWorldId = 11;
    const world = catalog.worlds[11];
    state.ship.x = world.x + world.radius + 190;
    state.ship.y = world.y - 110;
  }
  refreshPanels();
}

// ---------------------------------------------------------------- loop

function resizeCanvasToWindow() {
  const ratio = Math.min(2, window.devicePixelRatio || 1);
  view = { width: window.innerWidth, height: window.innerHeight };
  canvas.width = Math.round(view.width * ratio);
  canvas.height = Math.round(view.height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
}
window.addEventListener('resize', resizeCanvasToWindow);
resizeCanvasToWindow();

const showcaseScene = new URLSearchParams(window.location.search).get('shot');
if (showcaseScene) loadShowcaseVoyage(showcaseScene);
else {
  refreshPanels();
  showToast(els, 'Recover 12 tide charts · light 8 harbors · 60 days. Ride the comet currents!', 4200);
}

let lastTimestamp = performance.now();
function gameLoop(timestamp) {
  const dt = Math.min(0.033, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  visualTime += dt;

  if (!state.paused && !state.outcome) {
    if (state.mode === 'flight') updateFlightPhysics(dt);
    else if (state.mode === 'surface') updateRoverPhysics(dt);
    updateVoyageClock(dt);
    const outcome = judgeVoyageOutcome(state);
    if (outcome && !outcomeShown) {
      outcomeShown = true;
      showOutcomeOverlay(outcome);
    }
  }

  const flightView = makeFlightView(view.width, view.height, state);
  if (state.mode === 'atlas') {
    lastAtlasTransform = drawAtlasScene(ctx, flightView, state, catalog, modifiers(), currentForecast(), visualTime);
  } else if (state.mode === 'surface') {
    drawSurfaceScene(ctx, flightView, state, catalog, visualTime);
  } else if (state.mode === 'harbor') {
    drawHarborScene(ctx, flightView, state, catalog, visualTime);
  } else {
    drawFlightScene(ctx, flightView, state, catalog, modifiers(), visualTime);
  }

  panelTimer -= dt;
  if (panelTimer <= 0) {
    panelTimer = 0.22;
    refreshPanels();
  }
  requestAnimationFrame(gameLoop);
}
requestAnimationFrame(gameLoop);

// Exposed for local playtesting and automated QA of the real game state.
window.__tideborne = {
  get state() { return state; },
  catalog,
  runAction,
  scanSurroundingSpace,
  landOrDockAtNearestWorld,
  surveyNearestRoverSite,
  lightCurrentHarbor,
  buyRefit,
  restartVoyage,
  loadShowcaseVoyage,
};
