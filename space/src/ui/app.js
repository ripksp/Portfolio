// Main application controller: Title Screen lifecycle, Era gating, Mission Control HUD & event delegation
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
  buildOrUpgradeOutpostModule,
  buildOrUpgradeSlotModule,
  buildShipyardVessel,
  buyMarketItem,
  buyRocket,
  claimContract,
  claimEmergencyGrant,
  configureAutoRoute,
  deleteCustomBlueprint,
  demolishOutpostModule,
  demolishSlotModule,
  fieldRefuelRocket,
  hireAstronaut,
  isEmergencyGrantEligible,
  launchRocket,
  queueCraft,
  refitStationModule,
  refuelRocketAtPad,
  refuelRocketForTrip,
  refreshRecruitPoolAction,
  refurbishRocket,
  resolveExpeditionEvent,
  retireRocket,
  saveCustomBlueprint,
  sellAllExports,
  sellMarketItem,
  setOutpostMineResource,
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
  upgradeRover,
  upgradeStationModule,
} from '../engine/actions.js';
import { evaluateModularStack, formatDuration, getStackCoManifestSize } from '../engine/physics.js';
import {
  getAgencyEra,
  getEraMeta,
  isSolarMapVisible,
  isTabVisible,
  isWorldVisible,
} from '../engine/progression.js';
import {
  applyOfflineProgress,
  getDailyIncomeSummary,
  getOutpostLsDays,
  stepSimulation,
} from '../engine/simulation.js';
import {
  createInitialState,
  exportSaveJson,
  getTechSet,
  importSaveJson,
  loadGame,
  resetGame,
  saveGame,
} from '../engine/state.js';
import {
  deleteSlot,
  exportLegacySaveJson,
  exportSlotJson,
  importSlotJson,
  listSlots,
} from '../engine/storage.js';
import {
  evaluateTrophies,
  getAgencyTelemetrySummary,
  getTrophyWallSummary,
} from '../engine/trophies.js';
import { audio } from '../render/audio.js';
import { CanvasView } from '../render/canvasView.js';
import { getModularStackSprite, getPlanetSprite, getRocketSprite } from '../render/sprites.js';
import {
  loadRocketPlanSnapshot,
  renderBaseTab,
  renderCrewTab,
  renderLaunchTab,
  renderMissionsTab,
  renderTechTab,
  saveRocketPlanSnapshot,
} from './tabs.js';
import { renderTitleScreen } from './titleScreen.js';

function esc(s) {
  return String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

const SVG_SOUND_ON = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path><path d="M19.07 4.93a10 10 0 0 1 0 14.14"></path></svg>`;
const SVG_SOUND_OFF = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5"></polygon><line x1="22" y1="9" x2="16" y2="15"></line><line x1="16" y1="9" x2="22" y2="15"></line></svg>`;

let state = createInitialState({ slotId: 1 });
let lastEra = 0;

const ui = {
  screen: 'title', // 'title' | 'playing'
  activeTab: 'launch',
  selectedWorld: 'earth', // worldId | 'flight' | 'map'
  baseSubView: 'surface', // 'surface' | 'station'
  launchScope: 'earth',   // 'earth' | worldId | 'station:<worldId>' | 'all'
  shipBayCollapsed: false,
  shipBayTab: 'launch',   // 'launch' | 'cargo' | 'crew'
  shipPlans: {},
  selectedSlot: 3,
  selectedBuildingId: null,
  focusedFacility: null,
  lastWorldBeforeFlight: 'earth',
  vabTab: 'presets',
  showLockedPresets: false,
  title: {
    creatingSlotId: null,
    newMode: 'campaign',
    draftName: 'Artemis Program',
    confirmDeleteSlotId: null,
  },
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
    rocketId: null,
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

const elApp = document.getElementById('app');
const elTitleScreen = document.getElementById('title-screen');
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
const elBtnMenu = document.getElementById('btn-menu');
const elDesktopTabSep = document.getElementById('desktop-tab-sep');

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
  } else if (meta.buildingId) {
    ui.baseSubView = 'surface';
    ui.selectedBuildingId = meta.buildingId;
    canvasView.setSelectedBuilding(meta.buildingId);
    selectTab('base');
    setTimeout(() => {
      const card = document.getElementById(`colony-mod-${meta.buildingId}`);
      if (card) card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 30);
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
  if (ui.screen === 'playing') canvasView.resize();
}

syncAppViewportHeight();
window.addEventListener('resize', syncAppViewportHeight);
window.addEventListener('orientationchange', () => setTimeout(syncAppViewportHeight, 120));
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', syncAppViewportHeight);
}

// Guard Service Worker registration so Capacitor native builds never register SW
if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !window.Capacitor) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}

audio.installGlobalUnlock();

function showModal(html, { wideTrophy = false } = {}) {
  elModalCard.classList.toggle('trophy-modal', Boolean(wideTrophy));
  elModalCard.innerHTML = html;
  elModalBackdrop.hidden = false;
  const closeBtn = document.getElementById('modal-close-btn');
  if (closeBtn) closeBtn.addEventListener('click', () => { elModalBackdrop.hidden = true; });
}

function showToast(message, level = 'info', durationMs = 2800) {
  const div = document.createElement('div');
  div.className = `toast ${level}`;
  div.textContent = message;
  div.title = 'Tap to dismiss';
  div.addEventListener('click', () => div.remove());
  elToastStack.appendChild(div);
  setTimeout(() => div.remove(), durationMs);
  const maxToasts = window.innerWidth < 600 ? 2 : 3;
  while (elToastStack.children.length > maxToasts) elToastStack.firstChild.remove();
}

function consumeEvents() {
  const deferredTrophies = [];
  while (state.pendingEvents && state.pendingEvents.length > 0) {
    const evt = state.pendingEvents.shift();
    if (evt.type === 'toast') showToast(evt.message, evt.level);
    else if (evt.type === 'sfx') audio.play(evt.sfx);
    else if (evt.type === 'trophyUnlocked') {
      deferredTrophies.push(evt);
    } else if (evt.type === 'boosterLanding') {
      audio.play('booster_land');
    } else if (evt.type === 'stationAssemble') {
      audio.play('dock');
    } else if (evt.type === 'expeditionEvent') {
      audio.play('event');
    } else if (evt.type === 'launchAnim') {
      canvasView.triggerAnim('launch', evt.worldId, evt.rocketTypeId, evt.stack || null, {
        reusableStage1: evt.reusableStage1,
        reusableSides: evt.reusableSides,
      });
    } else if (evt.type === 'landAnim') {
      canvasView.triggerAnim('land', evt.worldId, evt.rocketTypeId, evt.stack || null);
    }
  }
  for (const tEvt of deferredTrophies) {
    audio.play('trophy');
    showToast(`★ Trophy Unlocked: ${tEvt.title || 'Milestone'}!`, 'good', 3400);
  }
}

function syncEraVisibility() {
  const tabs = document.querySelectorAll('.tab-btn[data-tab]');
  tabs.forEach((btn) => {
    btn.hidden = !isTabVisible(state, btn.dataset.tab);
  });
  if (elDesktopTabSep) {
    const rightVisible = isTabVisible(state, 'crew') || isTabVisible(state, 'missions') || isTabVisible(state, 'tech');
    elDesktopTabSep.hidden = !rightVisible;
  }
  if (!isTabVisible(state, ui.activeTab)) {
    ui.activeTab = 'launch';
  }
  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.tab === ui.activeTab);
  });
  if (ui.selectedWorld !== 'flight') {
    if (ui.selectedWorld === 'map' && !isSolarMapVisible(state)) {
      ui.selectedWorld = 'earth';
    } else if (ui.selectedWorld !== 'map' && !isWorldVisible(state, ui.selectedWorld)) {
      ui.selectedWorld = 'earth';
    }
  }
}

function checkEraAdvancement() {
  const curEra = getAgencyEra(state);
  if (curEra > lastEra) {
    lastEra = curEra;
    const meta = getEraMeta(curEra);
    syncEraVisibility();
    renderWorldStrip();
    state.uiDirty = true;
    showToast(`★ ${meta.name} — ${meta.summary}`, 'good');
  }
}

function enterGame(nextState, { checkOffline = false } = {}) {
  state = nextState;
  evaluateTrophies(state);
  // Clear any retroactive evaluation events on load so only newly earned live trophies toast
  if (Array.isArray(state.pendingEvents)) {
    state.pendingEvents = state.pendingEvents.filter((e) => e && e.type !== 'trophyUnlocked');
  }
  audio.setMuted(Boolean(state.muted));
  const hapticsOn = state.hapticsEnabled !== false && (!state.settings || state.settings.hapticsEnabled !== false);
  audio.setHaptics(hapticsOn);
  ui.shipPlans = {};
  ui.shipBayTab = 'launch';
  ui.shipBayCollapsed = false;
  ui.selectedWorld = 'earth';
  ui.launchScope = 'earth';
  ui.baseSubView = 'surface';
  ui.selectedBuildingId = null;
  ui.focusedFacility = null;
  ui.showLockedPresets = false;
  ui.vabTab = 'presets';
  ui.planner.rocketId = state.rockets[0]?.id || null;
  ui.planner.cargo = {};
  ui.planner.crewIds = [];
  ui.planner.stationModuleId = '';
  ui.planner.staticFire = false;
  ui.planner.autoFuel = true;
  ui.planner.packReturn = false;
  ui.planner.leoPitstop = false;
  lastEra = getAgencyEra(state);
  lastWallMs = Date.now();
  hudAccum = 0;
  saveAccum = 0;

  ui.screen = 'playing';
  elApp.classList.remove('is-title');
  if (elTitleScreen) elTitleScreen.hidden = true;
  elModalBackdrop.hidden = true;

  syncEraVisibility();
  syncCanvasView();
  canvasView.setSelectedBuilding(null);
  canvasView.resize();
  renderWorldStrip();
  renderActiveTab(false);
  updateHud();
  state.uiDirty = false;

  if (checkOffline && state.lastRealTime) {
    const elapsedSec = (Date.now() - state.lastRealTime) / 1000;
    const summary = applyOfflineProgress(state, elapsedSec);
    if (summary && summary.daysElapsed >= 0.2) {
      saveGame(state);
      showModal(
        `<h3>Welcome Back, Director</h3>
        <div class="sub">${esc(state.agencyName || 'Agency')} operated for <strong>${summary.daysElapsed}</strong> Sols while you were away.</div>
        <div class="item-line"><span>Credits Earned</span><strong class="green">+$${summary.creditsEarned.toLocaleString()}</strong></div>
        <div class="item-line"><span>Science Gained</span><strong class="cyan">+${summary.scienceEarned} SCI</strong></div>
        ${summary.stoppedForSafety ? `<div class="sub amber">Offline simulation paused safely before an outpost ran low on life support.</div>` : ''}
        <button class="btn primary block" id="modal-close-btn">Continue Mission</button>`
      );
    }
  }
}

function openTitleScreen() {
  if (ui.screen === 'playing') {
    saveGame(state);
  }
  ui.screen = 'title';
  ui.title.confirmDeleteSlotId = null;
  elApp.classList.add('is-title');
  elModalBackdrop.hidden = true;
  if (elTitleScreen) {
    elTitleScreen.hidden = false;
    renderTitleScreen(elTitleScreen, ui.title);
  }
}

function openImportModal(defaultSlotId = null) {
  const showSlotPicker = defaultSlotId !== null;
  const targetDefault = defaultSlotId || state.slotId || 1;
  showModal(`<h3>Import Save JSON</h3>
    ${showSlotPicker ? `<label class="sub">Destination Slot
      <select id="import-slot-select" style="width:100%;margin-top:3px;">
        <option value="1" ${targetDefault === 1 ? 'selected' : ''}>Slot 1</option>
        <option value="2" ${targetDefault === 2 ? 'selected' : ''}>Slot 2</option>
        <option value="3" ${targetDefault === 3 ? 'selected' : ''}>Slot 3</option>
      </select>
    </label>` : ''}
    <textarea id="import-json-input" rows="8" placeholder="Paste save JSON here..." style="width:100%;"></textarea>
    <div class="row">
      <button class="btn" id="modal-close-btn">Cancel</button>
      <button class="btn good" id="modal-import-confirm">Load Save</button>
    </div>`);
  document.getElementById('modal-import-confirm').addEventListener('click', () => {
    try {
      const selEl = document.getElementById('import-slot-select');
      const slot = selEl ? Number(selEl.value) : (state.slotId || 1);
      const imported = importSaveJson(document.getElementById('import-json-input').value, slot);
      enterGame(imported, { checkOffline: false });
      showToast(`Save imported into Slot ${slot}!`, 'good');
    } catch (err) {
      showToast(err.message || 'Invalid JSON save.', 'alert');
    }
  });
}

function renderTrophyBadgeSvg(icon, color, unlocked) {
  const stroke = unlocked ? color : '#64748b';
  let glyph = '';
  switch (icon) {
    case 'sat':
    case 'moon_sat':
      glyph = `<rect x="9" y="9" width="6" height="6" rx="1"/><path d="M3 8h4v8H3zM17 8h4v8h-4zM7 12h2M15 12h2"/><path d="M12 15v4m-2 0h4"/>`;
      break;
    case 'tech':
    case 'science':
      glyph = `<path d="M9 3h6M10 3v5l-5 8a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-8V3"/><path d="M7.5 14h9"/>`;
      break;
    case 'booster':
      glyph = `<path d="M12 3l3 4v8H9V7l3-4z"/><path d="M9 15l-3 4M15 15l3 4M10.5 15v3M13.5 15v3"/>`;
      break;
    case 'moon_boot':
      glyph = `<path d="M8 4h5v7l4 3a2 2 0 0 1 1 1.7V18H6v-3l2-2V4z"/><path d="M6 20h12"/>`;
      break;
    case 'colony':
      glyph = `<path d="M4 18a8 8 0 0 1 16 0"/><path d="M2 18h20M9 18v-4h6v4M12 6v4"/>`;
      break;
    case 'sample':
      glyph = `<polygon points="12 3 19 8 17 18 7 18 5 8"/><path d="M12 3v7l5 8M12 10L7 18"/>`;
      break;
    case 'isru':
      glyph = `<path d="M12 3c3.5 4.5 6 7.5 6 11a6 6 0 0 1-12 0c0-3.5 2.5-6.5 6-11z"/><path d="M12 11v6m-2.5-2.5h5"/>`;
      break;
    case 'station':
      glyph = `<circle cx="12" cy="12" r="3"/><path d="M2 10h6v4H2zM16 10h6v4h-6zM12 4v5M12 15v5"/>`;
      break;
    case 'dock':
      glyph = `<path d="M4 12h6m4 0h6"/><polygon points="8 8 12 12 8 16"/><polygon points="16 8 12 12 16 16"/>`;
      break;
    case 'shipyard':
      glyph = `<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M12 7l3 5-3 5-3-5 3-5z"/>`;
      break;
    case 'fleet':
      glyph = `<path d="M12 3l3.5 6v6h-7V9L12 3z"/><path d="M8.5 13L5 17v2h3.5M15.5 13L19 17v2h-3.5M12 15v5"/>`;
      break;
    case 'credits':
      glyph = `<circle cx="12" cy="12" r="8"/><path d="M14.5 9.5a2.5 2.5 0 0 0-5 0c0 2.5 5 2 5 4.8a2.5 2.5 0 0 1-5 0M12 6v12"/>`;
      break;
    default:
      // Planetary emblem (mars, venus, phobos, ceres)
      glyph = `<circle cx="12" cy="12" r="6.5"/><ellipse cx="12" cy="12" rx="10" ry="3.4" transform="rotate(-22 12 12)"/>`;
      break;
  }
  return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${glyph}</svg>`;
}

function fmtCompactStatCredits(n) {
  const v = Math.floor(Number(n) || 0);
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 10_000) return `$${Math.round(v / 1000)}K`;
  return `$${v.toLocaleString()}`;
}

function openTrophiesModal(targetState = state, activeCat = 'all') {
  const tel = getAgencyTelemetrySummary(targetState);
  const wall = getTrophyWallSummary(targetState);
  const cats = [
    { id: 'all', label: `All (${wall.unlockedCount}/${wall.totalCount})` },
    { id: 'milestones', label: `Milestones (${wall.byCategory.milestones.unlocked}/${wall.byCategory.milestones.total})` },
    { id: 'exploration', label: `Explore (${wall.byCategory.exploration.unlocked}/${wall.byCategory.exploration.total})` },
    { id: 'engineering', label: `Eng (${wall.byCategory.engineering.unlocked}/${wall.byCategory.engineering.total})` },
    { id: 'mastery', label: `Mastery (${wall.byCategory.mastery.unlocked}/${wall.byCategory.mastery.total})` },
  ];

  const visibleItems = wall.items
    .filter((item) => activeCat === 'all' || item.category === activeCat)
    .sort((a, b) => Number(b.unlocked) - Number(a.unlocked));

  const cardsHtml = visibleItems.map((item) => {
    const borderStyle = item.unlocked ? `border-color:${item.badgeColor}66;background:${item.badgeColor}14;` : '';
    return `<div class="trophy-card ${item.unlocked ? 'unlocked' : 'locked'}">
      <div class="trophy-emblem" style="${borderStyle}">
        ${renderTrophyBadgeSvg(item.icon, item.badgeColor, item.unlocked)}
      </div>
      <div class="trophy-body">
        <div class="trophy-title-row">
          <strong>${esc(item.title)}</strong>
          <span class="trophy-sol-stamp ${item.unlocked ? '' : 'locked'}">${item.unlocked ? `SOL ${item.day || 1}` : 'LOCKED'}</span>
        </div>
        <div class="sub">${esc(item.desc)}</div>
      </div>
    </div>`;
  }).join('');

  showModal(`<h3>★ Trophies &amp; Agency Telemetry</h3>
    <div class="row">
      <span class="sub"><strong>${esc(tel.agencyName)}</strong> · SOL ${tel.sol} · ${esc(tel.eraName)}</span>
      <span class="tag ${tel.mode === 'sandbox' ? 'warn' : 'good'}">${tel.mode === 'sandbox' ? 'SANDBOX' : 'CAMPAIGN'}</span>
    </div>
    <div class="trophy-progress-wrap">
      <div class="row">
        <span class="sub"><strong class="cyan">${wall.unlockedCount} / ${wall.totalCount}</strong> Aerospace Trophies Earned</span>
        <strong class="green">${wall.completionPct}%</strong>
      </div>
      <div class="trophy-progress-track">
        <div class="trophy-progress-fill" style="width:${wall.completionPct}%;"></div>
      </div>
    </div>
    <div class="trophy-stat-grid">
      <div class="trophy-stat-tile"><span>Launches</span><strong>${tel.launches}</strong></div>
      <div class="trophy-stat-tile"><span>Boosters</span><strong>${tel.boostersRecovered}</strong></div>
      <div class="trophy-stat-tile"><span>Active Sats</span><strong>${tel.activeSatellites}/${tel.satellitesDeployed}</strong></div>
      <div class="trophy-stat-tile"><span>Contracts</span><strong>${tel.contractsCompleted}</strong></div>
      <div class="trophy-stat-tile"><span>Colonies</span><strong>${tel.outpostCount} · ${tel.stationCount} Stn</strong></div>
      <div class="trophy-stat-tile"><span>Samples</span><strong>${tel.samplesReturned}</strong></div>
      <div class="trophy-stat-tile"><span>R&amp;D Techs</span><strong>${tel.techsUnlocked}</strong></div>
      <div class="trophy-stat-tile"><span>Lifetime $</span><strong>${fmtCompactStatCredits(tel.totalCreditsEarned)}</strong></div>
    </div>
    <div class="trophy-cat-row">
      ${cats.map((c) => `<button type="button" class="trophy-cat-pill ${activeCat === c.id ? 'active' : ''}" data-trophy-cat="${c.id}">${esc(c.label)}</button>`).join('')}
    </div>
    <div class="trophy-wall-list">${cardsHtml}</div>
    <button class="btn primary block" id="modal-close-btn">Close</button>`, { wideTrophy: true });

  elModalCard.querySelectorAll('[data-trophy-cat]').forEach((pill) => {
    pill.addEventListener('click', () => {
      audio.play('tab');
      openTrophiesModal(targetState, pill.dataset.trophyCat || 'all');
    });
  });
}

function openMenuModal() {
  const era = getAgencyEra(state);
  const eraMeta = getEraMeta(era);
  const trophyWall = getTrophyWallSummary(state);
  const grantEligible = isEmergencyGrantEligible(state);
  const guideDoneOrSkipped = Boolean(state.tutorial && (state.tutorial.dismissed || state.tutorial.completed));
  const hapticsChecked = state.hapticsEnabled !== false && (!state.settings || state.settings.hapticsEnabled !== false);
  showModal(`<h3>Mission Control Menu</h3>
    <div class="row">
      <span class="sub"><strong>${esc(state.agencyName || 'Pocket Space Program')}</strong> · Slot ${state.slotId || 1}</span>
      <span class="tag ${state.mode === 'sandbox' ? 'warn' : 'good'}">${state.mode === 'sandbox' ? 'SANDBOX' : 'CAMPAIGN'}</span>
    </div>
    <div class="sub">${esc(eraMeta.name)}</div>
    <button class="btn sm good block" id="menu-open-trophies">★ Trophies &amp; Agency Stats (${trophyWall.unlockedCount}/${trophyWall.totalCount})</button>
    <div class="grid-2">
      <button class="btn sm primary" id="menu-save-now">Save Now</button>
      <button class="btn sm" id="menu-open-title">Save Slots / Title</button>
      <button class="btn sm" id="menu-export">Export JSON</button>
      <button class="btn sm" id="menu-import">Import JSON</button>
    </div>
    <button class="btn sm" id="menu-tutorial-toggle">${guideDoneOrSkipped ? 'Replay Guided Tutorial' : 'Skip Guided Tutorial'}</button>
    <label class="sub" style="display:flex;align-items:center;gap:6px;">
      <input type="checkbox" id="menu-opt-haptics" ${hapticsChecked ? 'checked' : ''}> Enable mobile haptics (vibrate)
    </label>
    <label class="sub" style="display:flex;align-items:center;gap:6px;">
      <input type="checkbox" id="menu-opt-autounload" ${state.autoUnloadOnArrival !== false ? 'checked' : ''}> Auto-unpack cargo &amp; crew on arrival
    </label>
    <label class="sub" style="display:flex;align-items:center;gap:6px;">
      <input type="checkbox" id="menu-opt-offline" ${state.offlineEnabled ? 'checked' : ''}> Enable gentle offline idle progress
    </label>
    <label class="sub" style="display:flex;align-items:center;gap:6px;">
      <input type="checkbox" id="menu-opt-autoslow" ${state.autoSlowArrival ? 'checked' : ''}> Auto-slow Time Warp on final approach
    </label>
    <label class="sub" style="display:flex;align-items:center;gap:6px;">
      <input type="checkbox" id="menu-opt-autopause" ${state.autoPauseEvents ? 'checked' : ''}> Auto-pause Time Warp on major events
    </label>
    ${grantEligible ? `<button class="btn good block" id="menu-grant">Claim Emergency Grant (+$45,000)</button>` : ''}
    <button class="btn primary block" id="modal-close-btn">Close</button>`);

  document.getElementById('menu-open-trophies').addEventListener('click', () => {
    audio.play('click');
    openTrophiesModal(state);
  });
  document.getElementById('menu-save-now').addEventListener('click', () => {
    saveGame(state);
    showToast(`Saved to Slot ${state.slotId || 1}!`, 'good');
  });
  document.getElementById('menu-open-title').addEventListener('click', () => openTitleScreen());
  document.getElementById('menu-export').addEventListener('click', () => {
    const json = exportSaveJson(state);
    showModal(`<h3>Export Save JSON (Slot ${state.slotId || 1})</h3>
      <div class="sub">Copy this text to back up or transfer your save.</div>
      <textarea rows="8" readonly style="width:100%;">${esc(json)}</textarea>
      <button class="btn primary block" id="modal-close-btn">Close</button>`);
  });
  document.getElementById('menu-import').addEventListener('click', () => openImportModal(state.slotId || 1));
  document.getElementById('menu-tutorial-toggle').addEventListener('click', () => {
    if (!state.tutorial) state.tutorial = { dismissed: false, minimized: false, completed: false, unlockAllPresets: false };
    if (guideDoneOrSkipped) {
      state.tutorial.dismissed = false;
      state.tutorial.minimized = false;
      state.tutorial.completed = false;
      showToast('Mission Director Guide enabled!', 'good');
    } else {
      state.tutorial.dismissed = true;
      showToast('Guide hidden. Replay anytime in Menu.', 'info');
    }
    saveGame(state);
    elModalBackdrop.hidden = true;
    renderActiveTab(true);
  });
  document.getElementById('menu-opt-haptics').addEventListener('change', (e) => {
    const flag = Boolean(e.target.checked);
    state.hapticsEnabled = flag;
    if (state.settings && typeof state.settings === 'object') {
      state.settings.hapticsEnabled = flag;
    }
    audio.setHaptics(flag);
    if (flag) audio.haptic(14);
    saveGame(state);
  });
  document.getElementById('menu-opt-autounload').addEventListener('change', (e) => { state.autoUnloadOnArrival = Boolean(e.target.checked); saveGame(state); state.uiDirty = true; });
  document.getElementById('menu-opt-offline').addEventListener('change', (e) => { state.offlineEnabled = Boolean(e.target.checked); saveGame(state); });
  document.getElementById('menu-opt-autoslow').addEventListener('change', (e) => { state.autoSlowArrival = Boolean(e.target.checked); saveGame(state); });
  document.getElementById('menu-opt-autopause').addEventListener('change', (e) => { state.autoPauseEvents = Boolean(e.target.checked); saveGame(state); });
  const grantBtn = document.getElementById('menu-grant');
  if (grantBtn) {
    grantBtn.addEventListener('click', () => {
      claimEmergencyGrant(state);
      consumeEvents();
      elModalBackdrop.hidden = true;
      updateHud();
      renderActiveTab(true);
    });
  }
}

// Title Screen event delegation
if (elTitleScreen) {
  elTitleScreen.addEventListener('input', (e) => {
    if (e.target && e.target.id === 'new-agency-name') {
      ui.title.draftName = e.target.value;
    }
  });
  elTitleScreen.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-title-action]');
    if (!btn) return;
    const action = btn.dataset.titleAction;
    const slotId = Number(btn.dataset.slot) || 1;
    audio.play('click');

    switch (action) {
      case 'play-slot': {
        const loaded = loadGame(slotId);
        enterGame(loaded.state, { checkOffline: !loaded.isNew });
        break;
      }
      case 'view-trophies': {
        const loaded = loadGame(slotId);
        evaluateTrophies(loaded.state);
        openTrophiesModal(loaded.state);
        break;
      }
      case 'open-new-slot':
        ui.title.creatingSlotId = slotId;
        ui.title.newMode = 'campaign';
        ui.title.draftName = 'Artemis Program';
        ui.title.confirmDeleteSlotId = null;
        renderTitleScreen(elTitleScreen, ui.title);
        break;
      case 'pick-new-mode': {
        const nameEl = document.getElementById('new-agency-name');
        if (nameEl) ui.title.draftName = nameEl.value;
        ui.title.newMode = btn.dataset.mode === 'sandbox' ? 'sandbox' : 'campaign';
        renderTitleScreen(elTitleScreen, ui.title);
        break;
      }
      case 'cancel-new-slot':
        ui.title.creatingSlotId = null;
        renderTitleScreen(elTitleScreen, ui.title);
        break;
      case 'create-slot': {
        const nameEl = document.getElementById('new-agency-name');
        const name = (nameEl ? nameEl.value : ui.title.draftName).trim() || 'Artemis Program';
        const mode = ui.title.newMode === 'sandbox' ? 'sandbox' : 'campaign';
        const fresh = resetGame({ slotId, agencyName: name, mode });
        ui.title.creatingSlotId = null;
        enterGame(fresh, { checkOffline: false });
        showToast(`${name} (${mode === 'sandbox' ? 'Sandbox' : 'Campaign'}) ready for liftoff!`, 'good');
        break;
      }
      case 'export-slot': {
        const json = exportSlotJson(slotId);
        if (!json) { showToast('Slot is empty.', 'warn'); break; }
        showModal(`<h3>Export Slot ${slotId} Save JSON</h3>
          <div class="sub">Copy this text to back up or transfer your save.</div>
          <textarea rows="8" readonly style="width:100%;">${esc(json)}</textarea>
          <button class="btn primary block" id="modal-close-btn">Close</button>`);
        break;
      }
      case 'delete-slot':
        ui.title.confirmDeleteSlotId = slotId;
        renderTitleScreen(elTitleScreen, ui.title);
        break;
      case 'cancel-delete':
        ui.title.confirmDeleteSlotId = null;
        renderTitleScreen(elTitleScreen, ui.title);
        break;
      case 'confirm-delete-slot':
        deleteSlot(slotId);
        ui.title.confirmDeleteSlotId = null;
        renderTitleScreen(elTitleScreen, ui.title);
        showToast(`Deleted Slot ${slotId}.`, 'info');
        break;
      case 'import-legacy': {
        const legacyRaw = exportLegacySaveJson();
        if (!legacyRaw) { showToast('No legacy save found.', 'warn'); break; }
        const slots = listSlots();
        const emptySlot = slots.find((s) => s.empty);
        const target = emptySlot ? emptySlot.slotId : 1;
        const res = importSlotJson(target, legacyRaw);
        if (!res.ok) { showToast(res.error || 'Legacy import failed.', 'alert'); break; }
        const loaded = loadGame(target);
        enterGame(loaded.state, { checkOffline: false });
        showToast(`Legacy v1 save imported into Slot ${target}! Original backup preserved.`, 'good');
        break;
      }
      case 'export-legacy': {
        const legacyRaw = exportLegacySaveJson();
        if (!legacyRaw) { showToast('No legacy save found.', 'warn'); break; }
        showModal(`<h3>Legacy v1 Save Backup</h3>
          <div class="sub">Copy this JSON to archive your original v1 save.</div>
          <textarea rows="8" readonly style="width:100%;">${esc(legacyRaw)}</textarea>
          <button class="btn primary block" id="modal-close-btn">Close</button>`);
        break;
      }
      case 'import-json-title': {
        const slots = listSlots();
        const emptySlot = slots.find((s) => s.empty);
        openImportModal(emptySlot ? emptySlot.slotId : 1);
        break;
      }
    }
  });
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
  canvasView.setSelectedBuilding(ui.selectedBuildingId);
  canvasView.setSelectedRocket(ui.planner.rocketId);
}

function selectWorld(worldId) {
  if (worldId !== 'flight' && worldId !== 'map') {
    ui.lastWorldBeforeFlight = worldId;
    ui.focusedFacility = null;
    ui.selectedBuildingId = null;
  }
  ui.selectedWorld = worldId;
  if (worldId !== 'map' && worldId !== 'flight') {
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
  if (!isTabVisible(state, tabId)) tabId = 'launch';
  if (tabId !== 'base') {
    ui.focusedFacility = null;
  }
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
      chips.push(`<button class="flight-chip back-chip" data-flight-back="1">← ${backW.shortName}</button>`);
    }
    for (const f of state.flights) {
      const oW = WORLDS[worldIdFromLoc(f.originLoc || 'earth')] || WORLDS.earth;
      const tW = WORLDS[worldIdFromLoc(f.targetLoc || f.targetWorldId || 'moon')] || WORLDS.moon;
      const pct = Math.min(100, Math.round((f.progress || 0) * 100));
      const eta = formatDuration(Math.max(0, (1 - (f.progress || 0)) * (f.durationDays || 1)));
      const isTracked = ui.selectedWorld === 'flight' && state.trackedFlightId === f.id;
      const fid = String(f.id || '').replace(/[^a-zA-Z0-9_\-:]/g, '');
      chips.push(`<button class="flight-chip ${isTracked ? 'active' : ''}" data-flight-pick="${fid}">${oW.shortName}→${tW.shortName} <span class="flight-chip-bar"><span data-chip-bar="${fid}" style="width:${pct}%"></span></span> <span data-chip-eta="${fid}">${eta}</span></button>`);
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
  const visible = WORLD_ORDER.filter((id) => isWorldVisible(state, id));
  const pills = visible.map((id) => {
    const w = WORLDS[id];
    const unlocked = isWorldUnlocked(id, techSet);
    const hasOutpost = Boolean(state.outposts[id]);
    const warn = hasOutpost && getOutpostLsDays(state, id) < 3;
    const dot = hasOutpost ? `<span class="dot ${warn ? 'warn' : ''}"></span>` : '';
    return `<button class="world-pill ${ui.selectedWorld === id ? 'active' : ''} ${unlocked ? '' : 'locked'}" data-world-pick="${id}">${w.icon} ${w.shortName}${dot}</button>`;
  });
  if (isSolarMapVisible(state)) {
    pills.push(`<button class="world-pill ${ui.selectedWorld === 'map' ? 'active' : ''}" data-world-pick="map">🪐 Map</button>`);
  }
  elWorldStrip.innerHTML = pills.join('');
  renderActiveFlightsBar();
}

function renderVabPreview() {
  const c = document.getElementById('vab-preview-canvas');
  if (!c) return;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = '#060a14';
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.strokeStyle = 'rgba(34,211,238,0.12)';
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
    showToast('Flight Director Program Complete! You mastered LEO, Lunar Ops, Gateway & Deep Space.', 'good');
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
  const v = Math.floor(Number(n) || 0);
  if (v >= 1_000_000) return `${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 10_000) return `${Math.round(v / 1000)}K`;
  return v.toLocaleString();
}

function fmtSolClock(gameDay, warp) {
  const sol = Math.floor(gameDay);
  if (window.innerWidth < 460) {
    return `${sol}`;
  }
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
  elTelIncome.textContent = `${netSign}$${Math.abs(inc.netCredits).toLocaleString()}/d · +${inc.science} SCI`;
  elTelIncome.style.color = inc.netCredits < 0 ? 'var(--amber)' : '';
  const pillCredits = document.getElementById('hud-pill-credits');
  if (pillCredits) {
    pillCredits.title = `Gross +$${inc.grossCredits}/d · Upkeep -$${inc.upkeep}/d · Net ${netSign}$${Math.abs(inc.netCredits)}/d (click for details)`;
  }
  elTelFlights.textContent = `${state.flights.length} flt`;
  const activeSats = state.satellites.filter((s) => s.lifeRemaining > 0).length;
  if (elTelFleet) elTelFleet.textContent = `${state.rockets.length}S · ${activeSats}T · ${state.astronauts.length}C`;

  document.querySelectorAll('.warp-btn').forEach((btn) => {
    btn.classList.toggle('active', Number(btn.dataset.warp) === state.timeWarp);
  });
  elBtnMute.innerHTML = state.muted ? SVG_SOUND_OFF : SVG_SOUND_ON;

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

if (elBtnMenu) {
  elBtnMenu.addEventListener('click', () => {
    audio.play('click');
    openMenuModal();
  });
}

// Viewport Margin Camera Controls (#10)
const elZoomIn = document.getElementById('btn-zoom-in');
const elZoomOut = document.getElementById('btn-zoom-out');
const elRecenter = document.getElementById('btn-recenter');
if (elZoomIn) elZoomIn.addEventListener('click', () => { audio.play('click'); canvasView.zoomIn(); });
if (elZoomOut) elZoomOut.addEventListener('click', () => { audio.play('click'); canvasView.zoomOut(); });
if (elRecenter) elRecenter.addEventListener('click', () => { audio.play('click'); canvasView.recenter(); });

const elPillCredits = document.getElementById('hud-pill-credits');
if (elPillCredits) {
  elPillCredits.addEventListener('click', () => {
    const inc = getDailyIncomeSummary(state);
    const u = inc.upkeepBreakdown;
    const netSign = inc.netCredits >= 0 ? '+' : '-';
    showModal(`<h3>Agency Daily Budget</h3>
      <div class="sub">Running at high time warp applies daily upkeep. If funds hit $0, non-essential systems enter Low-Power Standby (no debt/softlock).</div>
      <div class="item-line"><span>Passive Satellite Income</span><strong class="green">+$${inc.grossCredits.toLocaleString()}/d</strong></div>
      <div class="item-line"><span>Earth HQ Overhead</span><strong class="amber">-$${u.hq.toLocaleString()}/d</strong></div>
      <div class="item-line"><span>Off-World Outposts</span><strong class="amber">-$${u.outposts.toLocaleString()}/d</strong></div>
      <div class="item-line"><span>Orbital Stations</span><strong class="amber">-$${u.stations.toLocaleString()}/d</strong></div>
      <div class="item-line"><span>Staff Salaries</span><strong class="amber">-$${u.crew.toLocaleString()}/d</strong></div>
      <div class="item-line"><span><strong>Net Daily Cashflow</strong></span><strong class="${inc.netCredits >= 0 ? 'cyan' : 'red'}">${netSign}$${Math.abs(inc.netCredits).toLocaleString()}/d</strong></div>
      <div class="item-line"><span>Daily Science Output</span><strong class="cyan">+${inc.science} SCI/d</strong></div>
      <button class="btn primary block" id="modal-close-btn">Close</button>`);
  });
}

const elPillScience = document.getElementById('hud-pill-science');
if (elPillScience) {
  elPillScience.addEventListener('click', () => {
    const inc = getDailyIncomeSummary(state);
    showModal(`<h3>Daily Science Breakdown</h3>
      <div class="sub">Research is generated continuously by Earth HQ, satellites, orbital labs, and off-world scientists.</div>
      <div class="item-line"><span>Total Daily Science</span><strong class="green">+${inc.science} SCI/d</strong></div>
      <div class="item-line"><span>Current Stockpile</span><strong class="cyan">${state.science.toFixed(1)} SCI</strong></div>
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
    audio.play('tab');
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
    case 'ship-bay-tab':
      audio.play('tab');
      ui.shipBayTab = btn.dataset.tab || 'launch';
      state.uiDirty = true;
      break;
    case 'open-trophies':
      audio.play('click');
      openTrophiesModal(state);
      return;
    case 'open-title':
      openTitleScreen();
      return;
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
      ui.shipBayTab = 'launch';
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
        ui.shipBayTab = 'launch';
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
    case 'build-outpost-mod':
      buildOrUpgradeOutpostModule(state, btn.dataset.world, btn.dataset.id);
      break;
    case 'demolish-outpost-mod':
      demolishOutpostModule(state, btn.dataset.world, btn.dataset.id);
      break;
    case 'set-outpost-mine':
      setOutpostMineResource(state, btn.dataset.world, btn.dataset.res);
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
    case 'refit-station':
      refitStationModule(state, btn.dataset.world, btn.dataset.id);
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
      ui.shipBayTab = 'launch';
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
      ui.shipBayTab = 'launch';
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
    case 'upgrade-rover':
      upgradeRover(state, btn.dataset.world);
      break;
    case 'resolve-exp-event':
      resolveExpeditionEvent(state, btn.dataset.world, btn.dataset.choice);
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
      showToast(`Saved locally to Slot ${state.slotId || 1}!`, 'good');
      break;
    case 'export-save': {
      const json = exportSaveJson(state);
      showModal(`<h3>Export Save JSON (Slot ${state.slotId || 1})</h3>
        <div class="sub">Copy this text to back up or transfer your save to another device.</div>
        <textarea rows="8" readonly style="width:100%;">${esc(json)}</textarea>
        <button class="btn primary block" id="modal-close-btn">Close</button>`);
      break;
    }
    case 'import-save':
      openImportModal(state.slotId || 1);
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
      showToast('Guide hidden. Replay anytime in Menu.', 'info');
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
      if (!r) { showToast('Assemble Scout Lunar Probe (or Kestrel Lifter) in VAB Presets first.', 'warn'); break; }
      selectShipInUi(r.id);
      ui.launchScope = r.location;
      ui.shipBayTab = 'launch';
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
      if (!r) { showToast('Assemble Selene Crew Lander in VAB Presets first.', 'warn'); break; }
      selectShipInUi(r.id);
      ui.launchScope = r.location;
      ui.shipBayTab = 'launch';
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
      if (!r) { showToast('Assemble Kestrel Gateway Lifter (Fairing M) in VAB Presets first.', 'warn'); break; }
      const targetW = (!state.stations?.moon && state.outposts?.moon) ? 'moon' : (!state.stations?.earth ? 'earth' : 'moon');
      selectShipInUi(r.id);
      ui.launchScope = r.location;
      ui.shipBayTab = 'launch';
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
      if (!r) { showToast('Assemble Kestrel Gateway Lifter (Fairing M) in VAB Presets first.', 'warn'); break; }
      const stIds = Object.keys(state.stations || {});
      const targetW = stIds.find((id) => !((state.stations[id].modules?.ppe_solar || 0) >= 1)) || stIds[0] || 'earth';
      selectShipInUi(r.id);
      ui.launchScope = r.location;
      ui.shipBayTab = 'launch';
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
      if (!r) { showToast('Assemble Artemis SLS + Orion or HLS Lander Delivery in VAB Presets first.', 'warn'); break; }
      const stIds = Object.keys(state.stations || {});
      const targetW = stIds[0] || 'earth';
      const coMax = r.stack ? getStackCoManifestSize(r.stack) : 0;
      const needsPpe = state.stations?.[targetW] && !((state.stations[targetW].modules?.ppe_solar || 0) >= 1);
      selectShipInUi(r.id);
      ui.launchScope = r.location;
      ui.shipBayTab = 'launch';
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
      if (!r) { showToast('Assemble Super-Heavy Fairing L in VAB Presets first.', 'warn'); break; }
      const stIds = Object.keys(state.stations || {});
      const targetW = stIds.find((id) => (state.stations[id].modules?.ppe_solar || 0) >= 1 && !((state.stations[id].modules?.drydock || 0) >= 1))
        || stIds[0]
        || 'earth';
      selectShipInUi(r.id);
      ui.launchScope = r.location;
      ui.shipBayTab = 'launch';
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
      if (!r) { showToast('Assemble Kestrel Gateway Lifter or Scout Lunar Probe in VAB Presets first.', 'warn'); break; }
      const techSet = getTechSet(state);
      const ev = r.stack ? evaluateModularStack(r.stack, 1.6, null, techSet, 1.0) : null;
      const canRelay = techSet.has('tech_tracking') && (
        (ev && ev.fairingSize >= 2 && ev.maxPayload >= 1.6 && ev.totalDv >= WORLDS.mars.orbitDv)
        || (!r.stack && (ROCKETS[r.typeId]?.maxPayload || 0) >= 1.6)
      );
      selectShipInUi(r.id);
      ui.launchScope = r.location;
      ui.shipBayTab = 'launch';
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
      showModal(`<h3>Reset Slot ${state.slotId || 1}?</h3>
        <div class="sub">This resets your current save slot. Export JSON first if you want a backup.</div>
        <div class="row">
          <button class="btn" id="modal-close-btn">Cancel</button>
          <button class="btn danger" id="modal-reset-confirm">Reset Slot</button>
        </div>`);
      document.getElementById('modal-reset-confirm').addEventListener('click', () => {
        const fresh = resetGame({
          slotId: state.slotId || 1,
          agencyName: state.agencyName,
          mode: state.mode,
        });
        enterGame(fresh, { checkOffline: false });
        showToast('Save slot reset!', 'good');
      });
      break;
  }

  consumeEvents();
  checkEraAdvancement();
  if (state.uiDirty) {
    renderWorldStrip();
    renderActiveTab(true);
    state.uiDirty = false;
  }
  updateHud();
});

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
        if (key === 'missionType') ui.planner.stationModuleId = '';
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

if (elModalBackdrop) {
  elModalBackdrop.addEventListener('click', (e) => {
    if (e.target === elModalBackdrop) elModalBackdrop.hidden = true;
  });
}

window.addEventListener('keydown', (e) => {
  if (elModalBackdrop && !elModalBackdrop.hidden) {
    if (e.key === 'Escape') elModalBackdrop.hidden = true;
    return;
  }
  if (ui.screen !== 'playing') return;
  if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT') return;
  if (e.code === 'Space') { e.preventDefault(); state.timeWarp = state.timeWarp === 0 ? 60 : 0; updateHud(); }
  else if (e.key === '1') { state.timeWarp = 1; updateHud(); }
  else if (e.key === '2') { state.timeWarp = 60; updateHud(); }
  else if (e.key === '3') { state.timeWarp = 3600; updateHud(); }
  else if (e.key === '4') { state.timeWarp = 86400; updateHud(); }
  else if (e.key === '5') { state.timeWarp = 864000; updateHud(); }
});

// Boot directly to the clean 3-slot Title Screen
openTitleScreen();

let lastWallMs = Date.now();
let hudAccum = 0;
let saveAccum = 0;

function advanceSimulationAndHud() {
  const now = Date.now();
  const realDt = Math.max(0, Math.min(0.25, (now - lastWallMs) / 1000));
  lastWallMs = now;
  if (ui.screen !== 'playing') return 0;
  if (realDt <= 0) return 0;

  if (state.timeWarp > 0) {
    const dtGameDays = (realDt * state.timeWarp) / 86400;
    stepSimulation(state, dtGameDays);
  }

  consumeEvents();
  checkEraAdvancement();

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

const HERO_STARS = Array.from({ length: 46 }, (_, i) => ({
  x: ((i * 73) % 316) + 2,
  y: ((i * 41) % 92) + 2,
  s: i % 6 === 0 ? 2 : 1,
  p: i * 0.7,
}));

function renderTitleHeroCanvas(timeSec) {
  const c = document.getElementById('title-hero-canvas');
  if (!c) return;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const w = c.width;
  const h = c.height;

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#070918');
  sky.addColorStop(0.68, '#0c1428');
  sky.addColorStop(1, '#10203a');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  // Subtle nebula & radar rings
  const neb = ctx.createRadialGradient(84, 34, 4, 84, 34, 92);
  neb.addColorStop(0, 'rgba(34, 211, 238, 0.18)');
  neb.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = neb;
  ctx.fillRect(0, 0, w, h);

  ctx.strokeStyle = 'rgba(34, 211, 238, 0.14)';
  ctx.lineWidth = 1;
  ctx.beginPath(); ctx.arc(254, 42, 26, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.arc(254, 42, 42, 0, Math.PI * 2); ctx.stroke();

  for (const st of HERO_STARS) {
    const a = 0.35 + 0.65 * Math.sin(timeSec * 1.8 + st.p);
    ctx.fillStyle = st.p % 3 < 0.8 ? '#a5f3fc' : '#f8fafc';
    ctx.globalAlpha = a;
    ctx.fillRect(st.x, st.y, st.s, st.s);
  }
  ctx.globalAlpha = 1;

  // Pixel-art Earth orb in upper left
  const earth = getPlanetSprite('earth');
  ctx.drawImage(earth, 42, 10, 56, 56);

  // 3D diagonal-spined lunar horizon massifs (sunlit left slopes, dark shaded right slopes, zero corner gap)
  for (const [lx, pkx, rx, pky] of [[-18, 34, 82, 71], [62, 118, 172, 66], [154, 216, 276, 68], [254, 306, 344, 71]]) {
    const spX = pkx + 7;
    ctx.fillStyle = '#838e9e';
    ctx.beginPath();
    ctx.moveTo(lx, 96); ctx.lineTo(pkx, pky); ctx.lineTo(spX, h); ctx.lineTo(lx, h);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#3f4756';
    ctx.beginPath();
    ctx.moveTo(pkx, pky); ctx.lineTo(rx, 96); ctx.lineTo(rx, h); ctx.lineTo(spX, h);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(248, 250, 252, 0.38)';
    ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.moveTo(lx, 96); ctx.lineTo(pkx, pky); ctx.stroke();
  }

  const lg = ctx.createLinearGradient(0, 78, 0, h);
  lg.addColorStop(0, '#9ba5b4');
  lg.addColorStop(0.55, '#7c8696');
  lg.addColorStop(1, '#525c6c');
  ctx.fillStyle = lg;
  ctx.beginPath();
  ctx.ellipse(w * 0.5, h + 118, 265, 146, 0, 0, Math.PI * 2);
  ctx.fill();
  // 3D rim-lit lunar craters on foreground surface
  for (const [cx0, cy0, crx, cry] of [[68, 96, 16, 4.5], [262, 98, 19, 5], [122, 103, 11, 3.2]]) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.beginPath(); ctx.ellipse(cx0 - 1, cy0 - 0.5, crx + 1.5, cry + 0.8, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#4e5766';
    ctx.beginPath(); ctx.ellipse(cx0, cy0, crx, cry, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#9aa4b3';
    ctx.beginPath(); ctx.ellipse(cx0 + crx * 0.22, cy0 + cry * 0.15, crx * 0.72, cry * 0.72, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(9,14,23,0.48)';
    ctx.beginPath(); ctx.ellipse(cx0 - crx * 0.28, cy0 - cry * 0.15, crx * 0.65, cry * 0.65, 0, 0, Math.PI * 2); ctx.fill();
  }

  // Firmly planted ceramic-white Artemis HLS hero lander with right-cast shadow + cryo-vent wisps
  const hls = getRocketSprite('hls_lander');
  ctx.fillStyle = 'rgba(9, 14, 23, 0.38)';
  ctx.beginPath(); ctx.ellipse(198, 93.5, 17, 4, -0.1, 0, Math.PI * 2); ctx.fill();
  for (const [fx, fy] of [[163, 94.5], [206, 94.5], [166, 88], [203, 88]]) {
    ctx.beginPath(); ctx.ellipse(fx + 1.5, fy, 5, 1.8, 0, 0, Math.PI * 2); ctx.fill();
  }
  ctx.drawImage(hls, 154, 17, 60, 90);
  for (let i = 0; i < 3; i++) {
    const ph = (timeSec * 0.85 + i * 0.33) % 1;
    ctx.fillStyle = `rgba(224, 242, 254, ${((1 - ph) * 0.34).toFixed(2)})`;
    ctx.fillRect(Math.floor(194 + ph * 16), Math.floor(54 - ph * 8), 3 + Math.floor(ph * 3), 2);
  }

  // Cyan corner reticles inside hero frame
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(6, 18); ctx.lineTo(6, 6); ctx.lineTo(18, 6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w - 18, 6); ctx.lineTo(w - 6, 6); ctx.lineTo(w - 6, 18); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(6, h - 18); ctx.lineTo(6, h - 6); ctx.lineTo(18, h - 6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w - 18, h - 6); ctx.lineTo(w - 6, h - 6); ctx.lineTo(w - 6, h - 18); ctx.stroke();
}

function tick(ts) {
  const realDt = advanceSimulationAndHud();
  if (ui.screen === 'playing') {
    canvasView.render(state, realDt || 0.016, ts / 1000);
  } else {
    renderTitleHeroCanvas(ts / 1000);
  }
  requestAnimationFrame(tick);
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && ui.screen === 'playing') saveGame(state);
});
window.addEventListener('pagehide', () => {
  if (ui.screen === 'playing') saveGame(state);
});

setInterval(advanceSimulationAndHud, 200);
requestAnimationFrame(tick);
