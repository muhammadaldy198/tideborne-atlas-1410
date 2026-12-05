// panels.js — the ivory-and-copper HUD: resource chips, the objective
// card, the context card (forecast / sites / refits / codex), action
// buttons and the always-visible discovery log.

import { REFITS, CHART_COUNT, HARBOR_COUNT, DISCOVERY_COUNT, VOYAGE_DAYS } from './catalog.js';

export function collectPanelElements() {
  return {
    resources: document.getElementById('resources'),
    objective: document.getElementById('objective-card'),
    context: document.getElementById('context-card'),
    actions: document.getElementById('action-bar'),
    log: document.getElementById('discovery-log'),
    codexCount: document.getElementById('codex-count'),
    currentReadout: document.getElementById('current-readout'),
    toast: document.getElementById('toast'),
    modeButtons: [...document.querySelectorAll('#mode-bar button')],
    soundButton: document.getElementById('btn-sound'),
  };
}

function resourceChip(label, value, fraction, warn) {
  const percent = Math.max(0, Math.min(100, fraction * 100));
  return `<div class="resource-chip${warn ? ' warn' : ''}">
    <span class="r-label">${label}</span>
    <span class="r-value">${value}</span>
    <span class="r-bar"><span class="r-fill" style="width:${percent}%"></span></span>
  </div>`;
}

export function renderResourceChips(els, state, modifiers) {
  const day = Math.min(VOYAGE_DAYS, Math.floor(state.day));
  els.resources.innerHTML = [
    resourceChip('DAY', `${day} / ${VOYAGE_DAYS}`, state.day / VOYAGE_DAYS, state.day > 50),
    resourceChip('FUEL', `${Math.ceil(state.fuel)}`, state.fuel / modifiers.fuelCap, state.fuel < 28),
    resourceChip('HULL', `${Math.ceil(state.hull)}`, state.hull / modifiers.hullCap, state.hull < 32),
    resourceChip('MORALE', `${Math.ceil(state.morale)}`, state.morale / 100, state.morale < 30),
    resourceChip('SALVAGE', `${state.salvage}`, Math.min(1, state.salvage / 300), false),
    resourceChip('CHARTS', `${state.chartsRecovered.length} / ${CHART_COUNT}`,
      state.chartsRecovered.length / CHART_COUNT, false),
  ].join('');
}

export function renderObjectiveCard(els, state) {
  const charts = state.chartsRecovered.length;
  const harbors = state.harborsLit.length;
  // One compact form in every mode: the panel geometry stays identical
  // across views, leaving room for the context card and the full log.
  els.objective.innerHTML = `
    <div class="objective-line"><span>⚓ VOYAGE ◆ ${charts}/${CHART_COUNT} charts</span>
    <b>⚓ ${harbors}/${HARBOR_COUNT} lit</b></div>
    <div class="objective-track" style="margin-bottom:2px"><div class="objective-fill" style="width:${(charts + harbors) / (CHART_COUNT + HARBOR_COUNT) * 100}%"></div></div>`;
}

function siteRowsHtml(state, world) {
  return world.sites.map((site) => {
    const done = state.sitesSurveyed.includes(site.id);
    const tag = done ? '<span class="done">✓ surveyed</span>'
      : site.holdsChart ? '<span class="todo">◆ tide chart</span>'
      : site.holdsDiscovery ? '<span class="todo">discovery</span>'
      : '<span class="todo">salvage</span>';
    return `<div class="site-row"><span>${site.glyph} ${site.label}</span>${tag}</div>`;
  }).join('');
}

function contractRowsHtml(state, limit = 4) {
  const open = state.contracts.filter((contract) => !contract.done).slice(0, limit);
  if (!open.length) return '<p class="teal">Every contract on the board is paid. Fine sailing.</p>';
  return open.map((contract) =>
    `<div class="contract-row"><span>✦ ${contract.title}</span><b class="copper">${contract.reward} salvage</b></div>`,
  ).join('');
}

function forecastHtml(state, forecast, modifiers) {
  if (!forecast) return '';
  const world = forecast.targetWorld;
  const fuelText = forecast.exact || modifiers.exactForecast
    ? `${forecast.fuel} fuel` : `≈${forecast.fuel} fuel`;
  const daysText = forecast.exact || modifiers.exactForecast
    ? `${forecast.days} days` : `≈${forecast.days} days`;
  return `
    <h2>Route to ${world.name}</h2>
    <div class="forecast-grid">
      <div class="forecast-cell"><span class="f-label">DISTANCE</span><span class="f-value">${forecast.leagues} leagues</span></div>
      <div class="forecast-cell"><span class="f-label">FUEL COST</span><span class="f-value">${fuelText}</span></div>
      <div class="forecast-cell"><span class="f-label">TIME</span><span class="f-value">${daysText}</span></div>
      <div class="forecast-cell"><span class="f-label">TIDE HELP</span><span class="f-value">${Math.round(forecast.tideShare * 100)}% fair</span></div>
    </div>
    <p>${forecast.verdict}</p>
    <p class="${forecast.affordable ? 'teal' : 'copper'}">${forecast.affordable
      ? `Fuel aboard covers this route with ${Math.max(0, Math.ceil(state.fuel) - forecast.fuel)} to spare.`
      : 'Not enough fuel aboard — refuel at a harbor or ride a fairer tide.'}</p>`;
}

function refitGridHtml(state) {
  return `<div class="refit-grid">${REFITS.map((refit) => {
    const owned = state.refitsOwned.includes(refit.id);
    const previousTier = REFITS.find((r) => r.line === refit.line && r.tier === refit.tier - 1);
    const locked = previousTier && !state.refitsOwned.includes(previousTier.id);
    const afford = state.salvage >= refit.cost;
    const costText = owned ? '✓ fitted' : locked ? `needs tier ${refit.tier - 1}` : `${refit.cost} salvage`;
    return `<button type="button" class="refit-card${owned ? ' owned' : ''}"
      data-refit="${refit.id}" ${owned || locked || !afford ? 'disabled' : ''}
      title="${refit.line} tier ${refit.tier}">
      <span class="refit-name">${refit.name}</span>
      <span class="refit-desc">${refit.desc}</span>
      <span class="refit-cost">${costText}</span>
    </button>`;
  }).join('')}</div>`;
}

export function renderContextCard(els, state, catalog, modifiers, forecast, nearest, handlers) {
  const scrollTop = els.context.scrollTop;
  const selected = catalog.worlds[state.selectedWorldId];
  let html = '';

  if (state.mode === 'atlas') {
    html = forecastHtml(state, forecast, modifiers)
      + `<p class="dim">${selected.isHarbor ? '⚓ Harbor world. ' : ''}${selected.weather} · gravity ${selected.gravity.toFixed(2)}g · ${selected.sites.length} landing sites</p>`
      + '<h2 style="margin-top:12px">Contract Board</h2>'
      + contractRowsHtml(state, 4);
  } else if (state.mode === 'surface') {
    const world = catalog.worlds[state.surfaceWorldId ?? state.selectedWorldId];
    const foundHere = world.discoveries.filter((d) => state.discoveriesFound.includes(d.id)).length;
    html = `<h2>Rover Survey — ${world.name}</h2>
      <p>Drive <b>A / D</b> along the track, hop with <b>W</b>, survey a site with <b>E</b>.
      Discoveries here: <span class="teal">${foundHere} / 2</span>.</p>`
      + siteRowsHtml(state, world)
      + '<p class="dim">Vents and wrecks bite: surveying them risks hull and morale for richer salvage.</p>';
  } else if (state.mode === 'harbor') {
    const world = catalog.worlds[state.harborWorldId ?? state.selectedWorldId];
    const lit = state.harborsLit.includes(world.id);
    html = `<h2>${world.harborName || world.name}</h2>
      <p>${lit ? '<span class="teal">⚓ Lamp lit.</span>' : '<span class="copper">⚓ Lamp dark — light it for 40 salvage.</span>'}
      Salvage <b class="copper">${state.salvage}</b> · Refits <b>${state.refitsOwned.length}/24</b> ·
      Codex <b>${state.discoveriesFound.length}/${DISCOVERY_COUNT}</b> discoveries</p>
      <h2 style="margin-top:2px">Shipwright Refits (24)</h2>`
      + refitGridHtml(state)
      + '<h2 style="margin-top:12px">Contract Board</h2>'
      + contractRowsHtml(state, 3);
  } else {
    // Flight: nearest world + plotted course + what the tide is doing.
    const near = nearest.world;
    const scanned = state.worldsScanned.includes(near.id);
    html = `<h2>${near.name}</h2>
      <p>${near.isHarbor ? '⚓ Harbor world. ' : ''}${near.weather} · ${Math.max(0, Math.round(nearest.surfaceDistance / 10))} leagues off the bow.</p>
      <p class="${state.currentStatus.kind === 'riding' ? 'teal' : state.currentStatus.kind === 'crossing' ? 'copper' : 'dim'}">${state.currentStatus.label}${state.currentStatus.kind === 'riding' ? ' — free speed, thrifty burn' : state.currentStatus.kind === 'fighting' ? ' — fuel-hungry, slow going' : state.currentStatus.kind === 'crossing' ? ' — mind the shear' : ''}</p>`;
    if (scanned || state.worldsVisited.includes(near.id)) {
      html += siteRowsHtml(state, near);
    } else {
      html += '<p class="dim">Unscanned. Press <b>Q</b> to reveal its sites, hazards and any tide chart.</p>';
    }
    if (state.courseWorldId !== null && state.courseWorldId !== undefined) {
      const course = catalog.worlds[state.courseWorldId];
      html += `<p>Course plotted to <span class="copper">${course.name}</span>${state.autopilot ? ' · <span class="teal">autopilot riding</span>' : ''}. Press <b>G</b> to ${state.autopilot ? 'take the helm' : 'engage autopilot'}.</p>`;
    } else {
      html += '<p class="dim">Open the <b>Star Atlas (Tab)</b>, click a world, and plot a course down a fair tide.</p>';
    }
  }

  els.context.innerHTML = html;
  els.context.scrollTop = scrollTop;
  els.context.querySelectorAll('[data-refit]').forEach((button) => {
    button.addEventListener('click', () => handlers.buyRefit(button.dataset.refit));
  });
}

export function renderActionBar(els, actions, handlers) {
  els.actions.innerHTML = actions.map((action) =>
    `<button type="button" data-action="${action.id}" class="${action.primary ? 'primary' : ''}" ${action.disabled ? 'disabled' : ''}>${action.label}</button>`,
  ).join('');
  els.actions.querySelectorAll('[data-action]').forEach((button) => {
    button.addEventListener('click', () => handlers.runAction(button.dataset.action));
  });
}

export function renderDiscoveryLog(els, state, limit = 5) {
  els.codexCount.textContent = `· codex ${state.discoveriesFound.length}/${DISCOVERY_COUNT} · charts ${state.chartsRecovered.length}/${CHART_COUNT}`;
  els.log.innerHTML = state.log.slice(0, limit).map((entry) =>
    `<li class="${entry.kind}"><span class="log-day">Day ${entry.day}</span>${entry.text}</li>`,
  ).join('');
}

export function renderCurrentReadout(els, state) {
  const status = state.currentStatus;
  els.currentReadout.textContent = state.mode === 'flight' ? status.label : '';
  els.currentReadout.className = status.kind === 'crossing' || status.kind === 'fighting'
    ? 'shear' : status.kind === 'idle' ? 'idle' : '';
  els.currentReadout.id = 'current-readout';
}

export function renderModeButtons(els, state) {
  document.body.dataset.mode = state.mode;
  for (const button of els.modeButtons) {
    button.classList.toggle('active', button.dataset.mode === state.mode);
  }
}

let toastTimer = null;
export function showToast(els, text, milliseconds = 2600) {
  els.toast.textContent = text;
  els.toast.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), milliseconds);
}
