// currents.js — the heart of the game: comet-tail ribbons as living
// currents. Geometry, ride/cross/fight classification and the atlas
// route forecast all live here.

export function pointOnCurrent(current, t) {
  const inv = 1 - t;
  return {
    x: inv * inv * current.ax + 2 * inv * t * current.cx + t * t * current.bx,
    y: inv * inv * current.ay + 2 * inv * t * current.cy + t * t * current.by,
  };
}

export function tangentOnCurrent(current, t) {
  const dx = 2 * (1 - t) * (current.cx - current.ax) + 2 * t * (current.bx - current.cx);
  const dy = 2 * (1 - t) * (current.cy - current.ay) + 2 * t * (current.by - current.cy);
  const length = Math.hypot(dx, dy) || 1;
  return { x: (dx / length) * current.flowSign, y: (dy / length) * current.flowSign };
}

// Nearest point on a ribbon, sampled finely enough for smooth physics.
export function nearestPointOnCurrent(current, x, y) {
  let bestT = 0;
  let bestDistance = Infinity;
  for (let i = 0; i <= 24; i++) {
    const t = i / 24;
    const point = pointOnCurrent(current, t);
    const distance = Math.hypot(point.x - x, point.y - y);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestT = t;
    }
  }
  return { t: bestT, distance: bestDistance, point: pointOnCurrent(current, bestT) };
}

export function findCurrentAtShip(currents, ship) {
  let best = null;
  for (const current of currents) {
    // Cheap reject before the fine sampling.
    const midX = (current.ax + current.bx) / 2;
    const midY = (current.ay + current.by) / 2;
    if (Math.hypot(midX - ship.x, midY - ship.y) > 720) continue;
    const near = nearestPointOnCurrent(current, ship.x, ship.y);
    if (near.distance < current.width && (!best || near.distance < best.distance)) {
      best = { current, ...near, tangent: tangentOnCurrent(current, near.t) };
    }
  }
  return best;
}

// Classify what the ship is doing to the tide it sits in. Riding is
// fast and thrifty, crossing shears the hull at speed, fighting the
// flow burns fuel for every league.
export function classifyCurrentInteraction(found, ship) {
  if (!found) return { kind: 'idle', label: 'Drifting between tides', strength: 0 };
  const speed = Math.hypot(ship.vx, ship.vy);
  const along = speed > 4 ? (ship.vx * found.tangent.x + ship.vy * found.tangent.y) / speed : 0;
  const name = found.current.name;
  if (along > 0.55) {
    return { kind: 'riding', label: `RIDING ${name}`, strength: found.current.strength, along };
  }
  if (along < -0.55) {
    return { kind: 'fighting', label: `FIGHTING ${name}`, strength: found.current.strength, along };
  }
  return {
    kind: 'crossing',
    label: speed > 150 ? `CROSSING ${name} — SHEAR!` : `Crossing ${name}`,
    strength: found.current.strength,
    along,
  };
}

export function stormPositionAt(storm, timeSeconds) {
  return {
    x: storm.x + Math.cos(timeSeconds * 0.021 * storm.spin + storm.driftPhase) * storm.driftRadius,
    y: storm.y + Math.sin(timeSeconds * 0.017 * storm.spin + storm.driftPhase) * storm.driftRadius,
  };
}

export function stormThreatAtPoint(storms, x, y, timeSeconds) {
  let worst = null;
  for (const storm of storms) {
    const pos = stormPositionAt(storm, timeSeconds);
    const distance = Math.hypot(pos.x - x, pos.y - y);
    if (distance < storm.radius && (!worst || distance < worst.distance)) {
      worst = { storm, distance, intensity: 1 - distance / storm.radius, x: pos.x, y: pos.y };
    }
  }
  return worst;
}

// The atlas forecast: what a route will cost in fuel and days, whether
// a current helps or hinders, and what weather waits along the line.
export function forecastRoute(state, worlds, currents, storms, targetWorld, modifiers, timeSeconds) {
  const ship = state.ship;
  const dx = targetWorld.x - ship.x;
  const dy = targetWorld.y - ship.y;
  const distance = Math.max(0, Math.hypot(dx, dy) - targetWorld.radius);
  const leagues = Math.round(distance / 10);

  // Sample the straight line: how much of it runs with a current,
  // across one, or against one, and whether a storm sits on it.
  let withTide = 0;
  let againstTide = 0;
  let stormOnRoute = null;
  const samples = 26;
  for (let i = 1; i < samples; i++) {
    const t = i / samples;
    const x = ship.x + dx * t;
    const y = ship.y + dy * t;
    const found = findCurrentAtShip(currents, { x, y, vx: dx, vy: dy });
    if (found) {
      const along = (dx * found.tangent.x + dy * found.tangent.y) / (Math.hypot(dx, dy) || 1);
      if (along > 0.5) withTide++;
      else if (along < -0.5) againstTide++;
    }
    const threat = stormThreatAtPoint(storms, x, y, timeSeconds);
    if (threat) stormOnRoute = threat.storm;
  }
  const tideShare = withTide / samples;
  const fightShare = againstTide / samples;

  const baseFuel = distance * 0.021 * modifiers.fuelThrift;
  const fuel = Math.max(1, Math.round(baseFuel * (1 - tideShare * 0.55 + fightShare * 0.6)));
  const cruiseSpeed = 235 * (1 + tideShare * 0.7 - fightShare * 0.3);
  const days = Math.max(0.2, distance / cruiseSpeed / 16);

  let verdict;
  if (stormOnRoute) verdict = `Storm warning: ${stormOnRoute.name} sits on this line. Cross fast or go around.`;
  else if (tideShare > 0.3) verdict = 'A fair tide carries most of this route. Ride it and save your fuel.';
  else if (fightShare > 0.3) verdict = 'This line fights the currents. Expect a hungry burn — or detour to a fair tide.';
  else if (distance < 500) verdict = 'A short hop between tides. Drift, scan, and land.';
  else verdict = 'Open dark between currents. Thrust, drift, and watch the fuel gauge.';

  return {
    targetWorld,
    distance,
    leagues,
    fuel,
    days: Math.round(days * 10) / 10,
    tideShare,
    fightShare,
    stormOnRoute,
    verdict,
    affordable: state.fuel >= fuel,
    exact: modifiers.exactForecast,
  };
}

// Best single current to board from where the ship floats, for the
// “ride the tide” hint and the smart autopilot.
export function bestCurrentToward(currents, ship, targetWorld) {
  let best = null;
  for (const current of currents) {
    const near = nearestPointOnCurrent(current, ship.x, ship.y);
    if (near.distance > 420) continue;
    const tangent = tangentOnCurrent(current, near.t);
    const toTargetX = targetWorld.x - ship.x;
    const toTargetY = targetWorld.y - ship.y;
    const length = Math.hypot(toTargetX, toTargetY) || 1;
    const alignment = (tangent.x * toTargetX + tangent.y * toTargetY) / length;
    const score = alignment * current.strength - near.distance / 900;
    if (!best || score > best.score) best = { current, near, tangent, alignment, score };
  }
  return best;
}
