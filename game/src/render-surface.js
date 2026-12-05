// render-surface.js — landing and rover exploration: layered engraved
// terrain under a huge sky-planet, four survey sites per world, and a
// six-wheeled rover with mast, dish and lantern.

import { makeSeededRandom } from './catalog.js';
import { drawEngravedPlanet, IVORY, COPPER, COPPER_BRIGHT, TEAL } from './render-space.js';

// Deterministic dune height along the rover track (track is 0..1).
export function surfaceHeightAt(world, track) {
  const seed = world.id * 1.37;
  return Math.sin(track * 17 + seed) * 26
    + Math.sin(track * 41 + seed * 2.1) * 12
    + Math.sin(track * 6.5 + seed * 0.7) * 34;
}

function drawSurfaceSky(ctx, view, world, time) {
  const [deep, band] = world.palette;
  const sky = ctx.createLinearGradient(0, 0, 0, view.height);
  sky.addColorStop(0, '#081a33');
  sky.addColorStop(0.55, deep);
  sky.addColorStop(1, band);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, view.width, view.height);
  // Stars fading into the world's weather.
  const random = makeSeededRandom(world.id * 77 + 3);
  for (let i = 0; i < 150; i++) {
    const x = random() * view.width;
    const y = random() * view.height * 0.55;
    ctx.fillStyle = `rgba(244,234,210,${0.25 + random() * 0.6})`;
    ctx.beginPath();
    ctx.arc(x, y, 0.7 + random() * 1.5, 0, Math.PI * 2);
    ctx.fill();
  }
  // The parent giant / sister world hanging huge in the sky.
  const panelReserve = view.width > 720 ? 356 : 0;
  const giantX = (view.width - panelReserve) * 0.76;
  const giantY = view.height * 0.28;
  const giantWorld = { ...world, ringed: true, moonCount: 2, bandSeed: world.bandSeed + 9 };
  drawEngravedPlanet(ctx, giantX, giantY, Math.min(126, view.height * 0.185), giantWorld, time, {});
  // Aurora curtains in teal.
  for (let curtain = 0; curtain < 3; curtain++) {
    ctx.strokeStyle = `rgba(57,230,195,${0.16 - curtain * 0.04})`;
    ctx.lineWidth = 15 - curtain * 4;
    ctx.beginPath();
    for (let x = 0; x <= view.width; x += 26) {
      const y = 96 + curtain * 30 + Math.sin(x * 0.006 + time * 0.4 + curtain * 2) * 26;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
}

function drawMountainLayer(ctx, view, world, cameraTrack, parallax, baseY, colour, seedOffset) {
  const random = makeSeededRandom(world.id * 31 + seedOffset);
  const peaks = [];
  for (let i = 0; i <= 18; i++) peaks.push(0.35 + random() * 0.85);
  ctx.fillStyle = colour;
  ctx.beginPath();
  ctx.moveTo(-40, view.height);
  for (let i = 0; i <= 18; i++) {
    const x = (i / 18) * (view.width + 160) - 80 - ((cameraTrack * parallax * 900) % 90);
    const y = baseY - peaks[i] * view.height * 0.24;
    ctx.lineTo(x, y);
    ctx.lineTo(x + (view.width / 18) * 0.5, baseY - peaks[i] * view.height * 0.10);
  }
  ctx.lineTo(view.width + 40, view.height);
  ctx.closePath();
  ctx.fill();
  // Snow / copper caps on the tallest peaks.
  ctx.fillStyle = 'rgba(244,234,210,0.75)';
  for (let i = 0; i <= 18; i++) {
    if (peaks[i] < 0.95) continue;
    const x = (i / 18) * (view.width + 160) - 80 - ((cameraTrack * parallax * 900) % 90);
    const y = baseY - peaks[i] * view.height * 0.24;
    ctx.beginPath();
    ctx.moveTo(x - 13, y + 20);
    ctx.lineTo(x, y);
    ctx.lineTo(x + 13, y + 20);
    ctx.lineTo(x + 4, y + 13);
    ctx.lineTo(x - 4, y + 17);
    ctx.closePath();
    ctx.fill();
  }
}

function trackToScreenX(view, cameraTrack, track) {
  const panelReserve = view.width > 720 ? 356 : 0;
  const playWidth = view.width - panelReserve;
  // The whole drive is 2600 px of track; the camera follows the rover.
  return playWidth / 2 + (track - cameraTrack) * 2600;
}

function groundYAt(view, world, track) {
  return view.height * 0.80 - surfaceHeightAt(world, track);
}

function drawSurveySite(ctx, x, groundY, site, surveyed, time, view) {
  ctx.save();
  ctx.translate(x, groundY);
  const glow = surveyed ? 'rgba(57,230,195,0.20)' : 'rgba(240,178,107,0.22)';
  const halo = ctx.createRadialGradient(0, -34, 0, 0, -34, 84);
  halo.addColorStop(0, glow);
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(0, -34, 84, 0, Math.PI * 2);
  ctx.fill();

  if (site.kind === 'ruin' || site.kind === 'observatory') {
    // Broken arch of engraved stone with a teal keystone.
    ctx.fillStyle = '#2a3d5c';
    ctx.strokeStyle = COPPER;
    ctx.lineWidth = 2;
    ctx.fillRect(-42, -86, 17, 86);
    ctx.strokeRect(-42, -86, 17, 86);
    ctx.fillRect(25, -72, 17, 72);
    ctx.strokeRect(25, -72, 17, 72);
    ctx.beginPath();
    ctx.arc(0, -72, 42, Math.PI, Math.PI * 1.72);
    ctx.lineWidth = 15;
    ctx.strokeStyle = '#2a3d5c';
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = COPPER;
    ctx.beginPath();
    ctx.arc(0, -72, 49, Math.PI, Math.PI * 1.72);
    ctx.stroke();
    ctx.fillStyle = surveyed ? TEAL : COPPER_BRIGHT;
    ctx.save();
    ctx.translate(0, -112);
    ctx.rotate(Math.PI / 4);
    ctx.fillRect(-8, -8, 16, 16);
    ctx.restore();
    if (site.kind === 'observatory') {
      ctx.strokeStyle = IVORY;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-6, -58);
      ctx.lineTo(34, -102);
      ctx.stroke();
      ctx.fillStyle = COPPER;
      ctx.beginPath();
      ctx.arc(38, -106, 9, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (site.kind === 'garden') {
    // Glass sails / crystal garden.
    for (let i = -2; i <= 2; i++) {
      const height = 62 + (2 - Math.abs(i)) * 26 + Math.sin(time * 1.3 + i) * 3;
      const gradient = ctx.createLinearGradient(0, 0, 0, -height);
      gradient.addColorStop(0, 'rgba(27,156,134,0.85)');
      gradient.addColorStop(1, 'rgba(190,255,238,0.95)');
      ctx.fillStyle = gradient;
      ctx.strokeStyle = TEAL;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(i * 21 - 11, 0);
      ctx.quadraticCurveTo(i * 21, -height * 0.6, i * 21 + 5, -height);
      ctx.quadraticCurveTo(i * 21 + 13, -height * 0.45, i * 21 + 11, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
  } else if (site.kind === 'wreck') {
    // A comet wreck: copper ribs and a torn sail.
    ctx.strokeStyle = COPPER;
    ctx.lineWidth = 6;
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.arc(-30 + i * 20, 0, 34 - i * 3, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(244,234,210,0.88)';
    ctx.beginPath();
    ctx.moveTo(-44, -6);
    ctx.quadraticCurveTo(-10, -58, 40, -30);
    ctx.quadraticCurveTo(6, -18, -20, -4);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#0b1e38';
    ctx.beginPath();
    ctx.arc(16, -22, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (site.kind === 'vent') {
    // Singing vent: rock cone, steam plume, copper crystals.
    ctx.fillStyle = '#33415e';
    ctx.strokeStyle = COPPER;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-46, 0);
    ctx.lineTo(-12, -64);
    ctx.lineTo(14, -64);
    ctx.lineTo(48, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = COPPER_BRIGHT;
    ctx.beginPath();
    ctx.ellipse(1, -64, 15, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 5; i++) {
      const rise = ((time * 26 + i * 21) % 105);
      ctx.fillStyle = `rgba(190,255,238,${0.34 - rise / 340})`;
      ctx.beginPath();
      ctx.arc(Math.sin(time * 2 + i * 2.2) * 9, -72 - rise, 9 + rise * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const cx of [-34, 30, 42]) {
      ctx.fillStyle = TEAL;
      ctx.beginPath();
      ctx.moveTo(cx - 6, 0);
      ctx.lineTo(cx, -24);
      ctx.lineTo(cx + 6, 0);
      ctx.closePath();
      ctx.fill();
    }
  } else {
    // Survey cache: brass-bound crates and a lantern post.
    ctx.fillStyle = '#6b4a26';
    ctx.strokeStyle = COPPER_BRIGHT;
    ctx.lineWidth = 2;
    ctx.fillRect(-38, -34, 40, 34);
    ctx.strokeRect(-38, -34, 40, 34);
    ctx.fillRect(-6, -52, 36, 52);
    ctx.strokeRect(-6, -52, 36, 52);
    ctx.beginPath();
    ctx.moveTo(-38, -17); ctx.lineTo(2, -17);
    ctx.moveTo(-6, -26); ctx.lineTo(30, -26);
    ctx.stroke();
    ctx.strokeStyle = COPPER;
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(44, 0);
    ctx.lineTo(44, -78);
    ctx.stroke();
    const lamp = ctx.createRadialGradient(44, -84, 0, 44, -84, 30);
    lamp.addColorStop(0, 'rgba(255,214,140,0.95)');
    lamp.addColorStop(1, 'rgba(255,214,140,0)');
    ctx.fillStyle = lamp;
    ctx.beginPath();
    ctx.arc(44, -84, 30, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Site label plate, drawn only when the whole plate sits inside the
  // play area — a site near the panel edge keeps its structure but
  // never leaves a clipped label peeking out from behind the panel.
  const label = `${site.glyph} ${site.label}`;
  const sub = surveyed ? '✓ surveyed' : site.holdsChart ? '◆ tide chart here — press E' : 'press E to survey';
  ctx.font = '700 17px Georgia, serif';
  const width = Math.max(ctx.measureText(label).width, 150) + 24;
  const left = x - width / 2;
  const top = groundY - 168;
  const playRight = view.width - (view.width > 720 ? 356 : 0) - 8;
  if (left < 8 || left + width > playRight || top < 72 || top + 48 > view.height - 58) return;
  ctx.fillStyle = 'rgba(5,18,36,0.9)';
  ctx.strokeStyle = surveyed ? TEAL : COPPER;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(left, top, width, 48, 8);
  ctx.fill();
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = IVORY;
  ctx.font = '700 17px Georgia, serif';
  ctx.fillText(label, x, top + 21);
  ctx.fillStyle = surveyed ? TEAL : COPPER_BRIGHT;
  ctx.font = '700 13px "Segoe UI", sans-serif';
  ctx.fillText(sub, x, top + 39);
  ctx.textAlign = 'left';
}

export function drawRover(ctx, x, groundY, rover, time) {
  const slope = rover.slope || 0;
  ctx.save();
  ctx.translate(x, groundY - rover.hop);
  ctx.rotate(Math.max(-0.32, Math.min(0.32, slope)) * rover.facing);
  ctx.scale(rover.facing, 1);
  // Lantern beam ahead.
  const beam = ctx.createLinearGradient(38, -34, 190, -6);
  beam.addColorStop(0, 'rgba(255,233,184,0.34)');
  beam.addColorStop(1, 'rgba(255,233,184,0)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(38, -40);
  ctx.lineTo(196, -26);
  ctx.lineTo(196, 16);
  ctx.lineTo(38, -24);
  ctx.closePath();
  ctx.fill();
  // Legs + six wheels.
  ctx.strokeStyle = COPPER;
  ctx.lineWidth = 4.5;
  const wheelXs = [-34, 0, 34];
  for (const wheelX of wheelXs) {
    ctx.beginPath();
    ctx.moveTo(wheelX * 0.55, -26);
    ctx.lineTo(wheelX, -11);
    ctx.stroke();
  }
  for (const wheelX of wheelXs) {
    ctx.fillStyle = '#14263f';
    ctx.strokeStyle = COPPER_BRIGHT;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(wheelX, -11, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = IVORY;
    ctx.lineWidth = 2.2;
    for (let spoke = 0; spoke < 3; spoke++) {
      const angle = rover.wheelAngle + spoke * Math.PI / 3;
      ctx.beginPath();
      ctx.moveTo(wheelX - Math.cos(angle) * 10, -11 - Math.sin(angle) * 10);
      ctx.lineTo(wheelX + Math.cos(angle) * 10, -11 + Math.sin(angle) * 10);
      ctx.stroke();
    }
    ctx.fillStyle = COPPER;
    ctx.beginPath();
    ctx.arc(wheelX, -11, 3.6, 0, Math.PI * 2);
    ctx.fill();
  }
  // Ivory body with copper trim and a glass canopy.
  const body = ctx.createLinearGradient(0, -58, 0, -22);
  body.addColorStop(0, '#fff6dd');
  body.addColorStop(1, '#c9b183');
  ctx.fillStyle = body;
  ctx.strokeStyle = '#7a5a34';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(-46, -56, 92, 32, 9);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COPPER;
  ctx.fillRect(-46, -34, 92, 6);
  const canopy = ctx.createRadialGradient(16, -52, 2, 18, -46, 20);
  canopy.addColorStop(0, '#d8fff4');
  canopy.addColorStop(1, '#0f7a66');
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.ellipse(17, -47, 19, 12, 0, Math.PI, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#7a5a34';
  ctx.stroke();
  // Sample arm + chart scroll tube.
  ctx.strokeStyle = COPPER;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(40, -30);
  ctx.lineTo(60, -14);
  ctx.lineTo(70, -22);
  ctx.stroke();
  ctx.fillStyle = TEAL;
  ctx.beginPath();
  ctx.arc(71, -23, 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#8a5a2e';
  ctx.strokeStyle = COPPER_BRIGHT;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-44, -70, 34, 11, 5);
  ctx.fill();
  ctx.stroke();
  // Mast, dish and blinking beacon.
  ctx.strokeStyle = COPPER;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(-30, -56);
  ctx.lineTo(-34, -96);
  ctx.stroke();
  ctx.strokeStyle = IVORY;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(-22, -92, 17, Math.PI * 0.65, Math.PI * 1.5);
  ctx.stroke();
  const blink = Math.sin(time * 4.2) > 0.25;
  if (blink) {
    const glow = ctx.createRadialGradient(-34, -100, 0, -34, -100, 17);
    glow.addColorStop(0, 'rgba(57,230,195,0.9)');
    glow.addColorStop(1, 'rgba(57,230,195,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(-34, -100, 17, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = TEAL;
  ctx.beginPath();
  ctx.arc(-34, -100, 4, 0, Math.PI * 2);
  ctx.fill();
  // Headlamp.
  ctx.fillStyle = '#ffe9b8';
  ctx.beginPath();
  ctx.arc(43, -34, 5.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawSurfaceScene(ctx, view, state, catalog, time) {
  const world = catalog.worlds[state.surfaceWorldId ?? state.selectedWorldId];
  drawSurfaceSky(ctx, view, world, time);
  const cameraTrack = Math.max(0.12, Math.min(0.88, state.rover.track));
  drawMountainLayer(ctx, view, world, cameraTrack, 0.25, view.height * 0.78, 'rgba(16,38,66,0.85)', 11);
  drawMountainLayer(ctx, view, world, cameraTrack, 0.55, view.height * 0.84, 'rgba(11,30,54,0.95)', 23);

  // Foreground terrain with strata bands.
  const terrain = ctx.createLinearGradient(0, view.height * 0.62, 0, view.height);
  terrain.addColorStop(0, world.palette[1]);
  terrain.addColorStop(0.35, world.palette[0]);
  terrain.addColorStop(1, '#04101f');
  ctx.fillStyle = terrain;
  ctx.beginPath();
  ctx.moveTo(-30, view.height + 30);
  for (let x = -30; x <= view.width + 30; x += 18) {
    const track = cameraTrack + (x - (view.width - (view.width > 720 ? 356 : 0)) / 2) / 2600;
    ctx.lineTo(x, groundYAt(view, world, track));
  }
  ctx.lineTo(view.width + 30, view.height + 30);
  ctx.closePath();
  ctx.fill();
  // Copper strata lines following the dunes.
  for (const depth of [26, 58, 96]) {
    ctx.strokeStyle = depth === 26 ? 'rgba(240,178,107,0.55)' : 'rgba(217,144,79,0.28)';
    ctx.lineWidth = depth === 26 ? 2.6 : 1.8;
    ctx.beginPath();
    for (let x = -30; x <= view.width + 30; x += 18) {
      const track = cameraTrack + (x - (view.width - (view.width > 720 ? 356 : 0)) / 2) / 2600;
      const y = groundYAt(view, world, track) + depth;
      if (x === -30) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  // Scattered rocks and crystal shards.
  const rockRandom = makeSeededRandom(world.id * 53 + 5);
  for (let i = 0; i < 46; i++) {
    const track = rockRandom();
    const x = trackToScreenX(view, cameraTrack, track);
    if (x < -30 || x > view.width + 30) continue;
    const y = groundYAt(view, world, track);
    if (i % 5 === 0) {
      ctx.fillStyle = 'rgba(57,230,195,0.8)';
      ctx.beginPath();
      ctx.moveTo(x - 5, y + 2);
      ctx.lineTo(x, y - 17 - rockRandom() * 12);
      ctx.lineTo(x + 5, y + 2);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = 'rgba(10,26,48,0.9)';
      ctx.strokeStyle = 'rgba(217,144,79,0.5)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(x, y + 3, 7 + rockRandom() * 13, 5 + rockRandom() * 6, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Landing beacon at the track start.
  const beaconX = trackToScreenX(view, cameraTrack, 0.05);
  const beaconY = groundYAt(view, world, 0.05);
  ctx.strokeStyle = COPPER;
  ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(beaconX, beaconY);
  ctx.lineTo(beaconX, beaconY - 74);
  ctx.stroke();
  ctx.fillStyle = COPPER_BRIGHT;
  ctx.beginPath();
  ctx.moveTo(beaconX, beaconY - 74);
  ctx.lineTo(beaconX + 34, beaconY - 64);
  ctx.lineTo(beaconX, beaconY - 54);
  ctx.closePath();
  ctx.fill();
  ctx.font = '700 15px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillStyle = IVORY;
  if (beaconX > 44 && beaconX < view.width - (view.width > 720 ? 400 : 44)) {
    ctx.fillText('LANDER', beaconX + 8, beaconY - 86);
  }
  ctx.textAlign = 'left';

  for (const site of world.sites) {
    const x = trackToScreenX(view, cameraTrack, site.track);
    if (x < -170 || x > view.width + 170) continue;
    drawSurveySite(ctx, x, groundYAt(view, world, site.track), site, state.sitesSurveyed.includes(site.id), time, view);
  }

  const roverX = trackToScreenX(view, cameraTrack, state.rover.track);
  const roverGroundY = groundYAt(view, world, state.rover.track);
  const aheadY = groundYAt(view, world, state.rover.track + 0.012 * state.rover.facing);
  state.rover.slope = Math.atan2(roverGroundY - aheadY, 32);
  state.rover.wheelAngle = (state.rover.wheelAngle || 0) + state.rover.vx * 0.012;
  drawRover(ctx, roverX, roverGroundY, state.rover, time);

  // World title plate, upper left of the play area.
  ctx.fillStyle = 'rgba(5,18,36,0.9)';
  ctx.strokeStyle = COPPER;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(22, 84, 408, 66, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = IVORY;
  ctx.font = '700 27px Georgia, serif';
  ctx.fillText(world.name, 40, 116);
  ctx.fillStyle = TEAL;
  ctx.font = '700 15px "Segoe UI", sans-serif';
  const surveyedHere = world.sites.filter((site) => state.sitesSurveyed.includes(site.id)).length;
  ctx.fillText(
    `${world.weather} · sites ${surveyedHere}/4 · A/D · W hop · E survey`,
    40, 139,
  );
}
