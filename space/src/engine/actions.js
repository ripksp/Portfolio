// Validated player actions returning { ok, message }
import {
  ASTRONAUT_JOBS,
  ASTRONAUT_NAMES,
  ASTRONAUT_ROLES,
  HQ_FACILITIES,
  OUTPOST_MODULES,
  RECIPES,
  RESOURCES,
  ROCKETS,
  ROVER_TIERS,
  SATELLITES,
  STATION_CORE_COST,
  STATION_REFITS,
  STAFF_LEVEL_XP,
  STAFF_TRAIN_COST,
  CREW_TRAITS,
  getStaffLevel,
  isGroundRole,
} from '../data/catalog.js';
import {
  STATION_PAYLOAD_MODULES,
  VAB_CORES,
  VAB_SIDES,
  VAB_TOPS,
  VAB_UPPERS,
} from '../data/parts.js';
import { TECHS } from '../data/tech.js';
import { getMissionTitle, getMissionUnlockLabels, isPresetMissionUnlocked } from '../data/tutorial.js';
import { WORLDS, WORLD_ORDER, isAirlessLowGWorld, isStationLoc, isWorldUnlocked, locLabel, worldIdFromLoc } from '../data/worlds.js';
import { calcLaunchReliability, calcPayloadMass, evaluateFlightPlan, evaluateModularStack } from './physics.js';
import {
  getAgencyStaffPerks,
  getHqCapacity,
  getOutpostBeds,
  getOutpostStorageCap,
  getOutpostStorageUsed,
  getParkedRocketForAstronaut,
  getStationBerths,
  getStationFuelCap,
  getTechSet,
  nextId,
  normalizeBuildingId,
  pushEvent,
  refreshRecruitPool,
  removeAstronautFromParkedRockets,
  saveGame,
  seedInitialContracts,
  syncOutpostModules,
} from './state.js';
import {
  addScience,
  awardCrewXp,
  evaluateContracts,
  getEffectiveSellPrice,
  getOutpostSynergies,
  getWorldCrew,
  getWorldScienceMult,
  hasActiveFlagship,
} from './simulation.js';
import { evaluateTrophies } from './trophies.js';

export { getOutpostSynergies, hasActiveFlagship };

const hasOwn = (obj, key) => typeof key === 'string' && obj != null && Object.prototype.hasOwnProperty.call(obj, key);
const own = (obj, key) => (hasOwn(obj, key) ? obj[key] : undefined);

function ok(state, message, sfx = 'click') {
  state.uiDirty = true;
  if (sfx) pushEvent(state, { type: 'sfx', sfx });
  if (message) pushEvent(state, { type: 'toast', level: 'good', message });
  saveGame(state);
  return { ok: true, message };
}

function fail(state, message) {
  pushEvent(state, { type: 'sfx', sfx: 'error' });
  pushEvent(state, { type: 'toast', level: 'warn', message });
  return { ok: false, message };
}

export function buyRocket(state, typeId) {
  const def = own(ROCKETS, typeId);
  if (!def) return fail(state, 'Unknown rocket type.');
  if (def.buyableOnEarth === false || def.shipyardBuild) {
    return fail(state, `${def.name} cannot be purchased directly on Earth.`);
  }
  const techSet = getTechSet(state);
  if (def.unlockMission && !isPresetMissionUnlocked(state, def.unlockMission)) {
    return fail(state, `Complete mission "${getMissionTitle(def.unlockMission)}" to unlock ${def.name}.`);
  }
  if (def.reqTech && !techSet.has(def.reqTech)) return fail(state, `Requires tech: ${own(TECHS, def.reqTech)?.name || def.reqTech}`);
  if ((state.hq.launch_pad || 1) < def.reqPadLevel) return fail(state, `Requires Launch Complex Lv.${def.reqPadLevel}.`);
  const cap = getHqCapacity(state, 'hangar');
  const earthFleet = state.rockets.filter((r) => r.location === 'earth').length;
  if (earthFleet >= cap) return fail(state, `Earth Hangar full (${cap}). Upgrade Hangar or launch/retire a ship.`);
  if (state.credits < def.cost) return fail(state, `Need $${def.cost.toLocaleString()} Credits.`);

  state.credits -= def.cost;
  const count = state.rockets.filter((r) => r.typeId === typeId).length + 1;
  const suffix = String.fromCharCode(64 + ((count - 1) % 26) + 1);
  const newRocket = {
    id: nextId(state, 'r'),
    name: `${def.name}-${suffix}`,
    typeId,
    location: 'earth',
    status: 'ready',
    fuelLoaded: 0,
    refurbProgress: 0,
    autoRoute: null,
    cargo: {},
    crewIds: [],
  };
  state.rockets.push(newRocket);
  return ok(state, `Assembled ${newRocket.name}!`, 'build');
}

export function assembleModularRocket(state, { name, topId, upperId, coreId, sideId, unlockMission } = {}) {
  if (unlockMission && !isPresetMissionUnlocked(state, unlockMission)) {
    return fail(state, `Complete mission "${getMissionTitle(unlockMission)}" to unlock this preset.`);
  }
  const stack = { topId, upperId: upperId || 'upper_none', coreId, sideId: sideId || 'side_none' };
  const top = own(VAB_TOPS, stack.topId);
  const upper = own(VAB_UPPERS, stack.upperId);
  const core = own(VAB_CORES, stack.coreId);
  const side = own(VAB_SIDES, stack.sideId);
  if (!top || !upper || !core || !side) return fail(state, 'Invalid modular stack parts.');

  const techSet = getTechSet(state);
  for (const part of [top, upper, core, side]) {
    if (part.reqTech && !techSet.has(part.reqTech)) {
      return fail(state, `Part ${part.name} requires ${own(TECHS, part.reqTech)?.name || part.reqTech}.`);
    }
    if (part.reqPadLevel && (state.hq.launch_pad || 1) < part.reqPadLevel) {
      return fail(state, `${part.name} requires Launch Complex Lv.${part.reqPadLevel}.`);
    }
  }

  const evalStack = evaluateModularStack(stack, 0, null, techSet, 1.0);
  if (!evalStack || !Number.isFinite(evalStack.totalCost)) return fail(state, 'Invalid modular stack.');
  const cap = getHqCapacity(state, 'hangar');
  const earthFleet = state.rockets.filter((r) => r.location === 'earth').length;
  if (earthFleet >= cap) return fail(state, `Earth Hangar full (${cap}). Upgrade Hangar or launch/retire a ship.`);
  if (state.credits < evalStack.totalCost) return fail(state, `Need $${evalStack.totalCost.toLocaleString()} to assemble stack.`);

  state.credits -= evalStack.totalCost;
  const label = (typeof name === 'string' && name.trim()) || (top.kind === 'craft' ? `${top.name.split(' ')[0]} Stack` : `${core.name.split(' ')[0]} Lifter`);
  const rocket = {
    id: nextId(state, 'r'),
    name: `${label}-${state.nextUid % 99}`,
    typeId: top.craftTypeId || 'scout_1',
    stack,
    location: 'earth',
    status: 'ready',
    fuelLoaded: 0,
    refurbProgress: 0,
    autoRoute: null,
    cargo: {},
    crewIds: [],
  };
  state.rockets.push(rocket);
  return ok(state, `Rolled out ${rocket.name} ($${evalStack.totalCost.toLocaleString()})!`, 'build');
}

export function saveCustomBlueprint(state, { name, topId, upperId, coreId, sideId } = {}) {
  if (!state.customBlueprints) state.customBlueprints = [];
  if (state.customBlueprints.length >= 6) return fail(state, 'Blueprint bay full (6 max). Delete one first.');
  if (
    !hasOwn(VAB_TOPS, topId) ||
    !hasOwn(VAB_CORES, coreId) ||
    !hasOwn(VAB_UPPERS, upperId || 'upper_none') ||
    !hasOwn(VAB_SIDES, sideId || 'side_none')
  ) {
    return fail(state, 'Pick valid parts first.');
  }
  const bp = {
    id: nextId(state, 'bp'),
    name: (typeof name === 'string' && name.trim().slice(0, 32)) || `Custom Stack ${state.customBlueprints.length + 1}`,
    topId,
    upperId: upperId || 'upper_none',
    coreId,
    sideId: sideId || 'side_none',
  };
  state.customBlueprints.push(bp);
  return ok(state, `Saved blueprint: ${bp.name}!`);
}

export function deleteCustomBlueprint(state, bpId) {
  state.customBlueprints = (state.customBlueprints || []).filter((b) => b.id !== bpId);
  return ok(state, 'Removed blueprint.');
}

// Audit #7: Shared shipyard cost helper ensuring UI display & build deduction match 100%
export function getShipyardVesselCost(vesselDef, perks = null, drydockRefitLevel = 0) {
  const out = {};
  if (!vesselDef || !vesselDef.shipyardBuild) return out;
  let mult = (perks && typeof perks.shipyardCostMult === 'number' && perks.shipyardCostMult > 0)
    ? perks.shipyardCostMult
    : 1.0;
  const refitLvl = Math.max(0, Math.min(2, Math.floor(Number(drydockRefitLevel) || 0)));
  if (refitLvl > 0) {
    mult *= Math.max(0.5, 1 - refitLvl * 0.08);
  }
  for (const [resId, rawNeed] of Object.entries(vesselDef.shipyardBuild)) {
    out[resId] = mult < 1 ? Math.max(1, Math.round(rawNeed * mult)) : rawNeed;
  }
  return out;
}

export function buildShipyardVessel(state, worldId, vesselTypeId) {
  const st = own(state.stations, worldId);
  if (!st || !(own(st.modules, 'drydock') >= 1)) {
    return fail(state, 'Berth an Orbital Spacedock Truss (Fairing L) at this station first.');
  }
  const def = own(ROCKETS, vesselTypeId);
  if (!def || !def.shipyardBuild) return fail(state, 'Unknown shipyard vessel.');
  const dockedHere = state.rockets.filter((r) => r.location === `station:${worldId}`).length;
  const berths = getStationBerths(st);
  if (dockedHere >= berths) {
    return fail(state, `${st.name} berths full (${dockedHere}/${berths}). Add a HALO Hab & Docking Hub.`);
  }
  const orbitalCap = getHqCapacity(state, 'hangar') + 6;
  if (state.rockets.length >= orbitalCap) {
    return fail(state, `Agency fleet limit reached (${orbitalCap}). Upgrade Earth Hangar.`);
  }
  const perks = getAgencyStaffPerks(state);
  const costMap = getShipyardVesselCost(def, perks, own(st.refits, 'drydock') || 0);
  for (const [resId, need] of Object.entries(costMap)) {
    if ((own(st.inventory, resId) || 0) < need) {
      return fail(state, `Need ${need} ${own(RESOURCES, resId)?.name || resId} at ${st.name}.`);
    }
  }
  for (const [resId, need] of Object.entries(costMap)) {
    st.inventory[resId] -= need;
  }
  const count = state.rockets.filter((r) => r.typeId === vesselTypeId).length + 1;
  const vessel = {
    id: nextId(state, 'r'),
    name: `${def.name.split(' ')[0]}-${count}`,
    typeId: vesselTypeId,
    stack: null,
    location: `station:${worldId}`,
    status: 'ready',
    fuelLoaded: 0,
    refurbProgress: 0,
    autoRoute: null,
    cargo: {},
    crewIds: [],
  };
  state.rockets.push(vessel);
  st.assemblyUntil = Date.now() + 10000;
  state.stats.orbitalShipsBuilt = (state.stats.orbitalShipsBuilt || 0) + 1;
  pushEvent(state, { type: 'stationAssemble', worldId, moduleId: vesselTypeId });
  evaluateContracts(state);
  evaluateTrophies(state);
  return ok(state, `Orbital Shipyard completed ${vessel.name} at ${st.name}!`, 'fanfare');
}

function getLocalInventoryForLoc(state, loc) {
  if (loc === 'earth') return state.earthInventory;
  if (isStationLoc(loc)) {
    const wId = worldIdFromLoc(loc);
    const st = own(state.stations, wId);
    return st ? st.inventory : null;
  }
  const op = own(state.outposts, loc);
  return op ? op.inventory : null;
}

function getRocketSpecs(state, r) {
  const def = own(ROCKETS, r.typeId) || ROCKETS.scout_1;
  const techSet = getTechSet(state);
  const stackEval = r.stack ? evaluateModularStack(r.stack, 0, null, techSet, 1.0) : null;
  return {
    def,
    techSet,
    stackEval,
    maxPayload: stackEval ? stackEval.maxPayload : def.maxPayload,
    maxFuelUnits: stackEval ? stackEval.maxFuelUnits : def.maxFuelUnits,
    maxCrew: stackEval ? stackEval.crewCap : def.crewCap,
  };
}

export function getDefaultShipDestination(state, r) {
  if (!r) return { missionType: 'orbit', targetWorldId: 'earth' };
  const def = own(ROCKETS, r.typeId) || ROCKETS.scout_1;
  const originLoc = r.location || 'earth';
  const originW = worldIdFromLoc(originLoc);
  const stWorlds = WORLD_ORDER.filter((w) => hasOwn(state.stations, w));

  if (originLoc === 'earth') {
    if (r.stack) {
      const top = own(VAB_TOPS, r.stack.topId);
      if (top && top.kind === 'craft') {
        if ((top.craftTypeId === 'orion_pod' || top.craftTypeId === 'gemini_pod' || top.craftTypeId === 'hls_lander') && stWorlds.length > 0) {
          return { missionType: 'dock', targetWorldId: stWorlds.includes('moon') ? 'moon' : stWorlds[0] };
        }
        return { missionType: 'land', targetWorldId: 'moon' };
      }
      return { missionType: 'orbit', targetWorldId: 'earth' };
    }
    if (def.crewCap > 0) return { missionType: 'land', targetWorldId: 'moon' };
    return { missionType: 'orbit', targetWorldId: 'earth' };
  }

  if (isStationLoc(originLoc)) {
    if (def.isVacuumOnly) {
      const other = stWorlds.find((w) => w !== originW) || originW;
      return { missionType: 'dock', targetWorldId: other };
    }
    if (def.isCapsule) {
      return { missionType: 'return', targetWorldId: 'earth' };
    }
    if (originW !== 'earth' && !(def.isVacuumLander && Boolean(own(WORLDS, originW)?.cloudStationOnly))) {
      return { missionType: 'land', targetWorldId: originW };
    }
    const other = stWorlds.find((w) => w !== originW);
    if (other) return { missionType: 'dock', targetWorldId: other };
    if (!def.isVacuumLander) return { missionType: 'return', targetWorldId: 'earth' };
    return { missionType: 'land', targetWorldId: 'moon' };
  }

  // Off-world surface
  if (def.isVacuumLander) {
    const targetW = hasOwn(state.stations, originW) ? originW : (stWorlds[0] || originW);
    return { missionType: 'dock', targetWorldId: targetW };
  }
  return { missionType: 'return', targetWorldId: 'earth' };
}

function returnRocketBayContents(state, r) {
  if (!r) return;
  const loc = r.location || 'earth';
  const wId = worldIdFromLoc(loc);
  const inv = getLocalInventoryForLoc(state, loc);
  if (r.cargo && typeof r.cargo === 'object') {
    for (const [resId, qty] of Object.entries(r.cargo)) {
      if (!hasOwn(RESOURCES, resId)) continue;
      const n = Math.floor(qty || 0);
      if (!(n > 0)) continue;
      const st = isStationLoc(loc) ? own(state.stations, wId) : null;
      if (st && resId === 'fuel') {
        const room = Math.max(0, Math.floor(getStationFuelCap(st) - (st.fuel || 0)));
        const toTank = Math.min(n, room);
        st.fuel = (st.fuel || 0) + toTank;
        if (n > toTank && inv) inv.fuel = (own(inv, 'fuel') || 0) + (n - toTank);
      } else if (inv) {
        inv[resId] = (own(inv, resId) || 0) + n;
      }
    }
    r.cargo = {};
  }
  if (Array.isArray(r.crewIds)) {
    r.crewIds = [];
  }
}

export function retireRocket(state, rocketId) {
  const idx = state.rockets.findIndex((x) => x.id === rocketId);
  if (idx === -1) return fail(state, 'Rocket not found.');
  const r = state.rockets[idx];
  if (r.status === 'flying') return fail(state, 'Cannot retire a rocket while in flight.');
  returnRocketBayContents(state, r);
  let refund = 0;
  if (r.location === 'earth') {
    if (r.stack) {
      const ev = evaluateModularStack(r.stack, 0, null, getTechSet(state), 1.0);
      refund = Math.round((ev ? ev.totalCost : 15000) * 0.35);
    } else if (r.typeId === 'orion_pod') {
      refund = 15000;
    } else if (r.typeId === 'gemini_pod') {
      refund = 8000;
    } else {
      const def = own(ROCKETS, r.typeId);
      const baseCost = (def && typeof def.cost === 'number' && Number.isFinite(def.cost)) ? Math.max(0, def.cost) : 15000;
      refund = Math.round(baseCost * 0.35);
    }
    if (r.fuelLoaded > 0) {
      state.earthInventory.fuel = (state.earthInventory.fuel || 0) + Math.floor(r.fuelLoaded);
    }
    state.credits += refund;
  } else if (isStationLoc(r.location) && r.fuelLoaded > 0) {
    const wId = worldIdFromLoc(r.location);
    const st = own(state.stations, wId);
    if (st) st.fuel = Math.min(getStationFuelCap(st), (st.fuel || 0) + Math.floor(r.fuelLoaded));
  } else if (hasOwn(state.outposts, r.location) && r.fuelLoaded > 0) {
    state.outposts[r.location].inventory.fuel = (state.outposts[r.location].inventory.fuel || 0) + Math.floor(r.fuelLoaded);
  }
  state.rockets.splice(idx, 1);
  return ok(state, `Retired ${r.name}${refund > 0 ? ` (+$${refund.toLocaleString()} salvage)` : ''}.`);
}

export function refurbishRocket(state, rocketId) {
  const r = state.rockets.find((x) => x.id === rocketId);
  if (!r) return fail(state, 'Rocket not found.');
  const def = own(ROCKETS, r.typeId);
  if (r.status !== 'refurb') return fail(state, 'Rocket does not need refurbishment.');
  const perks = getAgencyStaffPerks(state);
  const baseCost = (def && def.refurbCost) || 5000;
  const refurbCost = Math.round(baseCost * perks.refurbCostMult);
  if (state.credits < refurbCost) return fail(state, `Need $${refurbCost.toLocaleString()} for quick refurb.`);
  state.credits -= refurbCost;
  r.status = 'ready';
  r.refurbProgress = 0;
  return ok(state, `${r.name} rush-refurbished and ready!`, 'build');
}

export function refuelRocketAtPad(state, rocketId, targetFuelUnits) {
  const r = state.rockets.find((x) => x.id === rocketId);
  if (!r || r.status !== 'ready') return fail(state, 'Rocket is not ready on a pad or station.');
  const def = own(ROCKETS, r.typeId);
  if (!def) return fail(state, 'Unknown rocket type.');
  const target = Number(targetFuelUnits);
  if (!Number.isFinite(target)) return fail(state, 'Invalid fuel amount.');
  const stackEval = r.stack ? evaluateModularStack(r.stack, 0, null, getTechSet(state), 1.0) : null;
  const maxFuel = stackEval ? stackEval.maxFuelUnits : def.maxFuelUnits;
  const clamped = Math.min(maxFuel, Math.max(0, Math.floor(target)));
  const needed = clamped - Math.floor(r.fuelLoaded || 0);
  if (needed <= 0) return fail(state, 'Tank already holds that much fuel.');

  if (r.location === 'earth') {
    const avail = Math.floor(state.earthInventory.fuel || 0);
    const take = Math.min(needed, avail);
    if (take <= 0) return fail(state, 'No propellant in Earth depot. Buy fuel in Market.');
    state.earthInventory.fuel -= take;
    r.fuelLoaded = (r.fuelLoaded || 0) + take;
    return ok(state, `Loaded +${take} fuel onto ${r.name}.`);
  }

  if (isStationLoc(r.location)) {
    const wId = worldIdFromLoc(r.location);
    const st = own(state.stations, wId);
    if (!st) return fail(state, 'Station not found.');
    const avail = Math.floor(st.fuel || 0);
    const take = Math.min(needed, avail);
    if (take <= 0) return fail(state, 'No propellant in station cryo tank.');
    st.fuel -= take;
    r.fuelLoaded = (r.fuelLoaded || 0) + take;
    return ok(state, `Refueled +${take} fuel from ${st.name}.`);
  }

  const outpost = own(state.outposts, r.location);
  if (!outpost) return fail(state, 'No outpost at rocket location.');
  if (!(outpost.modules.landing_pad >= 1)) {
    return fail(state, 'Build a Landing Pad for hose refueling — or use Field Refuel with fuel barrels & an astronaut.');
  }
  const avail = Math.floor(outpost.inventory.fuel || 0);
  const take = Math.min(needed, avail);
  if (take <= 0) return fail(state, 'No local ISRU fuel available.');
  outpost.inventory.fuel -= take;
  r.fuelLoaded = (r.fuelLoaded || 0) + take;
  return ok(state, `Refueled +${take} ISRU fuel onto ${r.name}.`);
}

export function refuelRocketForTrip(state, rocketId, neededFuelUnits) {
  const r = state.rockets.find((x) => x.id === rocketId);
  if (!r || r.status !== 'ready') return fail(state, 'Rocket is not ready.');
  const { maxFuelUnits } = getRocketSpecs(state, r);
  const target = Math.min(maxFuelUnits, Math.max(0, Math.ceil(Number(neededFuelUnits) || 0)));
  if (target <= 0) return fail(state, 'Select a valid destination first.');
  const cur = Math.floor(r.fuelLoaded || 0);
  if (cur >= target) {
    return ok(state, `${r.name} already has ${cur} fuel (trip needs ${target}).`);
  }
  if (r.location !== 'earth' && !isStationLoc(r.location)) {
    const op = own(state.outposts, r.location);
    if (!op || !((op.modules && op.modules.landing_pad) >= 1)) {
      return fieldRefuelRocket(state, rocketId, target);
    }
  }
  return refuelRocketAtPad(state, rocketId, target);
}

export function unloadRocketFuel(state, rocketId) {
  const r = state.rockets.find((x) => x.id === rocketId);
  if (!r || r.status === 'flying') return fail(state, 'Rocket is not parked.');
  const have = Math.floor(r.fuelLoaded || 0);
  if (have <= 0) return fail(state, `${r.name}'s fuel tank is empty.`);

  if (r.location === 'earth') {
    const fuelLvl = (state.hq && state.hq.fuel_depot) || 1;
    const fuelCap = HQ_FACILITIES.fuel_depot.fuelCap[fuelLvl - 1] || 90;
    const room = Math.max(0, Math.floor(fuelCap - (state.earthInventory.fuel || 0)));
    const move = Math.min(have, room);
    if (move <= 0) return fail(state, 'Earth Propellant Plant is full.');
    r.fuelLoaded = Math.max(0, r.fuelLoaded - move);
    state.earthInventory.fuel = (state.earthInventory.fuel || 0) + move;
    return ok(state, `Offloaded +${move} fuel to Earth Propellant Plant.`);
  }

  if (isStationLoc(r.location)) {
    const wId = worldIdFromLoc(r.location);
    const st = own(state.stations, wId);
    if (!st) return fail(state, 'Station not found.');
    const room = Math.max(0, Math.floor(getStationFuelCap(st) - (st.fuel || 0)));
    const move = Math.min(have, room);
    if (move <= 0) return fail(state, `${st.name} cryo tank is full.`);
    r.fuelLoaded = Math.max(0, r.fuelLoaded - move);
    st.fuel = (st.fuel || 0) + move;
    return ok(state, `Offloaded +${move} fuel into ${st.name}.`);
  }

  const outpost = own(state.outposts, r.location);
  if (!outpost) return fail(state, 'No outpost at rocket location.');
  const used = getOutpostStorageUsed(outpost);
  const cap = getOutpostStorageCap(outpost);
  const roomUnits = Math.max(0, Math.floor((cap - used + 0.001) / RESOURCES.fuel.mass));
  const move = Math.min(have, roomUnits);
  if (move <= 0) return fail(state, `${outpost.name} storage is full (${used}/${cap}t).`);
  r.fuelLoaded = Math.max(0, r.fuelLoaded - move);
  outpost.inventory.fuel = (outpost.inventory.fuel || 0) + move;
  return ok(state, `Offloaded +${move} fuel into ${outpost.name} stockpile.`);
}

// Emergency off-world refueling from cargo fuel barrels or delivered fuel stockpile (even without a Landing Pad!)
export function fieldRefuelRocket(state, rocketId, targetFuelUnits = null) {
  const r = state.rockets.find((x) => x.id === rocketId);
  if (!r || r.status !== 'ready') return fail(state, 'Rocket is not ready.');
  const { maxFuelUnits } = getRocketSpecs(state, r);
  const goal = (targetFuelUnits !== null && Number.isFinite(Number(targetFuelUnits)))
    ? Math.min(maxFuelUnits, Math.max(0, Math.ceil(Number(targetFuelUnits))))
    : maxFuelUnits;
  if (r.location === 'earth' || isStationLoc(r.location)) {
    return refuelRocketAtPad(state, rocketId, goal);
  }
  let needed = goal - Math.floor(r.fuelLoaded || 0);
  if (needed <= 0) return fail(state, `${r.name} tank already holds ${Math.floor(r.fuelLoaded || 0)} fuel.`);

  let moved = 0;
  // 1. Own cargo bay fuel barrels
  const ownCargoFuel = Math.floor((r.cargo && r.cargo.fuel) || 0);
  if (ownCargoFuel > 0 && needed > 0) {
    const take = Math.min(needed, ownCargoFuel);
    r.cargo.fuel -= take;
    if (r.cargo.fuel <= 0) delete r.cargo.fuel;
    r.fuelLoaded = (r.fuelLoaded || 0) + take;
    needed -= take;
    moved += take;
  }

  // 2. Sibling parked ship cargo bay fuel barrels at same surface site
  if (needed > 0) {
    for (const sib of state.rockets) {
      if (sib.id === r.id || sib.status === 'flying' || sib.location !== r.location) continue;
      const sibFuel = Math.floor((sib.cargo && sib.cargo.fuel) || 0);
      if (sibFuel <= 0) continue;
      const take = Math.min(needed, sibFuel);
      sib.cargo.fuel -= take;
      if (sib.cargo.fuel <= 0) delete sib.cargo.fuel;
      r.fuelLoaded = (r.fuelLoaded || 0) + take;
      needed -= take;
      moved += take;
      if (needed <= 0) break;
    }
  }

  // 3. Outpost inventory fuel barrels (works with Landing Pad OR an idle astronaut on site!)
  const outpost = own(state.outposts, r.location);
  const hasPad = Boolean(outpost && (outpost.modules && outpost.modules.landing_pad) >= 1);
  const hasIdleCrew = state.astronauts.some((a) => a.location === r.location && a.status === 'idle');
  if (needed > 0 && outpost) {
    const stockFuel = Math.floor(outpost.inventory.fuel || 0);
    if (stockFuel > 0) {
      if (hasPad || hasIdleCrew) {
        const take = Math.min(needed, stockFuel);
        outpost.inventory.fuel -= take;
        r.fuelLoaded = (r.fuelLoaded || 0) + take;
        needed -= take;
        moved += take;
      } else if (moved === 0) {
        return fail(state, 'Need an idle astronaut on site (or a Landing Pad) to pump stockpiled fuel barrels.');
      }
    }
  }

  if (moved <= 0) {
    return fail(state, 'No fuel barrels in ship cargo or local stockpile. Land fuel cargo here to field-refuel!');
  }
  return ok(state, `Field-refueled +${moved} fuel into ${r.name}!`, 'build');
}

export function transferStationFuel(state, worldId, rocketId, amount) {
  const st = own(state.stations, worldId);
  const r = state.rockets.find((x) => x.id === rocketId && x.location === `station:${worldId}` && x.status === 'ready');
  if (!st || !r) return fail(state, 'No ready rocket docked at this station.');
  const def = own(ROCKETS, r.typeId);
  if (!def) return fail(state, 'Unknown rocket type.');
  amount = Number(amount);
  if (!Number.isFinite(amount) || amount === 0) return fail(state, 'Invalid fuel amount.');
  if (amount > 0) {
    return refuelRocketAtPad(state, rocketId, Math.min(def.maxFuelUnits, (r.fuelLoaded || 0) + amount));
  }
  const unload = Math.min(Math.floor(r.fuelLoaded || 0), Math.abs(Math.floor(amount)));
  const cap = getStationFuelCap(st);
  const room = Math.max(0, Math.floor(cap - (st.fuel || 0)));
  const move = Math.min(unload, room);
  if (move <= 0) return fail(state, 'Station cryo tank is full or rocket tank empty.');
  r.fuelLoaded -= move;
  st.fuel = (st.fuel || 0) + move;
  return ok(state, `Offloaded +${move} fuel into ${st.name}.`);
}

export function toggleRocketCrew(state, rocketId, astroId) {
  const r = state.rockets.find((x) => x.id === rocketId);
  if (!r || r.status !== 'ready') return fail(state, 'Spacecraft must be ready to board crew.');
  const a = state.astronauts.find((x) => x.id === astroId);
  if (!a || a.status !== 'idle' || a.location !== r.location) {
    return fail(state, `${a ? a.name : 'Crew member'} is not idle at ${locLabel(r.location)}.`);
  }
  if (isGroundRole(a.role)) return fail(state, `${a.name} is HQ ground staff.`);
  if (!Array.isArray(r.crewIds)) r.crewIds = [];

  const existingIdx = r.crewIds.indexOf(a.id);
  if (existingIdx >= 0) {
    r.crewIds.splice(existingIdx, 1);
    return ok(state, `${a.name} disembarked ${r.name}.`);
  }

  const { maxCrew } = getRocketSpecs(state, r);
  if (maxCrew <= 0) return fail(state, `${r.name} has no crew cabin.`);
  if (r.crewIds.length >= maxCrew) return fail(state, `${r.name} cabin full (${maxCrew}/${maxCrew}).`);

  const prevShip = getParkedRocketForAstronaut(state, a.id);
  removeAstronautFromParkedRockets(state, a.id);
  r.crewIds.push(a.id);
  return ok(
    state,
    prevShip && prevShip.id !== r.id
      ? `${a.name} transferred ${prevShip.name} → ${r.name}.`
      : `${a.name} boarded ${r.name}.`
  );
}

export function transferRocketCargo(state, rocketId, resourceId, delta) {
  const r = state.rockets.find((x) => x.id === rocketId);
  if (!r || r.status !== 'ready') return fail(state, 'Spacecraft must be ready to transfer cargo.');
  const res = own(RESOURCES, resourceId);
  if (!res) return fail(state, 'Unknown cargo item.');
  const d = Math.trunc(Number(delta));
  if (!Number.isFinite(d) || d === 0) return fail(state, 'Invalid cargo amount.');
  if (!r.cargo || typeof r.cargo !== 'object') r.cargo = {};

  const loc = r.location || 'earth';
  const wId = worldIdFromLoc(loc);
  const onSt = isStationLoc(loc);
  const st = onSt ? own(state.stations, wId) : null;
  const inv = getLocalInventoryForLoc(state, loc);
  if (!inv && !st) return fail(state, 'Local storage unavailable.');

  if (d > 0) {
    const avail = (onSt && resourceId === 'fuel')
      ? Math.floor((st && st.fuel) || 0)
      : Math.floor(own(inv, resourceId) || 0);
    if (!Number.isFinite(avail) || avail <= 0) return fail(state, `No ${res.name} in ${locLabel(loc)} storage.`);

    const { maxPayload } = getRocketSpecs(state, r);
    const curMass = calcPayloadMass(r.cargo, null, (r.crewIds || []).length);
    const remMass = Math.max(0, maxPayload - curMass);
    const maxByMass = Math.floor((remMass + 0.0001) / res.mass);
    if (maxByMass <= 0) {
      return fail(state, `${r.name} bay full (${curMass.toFixed(2)}/${maxPayload}t).`);
    }
    const take = Math.min(d, avail, maxByMass);
    if (!Number.isFinite(take) || take <= 0) return fail(state, `Cannot load ${res.name}.`);
    if (onSt && resourceId === 'fuel') {
      st.fuel = Math.max(0, (st.fuel || 0) - take);
    } else {
      inv[resourceId] = Math.max(0, (own(inv, resourceId) || 0) - take);
      if (loc === 'earth') clampExportBonusStock(state, resourceId);
    }
    r.cargo[resourceId] = (own(r.cargo, resourceId) || 0) + take;
    return ok(state, `Loaded +${take} ${res.name} onto ${r.name}.`);
  }

  // Unload from rocket cargo bay into local storage
  const cur = Math.floor(own(r.cargo, resourceId) || 0);
  if (!Number.isFinite(cur) || cur <= 0) return fail(state, `No ${res.name} aboard ${r.name}.`);
  let give = Math.min(cur, Math.abs(d));

  if (onSt && resourceId === 'fuel') {
    const room = Math.max(0, Math.floor(getStationFuelCap(st) - (st.fuel || 0)));
    if (room <= 0) return fail(state, `${st.name} cryo tank is full.`);
    give = Math.min(give, room);
    st.fuel = (st.fuel || 0) + give;
  } else if (loc === 'earth' && resourceId === 'fuel') {
    const fuelLvl = (state.hq && state.hq.fuel_depot) || 1;
    const fuelCap = HQ_FACILITIES.fuel_depot.fuelCap[fuelLvl - 1] || 90;
    const room = Math.max(0, Math.floor(fuelCap - (state.earthInventory.fuel || 0)));
    if (room <= 0) return fail(state, 'Earth Propellant Plant is full.');
    give = Math.min(give, room);
    state.earthInventory.fuel = (state.earthInventory.fuel || 0) + give;
  } else {
    inv[resourceId] = (own(inv, resourceId) || 0) + give;
  }

  r.cargo[resourceId] = cur - give;
  if (r.cargo[resourceId] <= 0) delete r.cargo[resourceId];
  return ok(state, `Unloaded ${give} ${res.name} from ${r.name}.`);
}

function calcMaxFlyablePayloadMass(state, r, opts = {}) {
  const { def, techSet, maxPayload, maxFuelUnits } = getRocketSpecs(state, r);
  const originLoc = r.location || 'earth';
  const defDest = getDefaultShipDestination(state, r);
  const missionType = opts.missionType || defDest.missionType;
  if (missionType === 'orbit' || missionType === 'station_core' || missionType === 'station_module') {
    return maxPayload;
  }
  const targetW = opts.targetWorldId || defDest.targetWorldId;
  const targetLoc = opts.targetLoc || (missionType === 'dock' ? `station:${targetW}` : missionType === 'return' ? 'earth' : targetW);
  const onSt = isStationLoc(originLoc);
  const originW = worldIdFromLoc(originLoc);
  const padDiscount = (!onSt && originLoc !== 'earth' && (own(state.outposts, originLoc)?.modules?.landing_pad || 0) >= 3) ? 0.85 : 1.0;
  const perks = getAgencyStaffPerks(state);
  const pilotLv = perks.maxPilot;
  const launchFuelMult = perks.launchFuelMult;
  const curMass = calcPayloadMass(r.cargo || {}, null, (r.crewIds || []).length);

  let checkFuel = maxFuelUnits;
  if (originLoc !== 'earth') {
    const localFuel = onSt
      ? Math.floor(own(state.stations, originW)?.fuel || 0)
      : Math.floor(own(state.outposts, originLoc)?.inventory?.fuel || 0);
    const totalAvail = Math.min(maxFuelUnits, Math.floor(r.fuelLoaded || 0) + localFuel);
    const probeAvail = evaluateFlightPlan({
      rocketDef: def,
      stack: r.stack || null,
      originLoc,
      targetLoc,
      missionType,
      payloadMass: curMass,
      fuelUnits: totalAvail,
      techSet,
      padDiscount,
      gameDay: state.gameDay,
      pilotLv,
      launchFuelMult,
    });
    if (probeAvail.valid) {
      checkFuel = totalAvail;
    }
  }

  const probeBase = evaluateFlightPlan({
    rocketDef: def,
    stack: r.stack || null,
    originLoc,
    targetLoc,
    missionType,
    payloadMass: curMass,
    fuelUnits: checkFuel,
    techSet,
    padDiscount,
    gameDay: state.gameDay,
    pilotLv,
    launchFuelMult,
  });
  if (!probeBase.valid) return maxPayload;

  let lo = curMass;
  let hi = maxPayload;
  for (let i = 0; i < 14; i++) {
    const mid = (lo + hi) / 2;
    const ev = evaluateFlightPlan({
      rocketDef: def,
      stack: r.stack || null,
      originLoc,
      targetLoc,
      missionType,
      payloadMass: mid,
      fuelUnits: checkFuel,
      techSet,
      padDiscount,
      gameDay: state.gameDay,
      pilotLv,
      launchFuelMult,
    });
    if (ev.valid) lo = mid;
    else hi = mid;
  }
  return Math.max(curMass, Math.floor(lo * 100) / 100);
}

export function batchRocketCargo(state, rocketId, mode, opts = {}) {
  const r = state.rockets.find((x) => x.id === rocketId);
  if (!r || r.status !== 'ready') return fail(state, 'Spacecraft must be ready.');
  if (!r.cargo || typeof r.cargo !== 'object') r.cargo = {};
  const loc = r.location || 'earth';
  const wId = worldIdFromLoc(loc);
  const onSt = isStationLoc(loc);
  const inv = getLocalInventoryForLoc(state, loc);

  if (mode === 'disembark_all') {
    const count = Array.isArray(r.crewIds) ? r.crewIds.length : 0;
    if (count === 0) return fail(state, `No crew seated aboard ${r.name}.`);
    r.crewIds = [];
    return ok(state, `All crew disembarked from ${r.name}.`);
  }

  const unloadAllInternal = () => {
    let moved = 0;
    for (const [resId, qty] of Object.entries({ ...r.cargo })) {
      if (!hasOwn(RESOURCES, resId)) continue;
      const n = Math.floor(qty || 0);
      if (!Number.isFinite(n) || n <= 0) continue;
      if (onSt && resId === 'fuel') {
        const st = own(state.stations, wId);
        if (!st) continue;
        const room = Math.max(0, Math.floor(getStationFuelCap(st) - (st.fuel || 0)));
        const give = Math.min(n, room);
        st.fuel = (st.fuel || 0) + give;
        r.cargo.fuel -= give;
        if (r.cargo.fuel <= 0) delete r.cargo.fuel;
        moved += give;
      } else if (loc === 'earth' && resId === 'fuel') {
        const fuelLvl = (state.hq && state.hq.fuel_depot) || 1;
        const fuelCap = HQ_FACILITIES.fuel_depot.fuelCap[fuelLvl - 1] || 90;
        const room = Math.max(0, Math.floor(fuelCap - (state.earthInventory.fuel || 0)));
        const give = Math.min(n, room);
        state.earthInventory.fuel = (state.earthInventory.fuel || 0) + give;
        r.cargo.fuel -= give;
        if (r.cargo.fuel <= 0) delete r.cargo.fuel;
        moved += give;
      } else if (inv) {
        inv[resId] = (own(inv, resId) || 0) + n;
        delete r.cargo[resId];
        moved += n;
      }
    }
    return moved;
  };

  if (mode === 'unload_all') {
    const moved = unloadAllInternal();
    if (moved <= 0) return fail(state, `${r.name}'s cargo bay is already empty.`);
    return ok(state, `Unloaded ${moved} item(s) from ${r.name} to ${locLabel(loc)}.`);
  }

  if (mode === 'starter') {
    if (!inv) return fail(state, 'Local storage unavailable.');
    unloadAllInternal();
    const maxFlyMass = calcMaxFlyablePayloadMass(state, r, opts);
    const planItems = [
      ['module_kit', 3],
      ['life_support', 6],
      ['steel', 2],
    ];
    let loaded = 0;
    for (const [resId, want] of planItems) {
      const res = RESOURCES[resId];
      const avail = Math.floor(inv[resId] || 0);
      if (avail <= 0) continue;
      const curMass = calcPayloadMass(r.cargo, null, (r.crewIds || []).length);
      const fit = Math.floor((Math.max(0, maxFlyMass - curMass) + 0.0001) / res.mass);
      const take = Math.min(want, avail, fit);
      if (take > 0) {
        inv[resId] -= take;
        r.cargo[resId] = (r.cargo[resId] || 0) + take;
        loaded += take;
      }
    }
    if (loaded <= 0) return fail(state, 'No Outpost Starter supplies available (or ship bay full).');
    return ok(state, `Loaded Outpost Starter pack onto ${r.name}!`);
  }

  if (mode === 'item_max' && !(opts && hasOwn(RESOURCES, opts.resourceId))) {
    return fail(state, 'Unknown cargo item.');
  }
  const maxFlyMass = calcMaxFlyablePayloadMass(state, r, opts);
  const loadList = mode === 'samples'
    ? [['science_sample', Infinity]]
    : mode === 'item_max'
      ? [[opts.resourceId, Infinity]]
      : [
          ['science_sample', Infinity],
          ['helium3', Infinity],
          ['gold_ore', Infinity],
          ['rare_earths', Infinity],
          ['electronics', Infinity],
          ['titanium', Infinity],
          ['steel', Infinity],
          ['titanium_ore', Infinity],
          ['iron_ore', Infinity],
          ['water_ice', Infinity],
        ];

  let totalLoaded = 0;
  for (const [resId, capQty] of loadList) {
    const res = own(RESOURCES, resId);
    if (!res) continue;
    let avail = (onSt && resId === 'fuel')
      ? Math.floor(own(state.stations, wId)?.fuel || 0)
      : Math.floor(own(inv, resId) || 0);
    // When max-filling fuel barrels as cargo off-world, keep engine trip fuel in the local tank!
    if (resId === 'fuel' && loc !== 'earth') {
      const { def, techSet, maxFuelUnits } = getRocketSpecs(state, r);
      const defDest = getDefaultShipDestination(state, r);
      const mType = opts.missionType || defDest.missionType;
      const tW = opts.targetWorldId || defDest.targetWorldId;
      const tLoc = opts.targetLoc || (mType === 'dock' ? `station:${tW}` : mType === 'return' ? 'earth' : tW);
      const batchPerks = getAgencyStaffPerks(state);
      const batchPadDiscount = (!onSt && (own(state.outposts, loc)?.modules?.landing_pad || 0) >= 3) ? 0.85 : 1.0;
      const probe = evaluateFlightPlan({
        rocketDef: def,
        stack: r.stack || null,
        originLoc: loc,
        targetLoc: tLoc,
        missionType: mType,
        payloadMass: calcPayloadMass(r.cargo, null, (r.crewIds || []).length),
        fuelUnits: maxFuelUnits,
        techSet,
        padDiscount: batchPadDiscount,
        gameDay: state.gameDay,
        pilotLv: batchPerks.maxPilot,
        launchFuelMult: batchPerks.launchFuelMult,
      });
      if (probe.valid) {
        const engineReserve = Math.max(0, (probe.minFuelNeeded + 2) - Math.floor(r.fuelLoaded || 0));
        if (avail > engineReserve) avail -= engineReserve;
      }
    }
    if (avail <= 0) continue;

    // For fuel cargo off-world, each barrel loaded also reduces remaining propellant if fuel wasn't already in tank
    const curMass = calcPayloadMass(r.cargo, null, (r.crewIds || []).length);
    const fit = Math.floor((Math.max(0, maxFlyMass - curMass) + 0.0001) / res.mass);
    const take = Math.min(capQty, avail, fit);
    if (take > 0) {
      if (onSt && resId === 'fuel') state.stations[wId].fuel -= take;
      else {
        inv[resId] -= take;
        if (loc === 'earth') clampExportBonusStock(state, resId);
      }
      r.cargo[resId] = (own(r.cargo, resId) || 0) + take;
      totalLoaded += take;
    }
  }

  if (totalLoaded <= 0) {
    const label = mode === 'samples' ? 'Science Samples' : mode === 'item_max' ? (own(RESOURCES, opts.resourceId)?.name || 'items') : 'exportable cargo';
    return fail(state, `No ${label} available (or ${r.name} is at max Δv/payload capacity).`);
  }
  return ok(state, `Loaded +${totalLoaded} cargo unit(s) onto ${r.name}!`);
}

export function launchRocket(state, {
  rocketId,
  missionType,
  targetWorldId,
  satelliteId = null,
  stationModuleId = null,
  cargo = {},
  crewIds = [],
  fuelUnits = 0,
  leoPitstop = false,
  staticFire = false,
}) {
  const r = state.rockets.find((x) => x.id === rocketId);
  if (!r) return fail(state, 'Select a rocket first.');
  if (r.status !== 'ready') return fail(state, `${r.name} is currently ${r.status}.`);
  const def = own(ROCKETS, r.typeId) || ROCKETS.scout_1;
  const stack = r.stack || null;
  const techSet = getTechSet(state);
  const stackEval = stack ? evaluateModularStack(stack, 0, null, techSet, 1.0) : null;
  const maxCrew = stackEval ? stackEval.crewCap : def.crewCap;
  const originLoc = r.location;
  const originW = worldIdFromLoc(originLoc);

  if (missionType === 'return') {
    targetWorldId = 'earth';
  }
  const targetWorld = own(WORLDS, targetWorldId);
  if (!targetWorld) return fail(state, 'Unknown destination.');
  if (!isWorldUnlocked(targetWorldId, techSet)) {
    return fail(state, `${targetWorld.name} requires Deep Space tech first.`);
  }

  const carriesBay = !['orbit', 'station_core', 'station_module'].includes(missionType);
  const stagedCrew = (carriesBay && Array.isArray(r.crewIds)) ? r.crewIds : [];
  const passedCrew = (carriesBay && Array.isArray(crewIds)) ? crewIds : [];
  const combinedCrewIds = [];
  for (const cid of [...stagedCrew, ...passedCrew]) {
    if (!combinedCrewIds.includes(cid)) combinedCrewIds.push(cid);
  }

  const perksForLaunch = getAgencyStaffPerks(state);
  for (const cid of combinedCrewIds) {
    const a = state.astronauts.find((x) => x.id === cid);
    if (!a || a.status !== 'idle' || a.location !== originLoc) {
      return fail(state, `${a ? a.name : 'Crew member'} is not available at ${r.name}'s location.`);
    }
    if (isGroundRole(a.role)) {
      return fail(state, `${a.name} is HQ ground staff and stays at Mission Control.`);
    }
    // Burned-out crew (>=86% fatigue) blocked from outbound flights unless Lv.5 Commander, NEVER blocked from returning to Earth or evacuating off-world surface via dock!
    const isEvac = missionType === 'return' || (missionType === 'dock' && originLoc !== 'earth' && !isStationLoc(originLoc));
    if (!isEvac && (a.fatigue || 0) >= 86 && !perksForLaunch.burnoutBypassUnlocked) {
      return fail(state, `${a.name} is Burned Out (${Math.round(a.fatigue)}% fatigue). Let them rest on Earth or train a Lv.5 Commander.`);
    }
  }
  if (combinedCrewIds.length > maxCrew) {
    return fail(state, `${r.name} supports max ${maxCrew} astronaut(s).`);
  }
  const satDefForOrbit = missionType === 'orbit' ? own(SATELLITES, satelliteId) : null;
  if (missionType === 'orbit') {
    if (!satDefForOrbit) return fail(state, 'Choose a satellite to deploy.');
    if (satDefForOrbit.reqTech && !techSet.has(satDefForOrbit.reqTech)) {
      return fail(state, `Requires ${own(TECHS, satDefForOrbit.reqTech)?.name || satDefForOrbit.reqTech}.`);
    }
    if (state.credits < satDefForOrbit.cost) return fail(state, `Need $${satDefForOrbit.cost.toLocaleString()} for ${satDefForOrbit.name}.`);
  }
  if (missionType === 'station_core') {
    if (!techSet.has('tech_orbital_stations')) return fail(state, 'Research Orbital Stations & Depots first.');
    if (hasOwn(state.stations, targetWorldId)) return fail(state, `${targetWorld.shortName} already has a station.`);
    if (state.credits < STATION_CORE_COST.credits) return fail(state, `Need $${STATION_CORE_COST.credits.toLocaleString()} for Station Core.`);
  }

  const hasStationModArg = stationModuleId !== null && stationModuleId !== undefined && stationModuleId !== '';
  const effStationMod = hasStationModArg ? own(STATION_PAYLOAD_MODULES, stationModuleId) : null;
  if (missionType === 'station_module' || hasStationModArg) {
    if (!effStationMod) return fail(state, 'Select a Station Module payload.');
    if (effStationMod.reqTech && !techSet.has(effStationMod.reqTech)) {
      return fail(state, `Requires ${own(TECHS, effStationMod.reqTech)?.name || effStationMod.reqTech}.`);
    }
    const tgtSt = own(state.stations, targetWorldId);
    if (effStationMod.isCore && tgtSt) {
      return fail(state, `${targetWorld.shortName} already has a Gateway Core.`);
    }
    if (!effStationMod.isCore && !tgtSt) {
      return fail(state, `Deploy Gateway Core Node at ${targetWorld.shortName} first.`);
    }
    if (effStationMod.reqMod && !(own(tgtSt?.modules, effStationMod.reqMod) >= 1)) {
      return fail(state, `Berth PPE Solar & Ion Truss at ${targetWorld.shortName} Station first.`);
    }
    if (effStationMod.modKey && tgtSt && (own(tgtSt.modules, effStationMod.modKey) || 0) >= (effStationMod.maxLevel || 5)) {
      return fail(state, `${effStationMod.name} is already at max count on ${tgtSt.name}.`);
    }
    if (state.credits < effStationMod.cost) {
      return fail(state, `Need $${effStationMod.cost.toLocaleString()} for ${effStationMod.name}.`);
    }
  }

  if (missionType === 'dock') {
    const tgtSt = own(state.stations, targetWorldId);
    if (!tgtSt && !(effStationMod && effStationMod.isCore)) {
      return fail(state, `Deploy an Orbital Station at ${targetWorld.shortName} first.`);
    }
    if (tgtSt) {
      const dockedCount = state.rockets.filter((x) => x.location === `station:${targetWorldId}`).length;
      const maxBerths = getStationBerths(tgtSt);
      if (dockedCount >= maxBerths) {
        return fail(state, `${tgtSt.name} docking berths full (${dockedCount}/${maxBerths}).`);
      }
    }
  }

  const originSt = isStationLoc(originLoc) ? own(state.stations, originW) : null;
  const originOp = (!isStationLoc(originLoc) && originLoc !== 'earth') ? own(state.outposts, originLoc) : null;
  const srcInv = originLoc === 'earth'
    ? state.earthInventory
    : isStationLoc(originLoc)
      ? (originSt && originSt.inventory)
      : (originOp && originOp.inventory);
  if (!srcInv) return fail(state, 'Source inventory unavailable.');

  // Merge persistent ship bay cargo (already deducted from srcInv) with any extra passed cargo
  const stagedCargo = {};
  if (carriesBay && r.cargo && typeof r.cargo === 'object') {
    for (const [resId, qty] of Object.entries(r.cargo)) {
      const n = Math.floor(qty || 0);
      if (Number.isFinite(n) && n > 0 && hasOwn(RESOURCES, resId)) stagedCargo[resId] = n;
    }
  }
  const extraCargo = {};
  const rawExtra = (carriesBay && cargo && cargo !== r.cargo) ? cargo : {};
  for (const [resId, qty] of Object.entries(rawExtra)) {
    const n = Math.floor(qty || 0);
    if (!Number.isFinite(n) || n <= 0) continue;
    if (!hasOwn(RESOURCES, resId)) continue;
    if (isStationLoc(originLoc) && resId === 'fuel') {
      if ((originSt?.fuel || 0) < n) return fail(state, 'Not enough fuel in station.');
    } else if ((own(srcInv, resId) || 0) < n) {
      return fail(state, `Not enough ${RESOURCES[resId].name} at ${own(WORLDS, originW)?.shortName || originW}.`);
    }
    extraCargo[resId] = n;
  }

  const combinedCargo = { ...stagedCargo };
  for (const [resId, qty] of Object.entries(extraCargo)) {
    combinedCargo[resId] = (own(combinedCargo, resId) || 0) + qty;
  }

  if (missionType === 'land' && combinedCrewIds.length > 0) {
    const existing = own(state.outposts, targetWorldId);
    const beds = existing ? getOutpostBeds(existing) : 2;
    const currentCrew = existing ? getWorldCrew(state, targetWorldId, true).length : 0;
    if (currentCrew + combinedCrewIds.length > beds && (combinedCargo.module_kit || 0) === 0) {
      return fail(state, `Not enough Habitat beds at ${targetWorld.shortName} (${currentCrew}/${beds}). Pack a Module Kit or expand Habitat.`);
    }
  }

  const targetLoc = (missionType === 'dock' || missionType === 'station_core' || missionType === 'station_module')
    ? `station:${targetWorldId}`
    : (missionType === 'return' ? 'earth' : targetWorldId);

  const includeCoreDirectly = missionType === 'station_core' && !(effStationMod && effStationMod.isCore);
  const payloadMass = calcPayloadMass(
    combinedCargo,
    missionType === 'orbit' ? satelliteId : null,
    combinedCrewIds.length,
    includeCoreDirectly,
    effStationMod ? effStationMod.id : null
  );
  const fuelNeeded = Math.floor(Number(fuelUnits));
  if (!Number.isFinite(fuelNeeded) || fuelNeeded < 0) return fail(state, 'Invalid fuel amount.');

  const leoStation = own(state.stations, 'earth');
  const usePitstop = Boolean(!stack && leoPitstop && originLoc === 'earth' && targetWorldId !== 'earth' && leoStation);
  const padDiscount = (!isStationLoc(originLoc) && originLoc !== 'earth' && (originOp?.modules?.landing_pad || 0) >= 3)
    ? 0.85
    : 1.0;

  const plan = evaluateFlightPlan({
    rocketDef: def,
    stack,
    originLoc,
    targetLoc,
    missionType,
    payloadMass,
    fuelUnits: fuelNeeded,
    techSet,
    leoPitstop: usePitstop,
    leoStationFuel: usePitstop ? Math.floor(leoStation.fuel || 0) : 0,
    padDiscount,
    satelliteId,
    stationModuleId: effStationMod ? effStationMod.id : null,
    gameDay: state.gameDay,
    pilotLv: perksForLaunch.maxPilot,
    launchFuelMult: perksForLaunch.launchFuelMult,
  });
  if (!plan.valid) return fail(state, plan.reason);

  const staticFireCost = (staticFire && originLoc === 'earth') ? 3000 : 0;
  const satCost = satDefForOrbit ? satDefForOrbit.cost : 0;
  const coreCost = includeCoreDirectly ? STATION_CORE_COST.credits : 0;
  const modCost = effStationMod ? effStationMod.cost : 0;

  const inTank = Math.floor(r.fuelLoaded || 0);
  const extraFuelNeeded = Math.max(0, fuelNeeded - inTank);
  const excessInTank = Math.max(0, inTank - fuelNeeded);
  const extraCargoFuel = extraCargo.fuel || 0;
  const totalSrcFuelNeeded = extraFuelNeeded + extraCargoFuel;
  const srcFuel = isStationLoc(originLoc) ? Math.floor(originSt.fuel || 0) : Math.floor(srcInv.fuel || 0);

  let shortfall = 0;
  let buyCost = 0;
  if (totalSrcFuelNeeded > srcFuel) {
    if (originLoc === 'earth') {
      shortfall = totalSrcFuelNeeded - srcFuel;
      buyCost = shortfall * RESOURCES.fuel.buyPrice;
    } else {
      return fail(state, `Need ${totalSrcFuelNeeded} local fuel (propellant + cargo) to launch.`);
    }
  }

  // Combined upfront credit check prevents negative-credit exploit!
  const totalUpfrontCost = staticFireCost + satCost + coreCost + modCost + buyCost;
  if (state.credits < totalUpfrontCost) {
    return fail(state, `Need $${totalUpfrontCost.toLocaleString()} total launch cost (sat/module/fuel/test).`);
  }
  if (buyCost > 0) {
    state.credits -= buyCost;
    srcInv.fuel = (srcInv.fuel || 0) + shortfall;
  }
  if (staticFireCost > 0) state.credits -= staticFireCost;
  if (satCost > 0) state.credits -= satCost;
  if (coreCost > 0) state.credits -= coreCost;
  if (modCost > 0) state.credits -= modCost;

  // If launching a non-bay fairing payload (satellite / standalone module), return any staged bay items to local storage first
  if (!carriesBay) {
    returnRocketBayContents(state, r);
  }

  // Evaluate launch reliability (Audit #4 Ironclad & Audit #9 Auto-Pilot synced inside calcLaunchReliability)
  const crewObjs = combinedCrewIds.map((id) => state.astronauts.find((a) => a.id === id)).filter(Boolean);
  const reliability = calcLaunchReliability(state, combinedCrewIds, staticFire, perksForLaunch);
  let flightDur = plan.durationDays * (crewObjs.length > 0 ? perksForLaunch.transitTimeMult : 1.0);
  if (Math.random() * 100 > reliability) {
    if (crewObjs.some((a) => a.role === 'engineer')) {
      pushEvent(state, { type: 'toast', level: 'good', message: `🔧 In-Flight Repair averted a valve anomaly on ${r.name}!` });
    } else {
      flightDur *= 1.15;
      pushEvent(state, { type: 'toast', level: 'warn', message: `⚠️ Minor valve anomaly on ${r.name}: +15% transit time.` });
    }
  }

  const corePart = stack ? own(VAB_CORES, stack.coreId) : null;
  const sidePart = stack ? own(VAB_SIDES, stack.sideId || 'side_none') : null;
  const reusableStage1 = Boolean(stack && originLoc === 'earth' && corePart && corePart.reusable);
  const reusableSides = Boolean(stack && originLoc === 'earth' && sidePart && sidePart.reusable);

  let recoveryCredit = 0;
  if (stack && originLoc === 'earth') {
    if (reusableStage1) recoveryCredit += corePart.recoveryCredit || 0;
    if (reusableSides) recoveryCredit += sidePart.recoveryCredit || 0;
    if (recoveryCredit > 0) {
      recoveryCredit += perksForLaunch.recoveryBonus || 0;
      state.credits += recoveryCredit;
      state.stats.totalCreditsEarned += recoveryCredit;
      state.stats.boostersRecovered = (state.stats.boostersRecovered || 0) + (reusableStage1 ? 1 : 0) + (reusableSides ? 2 : 0);
      pushEvent(state, {
        type: 'boosterLanding',
        worldId: 'earth',
        coreId: stack.coreId,
        sideId: stack.sideId || 'side_none',
        recoveryCredit,
      });
    }
  }

  if (isStationLoc(originLoc)) {
    originSt.fuel = Math.max(0, (originSt.fuel || 0) - extraFuelNeeded + excessInTank);
  } else {
    srcInv.fuel = Math.max(0, (srcInv.fuel || 0) - extraFuelNeeded + excessInTank);
  }
  r.fuelLoaded = 0;

  if (usePitstop && plan.pitstopFuelUsed > 0) {
    leoStation.fuel = Math.max(0, (leoStation.fuel || 0) - plan.pitstopFuelUsed);
  }

  for (const [resId, qty] of Object.entries(extraCargo)) {
    if (isStationLoc(originLoc) && resId === 'fuel') {
      originSt.fuel = Math.max(0, (originSt.fuel || 0) - qty);
    } else {
      srcInv[resId] = Math.max(0, (own(srcInv, resId) || 0) - qty);
      if (originLoc === 'earth') clampExportBonusStock(state, resId);
    }
  }
  r.cargo = {};
  r.crewIds = [];
  for (const cid of combinedCrewIds) {
    removeAstronautFromParkedRockets(state, cid);
    const a = state.astronauts.find((x) => x.id === cid);
    if (a) a.status = 'flying';
  }

  r.status = 'flying';
  state.stats.launches += 1;
  const flight = {
    id: nextId(state, 'fl'),
    rocketId: r.id,
    rocketTypeId: r.typeId,
    rocketName: r.name,
    stack: stack ? { ...stack } : null,
    isCapsule: Boolean(def.isCapsule || (stack && own(VAB_TOPS, stack.topId)?.craftTypeId?.endsWith('_pod'))),
    missionType,
    originLoc,
    originWorldId: originW,
    targetLoc,
    targetWorldId,
    satelliteId: missionType === 'orbit' ? satelliteId : null,
    stationModuleId: effStationMod ? effStationMod.id : null,
    cargo: combinedCargo,
    crewIds: [...combinedCrewIds],
    fuelOnArrival: plan.fuelRemainingOnArrival,
    progress: 0,
    durationDays: Math.max(0.02, flightDur),
    arrivalSlowed: false,
  };
  state.flights.push(flight);
  state.trackedFlightId = flight.id;

  pushEvent(state, {
    type: 'launchAnim',
    worldId: originW,
    rocketTypeId: r.typeId,
    stack: stack ? { ...stack } : null,
    reusableStage1,
    reusableSides,
    rocketId: r.id,
    crewed: combinedCrewIds.length > 0,
  });
  pushEvent(state, { type: 'sfx', sfx: 'launch' });
  evaluateTrophies(state);
  const recNote = recoveryCredit > 0 ? ` (+$${recoveryCredit.toLocaleString()} booster recovery)` : '';
  const modNote = effStationMod ? ` w/ ${effStationMod.name}` : '';
  return ok(state, `Liftoff! ${r.name}${modNote} → ${targetWorld.shortName}.${recNote}`, null);
}

export function buyMarketItem(state, resourceId, qty = 1) {
  const def = own(RESOURCES, resourceId);
  if (!def || !def.buyPrice) return fail(state, 'Item not sold on Earth market.');
  const techSet = getTechSet(state);
  if (def.reqTech && !techSet.has(def.reqTech)) return fail(state, `Requires ${own(TECHS, def.reqTech)?.name || def.reqTech}.`);
  const n = Math.floor(Number(qty));
  if (!Number.isFinite(n) || n < 1) return fail(state, 'Invalid quantity.');
  let buyQty = n;
  if (resourceId === 'fuel') {
    const fuelLvl = (state.hq && state.hq.fuel_depot) || 1;
    const fuelCap = HQ_FACILITIES.fuel_depot.fuelCap[fuelLvl - 1] || 90;
    const room = Math.max(0, Math.floor(fuelCap - (state.earthInventory.fuel || 0)));
    if (room <= 0) return fail(state, `Propellant Plant full (${fuelCap}). Upgrade it to store more.`);
    buyQty = Math.min(n, room);
  }
  const totalCost = def.buyPrice * buyQty;
  if (state.credits < totalCost) return fail(state, `Need $${totalCost.toLocaleString()} Credits.`);
  state.credits -= totalCost;
  state.earthInventory[resourceId] = (own(state.earthInventory, resourceId) || 0) + buyQty;
  return ok(state, `Purchased ${buyQty} ${def.name}.`);
}

// Audit #16: Clamp origin-tracked Ceres export bonus stock whenever Earth inventory decreases
function clampExportBonusStock(state, resourceId) {
  if (!state || !state.exportBonusStock || !hasOwn(state.exportBonusStock, resourceId)) return;
  const invQty = Math.max(0, Math.floor(own(state.earthInventory, resourceId) || 0));
  const clamped = Math.min(Math.max(0, Math.floor(own(state.exportBonusStock, resourceId) || 0)), invQty);
  if (Number.isFinite(clamped) && clamped > 0) state.exportBonusStock[resourceId] = clamped;
  else delete state.exportBonusStock[resourceId];
}

// Audit #16: Apply Ceres exportValueMult strictly to origin-tracked non-buyable ores (zero buy/resell arbitrage)
function consumeExportSaleValue(state, resourceId, qty, availBefore) {
  const unitPrice = getEffectiveSellPrice(state, resourceId);
  const def = own(RESOURCES, resourceId);
  const bonusMult = (WORLDS.ceres && WORLDS.ceres.exportValueMult) || 1.35;
  if (!state.exportBonusStock || !def || def.buyPrice) {
    return { earned: unitPrice * qty, bonusUnits: 0 };
  }
  const tracked = Math.min(Math.floor(own(state.exportBonusStock, resourceId) || 0), Math.floor(availBefore));
  const bonusUnits = Math.min(qty, Math.max(0, tracked));
  const normalUnits = qty - bonusUnits;
  if (bonusUnits > 0) {
    const rem = Math.max(0, Math.floor(own(state.exportBonusStock, resourceId) || 0) - bonusUnits);
    if (rem > 0) state.exportBonusStock[resourceId] = rem;
    else delete state.exportBonusStock[resourceId];
  }
  return {
    earned: Math.round(unitPrice * bonusMult) * bonusUnits + unitPrice * normalUnits,
    bonusUnits,
  };
}

export function sellMarketItem(state, resourceId, qty = 1) {
  const def = own(RESOURCES, resourceId);
  if (!def) return fail(state, 'Unknown item.');
  const avail = Math.floor(own(state.earthInventory, resourceId) || 0);
  const reqN = Math.floor(Number(qty));
  if (!Number.isFinite(reqN) || reqN < 1) return fail(state, 'Invalid quantity.');
  const n = Math.min(avail, reqN);
  if (!Number.isFinite(n) || n <= 0) return fail(state, `No ${def.name} in Earth warehouse.`);
  const { earned } = consumeExportSaleValue(state, resourceId, n, avail);
  if (!Number.isFinite(earned)) return fail(state, 'Invalid sale valuation.');
  state.earthInventory[resourceId] = Math.max(0, (own(state.earthInventory, resourceId) || 0) - n);
  clampExportBonusStock(state, resourceId);
  state.credits += earned;
  state.stats.totalCreditsEarned += earned;
  state.stats.resourceSold[resourceId] = (own(state.stats.resourceSold, resourceId) || 0) + n;
  if (def.scienceYield) addScience(state, def.scienceYield * n);
  evaluateContracts(state);
  evaluateTrophies(state);
  return ok(state, `Sold ${n} ${def.name} for $${earned.toLocaleString()}!`, 'fanfare');
}

export function sellAllExports(state) {
  let totalEarned = 0;
  let soldAny = false;
  for (const [resId, qty] of Object.entries(state.earthInventory || {})) {
    const def = own(RESOURCES, resId);
    if (!def || (def.category !== 'ore' && def.category !== 'science')) continue;
    const n = Math.floor(qty || 0);
    if (!Number.isFinite(n) || n <= 0) continue;
    const { earned } = consumeExportSaleValue(state, resId, n, n);
    if (!Number.isFinite(earned)) continue;
    state.earthInventory[resId] = Math.max(0, (own(state.earthInventory, resId) || 0) - n);
    clampExportBonusStock(state, resId);
    totalEarned += earned;
    state.stats.resourceSold[resId] = (own(state.stats.resourceSold, resId) || 0) + n;
    if (def.scienceYield) addScience(state, def.scienceYield * n);
    soldAny = true;
  }
  if (!soldAny) return fail(state, 'No export ores or samples in Earth warehouse.');
  state.credits += totalEarned;
  state.stats.totalCreditsEarned += totalEarned;
  evaluateContracts(state);
  evaluateTrophies(state);
  return ok(state, `Exported cargo for $${totalEarned.toLocaleString()}!`, 'fanfare');
}

export function upgradeHqFacility(state, facilityId) {
  const def = own(HQ_FACILITIES, facilityId);
  if (!def) return fail(state, 'Unknown facility.');
  const cur = own(state.hq, facilityId) || 1;
  if (cur >= def.maxLevel) return fail(state, `${def.name} is already max level.`);
  const cost = def.costs[cur];
  if (state.credits < cost) return fail(state, `Need $${cost.toLocaleString()} Credits.`);
  state.credits -= cost;
  state.hq[facilityId] = cur + 1;
  return ok(state, `Upgraded ${def.name} to Lv.${cur + 1}!`, 'build');
}

// Curated Colony Actions (authoritative on outpost.buildings, synced to modules & legacy slots)
export function buildOrUpgradeOutpostModule(state, worldId, moduleId) {
  const outpost = own(state.outposts, worldId);
  const world = own(WORLDS, worldId);
  if (!outpost || !world) return fail(state, 'Land on this world first to establish an outpost.');
  const modId = normalizeBuildingId(moduleId);
  const def = own(OUTPOST_MODULES, modId);
  if (!def) return fail(state, 'Unknown module.');
  if (def.airlessOnly && !isAirlessLowGWorld(world)) {
    return fail(state, `${def.name} requires an airless low-gravity surface (Moon, Phobos, Ceres).`);
  }
  if (def.aerostatOnly && !world.cloudStationOnly) {
    return fail(state, `${def.name} requires a dense cloud-deck Aerostat colony (Venus).`);
  }
  const techSet = getTechSet(state);
  if (def.reqTech && !techSet.has(def.reqTech) && state.mode !== 'sandbox') {
    return fail(state, `Requires ${own(TECHS, def.reqTech)?.name || def.reqTech}.`);
  }

  syncOutpostModules(outpost);
  const curLvl = own(outpost.buildings, modId) || 0;
  if (curLvl >= def.maxLevel) return fail(state, `${def.name} is already at max level.`);

  const mult = curLvl === 0 ? 1 : curLvl;
  for (const [resId, qty] of Object.entries(def.cost)) {
    const need = qty * mult;
    if ((own(outpost.inventory, resId) || 0) < need) {
      return fail(state, `Need ${need} ${own(RESOURCES, resId)?.name || resId} at ${outpost.name}.`);
    }
  }
  for (const [resId, qty] of Object.entries(def.cost)) {
    outpost.inventory[resId] -= qty * mult;
  }

  outpost.buildings[modId] = curLvl + 1;
  if (modId === 'mine_rig' && !outpost.mineResource) {
    outpost.mineResource = (own(WORLDS, worldId)?.resources?.[0]) || 'iron_ore';
  }
  syncOutpostModules(outpost);
  evaluateContracts(state);
  evaluateTrophies(state);
  return ok(state, `${curLvl === 0 ? 'Built' : 'Upgraded'} ${def.name} (Lv.${curLvl + 1}) at ${outpost.name}!`, 'build');
}

export function demolishOutpostModule(state, worldId, moduleId) {
  const outpost = own(state.outposts, worldId);
  if (!outpost) return fail(state, 'Outpost not found.');
  const modId = normalizeBuildingId(moduleId);
  const def = own(OUTPOST_MODULES, modId);
  if (!def) return fail(state, 'Unknown module.');
  if (modId === 'landing_pad') return fail(state, 'Cannot demolish the central Landing Pad.');

  syncOutpostModules(outpost);
  const curLvl = own(outpost.buildings, modId) || 0;
  if (curLvl <= 0) return fail(state, `${def.name} is not built at ${outpost.name}.`);

  const refundKits = Math.max(1, Math.floor(((def.cost && def.cost.module_kit) || 1) * curLvl * 0.5));
  outpost.inventory.module_kit = (outpost.inventory.module_kit || 0) + refundKits;
  outpost.buildings[modId] = 0;
  if (modId === 'mine_rig') outpost.mineProgress = 0;
  syncOutpostModules(outpost);
  return ok(state, `Demolished ${def.name} (refunded ${refundKits} Module Kit).`);
}

export function setOutpostMineResource(state, worldId, resourceId) {
  const outpost = own(state.outposts, worldId);
  const world = own(WORLDS, worldId);
  if (!outpost || !world) return fail(state, 'Outpost not found.');
  const resDef = own(RESOURCES, resourceId);
  if (!resDef || !world.resources.includes(resourceId)) return fail(state, 'Resource not found on this world.');
  outpost.mineResource = resourceId;
  if (Array.isArray(outpost.slots)) {
    for (const s of outpost.slots) {
      if (s.moduleId === 'mine_rig') s.mineResource = resourceId;
    }
  }
  return ok(state, `Mining Rig set to ${resDef.name}.`);
}

// Backward-compatible slot shims delegating cleanly to curated colony actions
export function buildOrUpgradeSlotModule(state, worldId, _slotIndex, modId) {
  return buildOrUpgradeOutpostModule(state, worldId, modId);
}

export function demolishSlotModule(state, worldId, slotIndex) {
  const outpost = own(state.outposts, worldId);
  const slot = outpost && Array.isArray(outpost.slots) && outpost.slots[slotIndex];
  if (!slot || !slot.moduleId || slot.level <= 0) return fail(state, 'Nothing built on this plot.');
  return demolishOutpostModule(state, worldId, slot.moduleId);
}

export function setSlotMineResource(state, worldId, _slotIndex, resourceId) {
  return setOutpostMineResource(state, worldId, resourceId);
}

export function setMineResource(state, worldId, resourceId) {
  return setOutpostMineResource(state, worldId, resourceId);
}

// Physical Station Assembly Unification — Interior Refits ONLY on berthed modules
export function getStationRefitCost(state, worldId, modKey) {
  const st = own(state && state.stations, worldId);
  const def = own(STATION_REFITS, modKey);
  if (!st || !def) return null;
  const curRefit = Math.floor(own(st.refits, modKey) || 0);
  if (!Number.isFinite(curRefit) || curRefit < 0 || curRefit >= (def.maxLevel || 2)) return null;
  const base = def.costs[curRefit] || def.costs[def.costs.length - 1];
  const hasKit = (st.inventory && (st.inventory.module_kit || 0) >= (def.kitCost || 1));
  const surcharge = (worldId === 'earth' || hasKit) ? 1.0 : 1.25;
  return {
    credits: Math.round(base * surcharge),
    usesKit: Boolean(worldId !== 'earth' && hasKit),
    nextLevel: curRefit + 1,
  };
}

export function refitStationModule(state, worldId, modKey) {
  const st = own(state && state.stations, worldId);
  if (!st) return fail(state, 'Station not deployed yet.');
  const def = own(STATION_REFITS, modKey);
  if (!def) return fail(state, 'Unknown station interior refit.');
  const modLvl = own(st.modules, modKey) || 0;
  if (!Number.isFinite(modLvl) || modLvl < 1) {
    return fail(state, `Launch and berth ${def.name} in orbit first — station segments must be physically assembled!`);
  }
  if (!st.refits || typeof st.refits !== 'object') st.refits = {};
  const curRefit = Math.floor(own(st.refits, modKey) || 0);
  if (!Number.isFinite(curRefit) || curRefit >= (def.maxLevel || 2)) {
    return fail(state, `${def.name} is already at max interior refit (Mk.II).`);
  }
  const costInfo = getStationRefitCost(state, worldId, modKey);
  if (!costInfo) return fail(state, 'Interior refit unavailable.');
  if (state.credits < costInfo.credits) {
    return fail(state, `Need $${costInfo.credits.toLocaleString()} Credits for ${def.name}.`);
  }
  state.credits -= costInfo.credits;
  if (costInfo.usesKit) {
    st.inventory.module_kit = Math.max(0, (st.inventory.module_kit || 0) - (def.kitCost || 1));
  }
  st.refits[modKey] = curRefit + 1;
  st.assemblyUntil = Date.now() + 5000;
  evaluateTrophies(state);
  return ok(state, `Completed Mk.${curRefit + 1} ${def.name} on ${st.name} (+15% efficiency)!`, 'refit');
}

export function upgradeStationModule(state, worldId, modKey) {
  const st = own(state && state.stations, worldId);
  if (!st) return fail(state, 'Station not deployed yet.');
  if (!hasOwn(st.modules, modKey) || (own(st.modules, modKey) || 0) < 1) {
    return fail(state, 'Launch and berth this segment via VAB fairing/co-manifest first — Lv.0 credit-buy is disabled.');
  }
  const refitKey = modKey === 'hab_ring' ? 'docking_hub' : modKey;
  if (!hasOwn(STATION_REFITS, refitKey)) {
    return fail(state, 'Unknown station interior refit.');
  }
  return refitStationModule(state, worldId, refitKey);
}

export function queueCraft(state, worldId, recipeId) {
  const outpost = own(state.outposts, worldId);
  const recipe = own(RECIPES, recipeId);
  if (!outpost || !recipe) return fail(state, 'Invalid crafting request.');
  const techSet = getTechSet(state);
  if (recipe.reqTech && !techSet.has(recipe.reqTech)) return fail(state, `Requires ${own(TECHS, recipe.reqTech)?.name || recipe.reqTech}.`);
  if (!(own(outpost.modules, recipe.reqModule) >= 1)) {
    return fail(state, `Requires ${own(OUTPOST_MODULES, recipe.reqModule)?.name || recipe.reqModule} at this outpost.`);
  }
  if (outpost.craftQueue.length >= 6) return fail(state, 'Crafting queue is full (6).');
  for (const [resId, qty] of Object.entries(recipe.inputs)) {
    if ((own(outpost.inventory, resId) || 0) < qty) {
      return fail(state, `Need ${qty} ${own(RESOURCES, resId)?.name || resId}.`);
    }
  }
  for (const [resId, qty] of Object.entries(recipe.inputs)) {
    outpost.inventory[resId] -= qty;
  }
  outpost.craftQueue.push({ recipeId, progress: 0 });
  return ok(state, `Queued: ${recipe.name}.`);
}

export function hireAstronaut(state, roleOrCandId = 'engineer') {
  const cap = getHqCapacity(state, 'astronaut_center');
  if (state.astronauts.length >= cap) return fail(state, `Crew Academy full (${cap}). Upgrade it on Earth.`);
  const pool = state.recruitPool || [];
  const candIdx = pool.findIndex((c) => c.id === roleOrCandId);
  let roleId = 'engineer';
  let name = null;
  let trait = 'methodical';
  let cost = 12000;

  if (candIdx >= 0) {
    const cand = pool[candIdx];
    roleId = hasOwn(ASTRONAUT_ROLES, cand.role) ? cand.role : 'engineer';
    name = (typeof cand.name === 'string' && cand.name.trim()) ? cand.name.trim() : `Spec. Crew #${state.astronauts.length + 1}`;
    trait = hasOwn(CREW_TRAITS, cand.trait) ? cand.trait : 'methodical';
    const roleFallback = (own(ASTRONAUT_ROLES, roleId)?.hireCost) || 10000;
    cost = (typeof cand.cost === 'number' && Number.isFinite(cand.cost) && cand.cost >= 0)
      ? Math.floor(cand.cost)
      : roleFallback;
  } else {
    const mapped = roleOrCandId === 'director' || roleOrCandId === 'surgeon' ? 'commander' : roleOrCandId;
    roleId = hasOwn(ASTRONAUT_ROLES, mapped) ? mapped : 'engineer';
    cost = (own(ASTRONAUT_ROLES, roleId)?.hireCost) || 12000;
    const used = new Set(state.astronauts.map((a) => a.name));
    name = ASTRONAUT_NAMES.find((n) => !used.has(n)) || `Spec. Crew #${state.astronauts.length + 1}`;
    if (roleOrCandId === 'surgeon') trait = 'minimalist';
  }

  const roleDef = own(ASTRONAUT_ROLES, roleId);
  if (typeof cost !== 'number' || !Number.isFinite(cost) || cost < 0) {
    cost = (roleDef && Number.isFinite(roleDef.hireCost) && roleDef.hireCost >= 0) ? roleDef.hireCost : 10000;
  }
  if (state.credits < cost) return fail(state, `Need $${cost.toLocaleString()} to recruit ${roleDef.name}.`);
  state.credits -= cost;
  if (candIdx >= 0) pool.splice(candIdx, 1);
  state.astronauts.push({
    id: nextId(state, 'a'),
    name,
    role: roleId,
    location: 'earth',
    job: 'rest',
    status: 'idle',
    xp: 0,
    fatigue: 0,
    trait,
    morale: 100,
  });
  const traitDef = own(CREW_TRAITS, trait);
  return ok(state, `Recruited ${name} (${roleDef.name}${traitDef ? ` · ${traitDef.name}` : ''})!`, 'fanfare');
}

export function refreshRecruitPoolAction(state) {
  const cost = 2500;
  if (state.credits < cost) return fail(state, `Need $${cost.toLocaleString()} to refresh candidate pool.`);
  state.credits -= cost;
  refreshRecruitPool(state);
  return ok(state, 'Recruiting pool refreshed with 3 new candidates!');
}

export function trainAstronaut(state, astroId) {
  const a = state.astronauts.find((x) => x.id === astroId);
  if (!a) return fail(state, 'Staff member not found.');
  if (a.status !== 'idle') return fail(state, `${a.name} must be idle to train.`);
  const lv = getStaffLevel(a);
  if (lv >= 5) return fail(state, `${a.name} is already max rank (Lv.5).`);
  if (lv >= 2 && (state.hq.astronaut_center || 1) < 2) {
    return fail(state, 'Upgrade Crew Academy to Lv.2 for Lv.3–5 Sim Training.');
  }
  const cost = STAFF_TRAIN_COST[lv] || 10000;
  if (state.credits < cost) return fail(state, `Need $${cost.toLocaleString()} for Lv.${lv + 1} training.`);
  state.credits -= cost;
  const curXp = (typeof a.xp === 'number' && Number.isFinite(a.xp) && a.xp >= 0) ? a.xp : 0;
  a.xp = Math.max(curXp, STAFF_LEVEL_XP[lv]);
  const role = own(ASTRONAUT_ROLES, a.role);
  const unlocked = role && role.unlocks ? role.unlocks[lv] : `Lv.${lv + 1}`;
  return ok(state, `${a.name} promoted to Lv.${lv + 1}! ${unlocked}`, 'fanfare');
}

export function assignAstronautJob(state, astroId, jobId) {
  const a = state.astronauts.find((x) => x.id === astroId);
  if (!a) return fail(state, 'Astronaut not found.');
  if (a.status !== 'idle') return fail(state, `${a.name} is busy right now.`);
  if (!hasOwn(ASTRONAUT_JOBS, jobId)) return fail(state, 'Invalid job.');
  const wasShip = getParkedRocketForAstronaut(state, a.id);
  removeAstronautFromParkedRockets(state, a.id);
  a.job = jobId;
  return ok(state, `${a.name} assigned to ${jobId}${wasShip ? ` (stepped out of ${wasShip.name})` : ''}.`);
}

export function startExpedition(state, worldId, siteId, astroId, useRover = false) {
  const outpost = own(state.outposts, worldId);
  const world = own(WORLDS, worldId);
  if (!outpost || !world) return fail(state, 'Establish an outpost first.');
  const discovered = own(state.discoveredSites, worldId) || [];
  if (!discovered.includes(siteId)) return fail(state, 'Scan this world from orbit to discover the site first.');
  if (state.expeditions.some((e) => e.worldId === worldId && e.siteId === siteId)) {
    return fail(state, 'An expedition is already active at this site.');
  }
  const site = (world.scanSites || []).find((s) => s.id === siteId);
  if (!site) return fail(state, 'Site not found.');
  let astro = astroId ? state.astronauts.find((a) => a.id === astroId && a.location === worldId && a.status === 'idle') : null;
  if (!astro) {
    // Prefer unboarded crew first, then Pilots for faster expeditions
    const idles = state.astronauts.filter((a) => a.location === worldId && a.status === 'idle');
    idles.sort((a, b) => {
      const aSeated = getParkedRocketForAstronaut(state, a.id) ? 1 : 0;
      const bSeated = getParkedRocketForAstronaut(state, b.id) ? 1 : 0;
      if (aSeated !== bSeated) return aSeated - bSeated;
      return (a.role === 'pilot' ? -1 : 1) - (b.role === 'pilot' ? -1 : 1);
    });
    astro = idles[0];
  }
  if (!astro) return fail(state, 'Select an idle astronaut at this outpost.');
  if (site.roverRequired && !useRover) return fail(state, `${site.name} requires a Surface Rover.`);
  if (useRover && (outpost.inventory.rover_unit || 0) < 1) return fail(state, 'No Surface Rover at this outpost.');
  if (useRover) outpost.inventory.rover_unit -= 1;

  removeAstronautFromParkedRockets(state, astro.id);
  astro.status = 'expedition';
  const pilotLv = astro.role === 'pilot' ? getStaffLevel(astro) : 0;
  const pilotMult = pilotLv >= 3 ? 0.45 : pilotLv === 2 ? 0.60 : pilotLv === 1 ? 0.75 : 1.0;
  const rLvl = Math.max(1, Math.min(3, Math.floor(Number(outpost.roverLevel) || 1)));
  const rTier = ROVER_TIERS[rLvl] || ROVER_TIERS[1];
  const roverSpeed = useRover ? (rTier.speedMult || 0.6) : 1.0;
  const speedMult = roverSpeed * pilotMult;
  state.expeditions.push({
    id: nextId(state, 'exp'),
    worldId,
    siteId: site.id,
    siteName: site.name,
    astronautId: astro.id,
    usedRover: useRover,
    roverLevel: useRover ? rLvl : 0,
    yieldMult: useRover ? (rTier.yieldMult || 1.0) : 1.0,
    progress: 0,
    durationDays: Math.max(0.4, Math.round(site.durationDays * speedMult * 100) / 100),
    samples: site.samples,
    ore: { ...site.ore },
  });
  return ok(state, `${astro.name} departed for ${site.name}${useRover ? ` by ${rTier.shortName} Rover` : ''}!`, 'rover');
}

export function upgradeRover(state, worldId) {
  if (!hasOwn(WORLDS, worldId) || worldId === 'earth') {
    return fail(state, 'Select an off-world outpost to upgrade its rover.');
  }
  const outpost = own(state && state.outposts, worldId);
  if (!outpost) return fail(state, 'Establish an outpost first.');
  const techSet = getTechSet(state);
  const hasRoverOrTech =
    (outpost.inventory?.rover_unit || 0) >= 1 ||
    (state.expeditions || []).some((e) => e && e.worldId === worldId && e.usedRover) ||
    techSet.has('tech_rovers') ||
    state.mode === 'sandbox';
  if (!hasRoverOrTech) {
    return fail(state, 'Research Surface Rovers or deliver a Surface Rover to this outpost first.');
  }
  const curLvl = Math.max(1, Math.min(3, Math.floor(Number(outpost.roverLevel) || 1)));
  if (curLvl >= 3) {
    return fail(state, 'Artemis LTV Rover is already at maximum tier (Mk.III).');
  }
  const nextLvl = curLvl + 1;
  const tier = ROVER_TIERS[nextLvl];
  if (!tier) return fail(state, 'Invalid rover upgrade tier.');
  if (state.credits < (tier.credits || 0)) {
    return fail(state, `Need $${(tier.credits || 0).toLocaleString()} Credits for ${tier.name}.`);
  }
  for (const [resId, qty] of Object.entries(tier.cost || {})) {
    if ((own(outpost.inventory, resId) || 0) < qty) {
      return fail(state, `Need ${qty} ${own(RESOURCES, resId)?.name || resId} at ${outpost.name}.`);
    }
  }
  state.credits -= (tier.credits || 0);
  for (const [resId, qty] of Object.entries(tier.cost || {})) {
    outpost.inventory[resId] -= qty;
  }
  outpost.roverLevel = nextLvl;
  evaluateTrophies(state);
  return ok(state, `Upgraded ${outpost.name} rover bay to ${tier.name}!`, 'rover');
}

export function resolveExpeditionEvent(state, worldId, choiceId) {
  if (!hasOwn(WORLDS, worldId) || worldId === 'earth') {
    return fail(state, 'Invalid off-world outpost.');
  }
  const outpost = own(state && state.outposts, worldId);
  if (!outpost || !outpost.activeExpeditionEvent) {
    return fail(state, 'No active surface anomaly event at this outpost.');
  }
  const ev = outpost.activeExpeditionEvent;
  if (!Array.isArray(ev.choices) || typeof choiceId !== 'string') {
    return fail(state, 'Invalid anomaly choice.');
  }
  const choice = ev.choices.find((c) => c && c.id === choiceId);
  if (!choice) {
    return fail(state, 'Unknown anomaly response option.');
  }

  const rewards = [];
  if (choice.science && choice.science > 0) {
    const sciGain = Math.round(choice.science * getWorldScienceMult(worldId));
    addScience(state, sciGain);
    rewards.push(`+${sciGain} ⚗️`);
  }
  if (choice.credits && choice.credits > 0) {
    state.credits += choice.credits;
    state.stats.totalCreditsEarned = (state.stats.totalCreditsEarned || 0) + choice.credits;
    rewards.push(`+$${choice.credits.toLocaleString()}`);
  }
  if (choice.resources && typeof choice.resources === 'object') {
    for (const [resId, qty] of Object.entries(choice.resources)) {
      if (!hasOwn(RESOURCES, resId) || !(qty > 0)) continue;
      outpost.inventory[resId] = (own(outpost.inventory, resId) || 0) + qty;
      rewards.push(`+${qty} ${RESOURCES[resId].name}`);
    }
  }
  const astro = (ev.astronautId && state.astronauts.find((a) => a.id === ev.astronautId))
    || state.astronauts.find((a) => a.location === worldId && a.status !== 'flying');
  if (astro) {
    if (choice.xp && choice.xp > 0) awardCrewXp(astro, choice.xp);
    if (choice.fatigue && Number.isFinite(choice.fatigue)) {
      astro.fatigue = Math.min(100, Math.max(0, (astro.fatigue || 0) + choice.fatigue));
    }
  }

  outpost.activeExpeditionEvent = null;
  evaluateContracts(state);
  evaluateTrophies(state);
  return ok(state, `Anomaly resolved (${ev.title}): ${rewards.join(', ') || 'Telemetry logged'}!`, 'fanfare');
}

export function startOrbitalScan(state, worldId) {
  const world = own(WORLDS, worldId);
  if (!world || world.isHome) return fail(state, 'Select an off-world body to scan.');
  if (own(state.activeScans, worldId)) return fail(state, 'Orbital scan already in progress.');
  const hasRecon = state.satellites.some(
    (s) => s.worldId === worldId && s.lifeRemaining > 0 && own(SATELLITES, s.typeId)?.scanPower > 0
  );
  if (!hasRecon) return fail(state, `Deploy a Recon Survey Sat in ${world.shortName} orbit first.`);
  const perks = getAgencyStaffPerks(state);
  state.activeScans[worldId] = { progress: 0, durationDays: Math.max(0.6, 1.5 / (perks.scanSpeedMult || 1)) };
  return ok(state, `Orbital surface scan initiated at ${world.shortName}!`, 'scan');
}

export function unlockTech(state, techId) {
  const def = own(TECHS, techId);
  if (!def) return fail(state, 'Unknown technology.');
  if (state.unlockedTechs.includes(techId)) return fail(state, 'Already researched.');
  for (const req of def.requires) {
    if (!state.unlockedTechs.includes(req)) return fail(state, `Requires ${own(TECHS, req)?.name || req} first.`);
  }
  if (state.science < def.cost) return fail(state, `Need ${def.cost} ⚗️ Science.`);
  state.science -= def.cost;
  state.unlockedTechs.push(techId);
  evaluateContracts(state);
  seedInitialContracts(state);
  evaluateTrophies(state);
  return ok(state, `Researched: ${def.name}!`, 'tech');
}

export function claimContract(state, contractId) {
  const idx = state.activeContracts.findIndex((c) => c.id === contractId);
  if (idx === -1) return fail(state, 'Contract not found.');
  const c = state.activeContracts[idx];
  if (!c.ready) return fail(state, 'Contract objectives not complete yet.');
  const perks = getAgencyStaffPerks(state);
  // Audit #5: Flagship synergy (+15% contract pay when active off-world or in-flight)
  const flagshipMult = hasActiveFlagship(state) ? 1.15 : 1.0;
  const rawCredits = (typeof c.rewardCredits === 'number' && Number.isFinite(c.rewardCredits) && c.rewardCredits > 0)
    ? c.rewardCredits
    : 0;
  const rawScience = (typeof c.rewardScience === 'number' && Number.isFinite(c.rewardScience) && c.rewardScience > 0)
    ? c.rewardScience
    : 0;
  const pay = Math.max(0, Math.round(rawCredits * perks.contractPayMult * flagshipMult));
  if (Number.isFinite(pay) && pay > 0) {
    state.credits += pay;
    state.stats.totalCreditsEarned += pay;
  }
  if (rawScience > 0) addScience(state, rawScience);
  state.stats.contractsCompleted = (state.stats.contractsCompleted || 0) + 1;
  state.activeContracts.splice(idx, 1);
  if (!c.repeatable) {
    state.completedContractIds.push(c.id);
    const unlocked = getMissionUnlockLabels(c.id);
    if (unlocked.length > 0) {
      pushEvent(state, {
        type: 'toast',
        level: 'good',
        message: `🚀 VAB Preset Unlocked: ${unlocked.join(', ')}!`,
      });
    }
  }
  seedInitialContracts(state);
  evaluateTrophies(state);
  return ok(state, `Claimed $${pay.toLocaleString()} + ${rawScience} ⚗️!`, 'fanfare');
}

export function getRocketAutoRouteKey(autoRoute) {
  if (!autoRoute || typeof autoRoute !== 'object') return '';
  if (autoRoute.mode === 'station_surface' && autoRoute.worldId) {
    return `shuttle:${autoRoute.worldId}`;
  }
  if (autoRoute.mode === 'station_station' && autoRoute.fromWorldId && autoRoute.toWorldId) {
    return `orbital:${autoRoute.fromWorldId}:${autoRoute.toWorldId}`;
  }
  if (autoRoute.targetWorldId) {
    return `earth:${autoRoute.targetWorldId}`;
  }
  return '';
}

export function getAutoRouteOptions(state, rocket) {
  if (!state || !rocket || rocket.stack) return [];
  const def = own(ROCKETS, rocket.typeId);
  if (!def || !def.reusable) return [];
  const opts = [];

  // 1. Earth <-> Outpost (Earth-capable reusable ships)
  if (!def.isVacuumOnly && !def.isVacuumLander && !def.isCapsule) {
    for (const wId of WORLD_ORDER) {
      if (wId === 'earth' || !hasOwn(state.outposts, wId)) continue;
      opts.push({
        key: `earth:${wId}`,
        label: `Earth ↔ ${WORLDS[wId].shortName} Base`,
      });
    }
  }

  // 2. Station <-> Surface Shuttle (HLS, Valkyrie, Selene, Ares, Titan)
  if (!def.isVacuumOnly && !def.isCapsule) {
    for (const wId of WORLD_ORDER) {
      if (wId === 'earth') continue;
      if (def.isVacuumLander && Boolean(own(WORLDS, wId)?.cloudStationOnly)) continue;
      if (hasOwn(state.stations, wId) && hasOwn(state.outposts, wId)) {
        opts.push({
          key: `shuttle:${wId}`,
          label: `${WORLDS[wId].shortName} Stn ↔ Surface`,
        });
      }
    }
  }

  // 3. Station <-> Station Orbital Hauler (Hermes, Clydesdale, capsules, landers)
  const stWorlds = WORLD_ORDER.filter((wId) => hasOwn(state.stations, wId));
  if (stWorlds.length >= 2) {
    for (let i = 0; i < stWorlds.length; i++) {
      for (let j = i + 1; j < stWorlds.length; j++) {
        const a = stWorlds[i];
        const b = stWorlds[j];
        opts.push({
          key: `orbital:${a}:${b}`,
          label: `${WORLDS[a].shortName} Stn ↔ ${WORLDS[b].shortName} Stn`,
        });
      }
    }
  }

  return opts;
}

export function configureAutoRoute(state, rocketId, routeSpec, exportResource = null) {
  const techSet = getTechSet(state);
  const perks = getAgencyStaffPerks(state);
  if (!techSet.has('tech_auto_routes') && perks.maxCommander < 1) {
    return fail(state, 'Research Automated Logistics OR hire a Commander.');
  }
  const r = state.rockets.find((x) => x.id === rocketId);
  if (!r) return fail(state, 'Rocket not found.');
  if (r.stack) return fail(state, 'Launch this modular stack into space before assigning an orbital/surface route.');
  const def = own(ROCKETS, r.typeId);
  if (!def || !def.reusable) {
    return fail(state, 'Auto-routes require a reusable spacecraft.');
  }
  if (!routeSpec) {
    r.autoRoute = null;
    return ok(state, `Cleared auto-route on ${r.name}.`);
  }

  const spec = String(routeSpec);
  if (spec.startsWith('shuttle:')) {
    const worldId = spec.slice('shuttle:'.length);
    const w = own(WORLDS, worldId);
    if (!w || worldId === 'earth') return fail(state, 'Unknown shuttle world.');
    if (def.isVacuumOnly || def.isCapsule) {
      return fail(state, `${def.name} cannot land on ${w.shortName} — use HLS, Valkyrie, or Selene!`);
    }
    if (def.isVacuumLander && Boolean(w.cloudStationOnly)) {
      return fail(state, `Vacuum landers cannot descend into ${w.shortName} cloud deck.`);
    }
    if (!hasOwn(state.stations, worldId) || !hasOwn(state.outposts, worldId)) {
      return fail(state, `Need both ${w.shortName} Station and ${w.shortName} Outpost first.`);
    }
    const validRes = (exportResource && w.resources.includes(exportResource))
      ? exportResource
      : (state.outposts[worldId]?.mineResource || w.resources[0] || null);
    r.autoRoute = { mode: 'station_surface', worldId, targetWorldId: worldId, exportResource: validRes };
    return ok(state, `${r.name} auto-shuttle active: ${w.shortName} Station ↔ ${w.shortName} Surface!`);
  }

  if (spec.startsWith('orbital:')) {
    const [, fromWorldId, toWorldId] = spec.split(':');
    const wA = own(WORLDS, fromWorldId);
    const wB = own(WORLDS, toWorldId);
    if (!wA || !wB || fromWorldId === toWorldId) return fail(state, 'Invalid station pair.');
    if (!hasOwn(state.stations, fromWorldId) || !hasOwn(state.stations, toWorldId)) {
      return fail(state, `Deploy stations at both ${wA.shortName} and ${wB.shortName} first.`);
    }
    r.autoRoute = { mode: 'station_station', fromWorldId, toWorldId, exportResource: exportResource || null };
    return ok(state, `${r.name} orbital route active: ${wA.shortName} Stn ↔ ${wB.shortName} Stn!`);
  }

  // Default / legacy Earth <-> Outpost route ('earth:moon' or bare 'moon')
  const targetWorldId = spec.startsWith('earth:') ? spec.slice('earth:'.length) : spec;
  if (def.isVacuumOnly || def.isVacuumLander || def.isCapsule) {
    return fail(state, 'Earth surface auto-routes require an Earth-capable reusable rocket (Selene, Ares, Titan, Kestrel).');
  }
  const w = own(WORLDS, targetWorldId);
  if (!w || targetWorldId === 'earth') return fail(state, 'Unknown outpost world.');
  const validRes = (exportResource && w.resources.includes(exportResource))
    ? exportResource
    : ((own(state.outposts, targetWorldId)?.mineResource) || w.resources[0]);
  r.autoRoute = { mode: 'earth_outpost', targetWorldId, exportResource: validRes || null };
  return ok(state, `${r.name} assigned to auto-route: Earth ↔ ${w.shortName} (${own(RESOURCES, validRes)?.name || 'auto'}).`);
}

export function isEmergencyGrantEligible(state) {
  const aliveSats = (state.satellites || []).filter((s) => s.lifeRemaining > 0).length;
  const hasActiveFlight = (state.flights || []).length > 0;
  const hasActiveEarthRocket = (state.rockets || []).some((r) => {
    const def = own(ROCKETS, r.typeId);
    return r.status === 'flying' ||
      (r.location === 'earth' && (r.stack || !(def?.isCapsule || def?.isVacuumLander)));
  });
  return state.credits < 15000 && !hasActiveFlight && !hasActiveEarthRocket && (aliveSats === 0);
}

export function claimEmergencyGrant(state) {
  if (!isEmergencyGrantEligible(state)) {
    return fail(state, 'Emergency Grant is only available when funds & Earth launch capability are depleted.');
  }
  state.credits += 45000;
  state.earthInventory.fuel = Math.max(state.earthInventory.fuel || 0, 36);
  return ok(state, 'Emergency Agency Grant approved: +$45,000 & 36 fuel!', 'fanfare');
}
