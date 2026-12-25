// State schema v4, curated colonies, orbital stations + refits, 3-slot storage & safe migration
import {
  ASTRONAUT_NAMES,
  ASTRONAUT_ROLES,
  CREW_TRAITS,
  CREW_TRAIT_ORDER,
  HQ_FACILITIES,
  OUTPOST_MODULES,
  RECIPES,
  RESOURCES,
  ROCKETS,
  SATELLITES,
  STATION_MODULES,
  getStaffLevel,
} from '../data/catalog.js';
import { VAB_CORES, VAB_TOPS } from '../data/parts.js';
import { MILESTONE_CONTRACTS, generateCommercialContract } from '../data/contracts.js';
import { WORLDS, isWorldUnlocked, worldIdFromLoc } from '../data/worlds.js';
import {
  DEFAULT_MISSION_PATCH,
  LEGACY_SAVE_KEY,
  MAX_JSON_BYTES,
  exportLegacySaveJson,
  getLastActiveSlotId,
  listSlots,
  loadSlot,
  normalizeSlotId,
  sanitizeAgencyName,
  sanitizeMissionPatch,
  saveSlot,
  setLastActiveSlotId,
  validateSavePayload,
} from './storage.js';

export const SAVE_KEY = LEGACY_SAVE_KEY;
export const SAVE_VERSION = 4;
export { DEFAULT_MISSION_PATCH };

export const DEFAULT_SETTINGS = Object.freeze({
  muted: false,
  ambientHum: false,
  hapticsEnabled: true,
  autoTrackCrewed: false,
  autoSlowOnArrival: true,
  autoUnloadOnArrival: true,
});

export const CURATED_BUILDING_IDS = Object.freeze([
  'landing_pad',
  'solar_array',
  'fission_reactor',
  'habitat',
  'med_dome',
  'surface_lab',
  'storage_depot',
  'mine_rig',
  'refinery',
  'sabatier_plant',
  'greenhouse',
  'mass_driver',
  'cloud_scoop',
]);

export const BUILDING_ID_ALIASES = Object.freeze({
  storage: 'storage_depot',
  mining_rig: 'mine_rig',
  hydroponics: 'greenhouse',
});

export const STATION_REFIT_KEYS = Object.freeze([
  'ppe_solar',
  'docking_hub',
  'cryo_tank',
  'zero_g_lab',
  'centrifuge',
  'drydock',
  'space_hotel',
]);

const hasOwn = (obj, key) => typeof key === 'string' && obj != null && Object.prototype.hasOwnProperty.call(obj, key);
const own = (obj, key) => (hasOwn(obj, key) ? obj[key] : undefined);

function sanitizeInventoryMap(inv, keepBaseKeys = null) {
  const clean = {};
  if (keepBaseKeys) {
    for (const k of Object.keys(keepBaseKeys)) {
      if (hasOwn(RESOURCES, k)) clean[k] = 0;
    }
  }
  if (inv && typeof inv === 'object' && !Array.isArray(inv)) {
    for (const [resId, q] of Object.entries(inv)) {
      if (!hasOwn(RESOURCES, resId)) continue;
      if (typeof q === 'number' && Number.isFinite(q) && q > 0) {
        clean[resId] = q;
      }
    }
  }
  return clean;
}

function ensureSettingsObject(state) {
  if (!state.settings || typeof state.settings !== 'object' || Array.isArray(state.settings)) {
    state.settings = { ...DEFAULT_SETTINGS };
  }
  return state.settings;
}

function attachLegacySettingsAccessors(state) {
  if (!state || typeof state !== 'object') return state;
  ensureSettingsObject(state);
  Object.defineProperties(state, {
    muted: {
      enumerable: true,
      configurable: true,
      get() {
        return Boolean(ensureSettingsObject(this).muted);
      },
      set(val) {
        ensureSettingsObject(this).muted = Boolean(val);
      },
    },
    autoSlowArrival: {
      enumerable: true,
      configurable: true,
      get() {
        return ensureSettingsObject(this).autoSlowOnArrival !== false;
      },
      set(val) {
        ensureSettingsObject(this).autoSlowOnArrival = Boolean(val);
      },
    },
    autoUnloadOnArrival: {
      enumerable: true,
      configurable: true,
      get() {
        return ensureSettingsObject(this).autoUnloadOnArrival !== false;
      },
      set(val) {
        ensureSettingsObject(this).autoUnloadOnArrival = Boolean(val);
      },
    },
  });
  return state;
}

export function normalizeBuildingId(id) {
  if (typeof id !== 'string') return id;
  return hasOwn(BUILDING_ID_ALIASES, id) ? BUILDING_ID_ALIASES[id] : id;
}

export function getCuratedSiteBonuses(worldId) {
  const w = own(WORLDS, worldId);
  if (w && w.siteBonuses && typeof w.siteBonuses === 'object') {
    return {
      isAerostat: Boolean(w.cloudStationOnly || w.siteBonuses.isAerostat),
      hasLavaTube: Boolean(!w.cloudStationOnly && (w.hasLavaTubeShelter || w.siteBonuses.hasLavaTube)),
      solarMult: Number.isFinite(w.siteBonuses.solarMult) ? w.siteBonuses.solarMult : 1.0,
      volatileMineMult: Number.isFinite(w.siteBonuses.volatileMineMult) ? w.siteBonuses.volatileMineMult : 1.0,
      metalMineMult: Number.isFinite(w.siteBonuses.metalMineMult) ? w.siteBonuses.metalMineMult : 1.0,
      habitatBedBonus: Number.isFinite(w.siteBonuses.habitatBedBonus) ? w.siteBonuses.habitatBedBonus : 0,
      habitatLsMult: Number.isFinite(w.siteBonuses.habitatLsMult) ? w.siteBonuses.habitatLsMult : 1.0,
      storageBonusMult: Number.isFinite(w.siteBonuses.storageBonusMult) ? w.siteBonuses.storageBonusMult : 1.0,
      sabatierMult: Number.isFinite(w.siteBonuses.sabatierMult) ? w.siteBonuses.sabatierMult : 1.0,
      refineryMult: Number.isFinite(w.siteBonuses.refineryMult) ? w.siteBonuses.refineryMult : 1.0,
      greenhouseMult: Number.isFinite(w.siteBonuses.greenhouseMult) ? w.siteBonuses.greenhouseMult : 1.0,
      labels: Array.isArray(w.siteBonuses.labels) ? [...w.siteBonuses.labels] : [],
    };
  }
  const isAerostat = Boolean(w && w.cloudStationOnly);
  const slots = (w && Array.isArray(w.terrainSlots)) ? w.terrainSlots : [];
  const hasLavaTube = !isAerostat && (Boolean(w && w.hasLavaTubeShelter) || slots.includes('lava_tube'));
  return {
    isAerostat,
    hasLavaTube,
    solarMult: (isAerostat || slots.includes('ridge')) ? 1.25 : 1.0,
    volatileMineMult: (!isAerostat && slots.includes('crater')) ? 1.3 : 1.0,
    metalMineMult: slots.includes('vein') ? 1.25 : 1.0,
    habitatBedBonus: hasLavaTube ? 2 : 0,
    habitatLsMult: hasLavaTube ? 0.85 : 1.0,
    storageBonusMult: hasLavaTube ? 1.25 : 1.0,
    sabatierMult: (!isAerostat && slots.includes('crater')) ? 1.2 : 1.0,
    refineryMult: slots.includes('vein') ? 1.15 : 1.0,
    greenhouseMult: (isAerostat || slots.includes('ridge')) ? 1.15 : 1.0,
    labels: [],
  };
}

function makeDefaultOutpostBuildings() {
  const out = {};
  for (const id of CURATED_BUILDING_IDS) {
    out[id] = 0;
  }
  return out;
}

function makeDefaultStationModules(overrides = {}) {
  const base = {
    core: 1,
    ppe_solar: 0,
    docking_hub: 1,
    cryo_tank: 1,
    zero_g_lab: 0,
    hab_ring: 0,
    centrifuge: 0,
    drydock: 0,
    space_hotel: 0,
  };
  if (overrides && typeof overrides === 'object') {
    for (const key of Object.keys(base)) {
      if (hasOwn(overrides, key) && overrides[key] !== undefined) {
        const n = Math.floor(Number(overrides[key]));
        if (Number.isFinite(n) && n >= 0) {
          base[key] = key === 'core' ? Math.max(1, n) : n;
        }
      }
    }
  }
  return base;
}

function makeDefaultStationRefits(overrides = {}, modules = {}) {
  const out = {};
  for (const k of STATION_REFIT_KEYS) {
    const raw = Math.floor(Number(own(overrides, k)) || 0);
    const berthed = (own(modules, k) || 0) >= 1;
    out[k] = berthed ? Math.max(0, Math.min(2, Number.isFinite(raw) ? raw : 0)) : 0;
  }
  return out;
}

export function createInitialState(opts = {}) {
  const o = (opts && typeof opts === 'object') ? opts : {};
  const now = Date.now();
  const mode = o.mode === 'sandbox' ? 'sandbox' : 'campaign';
  const slotId = normalizeSlotId(o.slotId) || 1;
  const agencyName = sanitizeAgencyName(o.agencyName);
  const missionPatch = sanitizeMissionPatch(o.missionPatch);
  const settings = { ...DEFAULT_SETTINGS };

  const state = {
    version: SAVE_VERSION,
    slotId,
    agencyName,
    mode,
    missionPatch,
    createdAt: now,
    lastSavedAt: now,
    credits: 120000,
    science: 15,
    gameDay: 1.3333, // Sol 1, 08:00
    timeWarp: 60,    // 0, 1, 60 (1m/s), 3600 (1h/s), 86400 (1d/s), 864000 (10d/s)
    lastRealTime: now,
    settings,
    offlineEnabled: true,
    autoSlowArrival: settings.autoSlowOnArrival,
    autoPauseEvents: true,
    autoUnloadOnArrival: settings.autoUnloadOnArrival,
    lowFundsStandby: false,
    marsDustStormUntil: 0,
    marsNextStormDay: 45,
    marsDustWarned: false,
    marketPrices: {},
    marketTrends: {},
    lastMarketRollDay: 0,
    muted: settings.muted,
    nextUid: 100,
    commercialSeq: 1,

    reputation: 0,
    contractBoard: [],
    megaProjects: {},
    prestigeResearch: 0,
    exportBonusStock: {},
    trophies: {
      unlocked: {},
      firsts: {},
    },

    hq: {
      launch_pad: 1,
      hangar: 1,
      astronaut_center: 1,
      research_lab: 1,
      fuel_depot: 1,
    },

    earthInventory: {
      fuel: 45,
      life_support: 10,
      module_kit: 3,
      steel: 2,
      titanium: 0,
      electronics: 0,
      rover_unit: 0,
      iron_ore: 0,
      water_ice: 0,
      titanium_ore: 0,
      rare_earths: 0,
      gold_ore: 0,
      helium3: 0,
      science_sample: 0,
    },

    unlockedTechs: [],

    rockets: [
      {
        id: 'r_1',
        name: 'Scout I-A',
        typeId: 'scout_1',
        stack: {
          topId: 'fairing_s',
          upperId: 'upper_none',
          coreId: 'core_scout',
          sideId: 'side_none',
        },
        location: 'earth', // worldId OR 'station:<worldId>'
        status: 'ready',   // 'ready' | 'flying' | 'refurb'
        fuelLoaded: 30,
        refurbProgress: 0,
        autoRoute: null,
        cargo: {},
        crewIds: [],
      },
    ],
    customBlueprints: [],

    astronauts: [
      {
        id: 'a_1',
        name: ASTRONAUT_NAMES[0],
        role: 'engineer',
        location: 'earth', // worldId OR 'station:<worldId>'
        job: 'rest',
        status: 'idle',    // 'idle' | 'flying' | 'expedition'
        xp: 10,
        fatigue: 0,
        trait: 'methodical',
        morale: 100,
      },
    ],
    recruitPool: [],
    lastPoolRefreshDay: 0,

    satellites: [],
    flights: [],
    outposts: {},
    stations: {},        // { [worldId]: { worldId, name, modules, refits, fuel, inventory } }
    expeditions: [],
    trackedFlightId: null,

    activeScans: {},     // { [worldId]: { progress: 0..1, durationDays: number } }
    discoveredSites: {}, // { [worldId]: [siteId, ...] }
    sampledSites: {},    // { [worldId]: [siteId, ...] }
    veinBonuses: {},     // { [worldId]: { [resId]: number } }

    activeContracts: [],
    completedContractIds: [],

    stats: {
      launches: 0,
      satellitesDeployed: 0,
      samplesReturned: 0,
      fuelCraftedOffworld: 0,
      orbitalShipsBuilt: 0,
      totalCreditsEarned: 0,
      totalScienceEarned: 0,
      boostersRecovered: 0,
      expeditionsCompleted: 0,
      touristsHosted: 0,
      contractsCompleted: 0,
      landingsByWorld: {},
      crewedLandingsByWorld: {},
      resourceSold: {},
      satDeployedByWorld: {},
      scansByWorld: {},
    },

    tutorial: {
      dismissed: false,
      minimized: false,
      completed: false,
      unlockAllPresets: mode === 'sandbox',
    },

    alerts: [],
    uiDirty: true,
    pendingEvents: [],
  };

  attachLegacySettingsAccessors(state);
  seedInitialContracts(state);
  refreshRecruitPool(state);
  return state;
}

export function refreshRecruitPool(state) {
  const roles = ['pilot', 'scientist', 'engineer', 'miner', 'commander'];
  const usedNames = new Set((state.astronauts || []).map((a) => a.name));
  const availNames = ASTRONAUT_NAMES.filter((n) => !usedNames.has(n));
  const pool = [];
  for (let i = 0; i < 3; i++) {
    const role = roles[Math.floor((state.nextUid + i * 2 + (state.gameDay || 1)) % roles.length)];
    const trait = CREW_TRAIT_ORDER[Math.floor((state.nextUid + i * 3 + Math.floor(state.gameDay || 1)) % CREW_TRAIT_ORDER.length)];
    const name = availNames[i] || `Cadet #${(state.nextUid || 100) + i}`;
    const baseCost = (ASTRONAUT_ROLES[role] && ASTRONAUT_ROLES[role].hireCost) || 12000;
    pool.push({
      id: nextId(state, 'cand'),
      name,
      role,
      trait,
      cost: baseCost,
    });
  }
  state.recruitPool = pool;
  state.lastPoolRefreshDay = state.gameDay || 0;
  return pool;
}

export function getTechSet(state) {
  return new Set(state.unlockedTechs || []);
}

// Compute agency-wide Kerbal-style staff perks from highest-level specialists (Lv.1-5)
export function getAgencyStaffPerks(state) {
  let maxPilot = 0;
  let maxEng = 0;
  let maxSci = 0;
  let maxMiner = 0;
  let maxCommander = 0;

  for (const a of (state && state.astronauts) || []) {
    const lv = getStaffLevel(a);
    if (a.role === 'pilot' && lv > maxPilot) maxPilot = lv;
    else if (a.role === 'engineer' && lv > maxEng) maxEng = lv;
    else if (a.role === 'scientist' && lv > maxSci) maxSci = lv;
    else if (a.role === 'miner' && lv > maxMiner) maxMiner = lv;
    else if ((a.role === 'commander' || a.role === 'director' || a.role === 'surgeon') && lv > maxCommander) maxCommander = lv;
  }

  return {
    maxPilot,
    maxEng,
    maxSci,
    maxMiner,
    maxCommander,
    maxDirector: maxCommander, // backwards-compatible alias
    // Binary gates & scaling multipliers
    autoPilotUnlocked: maxPilot >= 2,
    aerobrakingUnlocked: maxPilot >= 3,
    offWindowUnlocked: maxPilot >= 5,
    transitTimeMult: Math.max(0.70, 1 - maxPilot * 0.06),
    launchFuelMult: maxPilot >= 5 ? 0.88 : maxPilot >= 3 ? 0.94 : maxPilot >= 2 ? 0.96 : 1.0,
    inFlightRepairUnlocked: maxEng >= 1,
    refurbSpeedMult: maxEng >= 5 ? 1.75 : maxEng >= 3 ? 1.50 : maxEng >= 2 ? 1.30 : maxEng >= 1 ? 1.15 : 1.0,
    recoveryBonus: maxEng >= 2 ? 2000 : 0,
    shipyardCostMult: maxEng >= 3 ? 0.85 : 1.0,
    sampleScienceMult: maxSci >= 5 ? 1.60 : maxSci >= 3 ? 1.35 : maxSci >= 2 ? 1.25 : 1.0,
    scanSpeedMult: maxMiner >= 5 ? 1.65 : maxMiner >= 3 ? 1.35 : maxMiner >= 2 ? 1.20 : 1.0,
    contractPayMult: 1 + maxCommander * 0.12,
    fatigueCohesionUnlocked: maxCommander >= 3,
    burnoutBypassUnlocked: maxCommander >= 5,
    fatigueBuildMult: Math.max(0.60, 1 - maxCommander * 0.08),
    refurbCostMult: maxCommander >= 4 ? 0.80 : maxCommander >= 2 ? 0.90 : 1.0,
    lifeSupportBurnMult: maxEng >= 5 ? 0.50 : Math.max(0.68, 1 - maxEng * 0.08),
  };
}

export function nextId(state, prefix = 'id') {
  state.nextUid = (state.nextUid || 100) + 1;
  return `${prefix}_${state.nextUid}`;
}

export function getUnlockedWorlds(state) {
  const techSet = getTechSet(state);
  return Object.keys(WORLDS).filter((id) => isWorldUnlocked(id, techSet));
}

export function getOutpostStorageUsed(outpost) {
  let tons = 0;
  for (const [resId, qty] of Object.entries((outpost && outpost.inventory) || {})) {
    if (typeof qty !== 'number' || !Number.isFinite(qty) || qty <= 0) continue;
    const def = own(RESOURCES, resId);
    if (def) tons += def.mass * qty;
  }
  return Math.round(tons * 100) / 100;
}

function projectBuildingsToLegacySlots(outpost) {
  if (!Array.isArray(outpost.slots) || outpost.slots.length !== 7) {
    outpost.slots = makeOutpostSlots(outpost.worldId);
  }
  const slots = outpost.slots;
  const b = outpost.buildings || {};
  const defaultRes = outpost.mineResource || (own(WORLDS, outpost.worldId)?.resources?.[0]) || 'iron_ore';

  // Reset all slots cleanly before deterministic projection
  for (let i = 0; i < slots.length; i++) {
    slots[i].moduleId = i === 3 ? 'landing_pad' : null;
    slots[i].level = 0;
    if (!slots[i].mineResource) slots[i].mineResource = defaultRes;
  }

  slots[3].moduleId = 'landing_pad';
  slots[3].level = b.landing_pad || 0;

  const preferredPlots = {
    solar_array: ['ridge', 'vein', 'crater'],
    habitat: ['lava_tube', 'ridge', 'vein', 'crater'],
    storage_depot: ['lava_tube', 'vein', 'ridge', 'crater'],
    mine_rig: ['vein', 'crater', 'ridge'],
    sabatier_plant: ['crater', 'vein', 'ridge'],
    refinery: ['vein', 'ridge', 'crater'],
    greenhouse: ['ridge', 'vein', 'crater', 'lava_tube'],
    fission_reactor: ['crater', 'vein', 'ridge', 'lava_tube'],
  };

  const candidateOrder = [1, 2, 4, 5, 0, 6];
  const used = new Set([3]);
  const builtOrder = Object.keys(b).filter((k) => k !== 'landing_pad' && (b[k] || 0) > 0);

  for (const modId of builtOrder) {
    const lvl = b[modId];
    const prefs = preferredPlots[modId] || ['ridge', 'vein', 'crater', 'lava_tube'];
    let picked = -1;
    for (const pType of prefs) {
      const idx = candidateOrder.find((i) => !used.has(i) && slots[i].plotType === pType);
      if (idx !== undefined) {
        picked = idx;
        break;
      }
    }
    if (picked === -1) {
      const fallback = candidateOrder.find((i) => !used.has(i));
      if (fallback !== undefined) picked = fallback;
    }
    if (picked !== -1) {
      used.add(picked);
      slots[picked].moduleId = modId;
      slots[picked].level = lvl;
      if (modId === 'mine_rig') {
        slots[picked].mineResource = defaultRes;
      }
    }
  }
}

function hasPositiveBuildingLevels(map) {
  if (!map || typeof map !== 'object' || Array.isArray(map)) return false;
  for (const [rawKey, rawLvl] of Object.entries(map)) {
    const key = normalizeBuildingId(rawKey);
    if (!hasOwn(OUTPOST_MODULES, key)) continue;
    const lvl = Math.floor(Number(rawLvl));
    if (Number.isFinite(lvl) && lvl > 0) return true;
  }
  return false;
}

function hasPositiveSlotLevels(slots) {
  return Array.isArray(slots) && slots.some((s) => s && s.moduleId && Number.isFinite(Number(s.level)) && Number(s.level) > 0);
}

function migrateOutpostToCurated(outpost) {
  const buildings = makeDefaultOutpostBuildings();
  const maxFor = (modId) => (own(OUTPOST_MODULES, modId) && OUTPOST_MODULES[modId].maxLevel) || 5;

  if (hasPositiveBuildingLevels(outpost.buildings)) {
    for (const [rawKey, rawLvl] of Object.entries(outpost.buildings)) {
      const key = normalizeBuildingId(rawKey);
      if (!hasOwn(OUTPOST_MODULES, key)) continue;
      const lvl = Math.floor(Number(rawLvl));
      if (Number.isFinite(lvl) && lvl > 0) {
        buildings[key] = Math.min(maxFor(key), (buildings[key] || 0) + lvl);
      }
    }
  } else if (hasPositiveSlotLevels(outpost.slots)) {
    for (const slot of outpost.slots) {
      if (!slot || !slot.moduleId) continue;
      const key = normalizeBuildingId(slot.moduleId);
      if (!hasOwn(OUTPOST_MODULES, key)) continue;
      const lvl = Math.floor(Number(slot.level));
      if (!Number.isFinite(lvl) || lvl <= 0) continue;
      buildings[key] = Math.min(maxFor(key), (buildings[key] || 0) + lvl);
      if (key === 'mine_rig' && slot.mineResource && !outpost.mineResource) {
        outpost.mineResource = slot.mineResource;
      }
    }
  } else if (outpost.modules && typeof outpost.modules === 'object' && !Array.isArray(outpost.modules)) {
    for (const [rawKey, rawLvl] of Object.entries(outpost.modules)) {
      const key = normalizeBuildingId(rawKey);
      if (!hasOwn(OUTPOST_MODULES, key)) continue;
      const lvl = Math.floor(Number(rawLvl));
      if (Number.isFinite(lvl) && lvl > 0) {
        buildings[key] = Math.min(maxFor(key), (buildings[key] || 0) + lvl);
      }
    }
  }

  outpost.buildings = buildings;
  const w = own(WORLDS, outpost.worldId);
  if (!outpost.mineResource || (w && Array.isArray(w.resources) && w.resources.length > 0 && !w.resources.includes(outpost.mineResource))) {
    outpost.mineResource = (w && w.resources && w.resources[0]) || 'iron_ore';
  }
  outpost.siteBonuses = getCuratedSiteBonuses(outpost.worldId);
  outpost.isAerostat = Boolean((w && w.cloudStationOnly) || outpost.siteBonuses.isAerostat);
  outpost.roverLevel = Math.max(1, Math.min(3, Math.floor(Number(outpost.roverLevel) || 1)));
  if (outpost.activeExpeditionEvent === undefined) outpost.activeExpeditionEvent = null;
  if (!Number.isFinite(outpost.mineProgress)) outpost.mineProgress = 0;

  syncOutpostModules(outpost);
}

export function syncOutpostModules(outpost) {
  if (!outpost || typeof outpost !== 'object') return;
  if (!outpost.buildings || typeof outpost.buildings !== 'object' || Array.isArray(outpost.buildings)) {
    migrateOutpostToCurated(outpost);
    return;
  }

  // Normalize any alias keys into canonical keys inside outpost.buildings
  const cleanBuildings = makeDefaultOutpostBuildings();
  for (const [rawKey, rawLvl] of Object.entries(outpost.buildings)) {
    const key = normalizeBuildingId(rawKey);
    if (!hasOwn(OUTPOST_MODULES, key) && !CURATED_BUILDING_IDS.includes(key)) continue;
    const maxLvl = (own(OUTPOST_MODULES, key) && OUTPOST_MODULES[key].maxLevel) || 5;
    const n = Math.floor(Number(rawLvl));
    if (Number.isFinite(n) && n > 0) {
      cleanBuildings[key] = Math.min(maxLvl, (cleanBuildings[key] || 0) + n);
    }
  }
  outpost.buildings = cleanBuildings;

  // Authoritative positive-only mirror for legacy consumers & contract checks
  const agg = {};
  for (const [key, lvl] of Object.entries(cleanBuildings)) {
    if (lvl > 0) agg[key] = lvl;
  }
  outpost.modules = agg;

  // Keep curated metadata & legacy 7-slot view synchronized
  outpost.siteBonuses = getCuratedSiteBonuses(outpost.worldId);
  outpost.isAerostat = Boolean((own(WORLDS, outpost.worldId)?.cloudStationOnly) || outpost.siteBonuses.isAerostat);
  outpost.roverLevel = Math.max(1, Math.min(3, Math.floor(Number(outpost.roverLevel) || 1)));
  if (outpost.activeExpeditionEvent === undefined) outpost.activeExpeditionEvent = null;
  if (!Number.isFinite(outpost.mineProgress)) outpost.mineProgress = 0;
  if (!Number.isFinite(outpost.massDriverProgress)) outpost.massDriverProgress = 0;
  if (!Number.isFinite(outpost.scoopProgress)) outpost.scoopProgress = 0;

  projectBuildingsToLegacySlots(outpost);
}

export function isSlotUnlocked(outpost, slotIndex) {
  if (slotIndex >= 1 && slotIndex <= 5) return true;
  if (slotIndex === 0 || slotIndex === 6) {
    return ((outpost && (outpost.buildings?.landing_pad ?? outpost.modules?.landing_pad)) || 0) >= 2;
  }
  return false;
}

export function getOutpostStorageCap(outpost) {
  if (!outpost) return 25;
  const lvl = (outpost.buildings && outpost.buildings.storage_depot)
    ?? (outpost.modules && outpost.modules.storage_depot)
    ?? 0;
  if (lvl <= 0) return 25;
  const sb = outpost.siteBonuses || getCuratedSiteBonuses(outpost.worldId);
  const bonus = (sb && sb.storageBonusMult) || 1.0;
  return 25 + Math.round(lvl * 45 * bonus);
}

export function getOutpostBeds(outpost) {
  // Base emergency shelter provides 2 beds at every established landing zone
  if (!outpost) return 2;
  const lvl = (outpost.buildings && outpost.buildings.habitat)
    ?? (outpost.modules && outpost.modules.habitat)
    ?? 0;
  if (lvl <= 0) return 2;
  const sb = outpost.siteBonuses || getCuratedSiteBonuses(outpost.worldId);
  const bonus = (sb && sb.habitatBedBonus) || 0;
  return 2 + lvl * 3 + bonus;
}

export function makeOutpostSlots(worldId) {
  const w = own(WORLDS, worldId);
  const layout = (w && w.terrainSlots && w.terrainSlots.length === 7)
    ? w.terrainSlots
    : ['crater', 'ridge', 'lava_tube', 'pad_zone', 'vein', 'crater', 'ridge'];
  const defaultRes = (w && w.resources && w.resources[0]) || 'iron_ore';
  return layout.map((plotType, index) => ({
    index,
    plotType,
    moduleId: index === 3 ? 'landing_pad' : null,
    level: 0,
    mineResource: defaultRes,
    mineProgress: 0,
  }));
}

export function ensureOutpost(state, worldId) {
  if (!hasOwn(WORLDS, worldId) || worldId === 'earth') return null;
  if (!state.outposts || typeof state.outposts !== 'object') state.outposts = {};
  if (!hasOwn(state.outposts, worldId) || !state.outposts[worldId]) {
    const w = WORLDS[worldId];
    const sb = getCuratedSiteBonuses(worldId);
    state.outposts[worldId] = {
      worldId,
      name: (w && w.cloudStationOnly) ? `${w.shortName} Cloud Aerostat` : `${w.shortName} Outpost`,
      isAerostat: Boolean(w && w.cloudStationOnly),
      foundedDay: state.gameDay,
      buildings: makeDefaultOutpostBuildings(),
      siteBonuses: sb,
      roverLevel: 1,
      activeExpeditionEvent: null,
      slots: makeOutpostSlots(worldId),
      modules: {},
      inventory: {},
      mineResource: (w && w.resources && w.resources[0]) || 'iron_ore',
      mineProgress: 0,
      craftQueue: [],
      autoFuel: true,
      autoLifeSupport: true,
      lowLsWarned: false,
      hibernating: false,
      radWarning: false,
    };
  } else if (!state.outposts[worldId].buildings || typeof state.outposts[worldId].buildings !== 'object') {
    migrateOutpostToCurated(state.outposts[worldId]);
  }
  syncOutpostModules(state.outposts[worldId]);
  return state.outposts[worldId];
}

export function ensureStation(state, worldId) {
  if (!hasOwn(WORLDS, worldId)) return null;
  if (!state.stations || typeof state.stations !== 'object') state.stations = {};
  if (!hasOwn(state.stations, worldId) || !state.stations[worldId]) {
    const w = WORLDS[worldId];
    const modules = makeDefaultStationModules();
    state.stations[worldId] = {
      worldId,
      name: `${w.shortName} Station`,
      foundedDay: state.gameDay,
      modules,
      refits: makeDefaultStationRefits({}, modules),
      fuel: 40,
      assemblyUntil: Date.now() + 8000,
      inventory: {
        life_support: 4,
      },
    };
  } else {
    const st = state.stations[worldId];
    st.modules = makeDefaultStationModules(st.modules);
    st.refits = makeDefaultStationRefits(st.refits, st.modules);
  }
  return state.stations[worldId];
}

export function getStationMetrics(station) {
  const m = (station && station.modules) || {};
  const r = (station && station.refits) || {};
  const refitLvl = (k) => {
    if ((m[k] || 0) < 1) return 0;
    return Math.max(0, Math.min(2, Math.floor(Number(r[k]) || 0)));
  };
  const refitMult = (k) => 1 + refitLvl(k) * 0.15;

  const cryoLvl = Math.max(1, m.cryo_tank || 1);
  const baseFuelCap = 180 + Math.max(0, cryoLvl - 1) * 400;
  const fuelCap = Math.round(baseFuelCap * refitMult('cryo_tank'));

  const dockLvl = Math.max(1, m.docking_hub || 1);
  const baseBerths = 3 + Math.max(0, dockLvl - 1) * 2;
  const dockRefit = refitLvl('docking_hub');
  const berths = baseBerths + (dockRefit > 0 ? Math.max(dockRefit, Math.round(baseBerths * dockRefit * 0.15)) : 0);

  const habBeds = Math.round((m.hab_ring || 0) * 3 * refitMult('docking_hub'));
  const centLvl = m.centrifuge || 0;
  const centBeds = Math.round(centLvl * 6 * refitMult('centrifuge'));
  const beds = habBeds + centBeds;

  const ppeLvl = m.ppe_solar || 0;
  const power = Math.round(6 + ppeLvl * 12 * refitMult('ppe_solar'));

  const labLvl = m.zero_g_lab || 0;
  const labTable = (STATION_MODULES.zero_g_lab && STATION_MODULES.zero_g_lab.sciPerDay) || [0, 1.8, 3.6, 6.0];
  const labBase = labLvl > 0 ? (labTable[Math.min(labLvl, labTable.length - 1)] || 0) : 0;
  const labSciBase = Math.round(labBase * refitMult('zero_g_lab') * 100) / 100;

  const centrifugeSciBase = Math.round(centLvl * 1.5 * refitMult('centrifuge') * 100) / 100;
  const baseSciencePerDay = Math.round((labSciBase + centrifugeSciBase) * 100) / 100;

  const hasDrydock = (m.drydock || 0) >= 1;
  const drydockEfficiency = hasDrydock ? refitMult('drydock') : 1.0;

  const hotelLvl = m.space_hotel || 0;
  const touristCap = Math.round(hotelLvl * 4 * refitMult('space_hotel'));
  const tourismIncomePerDay = Math.round(hotelLvl * 450 * refitMult('space_hotel'));

  let refitCount = 0;
  for (const k of STATION_REFIT_KEYS) {
    refitCount += refitLvl(k);
  }

  return {
    fuelCap,
    berths,
    beds,
    power,
    labSciBase,
    centrifugeSciBase,
    baseSciencePerDay,
    hasDrydock,
    drydockEfficiency,
    touristCap,
    tourismIncomePerDay,
    refitCount,
  };
}

export function getStationFuelCap(station) {
  return getStationMetrics(station).fuelCap;
}

export function getStationBerths(station) {
  return getStationMetrics(station).berths;
}

export function getStationBeds(station) {
  return getStationMetrics(station).beds;
}

export function getHqCapacity(state, facilityId) {
  const def = own(HQ_FACILITIES, facilityId);
  const lvl = (state && state.hq && own(state.hq, facilityId)) || 1;
  if (!def || !def.capacity) return 0;
  return def.capacity[Math.min(lvl - 1, def.capacity.length - 1)];
}

export function seedInitialContracts(state) {
  if (!state.activeContracts) state.activeContracts = [];
  const existingIds = new Set([
    ...state.activeContracts.map((c) => c.id),
    ...(state.completedContractIds || []),
  ]);
  for (const ms of MILESTONE_CONTRACTS) {
    const activeMsCount = state.activeContracts.filter((c) => !c.repeatable).length;
    if (activeMsCount >= 3) break;
    if (!existingIds.has(ms.id)) {
      state.activeContracts.push({
        id: ms.id,
        title: ms.title,
        desc: ms.desc,
        rewardCredits: ms.rewardCredits,
        rewardScience: ms.rewardScience,
        repeatable: false,
        check: ms.check,
        snapshot: {},
        ready: false,
      });
      existingIds.add(ms.id);
    }
  }
  const unlocked = getUnlockedWorlds(state);
  while (state.activeContracts.filter((c) => c.repeatable).length < 2) {
    const comm = generateCommercialContract(state.commercialSeq++, unlocked);
    snapshotContractBaseline(state, comm);
    comm.ready = false;
    state.activeContracts.push(comm);
  }
}

export function snapshotContractBaseline(state, contract) {
  const c = contract && contract.check;
  if (!c) return;
  if (c.type === 'sat_deployed_since') {
    contract.snapshot.base = (state.stats.satDeployedByWorld && own(state.stats.satDeployedByWorld, c.worldId)) || 0;
  } else if (c.type === 'resource_sold_since') {
    contract.snapshot.base = (state.stats.resourceSold && own(state.stats.resourceSold, c.resourceId)) || 0;
  } else if (c.type === 'stat_delta') {
    const val = own(state.stats, c.key);
    contract.snapshot.base = (typeof val === 'number' && Number.isFinite(val)) ? val : 0;
  }
}

export function pushEvent(state, evt) {
  if (!state.pendingEvents) state.pendingEvents = [];
  state.pendingEvents.push(evt);
  if (state.pendingEvents.length > 40) state.pendingEvents.shift();
}

function syncSettingsFlags(state) {
  const hadSettings = Boolean(state.settings && typeof state.settings === 'object' && !Array.isArray(state.settings));
  const s = hadSettings ? state.settings : { ...DEFAULT_SETTINGS };
  if (!hadSettings) state.settings = s;

  // Never revert existing state.settings.* back to stale top-level values;
  // only backfill missing settings fields from plain legacy objects.
  if (typeof s.muted !== 'boolean') {
    s.muted = typeof state.muted === 'boolean' ? state.muted : DEFAULT_SETTINGS.muted;
  }
  if (typeof s.autoSlowOnArrival !== 'boolean') {
    s.autoSlowOnArrival = typeof state.autoSlowArrival === 'boolean' ? state.autoSlowArrival : DEFAULT_SETTINGS.autoSlowOnArrival;
  }
  if (typeof s.autoUnloadOnArrival !== 'boolean') {
    s.autoUnloadOnArrival = typeof state.autoUnloadOnArrival === 'boolean' ? state.autoUnloadOnArrival : DEFAULT_SETTINGS.autoUnloadOnArrival;
  }

  s.ambientHum = Boolean(s.ambientHum);
  s.hapticsEnabled = s.hapticsEnabled !== false;
  s.autoTrackCrewed = Boolean(s.autoTrackCrewed);

  const desc = Object.getOwnPropertyDescriptor(state, 'muted');
  if (!desc || !desc.get) {
    state.muted = s.muted;
    state.autoSlowArrival = s.autoSlowOnArrival;
    state.autoUnloadOnArrival = s.autoUnloadOnArrival;
  }
}

export function saveGame(state) {
  if (!state || typeof state !== 'object') return false;
  try {
    syncSettingsFlags(state);
    const now = Date.now();
    state.lastRealTime = now;
    state.lastSavedAt = now;
    if (!Number.isFinite(state.createdAt)) state.createdAt = now;
    const slotId = normalizeSlotId(state.slotId) || 1;
    state.slotId = slotId;
    const ok = saveSlot(slotId, state);
    if (ok) setLastActiveSlotId(slotId);
    return ok;
  } catch {
    return false;
  }
}

export function migrateState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object') return base;
  const now = Date.now();
  const mode = raw.mode === 'sandbox' ? 'sandbox' : 'campaign';
  const slotId = normalizeSlotId(raw.slotId) || 1;
  const agencyName = sanitizeAgencyName(raw.agencyName);
  const missionPatch = sanitizeMissionPatch(raw.missionPatch);
  const rawSettings = (raw.settings && typeof raw.settings === 'object' && !Array.isArray(raw.settings)) ? raw.settings : {};

  const settings = {
    muted: typeof rawSettings.muted === 'boolean' ? rawSettings.muted : (typeof raw.muted === 'boolean' ? raw.muted : false),
    ambientHum: typeof rawSettings.ambientHum === 'boolean' ? rawSettings.ambientHum : false,
    hapticsEnabled: typeof rawSettings.hapticsEnabled === 'boolean' ? rawSettings.hapticsEnabled : true,
    autoTrackCrewed: typeof rawSettings.autoTrackCrewed === 'boolean' ? rawSettings.autoTrackCrewed : false,
    autoSlowOnArrival: typeof rawSettings.autoSlowOnArrival === 'boolean'
      ? rawSettings.autoSlowOnArrival
      : (typeof raw.autoSlowArrival === 'boolean' ? raw.autoSlowArrival : true),
    autoUnloadOnArrival: typeof rawSettings.autoUnloadOnArrival === 'boolean'
      ? rawSettings.autoUnloadOnArrival
      : (typeof raw.autoUnloadOnArrival === 'boolean' ? raw.autoUnloadOnArrival : true),
  };

  const merged = {
    ...base,
    ...raw,
    version: SAVE_VERSION,
    slotId,
    agencyName,
    mode,
    missionPatch,
    createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : (Number.isFinite(raw.lastRealTime) ? raw.lastRealTime : now),
    lastSavedAt: Number.isFinite(raw.lastSavedAt) ? raw.lastSavedAt : (Number.isFinite(raw.lastRealTime) ? raw.lastRealTime : now),
    settings,
    muted: settings.muted,
    autoSlowArrival: settings.autoSlowOnArrival,
    autoUnloadOnArrival: settings.autoUnloadOnArrival,
    hq: { ...base.hq, ...(raw.hq || {}) },
    earthInventory: { ...base.earthInventory, ...(raw.earthInventory || {}) },
    stats: {
      ...base.stats,
      ...(raw.stats || {}),
      landingsByWorld: { ...((raw.stats && raw.stats.landingsByWorld) || {}) },
      crewedLandingsByWorld: { ...((raw.stats && raw.stats.crewedLandingsByWorld) || {}) },
      resourceSold: { ...((raw.stats && raw.stats.resourceSold) || {}) },
      satDeployedByWorld: { ...((raw.stats && raw.stats.satDeployedByWorld) || {}) },
      scansByWorld: { ...((raw.stats && raw.stats.scansByWorld) || {}) },
    },
    pendingEvents: [],
    uiDirty: true,
  };

  attachLegacySettingsAccessors(merged);

  // Sanitize core numeric fields against NaN / Infinity / negatives & clamp timeWarp to valid presets
  if (typeof merged.credits !== 'number' || !Number.isFinite(merged.credits)) merged.credits = base.credits;
  else if (merged.credits < 0) merged.credits = 0;

  if (typeof merged.science !== 'number' || !Number.isFinite(merged.science)) merged.science = base.science;
  else if (merged.science < 0) merged.science = 0;

  if (typeof merged.gameDay !== 'number' || !Number.isFinite(merged.gameDay) || merged.gameDay < 0) merged.gameDay = base.gameDay;
  if (![0, 1, 60, 3600, 86400, 864000].includes(merged.timeWarp)) merged.timeWarp = 60;
  if (typeof merged.nextUid !== 'number' || !Number.isFinite(merged.nextUid) || merged.nextUid < 1) merged.nextUid = 100;
  else merged.nextUid = Math.floor(merged.nextUid);
  if (typeof merged.commercialSeq !== 'number' || !Number.isFinite(merged.commercialSeq) || merged.commercialSeq < 1) merged.commercialSeq = 1;
  else merged.commercialSeq = Math.floor(merged.commercialSeq);
  if (typeof merged.reputation !== 'number' || !Number.isFinite(merged.reputation) || merged.reputation < 0) merged.reputation = 0;
  if (!Array.isArray(merged.contractBoard)) merged.contractBoard = [];
  if (!merged.megaProjects || typeof merged.megaProjects !== 'object' || Array.isArray(merged.megaProjects)) merged.megaProjects = {};
  if (typeof merged.prestigeResearch !== 'number' || !Number.isFinite(merged.prestigeResearch) || merged.prestigeResearch < 0) {
    merged.prestigeResearch = 0;
  } else {
    merged.prestigeResearch = Math.floor(merged.prestigeResearch);
  }

  // Sanitize trophies container
  const rawTrophies = (raw.trophies && typeof raw.trophies === 'object' && !Array.isArray(raw.trophies)) ? raw.trophies : {};
  merged.trophies = {
    unlocked: (rawTrophies.unlocked && typeof rawTrophies.unlocked === 'object' && !Array.isArray(rawTrophies.unlocked)) ? { ...rawTrophies.unlocked } : {},
    firsts: (rawTrophies.firsts && typeof rawTrophies.firsts === 'object' && !Array.isArray(rawTrophies.firsts)) ? { ...rawTrophies.firsts } : {},
  };

  // Sanitize HQ facility levels & earthInventory quantities
  for (const [k, fac] of Object.entries(HQ_FACILITIES)) {
    const lv = Math.floor(Number(own(merged.hq, k)));
    merged.hq[k] = Number.isFinite(lv) ? Math.max(1, Math.min(fac.maxLevel, lv)) : 1;
  }
  merged.earthInventory = sanitizeInventoryMap(merged.earthInventory, base.earthInventory);

  // Sanitize origin-tracked Ceres export bonus stock (never exceeds earthInventory, never buyable items, never non-finite)
  const cleanExportStock = {};
  if (raw.exportBonusStock && typeof raw.exportBonusStock === 'object' && !Array.isArray(raw.exportBonusStock)) {
    for (const [resId, qty] of Object.entries(raw.exportBonusStock)) {
      if (!hasOwn(RESOURCES, resId)) continue;
      const def = RESOURCES[resId];
      if (!def || def.buyPrice) continue;
      const rawNum = Number(qty);
      if (!Number.isFinite(rawNum) || rawNum <= 0) continue;
      const invMax = Math.floor(own(merged.earthInventory, resId) || 0);
      const n = Math.min(invMax, Math.floor(rawNum));
      if (Number.isFinite(n) && n > 0) cleanExportStock[resId] = n;
    }
  }
  merged.exportBonusStock = cleanExportStock;

  if (typeof merged.autoPauseEvents !== 'boolean') merged.autoPauseEvents = true;
  if (typeof merged.offlineEnabled !== 'boolean') merged.offlineEnabled = true;
  if (typeof merged.lowFundsStandby !== 'boolean') merged.lowFundsStandby = false;
  if (typeof merged.marsDustStormUntil !== 'number' || !Number.isFinite(merged.marsDustStormUntil)) merged.marsDustStormUntil = 0;
  if (typeof merged.marsNextStormDay !== 'number' || !Number.isFinite(merged.marsNextStormDay)) merged.marsNextStormDay = 45;
  if (!merged.marketPrices || typeof merged.marketPrices !== 'object') merged.marketPrices = {};
  if (!merged.marketTrends || typeof merged.marketTrends !== 'object') merged.marketTrends = {};
  if (typeof merged.lastMarketRollDay !== 'number' || !Number.isFinite(merged.lastMarketRollDay)) merged.lastMarketRollDay = 0;
  if (!Array.isArray(merged.unlockedTechs)) merged.unlockedTechs = [];
  if (!Array.isArray(merged.rockets)) merged.rockets = [];
  if (!Array.isArray(merged.customBlueprints)) merged.customBlueprints = [];

  const cleanId = (val, fb) => String(val || fb).replace(/[^a-zA-Z0-9_\-:]/g, '') || fb;
  const sanitizeAutoRoute = (ar) => {
    if (!ar || typeof ar !== 'object' || Array.isArray(ar)) return null;
    const worldFields = ['targetWorldId', 'originWorldId', 'worldId', 'fromWorldId', 'toWorldId'];
    let hasAnyWorld = false;
    for (const wf of worldFields) {
      if (hasOwn(ar, wf) && ar[wf] !== null && ar[wf] !== undefined) {
        if (!hasOwn(WORLDS, ar[wf])) return null;
        hasAnyWorld = true;
      }
    }
    if (!hasAnyWorld) return null;
    if (ar.mode === 'station_surface') {
      const wId = ar.worldId || ar.targetWorldId;
      if (!hasOwn(WORLDS, wId) || wId === 'earth') return null;
    } else if (ar.mode === 'station_station') {
      if (!hasOwn(WORLDS, ar.fromWorldId) || !hasOwn(WORLDS, ar.toWorldId) || ar.fromWorldId === ar.toWorldId) {
        return null;
      }
    } else {
      if (!hasOwn(WORLDS, ar.targetWorldId) || ar.targetWorldId === 'earth') return null;
    }
    const exportResource = hasOwn(RESOURCES, ar.exportResource) ? ar.exportResource : null;
    return { ...ar, exportResource };
  };

  if (!Array.isArray(merged.astronauts)) merged.astronauts = [];
  merged.astronauts = merged.astronauts
    .filter((a) => a && typeof a === 'object' && !Array.isArray(a) && a.id)
    .map((a) => {
      const next = { ...a, id: cleanId(a.id, nextId(merged, 'a')) };
      if (next.role === 'director') next.role = 'commander';
      if (next.role === 'surgeon') { next.role = 'commander'; if (!next.trait) next.trait = 'minimalist'; }
      if (!hasOwn(ASTRONAUT_ROLES, next.role)) next.role = 'engineer';
      if (typeof next.xp !== 'number' || !Number.isFinite(next.xp) || next.xp < 0) next.xp = 0;
      if (typeof next.morale !== 'number' || !Number.isFinite(next.morale)) next.morale = 100;
      next.morale = Math.max(0, Math.min(100, next.morale));
      if (typeof next.fatigue !== 'number' || !Number.isFinite(next.fatigue)) next.fatigue = 0;
      next.fatigue = Math.max(0, Math.min(100, next.fatigue));
      if (!hasOwn(CREW_TRAITS, next.trait)) next.trait = 'methodical';
      return next;
    });
  if (!Array.isArray(merged.satellites)) merged.satellites = [];
  merged.satellites = merged.satellites
    .filter((s) => s && typeof s === 'object' && !Array.isArray(s) && hasOwn(SATELLITES, s.typeId) && hasOwn(WORLDS, s.worldId))
    .map((s) => ({
      ...s,
      id: cleanId(s.id, nextId(merged, 's')),
      lifeRemaining: (typeof s.lifeRemaining === 'number' && Number.isFinite(s.lifeRemaining) && s.lifeRemaining >= 0)
        ? s.lifeRemaining
        : 0,
    }));
  if (!Array.isArray(merged.flights)) merged.flights = [];
  merged.flights = merged.flights
    .filter((f) => {
      if (!f || typeof f !== 'object' || Array.isArray(f) || !f.id) return false;
      if (typeof f.durationDays !== 'number' || !Number.isFinite(f.durationDays) || f.durationDays <= 0) return false;
      if (f.targetLoc !== undefined && f.targetLoc !== null) {
        if (typeof f.targetLoc !== 'string' || !hasOwn(WORLDS, worldIdFromLoc(f.targetLoc))) return false;
      }
      if (f.targetWorldId !== undefined && f.targetWorldId !== null) {
        if (!hasOwn(WORLDS, f.targetWorldId)) return false;
      }
      const effTargetW = worldIdFromLoc(f.targetLoc || f.targetWorldId);
      if (!hasOwn(WORLDS, effTargetW)) return false;
      if (f.originLoc !== undefined && f.originLoc !== null) {
        if (typeof f.originLoc !== 'string' || !hasOwn(WORLDS, worldIdFromLoc(f.originLoc))) return false;
      }
      if (f.originWorldId !== undefined && f.originWorldId !== null) {
        if (!hasOwn(WORLDS, f.originWorldId)) return false;
      }
      if (f.satelliteId && !hasOwn(SATELLITES, f.satelliteId)) return false;
      return true;
    })
    .map((f) => ({
      ...f,
      id: cleanId(f.id, nextId(merged, 'fl')),
      progress: (typeof f.progress === 'number' && Number.isFinite(f.progress))
        ? Math.max(0, Math.min(1, f.progress))
        : 0,
      fuelOnArrival: (typeof f.fuelOnArrival === 'number' && Number.isFinite(f.fuelOnArrival) && f.fuelOnArrival >= 0)
        ? f.fuelOnArrival
        : 0,
      cargo: sanitizeInventoryMap(f.cargo),
      crewIds: Array.isArray(f.crewIds) ? f.crewIds.filter((cid) => typeof cid === 'string') : [],
    }));
  if (!Array.isArray(merged.expeditions)) merged.expeditions = [];
  merged.expeditions = merged.expeditions
    .filter((e) => (
      e && typeof e === 'object' && !Array.isArray(e) && e.id &&
      hasOwn(WORLDS, e.worldId) && e.worldId !== 'earth' &&
      typeof e.durationDays === 'number' && Number.isFinite(e.durationDays) && e.durationDays > 0
    ))
    .map((e) => ({
      ...e,
      id: cleanId(e.id, nextId(merged, 'exp')),
      progress: (typeof e.progress === 'number' && Number.isFinite(e.progress))
        ? Math.max(0, Math.min(1, e.progress))
        : 0,
      samples: (typeof e.samples === 'number' && Number.isFinite(e.samples) && e.samples >= 0)
        ? Math.floor(e.samples)
        : 0,
      ore: sanitizeInventoryMap(e.ore),
    }));
  // Release any astronauts left orphaned in 'expedition' status after dropping corrupt expeditions
  const activeExpAstroIds = new Set(merged.expeditions.map((e) => e.astronautId).filter(Boolean));
  for (const a of merged.astronauts) {
    if (a.status === 'expedition' && !activeExpAstroIds.has(a.id)) {
      a.status = 'idle';
    }
  }
  if (!Array.isArray(merged.recruitPool) || merged.recruitPool.length === 0) {
    refreshRecruitPool(merged);
  } else {
    merged.recruitPool = merged.recruitPool
      .filter((c) => c && typeof c === 'object' && !Array.isArray(c) && c.id)
      .map((c) => {
        const role = hasOwn(ASTRONAUT_ROLES, c.role) ? c.role : 'engineer';
        const trait = hasOwn(CREW_TRAITS, c.trait) ? c.trait : 'methodical';
        const fallbackCost = (own(ASTRONAUT_ROLES, role)?.hireCost) || 12000;
        const cost = (typeof c.cost === 'number' && Number.isFinite(c.cost) && c.cost > 0)
          ? Math.floor(c.cost)
          : fallbackCost;
        return {
          ...c,
          id: cleanId(c.id, nextId(merged, 'cand')),
          name: (typeof c.name === 'string' && c.name.trim()) ? c.name.trim().slice(0, 40) : 'Recruit',
          role,
          trait,
          cost,
        };
      });
    if (merged.recruitPool.length === 0) refreshRecruitPool(merged);
  }
  if (!Array.isArray(merged.activeContracts)) merged.activeContracts = [];
  if (!Array.isArray(merged.completedContractIds)) merged.completedContractIds = [];

  // Sanitize extended numeric stats
  for (const k of ['launches', 'satellitesDeployed', 'samplesReturned', 'fuelCraftedOffworld', 'orbitalShipsBuilt', 'totalCreditsEarned', 'totalScienceEarned', 'boostersRecovered', 'expeditionsCompleted', 'touristsHosted', 'contractsCompleted']) {
    const v = Number(merged.stats[k]);
    merged.stats[k] = (Number.isFinite(v) && v >= 0) ? v : 0;
  }
  if (merged.completedContractIds.length > merged.stats.contractsCompleted) {
    merged.stats.contractsCompleted = merged.completedContractIds.length;
  }

  const rawTut = (raw.tutorial && typeof raw.tutorial === 'object') ? raw.tutorial : null;
  merged.tutorial = {
    dismissed: Boolean(rawTut && rawTut.dismissed),
    minimized: Boolean(rawTut && rawTut.minimized),
    completed: rawTut
      ? Boolean(rawTut.completed)
      : merged.completedContractIds.length >= 11,
    unlockAllPresets: Boolean((rawTut && rawTut.unlockAllPresets) || mode === 'sandbox'),
  };
  if (!merged.outposts || typeof merged.outposts !== 'object' || Array.isArray(merged.outposts)) merged.outposts = {};
  if (!merged.stations || typeof merged.stations !== 'object' || Array.isArray(merged.stations)) merged.stations = {};
  const cleanScans = {};
  if (merged.activeScans && typeof merged.activeScans === 'object' && !Array.isArray(merged.activeScans)) {
    for (const [wId, scan] of Object.entries(merged.activeScans)) {
      if (!hasOwn(WORLDS, wId) || wId === 'earth') continue;
      if (!scan || typeof scan !== 'object' || Array.isArray(scan)) continue;
      if (typeof scan.durationDays !== 'number' || !Number.isFinite(scan.durationDays) || scan.durationDays <= 0) continue;
      cleanScans[wId] = {
        ...scan,
        durationDays: scan.durationDays,
        progress: (typeof scan.progress === 'number' && Number.isFinite(scan.progress))
          ? Math.max(0, Math.min(1, scan.progress))
          : 0,
      };
    }
  }
  merged.activeScans = cleanScans;
  if (!merged.discoveredSites || typeof merged.discoveredSites !== 'object' || Array.isArray(merged.discoveredSites)) merged.discoveredSites = {};
  if (!merged.sampledSites || typeof merged.sampledSites !== 'object' || Array.isArray(merged.sampledSites)) merged.sampledSites = {};
  if (!merged.veinBonuses || typeof merged.veinBonuses !== 'object' || Array.isArray(merged.veinBonuses)) merged.veinBonuses = {};

  for (const wId of Object.keys(merged.outposts)) {
    const op = merged.outposts[wId];
    if (!op || typeof op !== 'object' || Array.isArray(op) || wId === 'earth' || !hasOwn(WORLDS, wId)) {
      delete merged.outposts[wId];
      continue;
    }
    op.worldId = wId;
    const w = WORLDS[wId];
    op.name = op.name || (w.cloudStationOnly ? `${w.shortName} Cloud Aerostat` : `${w.shortName} Outpost`);
    op.inventory = sanitizeInventoryMap(op.inventory);
    op.craftQueue = Array.isArray(op.craftQueue)
      ? op.craftQueue
          .filter((q) => q && typeof q === 'object' && !Array.isArray(q) && hasOwn(RECIPES, q.recipeId))
          .map((q) => ({
            recipeId: q.recipeId,
            progress: (typeof q.progress === 'number' && Number.isFinite(q.progress))
              ? Math.max(0, Math.min(1, q.progress))
              : 0,
          }))
      : [];
    if (typeof op.mineProgress !== 'number' || !Number.isFinite(op.mineProgress) || op.mineProgress < 0) {
      op.mineProgress = 0;
    }
    migrateOutpostToCurated(op);
  }

  for (const wId of Object.keys(merged.stations)) {
    const st = merged.stations[wId];
    if (!st || typeof st !== 'object' || Array.isArray(st) || !hasOwn(WORLDS, wId)) {
      delete merged.stations[wId];
      continue;
    }
    st.worldId = wId;
    st.name = st.name || `${WORLDS[wId].shortName} Station`;
    st.fuel = (typeof st.fuel === 'number' && Number.isFinite(st.fuel) && st.fuel >= 0) ? st.fuel : 0;
    st.assemblyUntil = Number.isFinite(st.assemblyUntil) ? st.assemblyUntil : 0;
    st.inventory = sanitizeInventoryMap(st.inventory);
    st.modules = makeDefaultStationModules(st.modules);
    st.refits = makeDefaultStationRefits(st.refits, st.modules);
  }

  const seatedAlready = new Set();
  merged.rockets = merged.rockets
    .filter((r) => {
      if (!r || typeof r !== 'object' || Array.isArray(r)) return false;
      const validStack = r.stack && typeof r.stack === 'object' && hasOwn(VAB_TOPS, r.stack.topId) && hasOwn(VAB_CORES, r.stack.coreId);
      return Boolean(hasOwn(ROCKETS, r.typeId) || validStack);
    })
    .map((r) => {
      const validStack = r.stack && typeof r.stack === 'object' && hasOwn(VAB_TOPS, r.stack.topId) && hasOwn(VAB_CORES, r.stack.coreId) ? r.stack : null;
      const typeId = hasOwn(ROCKETS, r.typeId) ? r.typeId : 'scout_1';
      const cleanCargo = r.status !== 'flying' ? sanitizeInventoryMap(r.cargo) : {};
      const maxCrew = validStack
        ? (own(VAB_TOPS, validStack.topId)?.crewCap || 0)
        : (own(ROCKETS, typeId)?.crewCap || 0);
      const cleanCrew = [];
      if (Array.isArray(r.crewIds) && r.status !== 'flying' && maxCrew > 0) {
        for (const cid of r.crewIds) {
          if (cleanCrew.length >= maxCrew || seatedAlready.has(cid)) continue;
          const a = merged.astronauts.find((x) => x.id === cid);
          if (a && a.status === 'idle' && a.location === r.location) {
            cleanCrew.push(a.id);
            seatedAlready.add(a.id);
          }
        }
      }
      return {
        ...r,
        id: cleanId(r.id, nextId(merged, 'r')),
        typeId,
        stack: validStack,
        fuelLoaded: (typeof r.fuelLoaded === 'number' && Number.isFinite(r.fuelLoaded) && r.fuelLoaded >= 0) ? r.fuelLoaded : 0,
        refurbProgress: (typeof r.refurbProgress === 'number' && Number.isFinite(r.refurbProgress))
          ? Math.max(0, Math.min(1, r.refurbProgress))
          : 0,
        autoRoute: sanitizeAutoRoute(r.autoRoute),
        cargo: cleanCargo,
        crewIds: cleanCrew,
      };
    });

  merged.activeContracts = merged.activeContracts
    .filter((c) => c && typeof c === 'object' && !Array.isArray(c))
    .map((c) => ({
      ...c,
      id: String(c.id || nextId(merged, 'c')).replace(/[^a-zA-Z0-9_\-:]/g, ''),
      rewardCredits: (typeof c.rewardCredits === 'number' && Number.isFinite(c.rewardCredits) && c.rewardCredits >= 0)
        ? Math.floor(c.rewardCredits)
        : 0,
      rewardScience: (typeof c.rewardScience === 'number' && Number.isFinite(c.rewardScience) && c.rewardScience >= 0)
        ? c.rewardScience
        : 0,
      snapshot: (c.snapshot && typeof c.snapshot === 'object' && !Array.isArray(c.snapshot)) ? c.snapshot : {},
    }));

  seedInitialContracts(merged);
  return merged;
}

export function getRocketCrewCap(rocket) {
  if (!rocket) return 0;
  const top = rocket.stack ? own(VAB_TOPS, rocket.stack.topId) : null;
  if (top) {
    return top.crewCap || 0;
  }
  const def = own(ROCKETS, rocket.typeId);
  return (def && def.crewCap) || 0;
}

export function hasCargoItems(cargoMap) {
  if (!cargoMap || typeof cargoMap !== 'object') return false;
  return Object.values(cargoMap).some((n) => Number(n) > 0);
}

export function getParkedRocketForAstronaut(state, astroId) {
  if (!state || !astroId) return null;
  return (state.rockets || []).find(
    (r) => r.status !== 'flying' && Array.isArray(r.crewIds) && r.crewIds.includes(astroId)
  ) || null;
}

export function removeAstronautFromParkedRockets(state, astroId) {
  if (!state || !astroId) return false;
  let removed = false;
  for (const r of state.rockets || []) {
    if (Array.isArray(r.crewIds)) {
      const idx = r.crewIds.indexOf(astroId);
      if (idx >= 0) {
        r.crewIds.splice(idx, 1);
        removed = true;
      }
    }
  }
  return removed;
}

export function loadGame(slotId = null) {
  try {
    if (slotId !== null && slotId !== undefined) {
      const id = normalizeSlotId(slotId);
      if (!id) return { state: createInitialState({ slotId: 1 }), isNew: true };
      const raw = loadSlot(id);
      if (!raw) return { state: createInitialState({ slotId: id }), isNew: true };
      return { state: migrateState({ ...raw, slotId: id }), isNew: false };
    }

    // Check active v2 slot first, then first occupied v2 slot
    const activeId = getLastActiveSlotId();
    if (activeId) {
      const activeRaw = loadSlot(activeId);
      if (activeRaw) {
        return { state: migrateState({ ...activeRaw, slotId: activeId }), isNew: false };
      }
    }
    const slots = listSlots();
    const firstOccupied = slots.find((s) => !s.empty);
    if (firstOccupied) {
      const raw = loadSlot(firstOccupied.slotId);
      if (raw) {
        return { state: migrateState({ ...raw, slotId: firstOccupied.slotId }), isNew: false };
      }
    }

    // Non-destructive read-only fallback to legacy v1 save if present
    const legacyJson = exportLegacySaveJson();
    if (legacyJson) {
      const parsed = JSON.parse(legacyJson);
      return { state: migrateState({ ...parsed, slotId: 1 }), isNew: false };
    }

    return { state: createInitialState({ slotId: 1 }), isNew: true };
  } catch {
    return { state: createInitialState({ slotId: normalizeSlotId(slotId) || 1 }), isNew: true };
  }
}

export function exportSaveJson(state) {
  const copy = { ...state, pendingEvents: [] };
  return JSON.stringify(copy, null, 2);
}

export function importSaveJson(jsonStr, slotId = null) {
  if (typeof jsonStr !== 'string' || jsonStr.trim().length === 0) {
    throw new Error('Save JSON string is empty.');
  }
  if (jsonStr.length > MAX_JSON_BYTES) {
    throw new Error('Save JSON exceeds maximum allowed size.');
  }
  const parsed = JSON.parse(jsonStr);
  const valid = validateSavePayload(parsed);
  if (!valid.ok) {
    throw new Error(valid.error || 'Invalid save file format.');
  }
  const targetSlot = normalizeSlotId(slotId) || normalizeSlotId(parsed.slotId) || 1;
  const migrated = migrateState({ ...parsed, slotId: targetSlot });
  if (!saveGame(migrated)) {
    throw new Error('Failed to persist imported save to storage.');
  }
  return migrated;
}

export function resetGame(opts = {}) {
  const fresh = createInitialState(opts);
  saveGame(fresh);
  return fresh;
}
