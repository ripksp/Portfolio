// State schema, defaults, 7-slot outposts, orbital stations, save/load & safe offline catch-up
import { ASTRONAUT_NAMES, ASTRONAUT_ROLES, CREW_TRAIT_ORDER, HQ_FACILITIES, RESOURCES, ROCKETS, SATELLITES, STATION_MODULES, getStaffLevel } from '../data/catalog.js';
import { VAB_CORES, VAB_TOPS } from '../data/parts.js';
import { MILESTONE_CONTRACTS, generateCommercialContract } from '../data/contracts.js';
import { WORLDS, isWorldUnlocked } from '../data/worlds.js';

export const SAVE_KEY = 'pocket_space_program_v1';
export const SAVE_VERSION = 3;

export function createInitialState() {
  const state = {
    version: SAVE_VERSION,
    agencyName: 'Pocket Space Program',
    credits: 120000,
    science: 15,
    gameDay: 1.3333, // Sol 1, 08:00
    timeWarp: 60,    // 0, 1, 60 (1m/s), 3600 (1h/s), 86400 (1d/s), 864000 (10d/s)
    lastRealTime: Date.now(),
    offlineEnabled: true,
    autoSlowArrival: true,
    autoPauseEvents: true,
    autoUnloadOnArrival: true,
    lowFundsStandby: false,
    marsDustStormUntil: 0,
    marsNextStormDay: 45,
    marsDustWarned: false,
    marketPrices: {},
    marketTrends: {},
    lastMarketRollDay: 0,
    muted: false,
    nextUid: 100,
    commercialSeq: 1,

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
    stations: {},        // { [worldId]: { worldId, name, modules, fuel, inventory } }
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
      resourceSold: {},
      satDeployedByWorld: {},
      scansByWorld: {},
    },

    tutorial: {
      dismissed: false,
      minimized: false,
      completed: false,
      unlockAllPresets: false,
    },

    alerts: [],
    uiDirty: true,
    pendingEvents: [],
  };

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
  for (const [resId, qty] of Object.entries(outpost.inventory || {})) {
    if (!qty || qty <= 0) continue;
    const def = RESOURCES[resId];
    if (def) tons += def.mass * qty;
  }
  return Math.round(tons * 100) / 100;
}

export function syncOutpostModules(outpost) {
  if (!outpost || !Array.isArray(outpost.slots)) return;
  const agg = {};
  for (const slot of outpost.slots) {
    if (slot && slot.moduleId && slot.level > 0) {
      agg[slot.moduleId] = (agg[slot.moduleId] || 0) + slot.level;
    }
  }
  outpost.modules = agg;
}

export function isSlotUnlocked(outpost, slotIndex) {
  if (slotIndex >= 1 && slotIndex <= 5) return true;
  if (slotIndex === 0 || slotIndex === 6) {
    return ((outpost.modules && outpost.modules.landing_pad) || 0) >= 2;
  }
  return false;
}

export function getOutpostStorageCap(outpost) {
  let cap = 25;
  if (Array.isArray(outpost.slots)) {
    for (const slot of outpost.slots) {
      if (slot.moduleId === 'storage_depot' && slot.level > 0) {
        const bonus = slot.plotType === 'lava_tube' ? 1.4 : 1.0;
        cap += Math.round(slot.level * 45 * bonus);
      }
    }
  } else {
    const lvl = (outpost.modules && outpost.modules.storage_depot) || 0;
    cap += lvl * 45;
  }
  return cap;
}

export function getOutpostBeds(outpost) {
  // Base emergency shelter provides 2 beds at every established landing zone
  let beds = 2;
  if (Array.isArray(outpost.slots)) {
    for (const slot of outpost.slots) {
      if (slot.moduleId === 'habitat' && slot.level > 0) {
        beds += slot.level * 3 + (slot.plotType === 'lava_tube' ? 2 : 0);
      }
    }
  } else {
    const lvl = (outpost.modules && outpost.modules.habitat) || 0;
    beds += lvl * 3;
  }
  return beds;
}

export function makeOutpostSlots(worldId) {
  const w = WORLDS[worldId];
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
  if (worldId === 'earth') return null;
  if (!state.outposts[worldId]) {
    const w = WORLDS[worldId];
    state.outposts[worldId] = {
      worldId,
      name: `${w.shortName} Outpost`,
      foundedDay: state.gameDay,
      slots: makeOutpostSlots(worldId),
      modules: {},
      inventory: {},
      mineResource: w.resources[0] || 'iron_ore',
      mineProgress: 0,
      craftQueue: [],
      autoFuel: true,
      autoLifeSupport: true,
      lowLsWarned: false,
      hibernating: false,
      radWarning: false,
    };
  } else if (!Array.isArray(state.outposts[worldId].slots)) {
    migrateOutpostToSlots(state.outposts[worldId]);
  }
  syncOutpostModules(state.outposts[worldId]);
  return state.outposts[worldId];
}

function migrateOutpostToSlots(outpost) {
  outpost.slots = makeOutpostSlots(outpost.worldId);
  const oldMods = outpost.modules || {};
  if (oldMods.landing_pad > 0) {
    outpost.slots[3].moduleId = 'landing_pad';
    outpost.slots[3].level = oldMods.landing_pad;
  }
  const freeOrder = [2, 4, 1, 5, 0, 6];
  let idx = 0;
  for (const [modId, lvl] of Object.entries(oldMods)) {
    if (modId === 'landing_pad' || !lvl || lvl <= 0) continue;
    if (idx >= freeOrder.length) break;
    const slot = outpost.slots[freeOrder[idx++]];
    slot.moduleId = modId;
    slot.level = lvl;
    if (modId === 'mine_rig') slot.mineResource = outpost.mineResource || slot.mineResource;
  }
  syncOutpostModules(outpost);
}

export function ensureStation(state, worldId) {
  if (!state.stations) state.stations = {};
  if (!state.stations[worldId]) {
    const w = WORLDS[worldId];
    state.stations[worldId] = {
      worldId,
      name: `${w.shortName} Station`,
      foundedDay: state.gameDay,
      modules: {
        cryo_tank: 1,
        docking_hub: 1,
        zero_g_lab: 0,
        hab_ring: 0,
        ppe_solar: 0,
        drydock: 0,
      },
      fuel: 40,
      assemblyUntil: Date.now() + 8000,
      inventory: {
        life_support: 4,
      },
    };
  } else {
    state.stations[worldId].modules = {
      cryo_tank: 1,
      docking_hub: 1,
      zero_g_lab: 0,
      hab_ring: 0,
      ppe_solar: 0,
      drydock: 0,
      ...(state.stations[worldId].modules || {}),
    };
  }
  return state.stations[worldId];
}

export function getStationFuelCap(station) {
  const lvl = (station.modules && station.modules.cryo_tank) || 1;
  return 180 + Math.max(0, lvl - 1) * 400;
}

export function getStationBerths(station) {
  const lvl = (station.modules && station.modules.docking_hub) || 1;
  return 3 + Math.max(0, lvl - 1) * 2;
}

export function getStationBeds(station) {
  const lvl = (station.modules && station.modules.hab_ring) || 0;
  return lvl * 3;
}

export function getHqCapacity(state, facilityId) {
  const def = HQ_FACILITIES[facilityId];
  const lvl = (state.hq && state.hq[facilityId]) || 1;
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
  const c = contract.check;
  if (!c) return;
  if (c.type === 'sat_deployed_since') {
    contract.snapshot.base = (state.stats.satDeployedByWorld && state.stats.satDeployedByWorld[c.worldId]) || 0;
  } else if (c.type === 'resource_sold_since') {
    contract.snapshot.base = (state.stats.resourceSold && state.stats.resourceSold[c.resourceId]) || 0;
  } else if (c.type === 'stat_delta') {
    contract.snapshot.base = state.stats[c.key] || 0;
  }
}

export function pushEvent(state, evt) {
  if (!state.pendingEvents) state.pendingEvents = [];
  state.pendingEvents.push(evt);
  if (state.pendingEvents.length > 40) state.pendingEvents.shift();
}

export function saveGame(state) {
  try {
    state.lastRealTime = Date.now();
    const copy = { ...state, pendingEvents: [] };
    localStorage.setItem(SAVE_KEY, JSON.stringify(copy));
    return true;
  } catch {
    return false;
  }
}

export function migrateState(raw) {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object') return base;
  const merged = {
    ...base,
    ...raw,
    version: SAVE_VERSION,
    hq: { ...base.hq, ...(raw.hq || {}) },
    earthInventory: { ...base.earthInventory, ...(raw.earthInventory || {}) },
    stats: {
      ...base.stats,
      ...(raw.stats || {}),
      resourceSold: { ...((raw.stats && raw.stats.resourceSold) || {}) },
      satDeployedByWorld: { ...((raw.stats && raw.stats.satDeployedByWorld) || {}) },
      scansByWorld: { ...((raw.stats && raw.stats.scansByWorld) || {}) },
    },
    pendingEvents: [],
    uiDirty: true,
  };
  // Sanitize core numeric fields against NaN / Infinity & clamp timeWarp to valid presets
  if (typeof merged.credits !== 'number' || !Number.isFinite(merged.credits)) merged.credits = base.credits;
  if (typeof merged.science !== 'number' || !Number.isFinite(merged.science)) merged.science = base.science;
  if (typeof merged.gameDay !== 'number' || !Number.isFinite(merged.gameDay)) merged.gameDay = base.gameDay;
  if (![0, 1, 60, 3600, 86400, 864000].includes(merged.timeWarp)) merged.timeWarp = 60;
  if (typeof merged.nextUid !== 'number' || !Number.isFinite(merged.nextUid)) merged.nextUid = 100;
  if (typeof merged.commercialSeq !== 'number' || !Number.isFinite(merged.commercialSeq)) merged.commercialSeq = 1;
  // Sanitize HQ facility levels & earthInventory quantities
  for (const [k, fac] of Object.entries(HQ_FACILITIES)) {
    const lv = Math.floor(Number(merged.hq[k]));
    merged.hq[k] = Number.isFinite(lv) ? Math.max(1, Math.min(fac.maxLevel, lv)) : 1;
  }
  for (const k of Object.keys(merged.earthInventory)) {
    const v = Number(merged.earthInventory[k]);
    merged.earthInventory[k] = (Number.isFinite(v) && v >= 0) ? v : 0;
  }
  if (typeof merged.autoSlowArrival !== 'boolean') merged.autoSlowArrival = true;
  if (typeof merged.autoPauseEvents !== 'boolean') merged.autoPauseEvents = true;
  if (typeof merged.autoUnloadOnArrival !== 'boolean') merged.autoUnloadOnArrival = true;
  if (typeof merged.lowFundsStandby !== 'boolean') merged.lowFundsStandby = false;
  if (typeof merged.marsDustStormUntil !== 'number' || !Number.isFinite(merged.marsDustStormUntil)) merged.marsDustStormUntil = 0;
  if (typeof merged.marsNextStormDay !== 'number' || !Number.isFinite(merged.marsNextStormDay)) merged.marsNextStormDay = 45;
  if (!merged.marketPrices || typeof merged.marketPrices !== 'object') merged.marketPrices = {};
  if (!merged.marketTrends || typeof merged.marketTrends !== 'object') merged.marketTrends = {};
  if (typeof merged.lastMarketRollDay !== 'number' || !Number.isFinite(merged.lastMarketRollDay)) merged.lastMarketRollDay = 0;
  if (!Array.isArray(merged.unlockedTechs)) merged.unlockedTechs = [];
  if (!Array.isArray(merged.rockets)) merged.rockets = [];
  if (!Array.isArray(merged.customBlueprints)) merged.customBlueprints = [];
  const cleanId = (raw, fb) => String(raw || fb).replace(/[^a-zA-Z0-9_\-:]/g, '') || fb;
  if (!Array.isArray(merged.astronauts)) merged.astronauts = [];
  merged.astronauts = merged.astronauts
    .filter((a) => a && typeof a === 'object' && a.id)
    .map((a) => {
      const next = { ...a, id: cleanId(a.id, nextId(merged, 'a')) };
      if (next.role === 'director') next.role = 'commander';
      if (next.role === 'surgeon') { next.role = 'commander'; if (!next.trait) next.trait = 'minimalist'; }
      if (!ASTRONAUT_ROLES[next.role]) next.role = 'engineer';
      if (typeof next.fatigue !== 'number' || !Number.isFinite(next.fatigue)) next.fatigue = 0;
      next.fatigue = Math.max(0, Math.min(100, next.fatigue));
      if (!next.trait) next.trait = 'methodical';
      return next;
    });
  if (!Array.isArray(merged.satellites)) merged.satellites = [];
  merged.satellites = merged.satellites
    .filter((s) => s && typeof s === 'object' && SATELLITES[s.typeId] && WORLDS[s.worldId])
    .map((s) => ({ ...s, id: cleanId(s.id, nextId(merged, 's')) }));
  if (!Array.isArray(merged.flights)) merged.flights = [];
  merged.flights = merged.flights
    .filter((f) => {
      if (!f || typeof f !== 'object' || !f.id || !Number.isFinite(f.durationDays)) return false;
      const tw = f.targetWorldId || (typeof f.targetLoc === 'string' ? f.targetLoc.replace('station:', '') : '');
      if (tw && !WORLDS[tw]) return false;
      if (f.satelliteId && !SATELLITES[f.satelliteId]) return false;
      return true;
    })
    .map((f) => ({ ...f, id: cleanId(f.id, nextId(merged, 'fl')) }));
  if (!Array.isArray(merged.expeditions)) merged.expeditions = [];
  merged.expeditions = merged.expeditions
    .filter((e) => e && typeof e === 'object' && e.id && WORLDS[e.worldId])
    .map((e) => ({ ...e, id: cleanId(e.id, nextId(merged, 'exp')) }));
  if (!Array.isArray(merged.recruitPool) || merged.recruitPool.length === 0) {
    refreshRecruitPool(merged);
  } else {
    merged.recruitPool = merged.recruitPool
      .filter((c) => c && typeof c === 'object' && c.id)
      .map((c) => ({ ...c, id: cleanId(c.id, nextId(merged, 'cand')) }));
  }
  if (!Array.isArray(merged.satellites)) merged.satellites = [];
  if (!Array.isArray(merged.flights)) merged.flights = [];
  if (!Array.isArray(merged.expeditions)) merged.expeditions = [];
  if (!Array.isArray(merged.activeContracts)) merged.activeContracts = [];
  if (!Array.isArray(merged.completedContractIds)) merged.completedContractIds = [];
  const rawTut = (raw.tutorial && typeof raw.tutorial === 'object') ? raw.tutorial : null;
  merged.tutorial = {
    dismissed: Boolean(rawTut && rawTut.dismissed),
    minimized: Boolean(rawTut && rawTut.minimized),
    completed: rawTut
      ? Boolean(rawTut.completed)
      : merged.completedContractIds.length >= 11,
    unlockAllPresets: Boolean(rawTut && rawTut.unlockAllPresets),
  };
  if (!merged.outposts) merged.outposts = {};
  if (!merged.stations) merged.stations = {};
  if (!merged.activeScans) merged.activeScans = {};
  if (!merged.discoveredSites) merged.discoveredSites = {};
  if (!merged.sampledSites) merged.sampledSites = {};
  if (!merged.veinBonuses) merged.veinBonuses = {};

  for (const wId of Object.keys(merged.outposts)) {
    const op = merged.outposts[wId];
    if (!op || typeof op !== 'object' || !WORLDS[wId]) {
      delete merged.outposts[wId];
      continue;
    }
    if (!op.inventory || typeof op.inventory !== 'object') op.inventory = {};
    if (!Array.isArray(op.craftQueue)) op.craftQueue = [];
    if (!Array.isArray(op.slots)) migrateOutpostToSlots(op);
    else syncOutpostModules(op);
  }

  for (const wId of Object.keys(merged.stations)) {
    const st = merged.stations[wId];
    if (!st || typeof st !== 'object' || !WORLDS[wId]) {
      delete merged.stations[wId];
      continue;
    }
    st.worldId = wId;
    st.name = st.name || `${WORLDS[wId].shortName} Station`;
    st.fuel = Number.isFinite(st.fuel) ? st.fuel : 0;
    st.assemblyUntil = Number.isFinite(st.assemblyUntil) ? st.assemblyUntil : 0;
    if (!st.inventory || typeof st.inventory !== 'object') st.inventory = {};
    st.modules = {
      cryo_tank: 1,
      docking_hub: 1,
      zero_g_lab: 0,
      hab_ring: 0,
      ppe_solar: 0,
      drydock: 0,
      ...(st.modules || {}),
    };
  }

  const seatedAlready = new Set();
  merged.rockets = merged.rockets
    .filter((r) => {
      if (!r || typeof r !== 'object') return false;
      const validStack = r.stack && typeof r.stack === 'object' && VAB_TOPS[r.stack.topId] && VAB_CORES[r.stack.coreId];
      return Boolean(ROCKETS[r.typeId] || validStack);
    })
    .map((r) => {
      const validStack = r.stack && typeof r.stack === 'object' && VAB_TOPS[r.stack.topId] && VAB_CORES[r.stack.coreId] ? r.stack : null;
      const typeId = ROCKETS[r.typeId] ? r.typeId : 'scout_1';
      const cleanCargo = {};
      if (r.cargo && typeof r.cargo === 'object' && r.status !== 'flying') {
        for (const [resId, qty] of Object.entries(r.cargo)) {
          if (!RESOURCES[resId]) continue;
          const n = Math.floor(Number(qty));
          if (Number.isFinite(n) && n > 0) cleanCargo[resId] = n;
        }
      }
      const maxCrew = validStack
        ? (VAB_TOPS[validStack.topId]?.crewCap || 0)
        : (ROCKETS[typeId]?.crewCap || 0);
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
        fuelLoaded: Number.isFinite(r.fuelLoaded) ? Math.max(0, r.fuelLoaded) : 0,
        cargo: cleanCargo,
        crewIds: cleanCrew,
      };
    });

  merged.activeContracts = merged.activeContracts
    .filter((c) => c && typeof c === 'object')
    .map((c) => ({
      ...c,
      id: String(c.id || nextId(merged, 'c')).replace(/[^a-zA-Z0-9_\-:]/g, ''),
      snapshot: (c.snapshot && typeof c.snapshot === 'object') ? c.snapshot : {},
    }));

  seedInitialContracts(merged);
  return merged;
}

export function getRocketCrewCap(rocket) {
  if (!rocket) return 0;
  if (rocket.stack && VAB_TOPS[rocket.stack.topId]) {
    return VAB_TOPS[rocket.stack.topId].crewCap || 0;
  }
  return (ROCKETS[rocket.typeId] && ROCKETS[rocket.typeId].crewCap) || 0;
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

export function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return { state: createInitialState(), isNew: true };
    const parsed = JSON.parse(raw);
    return { state: migrateState(parsed), isNew: false };
  } catch {
    return { state: createInitialState(), isNew: true };
  }
}

export function exportSaveJson(state) {
  const copy = { ...state, pendingEvents: [] };
  return JSON.stringify(copy, null, 2);
}

export function importSaveJson(jsonStr) {
  const parsed = JSON.parse(jsonStr);
  if (!parsed || typeof parsed !== 'object' || typeof parsed.credits !== 'number') {
    throw new Error('Invalid save file format.');
  }
  const migrated = migrateState(parsed);
  saveGame(migrated);
  return migrated;
}

export function resetGame() {
  const fresh = createInitialState();
  saveGame(fresh);
  return fresh;
}
