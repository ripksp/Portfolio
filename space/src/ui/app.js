// Main application controller, realistic time-warp heartbeat & event delegation
import { ROCKETS } from '../data/catalog.js';
import { VAB_PRESETS } from '../data/parts.js';
import {
  findArtemisDockRocket,
  findCrewedEarthRocket,
  findGatewayLifterRocket,
  findLunarReconRocket,
  findMarsReconRocket,
  getTutorialGuide,
} from '../data/tutorial.js';
import { WORLDS, WORLD_ORDER, isStationLoc, isWorldUnlocked, worldIdFromLoc } from '../data/worlds.js';
import {
  assembleModularRocket,
  assignAstronautJob,
  batchRocketCargo,
  buildOrUpgradeSlotModule,
  buildShipyardVessel,
  buyMarketItem,
  buyRocket,
  claimContract,
  claimEmergencyGrant,
  configureAutoRoute,
  deleteCustomBlueprint,
  demolishSlotModule,
  fieldRefuelRocket,
  hireAstronaut,
  launchRocket,
  queueCraft,
  refuelRocketAtPad,
  refuelRocketForTrip,
  refreshRecruitPoolAction,
  refurbishRocket,
  retireRocket,
  saveCustomBlueprint,
  sellAllExports,
  sellMarketItem,
  setSlotMineResource,
  startExpedition,
  startOrbitalScan,
  toggleRocketCrew,
  trainAstronaut,
  transferRocketCargo,
  transferStationFuel,
  unloadRocketFuel,
  unlockTech,
  upgradeHqFacility,
  upgradeStationModule,
} from '../engine/actions.js';
import { evaluateModularStack, formatDuration, getStackCoManifestSize } from '../engine/physics.js';
import {
  applyOfflineProgress,
  getDailyIncomeSummary,
  getOutpostLsDays,
  stepSimulation,
} from '../engine/simulation.js';
import {
  exportSaveJson,
  getTechSet,
  importSaveJson,
  loadGame,
  resetGame,
  saveGame,
} from '../engine/state.js';
import { audio } from '../render/audio.js';
import { CanvasView } from '../render/canvasView.js';
import { getModularStackSprite } from '../render/sprites.js';
import {
  loadRocketPlanSnapshot,
  renderBaseTab,
  renderCrewTab,
  renderLaunchTab,
  renderMissionsTab,
  renderTechTab,
  saveRocketPlanSnapshot,
} from './tabs.js';

const { state, isNew } = loadGame();
audio.setMuted(state.muted);

const ui = {
  activeTab: 'launch',
  selectedWorld: 'earth', // worldId | 'flight' | 'map'
  baseSubView: 'surface', // 'surface' | 'station'
  launchScope: 'earth',   // 'earth' | worldId | 'station:<worldId>' | 'all'
  shipBayCollapsed: false,
  shipPlans: {},
  selectedSlot: 3,
  focusedFacility: null,
  lastWorldBeforeFlight: 'earth',
  vabTab: 'presets',
  showLockedPresets: false,
  vab: {
    name: '',
    targetKey: 'moon_orbit',
    payloadKey: 'sat:recon_sat',
    topId: 'fairing_s',
    upperId: 'upper_none',
    coreId: 'core_scout',
    sideId: 'side_none',
  },
  planner: {
    rocketId: state.rockets[0] ? state.rockets[0].id : null,
    missionType: 'orbit',
    targetWorldId: 'earth',
    satelliteId: 'commsat_1',
    stationModuleId: '',
    cargo: {},
    crewIds: [],
    fuelUnits: 30,
    autoFuel: true,
    packReturn: false,
    leoPitstop: false,
    staticFire: false,
  },
};

const elCredits = document.getElementById('hud-credits');
const elScience = document.getElementById('hud-science');
const elDay = document.getElementById('hud-day');
const elWorldStrip = document.getElementById('world-strip');
const elActiveFlightsBar = document.getElementById('active-flights-bar');
const elTabContent = document.getElementById('tab-content');
const elTelIncome = document.getElementById('tel-income');
const elTelFlights = document.getElementById('tel-flights');
const elTelFleet = document.getElementById('tel-fleet');
const elBadgeMissions = document.getElementById('badge-missions');
const elBadgeMissionsM = document.getElementById('badge-missions-m');
const elToastStack = document.getElementById('toast-stack');
const elModalBackdrop = document.getElementById('modal-backdrop');
const elModalCard = document.getElementById('modal-card');
const elViewportPane = document.getElementById('viewport-pane');
const elBtnMute = document.getElementById('btn-mute');

function selectShipInUi(rocketId) {
  const r = state.rockets.find((x) => x.id === rocketId);
  if (!r) return;
  if (ui.planner.rocketId && ui.planner.rocketId !== r.id) {
    saveRocketPlanSnapshot(ui);
  }
  loadRocketPlanSnapshot(state, ui, r);
  canvasView.setSelectedRocket(r.id);
}

const canvasView = new CanvasView(document.getElementById('game-canvas'), (meta) => {
  if (meta.selectRocketId) {
    const r = state.rockets.find((x) => x.id === meta.selectRocketId);
    selectShipInUi(meta.selectRocketId);
    ui.shipBayCollapsed = false;
    if (r) {
      ui.launchScope = r.location;
      if (r.location === 'earth') {
        selectTab('launch');
      } else if (isStationLoc(r.location)) {
        ui.baseSubView = 'station';
        if (ui.activeTab !== 'launch') selectTab('base');
        else { syncCanvasView(); state.uiDirty = true; renderActiveTab(true); }
      } else {
        ui.baseSubView = 'surface';
        if (ui.activeTab !== 'launch') selectTab('base');
        else { syncCanvasView(); state.uiDirty = true; renderActiveTab(true); }
      }
      setTimeout(() => {
        const bay = document.getElementById('ship-bay-card');
        if (bay) bay.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 30);
    } else {
      selectTab('launch');
    }
  } else if (meta.flightId) {
    if (ui.selectedWorld !== 'flight' && ui.selectedWorld !== 'map') ui.lastWorldBeforeFlight = ui.selectedWorld;
    state.trackedFlightId = meta.flightId;
    selectWorld('flight');
  } else if (meta.focusFacility) {
    ui.baseSubView = 'surface';
    ui.focusedFacility = meta.focusFacility;
    selectTab('base');
    setTimeout(() => {
      const card = document.getElementById(`hq-fac-${meta.focusFacility}`);
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 30);
    setTimeout(() => {
      if (ui.focusedFacility === meta.focusFacility) {
        ui.focusedFacility = null;
        state.uiDirty = true;
      }
    }, 2800);
  } else if (meta.stationWorldId) {
    ui.baseSubView = 'station';
    selectWorld(meta.stationWorldId);
    selectTab('base');
  } else if (typeof meta.slotIndex === 'number') {
    ui.selectedSlot = meta.slotIndex;
    canvasView.setSelectedSlot(meta.slotIndex);
    selectTab('base');
  } else if (meta.worldId) {
    selectWorld(meta.worldId);
  } else if (meta.tab) {
    selectTab(meta.tab);
  }
});

function syncAppViewportHeight() {
  const ae = document.activeElement;
  const editing = ae && ['INPUT', 'TEXTAREA', 'SELECT'].includes(ae.tagName);
  const vvH = window.visualViewport ? window.visualViewport.height : window.innerHeight;
  const h = editing ? window.innerHeight : Math.min(window.innerHeight, vvH);
  if (h > 200) {
    document.documentElement.style.setProperty('--app-h', `${Math.floor(h)}px`);
  }
  canvasView.resize();
}

syncAppViewportHeight();
window.addEventListener('resize', syncAppViewportHeight);
window.addEventListener('orientationchange', () => setTimeout(syncAppViewportHeight, 120));
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', syncAppViewportHeight);
}

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

if (!isNew && state.lastRealTime) {
  const elapsedSec = (Date.now() - state.lastRealTime) / 1000;
  const summary = applyOfflineProgress(state, elapsedSec);
  if (summary && summary.daysElapsed >= 0.2) {
    saveGame(state);
    showModal(
      `<h3>Welcome Back, Director!</h3>
      <div class="sub">Your agency ran smoothly for <strong>${summary.daysElapsed}</strong> Sols while you were away.</div>
      <div class="item-line"><span>Credits Earned</span><strong class="cyan">+$${summary.creditsEarned.toLocaleString()}</strong></div>
      <div class="item-line"><span>Science Gained</span><strong class="green">+${summary.scienceEarned} ⚗️</strong></div>
      ${summary.stoppedForSafety ? `<div class="sub amber">Offline simulation paused safely before an outpost ran low on life support.</div>` : ''}
      <button class="btn primary block" id="modal-close-btn">Continue Mission</button>`
    );
  }
}

function showModal(html) {
  elModalCard.innerHTML = html;
  elModalBackdrop.hidden = false;
  const closeBtn = document.getElementById('modal-close-btn');
  if (closeBtn) closeBtn.onclick = () => { elModalBackdrop.hidden = true; };
}

function showToast(message, level = 'info') {
  const div = document.createElement('div');
  div.className = `toast ${level}`;
  div.textContent = message;
  elToastStack.appendChild(div);
  setTimeout(() => div.remove(), 4200);
  while (elToastStack.children.length > 4) elToastStack.firstChild.remove();
}

function consumeEvents() {
  while (state.pendingEvents && state.pendingEvents.length > 0) {
    const evt = state.pendingEvents.shift();
    if (evt.type === 'toast') showToast(evt.message, evt.level);
    else if (evt.type === 'sfx') audio.play(evt.sfx);
    else if (evt.type === 'launchAnim') canvasView.triggerAnim('launch', evt.worldId, evt.rocketTypeId);
    else if (evt.type === 'landAnim') canvasView.triggerAnim('land', evt.worldId, evt.rocketTypeId);
  }
}

function syncCanvasView() {
  if (ui.selectedWorld === 'map' || ui.selectedWorld === 'flight') {
    canvasView.setView(ui.selectedWorld);
  } else if (ui.baseSubView === 'station' && (ui.activeTab === 'base' || ui.activeTab === 'launch')) {
    canvasView.setView(`station:${ui.selectedWorld}`);
  } else {
    canvasView.setView(ui.selectedWorld);
  }
  canvasView.setSelectedSlot(ui.selectedSlot);
  canvasView.setSelectedRocket(ui.planner.rocketId);
}

function selectWorld(worldId) {
  if (worldId !== 'flight' && worldId !== 'map') {
    ui.lastWorldBeforeFlight = worldId;
    ui.focusedFacility = null;
  }
  ui.selectedWorld = worldId;
  if (worldId === 'map' || worldId === 'flight') {
    // preserve baseSubView & launchScope for next world tap
  } else {
    if (!state.stations || !state.stations[worldId]) {
      ui.baseSubView = 'surface';
    }
    const targetScope = (ui.baseSubView === 'station' && state.stations && state.stations[worldId])
      ? `station:${worldId}`
      : worldId;
    ui.launchScope = targetScope;
    const curShip = state.rockets.find((r) => r.id === ui.planner.rocketId && r.status !== 'flying');
    if (!curShip || curShip.location !== targetScope) {
      const localShip = state.rockets.find((r) => r.location === targetScope && r.status === 'ready')
        || state.rockets.find((r) => r.location === targetScope && r.status !== 'flying');
      if (localShip) selectShipInUi(localShip.id);
    }
  }
  const badgeWorld = (worldId === 'map' || worldId === 'flight') ? (ui.lastWorldBeforeFlight || 'earth') : worldId;
  const scopeIcon = (WORLDS[badgeWorld] && WORLDS[badgeWorld].icon) || '🌍';
  document.querySelectorAll('[data-scope-badge]').forEach((el) => { el.textContent = scopeIcon; });
  syncCanvasView();
  renderWorldStrip();
  state.uiDirty = true;
}

function selectTab(tabId) {
  if (tabId !== 'base') ui.focusedFacility = null;
  ui.activeTab = tabId;
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  });
  syncCanvasView();
  state.uiDirty = true;
  renderActiveTab(false);
}

let lastFlightsSig = '';
function renderActiveFlightsBar() {
  if (!elActiveFlightsBar) return;
  if (state.flights.length === 0 && ui.selectedWorld !== 'flight') {
    if (lastFlightsSig !== 'empty') {
      elActiveFlightsBar.hidden = true;
      elActiveFlightsBar.innerHTML = '';
      lastFlightsSig = 'empty';
    }
    return;
  }
  elActiveFlightsBar.hidden = false;
  const sig = `${ui.selectedWorld}|${ui.lastWorldBeforeFlight}|${state.trackedFlightId}|${state.flights.map((f) => f.id).join(',')}`;
  if (sig !== lastFlightsSig) {
    const chips = [];
    if (ui.selectedWorld === 'flight') {
      const backW = WORLDS[ui.lastWorldBeforeFlight] || WORLDS.earth;
      chips.push(`<button class="flight-chip back-chip" data-flight-back="1">← ${backW.icon} ${backW.shortName}</button>`);
    }
    for (const f of state.flights) {
      const oW = WORLDS[worldIdFromLoc(f.originLoc || 'earth')] || WORLDS.earth;
      const tW = WORLDS[worldIdFromLoc(f.targetLoc || f.targetWorldId || 'moon')] || WORLDS.moon;
      const pct = Math.min(100, Math.round((f.progress || 0) * 100));
      const eta = formatDuration(Math.max(0, (1 - (f.progress || 0)) * (f.durationDays || 1)));
      const isTracked = ui.selectedWorld === 'flight' && state.trackedFlightId === f.id;
      const fid = String(f.id || '').replace(/[^a-zA-Z0-9_\-:]/g, '');
      chips.push(`<button class="flight-chip ${isTracked ? 'active' : ''}" data-flight-pick="${fid}">🚀 ${oW.icon}→${tW.icon} <span class="flight-chip-bar"><span data-chip-bar="${fid}" style="width:${pct}%"></span></span> <span data-chip-eta="${fid}">${eta}</span></button>`);
    }
    elActiveFlightsBar.innerHTML = chips.join('');
    lastFlightsSig = sig;
  } else {
    for (const f of state.flights) {
      const pct = Math.min(100, Math.round((f.progress || 0) * 100));
      const eta = formatDuration(Math.max(0, (1 - (f.progress || 0)) * (f.durationDays || 1)));
      const bar = elActiveFlightsBar.querySelector(`[data-chip-bar="${f.id}"]`);
      const etaEl = elActiveFlightsBar.querySelector(`[data-chip-eta="${f.id}"]`);
      if (bar) bar.style.width = `${pct}%`;
      if (etaEl) etaEl.textContent = eta;
    }
  }
}

function renderWorldStrip() {
  const techSet = getTechSet(state);
  const pills = WORLD_ORDER.map((id) => {
    const w = WORLDS[id];
    const unlocked = isWorldUnlocked(id, techSet);
    const hasOutpost = Boolean(state.outposts[id]);
    const warn = hasOutpost && getOutpostLsDays(state, id) < 3;
    const dot = hasOutpost ? `<span class="dot ${warn ? 'warn' : ''}"></span>` : '';
    return `<button class="world-pill ${ui.selectedWorld === id ? 'active' : ''} ${unlocked ? '' : 'locked'}" data-world-pick="${id}">${w.icon} ${w.shortName}${dot}</button>`;
  });
  pills.push(`<button class="world-pill ${ui.selectedWorld === 'map' ? 'active' : ''}" data-world-pick="map">🪐 Map</button>`);
  elWorldStrip.innerHTML = pills.join('');
  renderActiveFlightsBar();
}

function renderVabPreview() {
  const c = document.getElementById('vab-preview-canvas');
  if (!c) return;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#070b18';
  ctx.fillRect(0, 0, c.width, c.height);
  // Subtle blueprint grid
  ctx.strokeStyle = 'rgba(56,189,248,0.12)';
  for (let x = 0; x < c.width; x += 15) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, c.height); ctx.stroke(); }
  for (let y = 0; y < c.height; y += 15) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(c.width, y); ctx.stroke(); }
  const sp = getModularStackSprite(ui.vab);
  ctx.drawImage(sp, Math.floor((c.width - 72) / 2), 18, 72, 144);
}

function syncTutorialTabHighlight() {
  const guide = getTutorialGuide(state);
  if (!guide && state.tutorial && !state.tutorial.dismissed && !state.tutorial.completed) {
    state.tutorial.completed = true;
    saveGame(state);
    showToast('🎓 Flight Director Program Complete! You mastered LEO, Lunar Ops, Gateway, Artemis & Deep Space!', 'good');
  }
  const showDot = Boolean(guide && (!state.tutorial || !state.tutorial.minimized) && ui.activeTab !== guide.targetTab);
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.classList.toggle('guide-target', showDot && btn.dataset.tab === guide.targetTab);
  });
}

function renderActiveTab(preserveScroll = true) {
  const prevScroll = preserveScroll ? elTabContent.scrollTop : 0;
  let html = '';
  switch (ui.activeTab) {
    case 'launch': html = renderLaunchTab(state, ui); break;
    case 'base': html = renderBaseTab(state, ui); break;
    case 'crew': html = renderCrewTab(state, ui); break;
    case 'missions': html = renderMissionsTab(state, ui); break;
    case 'tech': html = renderTechTab(state, ui); break;
  }
  elTabContent.innerHTML = html;
  elTabContent.scrollTop = prevScroll;
  syncTutorialTabHighlight();
  if (ui.activeTab === 'launch' && ui.vabTab === 'custom') {
    renderVabPreview();
  }
}

function fmtCreditsCompact(n) {
  const v = Math.floor(n);
  if (v >= 1000000) return `${(v / 1000000).toFixed(2)}M`;
  return v.toLocaleString();
}

function fmtSolClock(gameDay, warp) {
  const sol = Math.floor(gameDay);
  const frac = Math.max(0, gameDay - sol);
  const totalSec = Math.floor(frac * 86400);
  const hh = String(Math.floor(totalSec / 3600)).padStart(2, '0');
  const mm = String(Math.floor((totalSec % 3600) / 60)).padStart(2, '0');
  if (warp === 1) {
    const ss = String(totalSec % 60).padStart(2, '0');
    return `${sol} · ${hh}:${mm}:${ss}`;
  }
  return `${sol} · ${hh}:${mm}`;
}

function updateHud() {
  elCredits.textContent = fmtCreditsCompact(state.credits);
  elScience.textContent = state.science.toFixed(1);
  elDay.textContent = fmtSolClock(state.gameDay, state.timeWarp);

  const inc = getDailyIncomeSummary(state);
  const netSign = inc.netCredits >= 0 ? '+' : '-';
  elTelIncome.textContent = `Net ${netSign}$${Math.abs(inc.netCredits).toLocaleString()}/d · +${inc.science}⚗️/d`;
  elTelIncome.style.color = inc.netCredits < 0 ? 'var(--amber)' : '';
  const pillCredits = document.getElementById('hud-pill-credits');
  if (pillCredits) {
    pillCredits.title = `Gross +$${inc.grossCredits}/d · Upkeep -$${inc.upkeep}/d · Net ${netSign}$${Math.abs(inc.netCredits)}/d (click for details)`;
  }
  elTelFlights.textContent = `${state.flights.length} active flight${state.flights.length === 1 ? '' : 's'}`;
  const activeSats = state.satellites.filter((s) => s.lifeRemaining > 0).length;
  if (elTelFleet) elTelFleet.textContent = `🚀 ${state.rockets.length} · 🛰️ ${activeSats} · 👩‍🚀 ${state.astronauts.length}`;

  document.querySelectorAll('.warp-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.warp) === state.timeWarp);
  });
  elBtnMute.textContent = state.muted ? '🔇' : '🔊';

  const readyContracts = state.activeContracts.filter((c) => c.ready).length;
  for (const el of [elBadgeMissions, elBadgeMissionsM]) {
    if (!el) continue;
    el.hidden = readyContracts === 0;
    el.textContent = String(readyContracts);
  }

  for (const f of state.flights) {
    const pct = Math.min(100, Math.round(f.progress * 100));
    const eta = formatDuration(Math.max(0, (1 - f.progress) * f.durationDays));
    const bar = document.querySelector(`[data-flight-bar="${f.id}"]`);
    const pctEl = document.querySelector(`[data-flight-pct="${f.id}"]`);
    const etaEl = document.querySelector(`[data-flight-eta="${f.id}"]`);
    if (bar) bar.style.width = `${pct}%`;
    if (pctEl) pctEl.textContent = `${pct}% complete`;
    if (etaEl) etaEl.textContent = `ETA ${eta}`;
  }
  renderActiveFlightsBar();
  syncTutorialTabHighlight();
}

document.querySelectorAll('.warp-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    state.timeWarp = Number(btn.dataset.warp);
    audio.play('click');
    updateHud();
  });
});

elBtnMute.addEventListener('click', () => {
  state.muted = !state.muted;
  audio.setMuted(state.muted);
  updateHud();
  saveGame(state);
});

const elPillCredits = document.getElementById('hud-pill-credits');
if (elPillCredits) {
  elPillCredits.addEventListener('click', () => {
    const inc = getDailyIncomeSummary(state);
    const u = inc.upkeepBreakdown;
    const netSign = inc.netCredits >= 0 ? '+' : '-';
    showModal(`<h3>💰 Agency Daily Budget</h3>
      <div class="sub">Running at high time warp applies daily upkeep. If funds hit $0, non-essential systems enter Low-Power Standby (no debt/softlock).</div>
      <div class="item-line"><span>Passive Satellite Income</span><strong class="green">+$${inc.grossCredits.toLocaleString()}/d</strong></div>
      <div class="item-line"><span>Earth HQ Overhead</span><strong class="amber">-$${u.hq.toLocaleString()}/d</strong></div>
      <div class="item-line"><span>Off-World Outposts</span><strong class="amber">-$${u.outposts.toLocaleString()}/d</strong></div>
      <div class="item-line"><span>Orbital Stations</span><strong class="amber">-$${u.stations.toLocaleString()}/d</strong></div>
      <div class="item-line"><span>Staff Salaries</span><strong class="amber">-$${u.crew.toLocaleString()}/d</strong></div>
      <div class="item-line"><span><strong>Net Daily Cashflow</strong></span><strong class="${inc.netCredits >= 0 ? 'cyan' : 'red'}">${netSign}$${Math.abs(inc.netCredits).toLocaleString()}/d</strong></div>
      <div class="item-line"><span>Daily Science Output</span><strong class="green">+${inc.science} ⚗️/d</strong></div>
      <button class="btn primary block" id="modal-close-btn">Close</button>`);
  });
}

const elPillScience = document.getElementById('hud-pill-science');
if (elPillScience) {
  elPillScience.addEventListener('click', () => {
    const inc = getDailyIncomeSummary(state);
    showModal(`<h3>⚗️ Daily Science Breakdown</h3>
      <div class="sub">Research is generated continuously by Earth HQ, satellites, orbital labs, and off-world scientists.</div>
      <div class="item-line"><span>Total Daily Science</span><strong class="green">+${inc.science} ⚗️/d</strong></div>
      <div class="item-line"><span>Current Stockpile</span><strong class="cyan">${state.science.toFixed(1)} ⚗️</strong></div>
      <div class="item-line"><span>Earth Lab Level</span><strong>Lv.${state.hq.research_lab || 1}</strong></div>
      <div class="item-line"><span>Active Orbital Stations</span><strong>${Object.keys(state.stations || {}).length}</strong></div>
      <button class="btn primary block" id="modal-close-btn">Close</button>`);
  });
}

document.getElementById('btn-collapse-canvas').addEventListener('click', (e) => {
  const collapsed = elViewportPane.classList.toggle('collapsed');
  e.target.textContent = collapsed ? '▴' : '▾';
  setTimeout(() => canvasView.resize(), 220);
});

document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    audio.play('click');
    selectTab(btn.dataset.tab);
  });
});

elWorldStrip.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-world-pick]');
  if (!btn) return;
  audio.play('click');
  selectWorld(btn.dataset.worldPick);
});

if (elActiveFlightsBar) {
  elActiveFlightsBar.addEventListener('click', (e) => {
    const back = e.target.closest('[data-flight-back]');
    if (back) {
      audio.play('click');
      selectWorld(ui.lastWorldBeforeFlight || 'earth');
      return;
    }
    const chip = e.target.closest('[data-flight-pick]');
    if (!chip) return;
    audio.play('click');
    if (ui.selectedWorld !== 'flight' && ui.selectedWorld !== 'map') {
      ui.lastWorldBeforeFlight = ui.selectedWorld;
    }
    state.trackedFlightId = chip.dataset.flightPick;
    selectWorld('flight');
  });
}

elTabContent.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn || btn.disabled) return;
  const action = btn.dataset.action;

  switch (action) {
    case 'track-flight':
      state.trackedFlightId = btn.dataset.id;
      selectWorld('flight');
      break;
    case 'select-ship': {
      selectShipInUi(btn.dataset.id);
      const r = state.rockets.find((x) => x.id === btn.dataset.id);
      if (r && ui.launchScope !== 'all') ui.launchScope = r.location;
      ui.shipBayCollapsed = false;
      state.uiDirty = true;
      break;
    }
    case 'toggle-ship-bay-collapse':
      ui.shipBayCollapsed = !ui.shipBayCollapsed;
      state.uiDirty = true;
      break;
    case 'launch-scope': {
      const scope = btn.dataset.scope || 'earth';
      ui.launchScope = scope;
      if (scope !== 'all') {
        const wId = worldIdFromLoc(scope);
        ui.baseSubView = isStationLoc(scope) ? 'station' : 'surface';
        if (WORLDS[wId] && ui.selectedWorld !== wId) {
          ui.selectedWorld = wId;
          ui.lastWorldBeforeFlight = wId;
          const scopeIcon = WORLDS[wId].icon || '🌍';
          document.querySelectorAll('[data-scope-badge]').forEach((el) => { el.textContent = scopeIcon; });
        }
        const shipHere = state.rockets.find((r) => r.location === scope && r.status === 'ready')
          || state.rockets.find((r) => r.location === scope && r.status !== 'flying');
        if (shipHere) selectShipInUi(shipHere.id);
        syncCanvasView();
      }
      state.uiDirty = true;
      break;
    }
    case 'open-earth-vab':
      ui.baseSubView = 'surface';
      selectWorld('earth');
      ui.launchScope = 'earth';
      selectTab('launch');
      break;
    case 'open-local-shipyard': {
      const wId = btn.dataset.world || 'earth';
      ui.baseSubView = 'station';
      selectWorld(wId);
      selectTab('base');
      break;
    }
    case 'quick-dest':
      ui.planner.missionType = btn.dataset.mission;
      ui.planner.targetWorldId = btn.dataset.world;
      ui.planner.stationModuleId = '';
      saveRocketPlanSnapshot(ui);
      state.uiDirty = true;
      break;
    case 'buy-rocket': {
      const prev = state.rockets.length;
      buyRocket(state, btn.dataset.id);
      if (state.rockets.length > prev) selectShipInUi(state.rockets[state.rockets.length - 1].id);
      break;
    }
    case 'refurb-rocket':
      refurbishRocket(state, btn.dataset.id);
      break;
    case 'retire-rocket':
      if (ui.shipPlans) delete ui.shipPlans[btn.dataset.id];
      retireRocket(state, btn.dataset.id);
      break;
    case 'go-earth':
      selectWorld('earth');
      break;
    case 'ship-fuel-trip':
      refuelRocketForTrip(state, btn.dataset.rocket || ui.planner.rocketId, Number(btn.dataset.fuel));
      break;
    case 'ship-fuel-max':
    case 'refuel-max': {
      const r = state.rockets.find((x) => x.id === (btn.dataset.rocket || btn.dataset.id));
      if (r) {
        const stEval = r.stack ? evaluateModularStack(r.stack, 0, null, getTechSet(state), 1.0) : null;
        const maxF = stEval ? stEval.maxFuelUnits : (ROCKETS[r.typeId] ? ROCKETS[r.typeId].maxFuelUnits : 0);
        refuelRocketAtPad(state, r.id, maxF);
      }
      break;
    }
    case 'ship-fuel-unload':
      unloadRocketFuel(state, btn.dataset.rocket || ui.planner.rocketId);
      break;
    case 'ship-field-refuel': {
      const rawF = btn.dataset.fuel;
      const targetF = (rawF !== undefined && rawF !== '') ? Number(rawF) : null;
      fieldRefuelRocket(state, btn.dataset.rocket || ui.planner.rocketId, targetF);
      break;
    }
    case 'ship-crew-toggle':
    case 'toggle-crew':
      toggleRocketCrew(state, btn.dataset.rocket || ui.planner.rocketId, btn.dataset.id);
      break;
    case 'ship-cargo-adj':
    case 'cargo-adj':
      transferRocketCargo(state, btn.dataset.rocket || ui.planner.rocketId, btn.dataset.res, Number(btn.dataset.delta));
      break;
    case 'ship-cargo-batch':
      batchRocketCargo(state, btn.dataset.rocket || ui.planner.rocketId, btn.dataset.mode, {
        resourceId: btn.dataset.res || null,
        missionType: ui.planner.missionType,
        targetWorldId: ui.planner.targetWorldId,
      });
      break;
    case 'clear-cargo':
      batchRocketCargo(state, ui.planner.rocketId, 'unload_all');
      break;
    case 'preset-starter':
      batchRocketCargo(state, ui.planner.rocketId, 'starter', {
        missionType: ui.planner.missionType,
        targetWorldId: ui.planner.targetWorldId,
      });
      break;
    case 'preset-samples':
      batchRocketCargo(state, ui.planner.rocketId, 'samples', {
        missionType: ui.planner.missionType,
        targetWorldId: ui.planner.targetWorldId,
      });
      break;
    case 'vab-tab':
      ui.vabTab = btn.dataset.view;
      state.uiDirty = true;
      break;
    case 'assemble-preset': {
      const pr = VAB_PRESETS.find((p) => p.id === btn.dataset.id);
      const prev = state.rockets.length;
      if (pr) assembleModularRocket(state, pr);
      if (state.rockets.length > prev) selectShipInUi(state.rockets[state.rockets.length - 1].id);
      break;
    }
    case 'assemble-bp': {
      const bp = (state.customBlueprints || []).find((b) => b.id === btn.dataset.id);
      const prev = state.rockets.length;
      if (bp) assembleModularRocket(state, bp);
      if (state.rockets.length > prev) selectShipInUi(state.rockets[state.rockets.length - 1].id);
      break;
    }
    case 'save-bp': {
      const nameInput = document.getElementById('vab-bp-name');
      ui.vab.name = nameInput ? nameInput.value : '';
      saveCustomBlueprint(state, ui.vab);
      break;
    }
    case 'del-bp':
      deleteCustomBlueprint(state, btn.dataset.id);
      break;
    case 'assemble-custom': {
      const nameInput = document.getElementById('vab-bp-name');
      ui.vab.name = nameInput ? nameInput.value : '';
      const prev = state.rockets.length;
      assembleModularRocket(state, ui.vab);
      if (state.rockets.length > prev) selectShipInUi(state.rockets[state.rockets.length - 1].id);
      break;
    }
    case 'build-shipyard': {
      const prev = state.rockets.length;
      buildShipyardVessel(state, btn.dataset.world, btn.dataset.id);
      if (state.rockets.length > prev) {
        ui.shipBayCollapsed = false;
        selectShipInUi(state.rockets[state.rockets.length - 1].id);
      }
      break;
    }
    case 'plan-station-module': {
      const lifter = findGatewayLifterRocket(state, 2);
      if (lifter) {
        selectShipInUi(lifter.id);
        ui.launchScope = lifter.location;
      } else {
        ui.launchScope = 'earth';
      }
      ui.planner.missionType = 'station_module';
      ui.planner.targetWorldId = btn.dataset.world;
      ui.planner.stationModuleId = state.stations[btn.dataset.world] ? 'st_ppe' : 'st_core';
      ui.planner.autoFuel = true;
      saveRocketPlanSnapshot(ui);
      selectTab('launch');
      break;
    }
    case 'launch': {
      const launchedId = ui.planner.rocketId;
      const res = launchRocket(state, { ...ui.planner, cargo: {}, crewIds: [] });
      if (res.ok) {
        if (ui.shipPlans && launchedId) delete ui.shipPlans[launchedId];
        ui.planner.cargo = {};
        ui.planner.crewIds = [];
        ui.planner.stationModuleId = '';
        renderWorldStrip();
      }
      break;
    }
    case 'base-subview': {
      ui.baseSubView = btn.dataset.view;
      const curW = (ui.selectedWorld !== 'map' && ui.selectedWorld !== 'flight') ? worldIdFromLoc(ui.selectedWorld) : 'earth';
      ui.launchScope = (ui.baseSubView === 'station' && state.stations && state.stations[curW]) ? `station:${curW}` : curW;
      const shipAtView = state.rockets.find((r) => r.location === ui.launchScope && r.status !== 'flying');
      if (shipAtView) selectShipInUi(shipAtView.id);
      syncCanvasView();
      state.uiDirty = true;
      break;
    }
    case 'select-slot':
      ui.selectedSlot = Number(btn.dataset.slot);
      canvasView.setSelectedSlot(ui.selectedSlot);
      state.uiDirty = true;
      break;
    case 'build-slot':
      buildOrUpgradeSlotModule(state, btn.dataset.world, Number(btn.dataset.slot), btn.dataset.id);
      break;
    case 'demolish-slot':
      demolishSlotModule(state, btn.dataset.world, Number(btn.dataset.slot));
      break;
    case 'set-slot-mine':
      setSlotMineResource(state, btn.dataset.world, Number(btn.dataset.slot), btn.dataset.res);
      break;
    case 'upgrade-station':
      upgradeStationModule(state, btn.dataset.world, btn.dataset.id);
      break;
    case 'st-fuel':
      transferStationFuel(state, btn.dataset.world, btn.dataset.id, Number(btn.dataset.amt));
      break;
    case 'plan-station-core': {
      const lifter = findGatewayLifterRocket(state, 2);
      if (lifter) {
        selectShipInUi(lifter.id);
        ui.launchScope = lifter.location;
      } else {
        ui.launchScope = 'earth';
      }
      ui.planner.missionType = 'station_module';
      ui.planner.targetWorldId = btn.dataset.id;
      ui.planner.stationModuleId = 'st_core';
      ui.planner.autoFuel = true;
      saveRocketPlanSnapshot(ui);
      selectTab('launch');
      break;
    }
    case 'plan-from-rocket': {
      selectShipInUi(btn.dataset.id);
      const r = state.rockets.find((x) => x.id === btn.dataset.id);
      if (r) ui.launchScope = r.location;
      ui.planner.stationModuleId = '';
      saveRocketPlanSnapshot(ui);
      selectTab('launch');
      break;
    }
    case 'upgrade-hq':
      upgradeHqFacility(state, btn.dataset.id);
      break;
    case 'buy-res':
      buyMarketItem(state, btn.dataset.id, Number(btn.dataset.qty));
      break;
    case 'sell-res':
      sellMarketItem(state, btn.dataset.id, Number(btn.dataset.qty));
      break;
    case 'sell-all':
      sellAllExports(state);
      break;
    case 'plan-to-world': {
      const lander = findCrewedEarthRocket(state) || state.rockets.find((r) => r.location === 'earth' && r.status === 'ready');
      if (lander) {
        selectShipInUi(lander.id);
        ui.launchScope = lander.location;
      } else {
        ui.launchScope = 'earth';
      }
      ui.planner.missionType = 'land';
      ui.planner.targetWorldId = btn.dataset.id;
      saveRocketPlanSnapshot(ui);
      selectTab('launch');
      break;
    }
    case 'craft':
      queueCraft(state, btn.dataset.world, btn.dataset.id);
      break;
    case 'hire-astro':
      hireAstronaut(state, btn.dataset.role);
      break;
    case 'refresh-pool':
      refreshRecruitPoolAction(state);
      break;
    case 'train-astro':
      trainAstronaut(state, btn.dataset.id);
      break;
    case 'set-job':
      assignAstronautJob(state, btn.dataset.id, btn.dataset.job);
      break;
    case 'expedition':
      startExpedition(state, btn.dataset.world, btn.dataset.site, null, btn.dataset.rover === '1');
      break;
    case 'scan-world':
      startOrbitalScan(state, btn.dataset.id);
      break;
    case 'claim-contract':
      claimContract(state, btn.dataset.id);
      break;
    case 'unlock-tech':
      unlockTech(state, btn.dataset.id);
      renderWorldStrip();
      break;
    case 'emergency-grant':
      claimEmergencyGrant(state);
      break;
    case 'save-now':
      saveGame(state);
      showToast('Game saved locally!', 'good');
      break;
    case 'export-save': {
      const json = exportSaveJson(state);
      showModal(`<h3>Export Save JSON</h3>
        <div class="sub">Copy this text to back up or transfer your save to another device.</div>
        <textarea rows="8" readonly style="width:100%;">${json.replace(/</g, '&lt;')}</textarea>
        <button class="btn primary block" id="modal-close-btn">Close</button>`);
      break;
    }
    case 'import-save':
      showModal(`<h3>Import Save JSON</h3>
        <textarea id="import-json-input" rows="8" placeholder="Paste save JSON here..." style="width:100%;"></textarea>
        <div class="row">
          <button class="btn" id="modal-close-btn">Cancel</button>
          <button class="btn good" id="modal-import-confirm">Load Save</button>
        </div>`);
      document.getElementById('modal-import-confirm').onclick = () => {
        try {
          const imported = importSaveJson(document.getElementById('import-json-input').value);
          Object.assign(state, imported);
          audio.setMuted(state.muted);
          ui.shipPlans = {};
          ui.planner.rocketId = state.rockets[0]?.id || null;
          ui.planner.cargo = {};
          ui.planner.crewIds = [];
          ui.planner.stationModuleId = '';
          ui.selectedWorld = 'earth';
          ui.launchScope = 'earth';
          ui.baseSubView = 'surface';
          syncCanvasView();
          elModalBackdrop.hidden = true;
          renderWorldStrip();
          renderActiveTab(false);
          updateHud();
          showToast('Save imported successfully!', 'good');
        } catch (err) {
          showToast(err.message || 'Invalid JSON save.', 'alert');
        }
      };
      break;
    case 'toggle-locked-presets':
      ui.showLockedPresets = !ui.showLockedPresets;
      state.uiDirty = true;
      break;
    case 'tutorial-minimize':
      if (!state.tutorial) state.tutorial = { dismissed: false, minimized: false, completed: false, unlockAllPresets: false };
      state.tutorial.minimized = true;
      saveGame(state);
      state.uiDirty = true;
      break;
    case 'tutorial-expand':
      if (!state.tutorial) state.tutorial = { dismissed: false, minimized: false, completed: false, unlockAllPresets: false };
      state.tutorial.minimized = false;
      saveGame(state);
      state.uiDirty = true;
      break;
    case 'tutorial-skip':
      if (!state.tutorial) state.tutorial = { dismissed: false, minimized: false, completed: false, unlockAllPresets: false };
      state.tutorial.dismissed = true;
      saveGame(state);
      state.uiDirty = true;
      showToast('Guide hidden. Replay anytime in Tech → Settings.', 'info');
      break;
    case 'tutorial-restart':
      if (!state.tutorial) state.tutorial = { dismissed: false, minimized: false, completed: false, unlockAllPresets: false };
      state.tutorial.dismissed = false;
      state.tutorial.minimized = false;
      state.tutorial.completed = false;
      saveGame(state);
      state.uiDirty = true;
      showToast('Mission Director Guide enabled!', 'good');
      break;
    case 'guide-goto':
      if (btn.dataset.world) {
        ui.baseSubView = 'surface';
        selectWorld(btn.dataset.world);
      }
      if (btn.dataset.tab) selectTab(btn.dataset.tab);
      break;
    case 'guide-warp':
      state.timeWarp = Number(btn.dataset.warp) || 3600;
      audio.play('click');
      updateHud();
      break;
    case 'guide-plan-lunar-recon': {
      const r = findLunarReconRocket(state);
      if (!r) {
        showToast('Assemble Scout Lunar Probe (or Kestrel Lifter) in VAB Presets first.', 'warn');
        break;
      }
      selectShipInUi(r.id);
      ui.launchScope = r.location;
      ui.planner.missionType = 'orbit';
      ui.planner.targetWorldId = 'moon';
      ui.planner.satelliteId = 'recon_sat';
      ui.planner.stationModuleId = '';
      ui.planner.autoFuel = true;
      saveRocketPlanSnapshot(ui);
      selectTab('launch');
      showToast(`Loaded Lunar Recon plan on ${r.name}!`, 'good');
      break;
    }
    case 'guide-plan-lunar-landing': {
      const r = findCrewedEarthRocket(state);
      if (!r) {
        showToast('Assemble Selene Crew Lander in VAB Presets first.', 'warn');
        break;
      }
      selectShipInUi(r.id);
      ui.launchScope = r.location;
      ui.planner.missionType = 'land';
      ui.planner.targetWorldId = 'moon';
      ui.planner.stationModuleId = '';
      ui.planner.autoFuel = true;
      saveRocketPlanSnapshot(ui);
      selectTab('launch');
      showToast(`Loaded Moon Landing plan on ${r.name}! Pick crew & starter cargo.`, 'good');
      break;
    }
    case 'guide-goto-station': {
      const stIds = Object.keys(state.stations || {});
      if (stIds.length === 0) {
        selectTab('launch');
        showToast('Deploy a Gateway Core Node first to open an Orbital Station.', 'warn');
        break;
      }
      const wId = stIds.find((id) => (state.stations[id].modules?.drydock || 0) >= 1)
        || stIds.find((id) => (state.stations[id].modules?.ppe_solar || 0) >= 1)
        || stIds[0];
      ui.baseSubView = 'station';
      selectWorld(wId);
      selectTab('base');
      break;
    }
    case 'guide-plan-gateway-core': {
      const r = findGatewayLifterRocket(state, 2);
      if (!r) {
        showToast('Assemble Kestrel Gateway Lifter (Fairing M) in VAB Presets first.', 'warn');
        break;
      }
      const targetW = (!state.stations?.moon && state.outposts?.moon) ? 'moon' : (!state.stations?.earth ? 'earth' : 'moon');
      selectShipInUi(r.id);
      ui.launchScope = r.location;
      ui.planner.missionType = 'station_module';
      ui.planner.targetWorldId = targetW;
      ui.planner.stationModuleId = 'st_core';
      ui.planner.autoFuel = true;
      saveRocketPlanSnapshot(ui);
      selectTab('launch');
      showToast(`Loaded Gateway Core plan (${WORLDS[targetW].shortName}) on ${r.name}!`, 'good');
      break;
    }
    case 'guide-plan-ppe': {
      const r = findGatewayLifterRocket(state, 2);
      if (!r) {
        showToast('Assemble Kestrel Gateway Lifter (Fairing M) in VAB Presets first.', 'warn');
        break;
      }
      const stIds = Object.keys(state.stations || {});
      const targetW = stIds.find((id) => !((state.stations[id].modules?.ppe_solar || 0) >= 1)) || stIds[0] || 'earth';
      selectShipInUi(r.id);
      ui.launchScope = r.location;
      ui.planner.missionType = 'station_module';
      ui.planner.targetWorldId = targetW;
      ui.planner.stationModuleId = 'st_ppe';
      ui.planner.autoFuel = true;
      saveRocketPlanSnapshot(ui);
      selectTab('launch');
      showToast(`Loaded PPE Solar Truss plan (${WORLDS[targetW].shortName}) on ${r.name}!`, 'good');
      break;
    }
    case 'guide-plan-artemis-dock': {
      const r = findArtemisDockRocket(state);
      if (!r) {
        showToast('Assemble Artemis SLS + Orion or HLS Lander Delivery in VAB Presets first.', 'warn');
        break;
      }
      const stIds = Object.keys(state.stations || {});
      const targetW = stIds[0] || 'earth';
      const coMax = r.stack ? getStackCoManifestSize(r.stack) : 0;
      const needsPpe = state.stations?.[targetW] && !((state.stations[targetW].modules?.ppe_solar || 0) >= 1);
      selectShipInUi(r.id);
      ui.launchScope = r.location;
      ui.planner.missionType = 'dock';
      ui.planner.targetWorldId = targetW;
      ui.planner.stationModuleId = (coMax >= 2 && needsPpe) ? 'st_ppe' : '';
      ui.planner.autoFuel = true;
      saveRocketPlanSnapshot(ui);
      selectTab('launch');
      if (ui.planner.stationModuleId === 'st_ppe') {
        showToast(`Loaded Artemis Dock plan on ${r.name} with Co-Manifested PPE Solar Truss!`, 'good');
      } else {
        showToast(`Loaded Artemis Dock plan (${WORLDS[targetW].shortName}) on ${r.name}!`, 'good');
      }
      break;
    }
    case 'guide-plan-spacedock': {
      const r = findGatewayLifterRocket(state, 3);
      if (!r) {
        showToast('Assemble Super-Heavy Fairing L in VAB Presets first.', 'warn');
        break;
      }
      const stIds = Object.keys(state.stations || {});
      const targetW = stIds.find((id) => (state.stations[id].modules?.ppe_solar || 0) >= 1 && !((state.stations[id].modules?.drydock || 0) >= 1))
        || stIds[0]
        || 'earth';
      selectShipInUi(r.id);
      ui.launchScope = r.location;
      ui.planner.missionType = 'station_module';
      ui.planner.targetWorldId = targetW;
      ui.planner.stationModuleId = 'st_drydock';
      ui.planner.autoFuel = true;
      saveRocketPlanSnapshot(ui);
      selectTab('launch');
      showToast(`Loaded Orbital Spacedock plan (${WORLDS[targetW].shortName}) on ${r.name}!`, 'good');
      break;
    }
    case 'guide-plan-mars-recon': {
      const r = findMarsReconRocket(state);
      if (!r) {
        showToast('Assemble Kestrel Gateway Lifter or Scout Lunar Probe in VAB Presets first.', 'warn');
        break;
      }
      const techSet = getTechSet(state);
      const ev = r.stack ? evaluateModularStack(r.stack, 1.6, null, techSet, 1.0) : null;
      const canRelay = techSet.has('tech_tracking') && (
        (ev && ev.fairingSize >= 2 && ev.maxPayload >= 1.6 && ev.totalDv >= WORLDS.mars.orbitDv)
        || (!r.stack && (ROCKETS[r.typeId]?.maxPayload || 0) >= 1.6)
      );
      selectShipInUi(r.id);
      ui.launchScope = r.location;
      ui.planner.missionType = 'orbit';
      ui.planner.targetWorldId = 'mars';
      ui.planner.satelliteId = canRelay ? 'deepspace_relay' : 'recon_sat';
      ui.planner.stationModuleId = '';
      ui.planner.autoFuel = true;
      saveRocketPlanSnapshot(ui);
      selectTab('launch');
      showToast(`Loaded Mars ${canRelay ? 'Deep Space Relay' : 'Recon Sat'} plan on ${r.name}!`, 'good');
      break;
    }
    case 'reset-game':
      showModal(`<h3>Start New Agency?</h3>
        <div class="sub">This resets your current local save. Export JSON first if you want a backup.</div>
        <div class="row">
          <button class="btn" id="modal-close-btn">Cancel</button>
          <button class="btn danger" id="modal-reset-confirm">Reset Game</button>
        </div>`);
      document.getElementById('modal-reset-confirm').onclick = () => {
        const fresh = resetGame();
        Object.assign(state, fresh);
        audio.setMuted(false);
        ui.shipPlans = {};
        ui.planner.rocketId = fresh.rockets[0]?.id || null;
        ui.planner.cargo = {};
        ui.planner.crewIds = [];
        ui.planner.stationModuleId = '';
        ui.planner.staticFire = false;
        ui.focusedFacility = null;
        ui.selectedWorld = 'earth';
        ui.launchScope = 'earth';
        ui.shipBayCollapsed = false;
        ui.baseSubView = 'surface';
        ui.showLockedPresets = false;
        syncCanvasView();
        elModalBackdrop.hidden = true;
        renderWorldStrip();
        renderActiveTab(false);
        updateHud();
        showToast('New space program initialized!', 'good');
      };
      break;
  }

  consumeEvents();
  if (state.uiDirty) {
    renderWorldStrip();
    renderActiveTab(true);
    state.uiDirty = false;
  }
  updateHud();
});

// Sync VAB blueprint name on typing so background ticks never wipe user input
elTabContent.addEventListener('input', (e) => {
  if (e.target && e.target.id === 'vab-bp-name') {
    ui.vab.name = e.target.value;
  }
});

elTabContent.addEventListener('change', (e) => {
  const el = e.target;
  if (el.dataset.vab) {
    ui.vab[el.dataset.vab] = el.value;
    state.uiDirty = true;
    renderActiveTab(true);
    state.uiDirty = false;
    return;
  }
  if (el.dataset.planner) {
    const key = el.dataset.planner;
    if (key === 'rocketId') {
      selectShipInUi(el.value);
    } else {
      if (key === 'autoFuel') ui.planner.autoFuel = el.checked;
      else if (key === 'packReturn') ui.planner.packReturn = el.checked;
      else if (key === 'leoPitstop') ui.planner.leoPitstop = el.checked;
      else if (key === 'staticFire') ui.planner.staticFire = el.checked;
      else if (key === 'fuelUnits') ui.planner.fuelUnits = Number(el.value);
      else {
        ui.planner[key] = el.value;
        if (key === 'missionType') {
          ui.planner.stationModuleId = '';
        }
        if (key === 'missionType' && el.value === 'land' && ui.planner.targetWorldId === 'earth') {
          ui.planner.targetWorldId = 'moon';
        } else if (key === 'missionType' && el.value === 'dock') {
          const curR = state.rockets.find((x) => x.id === ui.planner.rocketId);
          const curOriginLoc = curR ? curR.location : 'earth';
          const curOriginW = worldIdFromLoc(curOriginLoc);
          const sts = Object.keys(state.stations || {}).filter((w) => `station:${w}` !== curOriginLoc);
          if (sts.length > 0) ui.planner.targetWorldId = sts.includes(curOriginW) ? curOriginW : sts[0];
        }
      }
      saveRocketPlanSnapshot(ui);
    }
    state.uiDirty = true;
    renderActiveTab(true);
    state.uiDirty = false;
  } else if (el.dataset.action === 'auto-route') {
    configureAutoRoute(state, el.dataset.id, el.value, null);
    consumeEvents();
    renderActiveTab(true);
    state.uiDirty = false;
  } else if (el.dataset.action === 'toggle-autounload') {
    state.autoUnloadOnArrival = Boolean(el.checked);
    saveGame(state);
    state.uiDirty = true;
    renderActiveTab(true);
    state.uiDirty = false;
  } else if (el.dataset.action === 'toggle-offline') {
    state.offlineEnabled = el.checked;
    saveGame(state);
  } else if (el.dataset.action === 'toggle-autoslow') {
    state.autoSlowArrival = el.checked;
    saveGame(state);
  } else if (el.dataset.action === 'toggle-autopause') {
    state.autoPauseEvents = el.checked;
    saveGame(state);
  } else if (el.dataset.action === 'toggle-unlock-presets') {
    if (!state.tutorial) state.tutorial = { dismissed: false, minimized: false, completed: false, unlockAllPresets: false };
    state.tutorial.unlockAllPresets = el.checked;
    saveGame(state);
    state.uiDirty = true;
    renderActiveTab(true);
    state.uiDirty = false;
  }
});

// Backdrop click closes modal
if (elModalBackdrop) {
  elModalBackdrop.addEventListener('click', (e) => {
    if (e.target === elModalBackdrop) elModalBackdrop.hidden = true;
  });
}

// Keyboard shortcuts: Escape closes modal; Space pause, 1..5 time warp tiers
window.addEventListener('keydown', (e) => {
  if (elModalBackdrop && !elModalBackdrop.hidden) {
    if (e.key === 'Escape') elModalBackdrop.hidden = true;
    return;
  }
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') { e.preventDefault(); state.timeWarp = state.timeWarp === 0 ? 60 : 0; updateHud(); }
  else if (e.key === '1') { state.timeWarp = 1; updateHud(); }
  else if (e.key === '2') { state.timeWarp = 60; updateHud(); }
  else if (e.key === '3') { state.timeWarp = 3600; updateHud(); }
  else if (e.key === '4') { state.timeWarp = 86400; updateHud(); }
  else if (e.key === '5') { state.timeWarp = 864000; updateHud(); }
});

renderWorldStrip();
renderActiveTab(false);
updateHud();
state.uiDirty = false;

// Realistic Time Warp heartbeat: gameSecondsPerRealSecond = state.timeWarp (1, 60, 3600, 86400, 864000)
let lastWallMs = Date.now();
let hudAccum = 0;
let saveAccum = 0;

function advanceSimulationAndHud() {
  const now = Date.now();
  const realDt = Math.max(0, Math.min(0.25, (now - lastWallMs) / 1000));
  lastWallMs = now;
  if (realDt <= 0) return 0;

  if (state.timeWarp > 0) {
    const dtGameDays = (realDt * state.timeWarp) / 86400;
    stepSimulation(state, dtGameDays);
  }

  consumeEvents();

  hudAccum += realDt;
  if (hudAccum >= 0.2) {
    hudAccum = 0;
    updateHud();
    const activeEl = document.activeElement;
    const editingForm = activeEl && elTabContent.contains(activeEl) && ['INPUT', 'SELECT', 'TEXTAREA'].includes(activeEl.tagName);
    if (state.uiDirty && !editingForm) {
      renderWorldStrip();
      renderActiveTab(true);
      state.uiDirty = false;
    }
  }

  saveAccum += realDt;
  if (saveAccum >= 12) {
    saveAccum = 0;
    saveGame(state);
  }
  return realDt;
}

function tick(ts) {
  const realDt = advanceSimulationAndHud();
  canvasView.render(state, realDt || 0.016, ts / 1000);
  requestAnimationFrame(tick);
}

// Flush saves immediately when phone/desktop tab is backgrounded or closed
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') saveGame(state);
});
window.addEventListener('pagehide', () => saveGame(state));

setInterval(advanceSimulationAndHud, 200);
requestAnimationFrame(tick);
