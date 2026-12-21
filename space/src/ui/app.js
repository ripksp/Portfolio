// Main application controller, realistic time-warp heartbeat & event delegation
import { ROCKETS } from '../data/catalog.js';
import { VAB_PRESETS } from '../data/parts.js';
import { WORLDS, WORLD_ORDER, isWorldUnlocked, worldIdFromLoc } from '../data/worlds.js';
import {
  assembleModularRocket,
  assignAstronautJob,
  buildOrUpgradeSlotModule,
  buildShipyardVessel,
  buyMarketItem,
  buyRocket,
  claimContract,
  claimEmergencyGrant,
  configureAutoRoute,
  deleteCustomBlueprint,
  demolishSlotModule,
  hireAstronaut,
  launchRocket,
  queueCraft,
  refuelRocketAtPad,
  refurbishRocket,
  retireRocket,
  saveCustomBlueprint,
  sellAllExports,
  sellMarketItem,
  setSlotMineResource,
  startExpedition,
  startOrbitalScan,
  transferStationFuel,
  unlockTech,
  upgradeHqFacility,
  upgradeStationModule,
} from '../engine/actions.js';
import { formatDuration } from '../engine/physics.js';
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
  renderBaseTab,
  renderCrewTab,
  renderLaunchTab,
  renderMissionsTab,
  renderTechTab,
} from './tabs.js';

const { state, isNew } = loadGame();
audio.setMuted(state.muted);

const ui = {
  activeTab: 'launch',
  selectedWorld: 'earth', // worldId | 'flight' | 'map'
  baseSubView: 'surface', // 'surface' | 'station'
  selectedSlot: 3,
  vabTab: 'presets',
  vab: {
    name: '',
    topId: 'fairing_m',
    upperId: 'upper_centaur',
    coreId: 'core_kestrel',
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
  },
};

const elCredits = document.getElementById('hud-credits');
const elScience = document.getElementById('hud-science');
const elDay = document.getElementById('hud-day');
const elWorldStrip = document.getElementById('world-strip');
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

const canvasView = new CanvasView(document.getElementById('game-canvas'), (meta) => {
  if (meta.selectRocketId) {
    ui.planner.rocketId = meta.selectRocketId;
    ui.planner.stationModuleId = '';
    selectTab('launch');
  } else if (meta.flightId) {
    state.trackedFlightId = meta.flightId;
    selectWorld('flight');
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
}

function selectWorld(worldId) {
  ui.selectedWorld = worldId;
  if (worldId === 'map' || worldId === 'flight') {
    // preserve baseSubView for next world tap
  } else if (!state.stations || !state.stations[worldId]) {
    ui.baseSubView = 'surface';
  }
  syncCanvasView();
  renderWorldStrip();
  state.uiDirty = true;
}

function selectTab(tabId) {
  ui.activeTab = tabId;
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === tabId);
  });
  syncCanvasView();
  state.uiDirty = true;
  renderActiveTab(false);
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
  if (state.flights.length > 0 || ui.selectedWorld === 'flight') {
    pills.push(`<button class="world-pill ${ui.selectedWorld === 'flight' ? 'active' : ''}" data-world-pick="flight">🚀 Flight (${state.flights.length})</button>`);
  }
  pills.push(`<button class="world-pill ${ui.selectedWorld === 'map' ? 'active' : ''}" data-world-pick="map">🪐 Map</button>`);
  elWorldStrip.innerHTML = pills.join('');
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

function renderActiveTab(preserveScroll = true) {
  const prevScroll = preserveScroll ? elTabContent.scrollTop : 0;
  let html = '';
  switch (ui.activeTab) {
    case 'launch': html = renderLaunchTab(state, ui); break;
    case 'base': html = renderBaseTab(state, ui); break;
    case 'crew': html = renderCrewTab(state, ui); break;
    case 'missions': html = renderMissionsTab(state); break;
    case 'tech': html = renderTechTab(state); break;
  }
  elTabContent.innerHTML = html;
  elTabContent.scrollTop = prevScroll;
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
  elTelIncome.textContent = `+$${inc.credits.toLocaleString()}/d · +${inc.science}⚗️/d`;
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

elTabContent.addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn || btn.disabled) return;
  const action = btn.dataset.action;

  switch (action) {
    case 'track-flight':
      state.trackedFlightId = btn.dataset.id;
      selectWorld('flight');
      break;
    case 'buy-rocket':
      buyRocket(state, btn.dataset.id);
      break;
    case 'refurb-rocket':
      refurbishRocket(state, btn.dataset.id);
      break;
    case 'retire-rocket':
      retireRocket(state, btn.dataset.id);
      break;
    case 'refuel-max': {
      const r = state.rockets.find((x) => x.id === btn.dataset.id);
      if (r) refuelRocketAtPad(state, r.id, ROCKETS[r.typeId].maxFuelUnits);
      break;
    }
    case 'toggle-crew': {
      const id = btn.dataset.id;
      const idx = ui.planner.crewIds.indexOf(id);
      if (idx >= 0) ui.planner.crewIds.splice(idx, 1);
      else ui.planner.crewIds.push(id);
      state.uiDirty = true;
      break;
    }
    case 'cargo-adj': {
      const resId = btn.dataset.res;
      const delta = Number(btn.dataset.delta);
      const r = state.rockets.find((x) => x.id === ui.planner.rocketId);
      const loc = r ? r.location : 'earth';
      const wId = worldIdFromLoc(loc);
      const srcInv = loc === 'earth' ? state.earthInventory : (loc.startsWith('station:') ? state.stations[wId]?.inventory : state.outposts[loc]?.inventory) || {};
      const maxAvail = (resId === 'fuel' && !loc.startsWith('station:')) ? Math.floor(srcInv.fuel || 0) : Math.floor(srcInv[resId] || 0);
      const next = Math.max(0, Math.min(maxAvail, (ui.planner.cargo[resId] || 0) + delta));
      if (next === 0) delete ui.planner.cargo[resId];
      else ui.planner.cargo[resId] = next;
      state.uiDirty = true;
      break;
    }
    case 'clear-cargo':
      ui.planner.cargo = {};
      state.uiDirty = true;
      break;
    case 'preset-starter':
      ui.planner.cargo = {
        module_kit: Math.min(3, Math.floor(state.earthInventory.module_kit || 0)),
        life_support: Math.min(6, Math.floor(state.earthInventory.life_support || 0)),
      };
      state.uiDirty = true;
      showToast('Loaded Lunar Outpost Starter cargo.', 'info');
      break;
    case 'preset-samples': {
      const r = state.rockets.find((x) => x.id === ui.planner.rocketId);
      const loc = r ? r.location : 'earth';
      const wId = worldIdFromLoc(loc);
      const srcInv = loc.startsWith('station:') ? state.stations[wId]?.inventory : state.outposts[loc]?.inventory;
      if (srcInv && (srcInv.science_sample || 0) >= 1) {
        ui.planner.cargo.science_sample = Math.floor(srcInv.science_sample);
        state.uiDirty = true;
        showToast(`Loaded ${ui.planner.cargo.science_sample} Science Sample(s)!`, 'info');
      } else {
        showToast('No Science Samples in storage here.', 'warn');
      }
      break;
    }
    case 'vab-tab':
      ui.vabTab = btn.dataset.view;
      state.uiDirty = true;
      break;
    case 'assemble-preset': {
      const pr = VAB_PRESETS.find((p) => p.id === btn.dataset.id);
      if (pr) assembleModularRocket(state, pr);
      break;
    }
    case 'assemble-bp': {
      const bp = (state.customBlueprints || []).find((b) => b.id === btn.dataset.id);
      if (bp) assembleModularRocket(state, bp);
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
      assembleModularRocket(state, ui.vab);
      break;
    }
    case 'build-shipyard':
      buildShipyardVessel(state, btn.dataset.world, btn.dataset.id);
      break;
    case 'plan-station-module':
      ui.planner.missionType = 'station_module';
      ui.planner.targetWorldId = btn.dataset.world;
      ui.planner.stationModuleId = state.stations[btn.dataset.world] ? 'st_ppe' : 'st_core';
      selectTab('launch');
      break;
    case 'launch': {
      const res = launchRocket(state, ui.planner);
      if (res.ok) {
        ui.planner.cargo = {};
        ui.planner.crewIds = [];
        ui.planner.stationModuleId = '';
        renderWorldStrip();
      }
      break;
    }
    case 'base-subview':
      ui.baseSubView = btn.dataset.view;
      syncCanvasView();
      state.uiDirty = true;
      break;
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
    case 'plan-station-core':
      ui.planner.missionType = 'station_module';
      ui.planner.targetWorldId = btn.dataset.id;
      ui.planner.stationModuleId = 'st_core';
      selectTab('launch');
      break;
    case 'plan-from-rocket':
      ui.planner.rocketId = btn.dataset.id;
      ui.planner.stationModuleId = '';
      selectTab('launch');
      break;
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
    case 'plan-to-world':
      ui.planner.missionType = 'land';
      ui.planner.targetWorldId = btn.dataset.id;
      selectTab('launch');
      break;
    case 'craft':
      queueCraft(state, btn.dataset.world, btn.dataset.id);
      break;
    case 'hire-astro':
      hireAstronaut(state, btn.dataset.role);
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
          ui.planner.rocketId = state.rockets[0]?.id || null;
          ui.planner.cargo = {};
          ui.planner.crewIds = [];
          ui.planner.stationModuleId = '';
          ui.selectedWorld = 'earth';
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
        ui.planner.rocketId = fresh.rockets[0]?.id || null;
        ui.planner.cargo = {};
        ui.planner.crewIds = [];
        ui.selectedWorld = 'earth';
        ui.baseSubView = 'surface';
        syncCanvasView();
        elModalBackdrop.hidden = true;
        renderWorldStrip();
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
    if (key === 'autoFuel') ui.planner.autoFuel = el.checked;
    else if (key === 'packReturn') ui.planner.packReturn = el.checked;
    else if (key === 'leoPitstop') ui.planner.leoPitstop = el.checked;
    else if (key === 'fuelUnits') ui.planner.fuelUnits = Number(el.value);
    else {
      ui.planner[key] = el.value;
      if (key === 'rocketId' || key === 'missionType') {
        ui.planner.stationModuleId = '';
      }
      if (key === 'missionType' && el.value === 'land' && ui.planner.targetWorldId === 'earth') {
        ui.planner.targetWorldId = 'moon';
      } else if (key === 'missionType' && el.value === 'dock') {
        const sts = Object.keys(state.stations || {});
        if (sts.length > 0) ui.planner.targetWorldId = sts[0];
      }
    }
    state.uiDirty = true;
    renderActiveTab(true);
    state.uiDirty = false;
  } else if (el.dataset.action === 'auto-route') {
    configureAutoRoute(state, el.dataset.id, el.value, null);
    consumeEvents();
    renderActiveTab(true);
    state.uiDirty = false;
  } else if (el.dataset.action === 'toggle-offline') {
    state.offlineEnabled = el.checked;
    saveGame(state);
  } else if (el.dataset.action === 'toggle-autoslow') {
    state.autoSlowArrival = el.checked;
    saveGame(state);
  }
});

// Keyboard shortcuts: Space pause, 1..5 time warp tiers
window.addEventListener('keydown', (e) => {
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
