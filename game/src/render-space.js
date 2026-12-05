// render-space.js — the engraved deep-space atlas look: ink navy,
// ivory, copper and luminous teal. Huge banded planets with rings and
// moons, comet-current ribbons as focal lines, spiral storms, the
// survey ship, the star atlas and the harbor station.

import { makeSeededRandom, MAP_WIDTH, MAP_HEIGHT } from './catalog.js';
import { pointOnCurrent, tangentOnCurrent, stormPositionAt } from './currents.js';

export const INK = '#071426';
export const IVORY = '#f4ead2';
export const COPPER = '#d9904f';
export const COPPER_BRIGHT = '#f0b26b';
export const TEAL = '#39e6c3';

const starRandom = makeSeededRandom(4242);
const STARS = Array.from({ length: 420 }, () => ({
  x: starRandom(), y: starRandom(),
  size: 0.6 + starRandom() * 1.9,
  layer: Math.floor(starRandom() * 3),
  twinkle: starRandom() * Math.PI * 2,
}));
const NEBULAE = Array.from({ length: 14 }, (_, i) => ({
  x: starRandom() * MAP_WIDTH, y: starRandom() * MAP_HEIGHT,
  radius: 320 + starRandom() * 520,
  teal: i % 2 === 0,
}));

export function makeFlightView(canvasWidth, canvasHeight, state) {
  const panelReserve = canvasWidth > 720 ? 356 : 0;
  return {
    width: canvasWidth,
    height: canvasHeight,
    centerX: (canvasWidth - panelReserve) / 2,
    // On phones the panel is a bottom sheet, so sail in the upper sky.
    centerY: canvasWidth > 720 ? canvasHeight / 2 + 8 : canvasHeight * 0.33,
    cameraX: state.ship.x,
    cameraY: state.ship.y,
    zoom: state.zoom,
  };
}

export function worldToScreen(view, x, y) {
  return {
    x: view.centerX + (x - view.cameraX) * (view.zoomX ?? view.zoom),
    y: view.centerY + (y - view.cameraY) * (view.zoomY ?? view.zoom),
  };
}

export function screenToWorld(view, x, y) {
  return {
    x: view.cameraX + (x - view.centerX) / view.zoom,
    y: view.cameraY + (y - view.centerY) / view.zoom,
  };
}

function drawInkSky(ctx, view, time) {
  const gradient = ctx.createLinearGradient(0, 0, 0, view.height);
  gradient.addColorStop(0, '#0a1f3d');
  gradient.addColorStop(0.55, INK);
  gradient.addColorStop(1, '#040d1c');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, view.width, view.height);

  // Nebula washes drifting slower than the ship (parallax).
  for (const nebula of NEBULAE) {
    const x = view.centerX + (nebula.x - view.cameraX * 0.35 - MAP_WIDTH * 0.32) * view.zoom * 0.8;
    const y = view.centerY + (nebula.y - view.cameraY * 0.35 - MAP_HEIGHT * 0.32) * view.zoom * 0.8;
    if (x < -700 || x > view.width + 700 || y < -700 || y > view.height + 700) continue;
    const wash = ctx.createRadialGradient(x, y, 0, x, y, nebula.radius);
    wash.addColorStop(0, nebula.teal ? 'rgba(27,156,134,0.16)' : 'rgba(217,144,79,0.12)');
    wash.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = wash;
    ctx.beginPath();
    ctx.arc(x, y, nebula.radius, 0, Math.PI * 2);
    ctx.fill();
  }

  // Engraved graticule: vast compass circles centred on the atlas heart.
  const heart = worldToScreen(view, MAP_WIDTH / 2, MAP_HEIGHT / 2);
  ctx.strokeStyle = 'rgba(216,201,163,0.07)';
  ctx.lineWidth = 1;
  for (const radius of [420, 840, 1260, 1680, 2100]) {
    ctx.beginPath();
    ctx.arc(heart.x, heart.y, radius * view.zoom, 0, Math.PI * 2);
    ctx.stroke();
  }

  for (const star of STARS) {
    const parallax = [0.12, 0.3, 0.55][star.layer];
    const spanX = view.width + 80;
    const spanY = view.height + 80;
    let x = (star.x * spanX - view.cameraX * parallax * view.zoom) % spanX;
    let y = (star.y * spanY - view.cameraY * parallax * view.zoom) % spanY;
    if (x < -40) x += spanX;
    if (y < -40) y += spanY;
    const alpha = 0.35 + star.layer * 0.22 + Math.sin(time * 1.6 + star.twinkle) * 0.14;
    ctx.fillStyle = star.layer === 2 ? `rgba(244,234,210,${alpha})` : `rgba(157,184,255,${alpha})`;
    ctx.beginPath();
    ctx.arc(x, y, star.size, 0, Math.PI * 2);
    ctx.fill();
    if (star.layer === 2 && star.size > 2.1) {
      ctx.strokeStyle = `rgba(244,234,210,${alpha * 0.55})`;
      ctx.beginPath();
      ctx.moveTo(x - 7, y); ctx.lineTo(x + 7, y);
      ctx.moveTo(x, y - 7); ctx.lineTo(x, y + 7);
      ctx.stroke();
    }
  }
}

function traceCurrentPath(ctx, view, current) {
  ctx.beginPath();
  for (let i = 0; i <= 36; i++) {
    const point = pointOnCurrent(current, i / 36);
    const screen = worldToScreen(view, point.x, point.y);
    if (i === 0) ctx.moveTo(screen.x, screen.y);
    else ctx.lineTo(screen.x, screen.y);
  }
}

export function drawCometCurrentRibbon(ctx, view, current, time, emphasis = 1) {
  const a = worldToScreen(view, current.ax, current.ay);
  const b = worldToScreen(view, current.bx, current.by);
  if (Math.max(a.x, b.x) < -260 || Math.min(a.x, b.x) > view.width + 260
    || Math.max(a.y, b.y) < -260 || Math.min(a.y, b.y) > view.height + 260) return;

  ctx.lineCap = 'round';
  // Outer glow, luminous body, bright core, copper banks.
  const layers = [
    { width: current.width * 1.9, style: `rgba(27,156,134,${0.10 * emphasis})` },
    { width: current.width * 1.15, style: `rgba(57,230,195,${0.16 * emphasis})` },
    { width: current.width * 0.55, style: `rgba(57,230,195,${0.30 * emphasis})` },
    { width: 5, style: `rgba(190,255,238,${0.75 * emphasis})` },
  ];
  for (const layer of layers) {
    traceCurrentPath(ctx, view, current);
    ctx.strokeStyle = layer.style;
    ctx.lineWidth = Math.max(1.5, layer.width * view.zoom);
    ctx.setLineDash([]);
    ctx.stroke();
  }
  // Flowing dashes show the direction of the tide.
  traceCurrentPath(ctx, view, current);
  ctx.strokeStyle = `rgba(244,234,210,${0.5 * emphasis})`;
  ctx.lineWidth = Math.max(1.5, 3 * view.zoom);
  ctx.setLineDash([16, 30]);
  ctx.lineDashOffset = -time * 90 * current.flowSign;
  ctx.stroke();
  ctx.setLineDash([]);

  // Chevron arrows riding the flow.
  ctx.fillStyle = `rgba(190,255,238,${0.85 * emphasis})`;
  for (let i = 0; i < 5; i++) {
    const t = ((i / 5 + time * 0.028 * current.flowSign) % 1 + 1) % 1;
    const point = pointOnCurrent(current, t);
    const tangent = tangentOnCurrent(current, t);
    const screen = worldToScreen(view, point.x, point.y);
    const angle = Math.atan2(tangent.y, tangent.x);
    const size = 11 * view.zoom * emphasis;
    ctx.save();
    ctx.translate(screen.x, screen.y);
    ctx.rotate(angle);
    ctx.beginPath();
    ctx.moveTo(size, 0);
    ctx.lineTo(-size * 0.7, -size * 0.62);
    ctx.lineTo(-size * 0.25, 0);
    ctx.lineTo(-size * 0.7, size * 0.62);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

export function drawEngravedPlanet(ctx, x, y, radius, world, time, options = {}) {
  const [deep, band, accent, rim] = world.palette;
  // Atmosphere halo.
  const halo = ctx.createRadialGradient(x, y, radius * 0.9, x, y, radius * 1.5);
  halo.addColorStop(0, 'rgba(0,0,0,0)');
  halo.addColorStop(0.72, `${rim}2e`);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(x, y, radius * 1.5, 0, Math.PI * 2);
  ctx.fill();

  // Ring, far side first.
  if (world.ringed) drawPlanetRing(ctx, x, y, radius, true);

  // Sphere with light from the upper left.
  const sphere = ctx.createRadialGradient(
    x - radius * 0.45, y - radius * 0.5, radius * 0.1,
    x, y, radius * 1.12,
  );
  sphere.addColorStop(0, accent);
  sphere.addColorStop(0.38, band);
  sphere.addColorStop(0.78, deep);
  sphere.addColorStop(1, '#04101f');
  ctx.fillStyle = sphere;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();

  // Latitude bands + engraved hatching, clipped to the disc.
  ctx.save();
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.clip();
  for (let i = 0; i < 7; i++) {
    const bandY = y - radius + (i + 0.5) * (radius * 2 / 7)
      + Math.sin(world.bandSeed + i * 1.7) * radius * 0.05;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(244,234,210,0.13)' : 'rgba(4,16,31,0.20)';
    ctx.beginPath();
    ctx.ellipse(x, bandY, radius * 1.02, radius * 0.13, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // Great storm oval.
  const ovalX = x + radius * 0.34;
  const ovalY = y + radius * 0.22;
  ctx.fillStyle = 'rgba(240,178,107,0.5)';
  ctx.beginPath();
  ctx.ellipse(ovalX, ovalY, radius * 0.26, radius * 0.13, -0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(244,234,210,0.45)';
  ctx.lineWidth = Math.max(1, radius * 0.014);
  ctx.stroke();
  // Continents of light: a few soft blotches.
  const blotchRandom = makeSeededRandom(world.id * 131 + 7);
  for (let i = 0; i < 9; i++) {
    const bx = x + (blotchRandom() - 0.5) * radius * 1.5;
    const by = y + (blotchRandom() - 0.5) * radius * 1.5;
    ctx.fillStyle = i % 2 ? 'rgba(244,234,210,0.10)' : 'rgba(4,16,31,0.16)';
    ctx.beginPath();
    ctx.ellipse(bx, by, radius * (0.1 + blotchRandom() * 0.2), radius * 0.07, blotchRandom() * 3, 0, Math.PI * 2);
    ctx.fill();
  }
  // Terminator shadow on the night side.
  const shadow = ctx.createLinearGradient(x - radius * 0.2, y, x + radius, y + radius * 0.3);
  shadow.addColorStop(0, 'rgba(2,8,18,0)');
  shadow.addColorStop(1, 'rgba(2,8,18,0.62)');
  ctx.fillStyle = shadow;
  ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
  // Engraved latitude arcs.
  ctx.strokeStyle = 'rgba(244,234,210,0.16)';
  ctx.lineWidth = 1;
  for (const frac of [-0.62, -0.3, 0, 0.3, 0.62]) {
    ctx.beginPath();
    ctx.ellipse(x, y + radius * frac, radius * Math.sqrt(1 - frac * frac), radius * 0.16, 0, 0.15, Math.PI - 0.15);
    ctx.stroke();
  }
  ctx.restore();

  // Rim light + copper equator tick marks.
  ctx.strokeStyle = rim;
  ctx.globalAlpha = 0.75;
  ctx.lineWidth = Math.max(1.5, radius * 0.02);
  ctx.beginPath();
  ctx.arc(x, y, radius, Math.PI * 0.65, Math.PI * 1.55);
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(217,144,79,0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(x, y, radius + 5, 0, Math.PI * 2);
  ctx.stroke();

  if (world.ringed) drawPlanetRing(ctx, x, y, radius, false);

  // Moons on slow orbits.
  for (let i = 0; i < world.moonCount; i++) {
    const orbit = radius * (1.55 + i * 0.42);
    const angle = time * (0.05 + i * 0.023) + world.id + i * 2.4;
    const mx = x + Math.cos(angle) * orbit;
    const my = y + Math.sin(angle) * orbit * 0.42;
    ctx.strokeStyle = 'rgba(216,201,163,0.18)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.ellipse(x, y, orbit, orbit * 0.42, 0, 0, Math.PI * 2);
    ctx.stroke();
    const moonRadius = Math.max(5, radius * 0.11);
    const moonGradient = ctx.createRadialGradient(mx - 3, my - 3, 1, mx, my, moonRadius);
    moonGradient.addColorStop(0, IVORY);
    moonGradient.addColorStop(1, '#8a7a5c');
    ctx.fillStyle = moonGradient;
    ctx.beginPath();
    ctx.arc(mx, my, moonRadius, 0, Math.PI * 2);
    ctx.fill();
  }

  if (options.harborLit) {
    // A lit harbor lamp: warm beacon + halo at the planet's shoulder.
    const lx = x + radius * 0.72;
    const ly = y - radius * 0.72;
    const lamp = ctx.createRadialGradient(lx, ly, 0, lx, ly, 46);
    lamp.addColorStop(0, 'rgba(255,214,140,0.95)');
    lamp.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = lamp;
    ctx.beginPath();
    ctx.arc(lx, ly, 46, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9b8';
    ctx.beginPath();
    ctx.arc(lx, ly, 5, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawPlanetRing(ctx, x, y, radius, farSide) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(-0.32);
  const start = farSide ? Math.PI : 0;
  const end = farSide ? Math.PI * 2 : Math.PI;
  const bands = [
    { rx: radius * 1.85, width: radius * 0.16, style: 'rgba(240,178,107,0.30)' },
    { rx: radius * 1.68, width: radius * 0.10, style: 'rgba(244,234,210,0.42)' },
    { rx: radius * 1.52, width: radius * 0.07, style: 'rgba(57,230,195,0.34)' },
    { rx: radius * 1.38, width: radius * 0.05, style: 'rgba(217,144,79,0.5)' },
  ];
  for (const band of bands) {
    ctx.strokeStyle = band.style;
    ctx.lineWidth = Math.max(1.5, band.width);
    ctx.beginPath();
    ctx.ellipse(0, 0, band.rx, band.rx * 0.30, 0, start, end);
    ctx.stroke();
  }
  ctx.restore();
}

export function drawWorldLabelPlate(ctx, x, y, world, state, modifiers, view = null) {
  const scanned = state.worldsScanned.includes(world.id);
  const visited = state.worldsVisited.includes(world.id);
  const chartKnown = world.hasChart && (scanned || modifiers.chartsMarked || modifiers.atlasComplete);
  const chartTaken = state.chartsRecovered.includes(world.id);
  const tags = [];
  if (world.isHarbor) tags.push(state.harborsLit.includes(world.id) ? '⚓ HARBOR LIT' : '⚓ HARBOR DARK');
  if (chartKnown && !chartTaken) tags.push('◆ TIDE CHART');
  if (chartTaken) tags.push('◆ CHART RECOVERED');
  tags.push(scanned || visited ? `${world.sites.length} sites · ${world.weather}` : 'unscanned — press Q');
  const title = world.name;
  const subtitle = tags.join('  ·  ');
  ctx.font = '700 21px Georgia, serif';
  const titleWidth = ctx.measureText(title).width;
  ctx.font = '700 13px "Segoe UI", sans-serif';
  const subWidth = ctx.measureText(subtitle).width;
  const width = Math.max(titleWidth, subWidth) + 28;
  const height = 52;
  // Keep the whole plate inside the play area: never under the side
  // panel, the top bar or the bottom bar.
  const playRight = view ? view.width - (view.width > 720 ? 356 : 0) - 8 : x + width / 2;
  const playBottom = view ? view.height - 58 : y + height;
  const left = Math.max(8, Math.min(x - width / 2, playRight - width));
  const top = Math.max(72, Math.min(y, playBottom - height));
  const centerX = left + width / 2;
  ctx.fillStyle = 'rgba(5,18,36,0.88)';
  ctx.strokeStyle = COPPER;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(left, top, width, height, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = TEAL;
  ctx.fillRect(left, top, 4, height);
  ctx.textAlign = 'center';
  ctx.fillStyle = IVORY;
  ctx.font = '700 21px Georgia, serif';
  ctx.fillText(title, centerX, top + 24);
  ctx.fillStyle = COPPER_BRIGHT;
  ctx.font = '700 13px "Segoe UI", sans-serif';
  ctx.fillText(subtitle, centerX, top + 43);
  ctx.textAlign = 'left';
}

export function drawSurveyShip(ctx, x, y, angle, thrusting, time, scale = 1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(scale, scale);
  // Engine flame.
  if (thrusting) {
    const flame = 30 + Math.sin(time * 31) * 8 + Math.random() * 7;
    const flameGradient = ctx.createLinearGradient(-30, 0, -30 - flame, 0);
    flameGradient.addColorStop(0, 'rgba(255,233,184,0.95)');
    flameGradient.addColorStop(0.4, 'rgba(240,178,107,0.8)');
    flameGradient.addColorStop(1, 'rgba(57,230,195,0)');
    ctx.fillStyle = flameGradient;
    ctx.beginPath();
    ctx.moveTo(-29, -7);
    ctx.lineTo(-30 - flame, 0);
    ctx.lineTo(-29, 7);
    ctx.closePath();
    ctx.fill();
  }
  // Comet-sail fins (teal, swept back like a tail).
  ctx.fillStyle = 'rgba(27,156,134,0.9)';
  ctx.strokeStyle = TEAL;
  ctx.lineWidth = 1.6;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(-6, side * 8);
    ctx.lineTo(-38, side * 34);
    ctx.lineTo(-44, side * 18);
    ctx.lineTo(-22, side * 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(190,255,238,0.55)';
    ctx.beginPath();
    ctx.moveTo(-10, side * 9);
    ctx.lineTo(-36, side * 29);
    ctx.stroke();
    ctx.strokeStyle = TEAL;
  }
  // Ivory hull with copper keel — a survey ship you can recognise.
  const hullGradient = ctx.createLinearGradient(0, -15, 0, 15);
  hullGradient.addColorStop(0, '#fff6dd');
  hullGradient.addColorStop(0.55, IVORY);
  hullGradient.addColorStop(1, '#c9b183');
  ctx.fillStyle = hullGradient;
  ctx.strokeStyle = '#7a5a34';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(44, 0);
  ctx.quadraticCurveTo(24, -14, -8, -13);
  ctx.lineTo(-30, -8);
  ctx.lineTo(-34, 0);
  ctx.lineTo(-30, 8);
  ctx.lineTo(-8, 13);
  ctx.quadraticCurveTo(24, 14, 44, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COPPER;
  ctx.beginPath();
  ctx.moveTo(40, 2);
  ctx.quadraticCurveTo(10, 12, -28, 7);
  ctx.lineTo(-28, 11);
  ctx.quadraticCurveTo(12, 16, 42, 4);
  ctx.closePath();
  ctx.fill();
  // Glass dome + chart window.
  const dome = ctx.createRadialGradient(14, -6, 2, 16, -3, 13);
  dome.addColorStop(0, '#d8fff4');
  dome.addColorStop(0.6, TEAL);
  dome.addColorStop(1, '#0f7a66');
  ctx.fillStyle = dome;
  ctx.beginPath();
  ctx.ellipse(15, -3, 13, 9, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#7a5a34';
  ctx.stroke();
  // Portholes + mast lantern.
  ctx.fillStyle = '#0b1e38';
  for (const px of [-18, -6, 28]) {
    ctx.beginPath();
    ctx.arc(px, 4, 3.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = COPPER_BRIGHT;
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }
  ctx.strokeStyle = COPPER;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-2, -12);
  ctx.lineTo(-6, -27);
  ctx.stroke();
  const lanternGlow = ctx.createRadialGradient(-6, -29, 0, -6, -29, 15);
  lanternGlow.addColorStop(0, 'rgba(255,214,140,0.95)');
  lanternGlow.addColorStop(1, 'rgba(255,214,140,0)');
  ctx.fillStyle = lanternGlow;
  ctx.beginPath();
  ctx.arc(-6, -29, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#ffe9b8';
  ctx.beginPath();
  ctx.arc(-6, -29, 3.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawCometStorm(ctx, x, y, radius, time, spin = 1) {
  const glow = ctx.createRadialGradient(x, y, 0, x, y, radius);
  glow.addColorStop(0, 'rgba(240,178,107,0.20)');
  glow.addColorStop(0.7, 'rgba(217,144,79,0.10)');
  glow.addColorStop(1, 'rgba(217,144,79,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.fill();
  for (let arm = 0; arm < 3; arm++) {
    ctx.strokeStyle = arm === 0 ? 'rgba(255,200,140,0.85)' : 'rgba(217,144,79,0.6)';
    ctx.lineWidth = arm === 0 ? 4 : 2.6;
    ctx.beginPath();
    for (let i = 0; i <= 44; i++) {
      const t = i / 44;
      const angle = arm * (Math.PI * 2 / 3) + t * 4.6 + time * 0.35 * spin;
      const r = 8 + t * radius * 0.92;
      const px = x + Math.cos(angle) * r;
      const py = y + Math.sin(angle) * r * 0.82;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.stroke();
  }
  ctx.fillStyle = '#ffe9b8';
  ctx.beginPath();
  ctx.arc(x, y, 6, 0, Math.PI * 2);
  ctx.fill();
}

export function drawFlightScene(ctx, view, state, catalog, modifiers, time) {
  drawInkSky(ctx, view, time);
  for (const current of catalog.currents) {
    drawCometCurrentRibbon(ctx, view, current, time, 1);
  }
  // Course line to the plotted destination.
  if (state.courseWorldId !== null && state.courseWorldId !== undefined) {
    const target = catalog.worlds[state.courseWorldId];
    const from = worldToScreen(view, state.ship.x, state.ship.y);
    const to = worldToScreen(view, target.x, target.y);
    ctx.strokeStyle = 'rgba(240,178,107,0.85)';
    ctx.lineWidth = 2.4;
    ctx.setLineDash([10, 9]);
    ctx.lineDashOffset = -time * 40;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.strokeStyle = COPPER_BRIGHT;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(to.x, to.y, target.radius * view.zoom + 16 + Math.sin(time * 3) * 4, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const storm of catalog.storms) {
    const pos = stormPositionAt(storm, time);
    const screen = worldToScreen(view, pos.x, pos.y);
    if (screen.x < -320 || screen.x > view.width + 320 || screen.y < -320 || screen.y > view.height + 320) continue;
    drawCometStorm(ctx, screen.x, screen.y, storm.radius * view.zoom, time, storm.spin);
    // Skip the storm's name where it would collide with a planet plate.
    const labelY = screen.y - storm.radius * view.zoom - 10;
    const collides = catalog.worlds.some((world) => {
      const planet = worldToScreen(view, world.x, world.y);
      return Math.abs(planet.x - screen.x) < world.radius * view.zoom + 110
        && Math.abs(planet.y + world.radius * view.zoom + 52 - labelY) < 46;
    });
    if (!collides && labelY > 84 && screen.x < view.width - 380) {
      ctx.font = '700 15px Georgia, serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = COPPER_BRIGHT;
      ctx.fillText(`⚠ ${storm.name}`, screen.x, labelY);
      ctx.textAlign = 'left';
    }
  }
  for (const world of catalog.worlds) {
    const screen = worldToScreen(view, world.x, world.y);
    const radius = world.radius * view.zoom;
    if (screen.x < -radius * 2.4 || screen.x > view.width + radius * 2.4
      || screen.y < -radius * 2.4 || screen.y > view.height + radius * 2.4) continue;
    drawEngravedPlanet(ctx, screen.x, screen.y, radius, world, time, {
      harborLit: state.harborsLit.includes(world.id),
    });
    if (world.isHarbor) drawHarborStation(ctx, screen.x, screen.y, radius, state.harborsLit.includes(world.id), time);
    const shipDistance = Math.hypot(world.x - state.ship.x, world.y - state.ship.y);
    if (shipDistance < 1150 || world.id === state.selectedWorldId || world.id === state.courseWorldId) {
      drawWorldLabelPlate(ctx, screen.x, screen.y + radius + 26, world, state, modifiers, view);
    }
    if (world.id === state.selectedWorldId) {
      ctx.strokeStyle = TEAL;
      ctx.lineWidth = 2.2;
      ctx.setLineDash([7, 7]);
      ctx.lineDashOffset = time * 24;
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, radius + 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }
  // Scan pulse.
  if (state.scanPulse) {
    const pulse = state.scanPulse;
    const screen = worldToScreen(view, pulse.x, pulse.y);
    const progress = Math.min(1, pulse.age / 1.15);
    ctx.strokeStyle = `rgba(57,230,195,${0.9 * (1 - progress)})`;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, pulse.radius * progress * view.zoom, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = `rgba(244,234,210,${0.5 * (1 - progress)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(screen.x, screen.y, pulse.radius * progress * 0.72 * view.zoom, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Velocity drift line: thrust and drift you can see.
  const shipScreen = worldToScreen(view, state.ship.x, state.ship.y);
  const speed = Math.hypot(state.ship.vx, state.ship.vy);
  if (speed > 24) {
    ctx.strokeStyle = 'rgba(244,234,210,0.4)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 7]);
    ctx.beginPath();
    ctx.moveTo(shipScreen.x, shipScreen.y);
    ctx.lineTo(shipScreen.x + state.ship.vx * 0.85 * view.zoom, shipScreen.y + state.ship.vy * 0.85 * view.zoom);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  drawSurveyShip(ctx, shipScreen.x, shipScreen.y, state.ship.angle, state.ship.thrusting, time, view.zoom * 1.18);
  ctx.font = '700 14px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(244,234,210,0.92)';
  ctx.fillText('SSV Tideborne', shipScreen.x, shipScreen.y + 52 * view.zoom);
  ctx.textAlign = 'left';
}

export function drawHarborStation(ctx, x, y, planetRadius, lit, time) {
  const stationX = x + planetRadius * 1.28;
  const stationY = y - planetRadius * 0.92;
  const ringRadius = Math.max(26, planetRadius * 0.34);
  ctx.strokeStyle = COPPER;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(stationX, stationY, ringRadius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(244,234,210,0.8)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(stationX, stationY, ringRadius * 0.72, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 6; i++) {
    const angle = i * Math.PI / 3 + time * 0.05;
    const lx = stationX + Math.cos(angle) * ringRadius;
    const ly = stationY + Math.sin(angle) * ringRadius;
    ctx.fillStyle = lit ? '#ffe9b8' : '#5c6b82';
    ctx.beginPath();
    ctx.arc(lx, ly, 4, 0, Math.PI * 2);
    ctx.fill();
    if (lit) {
      const glow = ctx.createRadialGradient(lx, ly, 0, lx, ly, 20);
      glow.addColorStop(0, 'rgba(255,214,140,0.8)');
      glow.addColorStop(1, 'rgba(255,214,140,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(lx, ly, 20, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.fillStyle = IVORY;
  ctx.beginPath();
  ctx.arc(stationX, stationY, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(217,144,79,0.6)';
  ctx.lineWidth = 1.6;
  ctx.setLineDash([5, 6]);
  ctx.beginPath();
  ctx.moveTo(x + planetRadius * 0.6, y - planetRadius * 0.6);
  ctx.lineTo(stationX, stationY);
  ctx.stroke();
  ctx.setLineDash([]);
}

export function drawAtlasScene(ctx, view, state, catalog, modifiers, forecast, time) {
  drawInkSky(ctx, { ...view, cameraX: MAP_WIDTH / 2, cameraY: MAP_HEIGHT / 2, zoom: 0.55 }, time);
  const panelReserve = view.width > 720 ? 366 : 16;
  const rect = {
    left: 22, top: 80,
    width: view.width - panelReserve - 34,
    height: view.height - 80 - 62,
  };
  // Atlas plate.
  ctx.fillStyle = 'rgba(6,20,40,0.88)';
  ctx.strokeStyle = COPPER;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(rect.left - 8, rect.top - 8, rect.width + 16, rect.height + 16, 12);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = 'rgba(57,230,195,0.4)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(rect.left - 2, rect.top - 2, rect.width + 4, rect.height + 4, 9);
  ctx.stroke();

  // Fit the chart to the worlds themselves (not the empty map margin)
  // between the cartouche band above and the legend band below, with
  // room reserved on every side for a full label plate. The atlas is a
  // schematic, so it stretches wider than it is tall; planets stay
  // round and every label gets its own clear column of sky.
  const mapLeft = rect.left + 14;
  const mapRight = rect.left + rect.width - 14;
  const mapTop = rect.top + 70;
  const mapBottom = rect.top + rect.height - 40;
  const minWorldX = Math.min(...catalog.worlds.map((world) => world.x));
  const maxWorldX = Math.max(...catalog.worlds.map((world) => world.x));
  const minWorldY = Math.min(...catalog.worlds.map((world) => world.y));
  const maxWorldY = Math.max(...catalog.worlds.map((world) => world.y));
  const scaleX = (mapRight - mapLeft - 140) / (maxWorldX - minWorldX);
  const scaleY = (mapBottom - mapTop - 98) / (maxWorldY - minWorldY);
  const scale = scaleY;
  const originX = mapLeft + 70 - minWorldX * scaleX;
  const originY = mapTop + 46 - minWorldY * scaleY;
  const toAtlas = (x, y) => ({ x: originX + x * scaleX, y: originY + y * scaleY });
  const atlasView = {
    width: view.width, height: view.height,
    centerX: originX, centerY: originY,
    cameraX: 0, cameraY: 0, zoom: scale, zoomX: scaleX, zoomY: scaleY,
  };

  // Graticule grid.
  ctx.strokeStyle = 'rgba(216,201,163,0.09)';
  ctx.lineWidth = 1;
  for (let gx = 0; gx <= MAP_WIDTH; gx += 575) {
    const a = toAtlas(gx, 0);
    const b = toAtlas(gx, MAP_HEIGHT);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }
  for (let gy = 0; gy <= MAP_HEIGHT; gy += 566) {
    const a = toAtlas(0, gy);
    const b = toAtlas(MAP_WIDTH, gy);
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
  }

  for (const current of catalog.currents) {
    drawCometCurrentRibbon(ctx, atlasView, current, time, 0.55);
  }

  // Forecast route line.
  if (forecast) {
    const from = toAtlas(state.ship.x, state.ship.y);
    const to = toAtlas(forecast.targetWorld.x, forecast.targetWorld.y);
    ctx.strokeStyle = COPPER_BRIGHT;
    ctx.lineWidth = 3;
    ctx.setLineDash([11, 8]);
    ctx.lineDashOffset = -time * 46;
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(to.x, to.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  for (const storm of catalog.storms) {
    const pos = stormPositionAt(storm, time);
    const screen = toAtlas(pos.x, pos.y);
    drawCometStorm(ctx, screen.x, screen.y, storm.radius * scale * 0.82, time, storm.spin);
  }

  // Planets first, then the ship, then every label plate on top, so a
  // name is never struck through by a ribbon, a storm or a neighbour.
  const labelPlates = [];
  for (const world of catalog.worlds) {
    const screen = toAtlas(world.x, world.y);
    const radius = Math.max(12, world.radius * scale * 0.92);
    drawEngravedPlanet(ctx, screen.x, screen.y, radius, world, time, {
      harborLit: state.harborsLit.includes(world.id),
    });
    const scanned = state.worldsScanned.includes(world.id);
    const visited = state.worldsVisited.includes(world.id);
    const chartKnown = world.hasChart && (scanned || modifiers.chartsMarked || modifiers.atlasComplete)
      && !state.chartsRecovered.includes(world.id);
    if (world.id === state.selectedWorldId) {
      ctx.strokeStyle = TEAL;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(screen.x, screen.y, radius + 9 + Math.sin(time * 3.4) * 2.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    const important = world.isHarbor || world.id === state.selectedWorldId || chartKnown;
    // On a phone-width atlas only the important names can stay legible;
    // the rest would bury each other, so their plates are omitted.
    if (view.width <= 720 && !important) continue;
    const glyph = world.isHarbor ? '⚓ ' : chartKnown ? '◆ ' : (!scanned && !visited) ? '? ' : '';
    labelPlates.push({
      world, screen, radius, important,
      label: glyph + world.name.replace(/^The /, ''),
      // Alternate plates above and below by column: neighbouring names
      // sit on different rows of sky and can never collide, however
      // long they are, while each plate stays clear of the discs in
      // the rows above and below.
      above: world.id % 6 % 2 === 1,
    });
  }

  // Ship marker, with its tag beneath the hull where the sky is empty.
  const shipAt = toAtlas(state.ship.x, state.ship.y);
  drawSurveyShip(ctx, shipAt.x, shipAt.y, state.ship.angle, false, time, 0.55);
  ctx.font = '800 14px Georgia, serif';
  ctx.textAlign = 'center';
  const youWidth = ctx.measureText('YOU').width + 16;
  ctx.fillStyle = 'rgba(5,18,36,0.9)';
  ctx.strokeStyle = COPPER;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(shipAt.x - youWidth / 2, shipAt.y + 24, youWidth, 21, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = IVORY;
  ctx.fillText('YOU', shipAt.x, shipAt.y + 39);
  ctx.textAlign = 'left';

  // Measure every plate, then relax them apart horizontally: a long
  // name in one row and a harbor plate in the row below share a band
  // of sky, and neither may cover the other's text. The YOU tag is a
  // fixed obstacle in the same pass.
  const importantFont = rect.width >= 760 ? 16 : 13.5;
  const plainFont = rect.width >= 760 ? 13.5 : 11.5;
  for (const plate of labelPlates) {
    ctx.font = plate.important ? `700 ${importantFont}px Georgia, serif` : `600 ${plainFont}px Georgia, serif`;
    plate.font = ctx.font;
    plate.width = ctx.measureText(plate.label).width + 16;
    plate.height = plate.important ? 24 : 22;
    plate.left = Math.max(mapLeft + 2, Math.min(plate.screen.x - plate.width / 2, mapRight - plate.width - 2));
    plate.top = plate.above
      ? plate.screen.y - plate.radius - plate.height - 4
      : plate.screen.y + plate.radius + 4;
  }
  const obstacles = [...labelPlates, {
    left: shipAt.x - youWidth / 2, top: shipAt.y + 24,
    width: youWidth, height: 21, fixed: true,
  }];
  for (let pass = 0; pass < 10; pass++) {
    let moved = false;
    for (let i = 0; i < obstacles.length; i++) {
      for (let j = i + 1; j < obstacles.length; j++) {
        const a = obstacles[i];
        const b = obstacles[j];
        const overlapX = Math.min(a.left + a.width, b.left + b.width) - Math.max(a.left, b.left) + 4;
        const overlapY = Math.min(a.top + a.height, b.top + b.height) - Math.max(a.top, b.top) + 2;
        if (overlapX <= 0 || overlapY <= 0) continue;
        const direction = (a.left + a.width / 2) <= (b.left + b.width / 2) ? -1 : 1;
        const shiftA = a.fixed ? 0 : (b.fixed ? overlapX : overlapX / 2);
        const shiftB = b.fixed ? 0 : (a.fixed ? overlapX : overlapX / 2);
        a.left = Math.max(mapLeft + 2, Math.min(a.left + direction * shiftA, mapRight - a.width - 2));
        b.left = Math.max(mapLeft + 2, Math.min(b.left - direction * shiftB, mapRight - b.width - 2));
        moved = true;
      }
    }
    if (!moved) break;
  }

  for (const plate of labelPlates) {
    const { width, height, left, top } = plate;
    ctx.fillStyle = plate.important ? 'rgba(5,18,36,0.94)' : 'rgba(5,18,36,0.86)';
    ctx.strokeStyle = plate.world.id === state.selectedWorldId ? TEAL
      : plate.important ? 'rgba(217,144,79,0.9)' : 'rgba(217,144,79,0.45)';
    ctx.lineWidth = plate.important ? 1.3 : 1;
    ctx.beginPath();
    ctx.roundRect(left, top, width, height, 6);
    ctx.fill();
    ctx.stroke();
    ctx.font = plate.font;
    ctx.textAlign = 'center';
    ctx.fillStyle = plate.important ? IVORY : 'rgba(232,220,192,0.96)';
    ctx.fillText(plate.label, left + width / 2, top + height / 2 + (plate.important ? 5.5 : 4.5));
    ctx.textAlign = 'left';
  }

  // Cartouche + legend, each plate sized from its measured text so
  // nothing ever spills past the border.
  const cartoucheTitle = 'STAR ATLAS OF THE TIDES';
  const cartoucheSub = 'Teal ribbons are comet currents — click a world to forecast';
  ctx.font = '700 23px Georgia, serif';
  const titleWidth = ctx.measureText(cartoucheTitle).width;
  ctx.font = '700 14px "Segoe UI", sans-serif';
  const subWidth = ctx.measureText(cartoucheSub).width;
  const cartoucheFits = Math.max(titleWidth, subWidth) + 28 <= rect.width - 20;
  const cartoucheWidth = cartoucheFits ? Math.max(titleWidth, subWidth) + 28 : titleWidth * 0.78 + 28;
  ctx.fillStyle = 'rgba(5,18,36,0.92)';
  ctx.strokeStyle = COPPER;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(rect.left + 10, rect.top + 8, cartoucheWidth, cartoucheFits ? 56 : 40, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = IVORY;
  ctx.font = cartoucheFits ? '700 23px Georgia, serif' : '700 18px Georgia, serif';
  ctx.fillText(cartoucheTitle, rect.left + 24, rect.top + (cartoucheFits ? 34 : 34));
  if (cartoucheFits) {
    ctx.fillStyle = TEAL;
    ctx.font = '700 14px "Segoe UI", sans-serif';
    ctx.fillText(cartoucheSub, rect.left + 24, rect.top + 54);
  }
  const legend = [
    { text: '⚓ harbor', colour: COPPER_BRIGHT },
    { text: '◆ tide chart (scanned)', colour: TEAL },
    { text: '⚠ storm', colour: COPPER_BRIGHT },
    { text: '? unscanned', colour: IVORY },
  ];
  ctx.font = '700 14.5px "Segoe UI", sans-serif';
  const legendWidths = legend.map((item) => ctx.measureText(item.text).width);
  const legendWidth = legendWidths.reduce((sum, w) => sum + w, 0) + 28 + (legend.length - 1) * 26;
  if (legendWidth > rect.width - 20) return { toAtlas, scale, rect };
  ctx.fillStyle = 'rgba(5,18,36,0.92)';
  ctx.strokeStyle = 'rgba(217,144,79,0.8)';
  ctx.beginPath();
  ctx.roundRect(rect.left + 10, rect.top + rect.height - 38, legendWidth, 30, 8);
  ctx.fill();
  ctx.stroke();
  let legendX = rect.left + 24;
  legend.forEach((item, index) => {
    ctx.fillStyle = item.colour;
    ctx.fillText(item.text, legendX, rect.top + rect.height - 18);
    legendX += legendWidths[index] + 26;
  });

  return { toAtlas, scale, rect };
}

export function drawHarborScene(ctx, view, state, catalog, time) {
  drawInkSky(ctx, view, time);
  const world = catalog.worlds[state.harborWorldId ?? state.selectedWorldId];
  const panelReserve = view.width > 720 ? 356 : 0;
  const planetX = (view.width - panelReserve) * 0.40;
  const planetY = view.height * 0.52;
  const planetRadius = Math.min(view.height * 0.30, 212);
  for (const current of catalog.currents.filter((c) => c.fromId === world.id || c.toId === world.id)) {
    const localView = {
      ...view,
      centerX: planetX, centerY: planetY,
      cameraX: world.x, cameraY: world.y, zoom: 0.72,
    };
    drawCometCurrentRibbon(ctx, localView, current, time, 0.8);
  }
  drawEngravedPlanet(ctx, planetX, planetY, planetRadius, world, time, {
    harborLit: state.harborsLit.includes(world.id),
  });
  drawHarborStation(ctx, planetX, planetY, planetRadius, state.harborsLit.includes(world.id), time);
  // Docked ship beside the station ring, lantern lit.
  const dockX = planetX + planetRadius * 1.28;
  const dockY = planetY - planetRadius * 0.92 + planetRadius * 0.52;
  drawSurveyShip(ctx, dockX, dockY, -0.5, false, time, 1.05);
  ctx.font = '700 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = IVORY;
  ctx.fillText(world.harborName || world.name, planetX, planetY + planetRadius + 44);
  ctx.font = '700 16px "Segoe UI", sans-serif';
  ctx.fillStyle = state.harborsLit.includes(world.id) ? TEAL : COPPER_BRIGHT;
  ctx.fillText(
    state.harborsLit.includes(world.id)
      ? '⚓ LAMP LIT — refuel, repair, refit, read the codex'
      : '⚓ LAMP DARK — light it for 40 salvage',
    planetX, planetY + planetRadius + 70,
  );
  ctx.textAlign = 'left';
}
