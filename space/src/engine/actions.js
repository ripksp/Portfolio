// Validated player actions returning { ok, message }
import {
  ASTRONAUT_NAMES,
  ASTRONAUT_ROLES,
  HQ_FACILITIES,
  OUTPOST_MODULES,
  RECIPES,
  RESOURCES,
  ROCKETS,
  SATELLITES,
  STATION_CORE_COST,
  STATION_MODULES,
  STAFF_LEVEL_XP,
  STAFF_TRAIN_COST,
  CREW_TRAITS,
  evaluateSquadSynergies,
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
import { WORLDS, isStationLoc, isWorldUnlocked, worldIdFromLoc } from '../data/worlds.js';
import { calcLaunchReliability, calcPayloadMass, evaluateFlightPlan, evaluateModularStack } from './physics.js';
import {
  getAgencyStaffPerks,
  getHqCapacity,
  getOutpostBeds,
  getStationBerths,
  getStationFuelCap,
  getTechSet,
  isSlotUnlocked,
  nextId,
  pushEvent,
  refreshRecruitPool,
  saveGame,
  seedInitialContracts,
  syncOutpostModules,
} from './state.js';
import { evaluateContracts, getEffectiveSellPrice, getWorldCrew } from './simulation.js';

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
  const def = ROCKETS[typeId];
  if (!def) return fail(state, 'Unknown rocket type.');
  const techSet = getTechSet(state);
  if (def.unlockMission && !isPresetMissionUnlocked(state, def.unlockMission)) {
    return fail(state, `Complete mission "${getMissionTitle(def.unlockMission)}" to unlock ${def.name}.`);
  }
  if (def.reqTech && !techSet.has(def.reqTech)) return fail(state, `Requires tech: ${TECHS[def.reqTech].name}`);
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
  };
  state.rockets.push(newRocket);
  return ok(state, `Assembled ${newRocket.name}!`, 'build');
}

export function assembleModularRocket(state, { name, topId, upperId, coreId, sideId, unlockMission }) {
  if (unlockMission && !isPresetMissionUnlocked(state, unlockMission)) {
    return fail(state, `Complete mission "${getMissionTitle(unlockMission)}" to unlock this preset.`);
  }
  const stack = { topId, upperId: upperId || 'upper_none', coreId, sideId: sideId || 'side_none' };
  const top = VAB_TOPS[stack.topId];
  const upper = VAB_UPPERS[stack.upperId];
  const core = VAB_CORES[stack.coreId];
  const side = VAB_SIDES[stack.sideId];
  if (!top || !upper || !core || !side) return fail(state, 'Invalid modular stack parts.');

  const techSet = getTechSet(state);
  for (const part of [top, upper, core, side]) {
    if (part.reqTech && !techSet.has(part.reqTech)) {
      return fail(state, `Part ${part.name} requires ${TECHS[part.reqTech].name}.`);
    }
    if (part.reqPadLevel && (state.hq.launch_pad || 1) < part.reqPadLevel) {
      return fail(state, `${part.name} requires Launch Complex Lv.${part.reqPadLevel}.`);
    }
  }

  const evalStack = evaluateModularStack(stack, 0, null, techSet, 1.0);
  const cap = getHqCapacity(state, 'hangar');
  const earthFleet = state.rockets.filter((r) => r.location === 'earth').length;
  if (earthFleet >= cap) return fail(state, `Earth Hangar full (${cap}). Upgrade Hangar or launch/retire a ship.`);
  if (state.credits < evalStack.totalCost) return fail(state, `Need $${evalStack.totalCost.toLocaleString()} to assemble stack.`);

  state.credits -= evalStack.totalCost;
  const label = (name && name.trim()) || (top.kind === 'craft' ? `${top.name.split(' ')[0]} Stack` : `${core.name.split(' ')[0]} Lifter`);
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
  };
  state.rockets.push(rocket);
  return ok(state, `Rolled out ${rocket.name} ($${evalStack.totalCost.toLocaleString()})!`, 'build');
}

export function saveCustomBlueprint(state, { name, topId, upperId, coreId, sideId }) {
  if (!state.customBlueprints) state.customBlueprints = [];
  if (state.customBlueprints.length >= 6) return fail(state, 'Blueprint bay full (6 max). Delete one first.');
  if (!VAB_TOPS[topId] || !VAB_CORES[coreId] || !VAB_UPPERS[upperId || 'upper_none'] || !VAB_SIDES[sideId || 'side_none']) {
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

export function buildShipyardVessel(state, worldId, vesselTypeId) {
  const st = state.stations && state.stations[worldId];
  if (!st || !(st.modules && st.modules.drydock >= 1)) {
    return fail(state, 'Berth an Orbital Spacedock Truss (Fairing L) at this station first.');
  }
  const def = ROCKETS[vesselTypeId];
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
  for (const [resId, rawNeed] of Object.entries(def.shipyardBuild)) {
    const need = perks.shipyardCostMult < 1 ? Math.max(1, Math.round(rawNeed * perks.shipyardCostMult)) : rawNeed;
    if ((st.inventory[resId] || 0) < need) {
      return fail(state, `Need ${need} ${RESOURCES[resId].name} at ${st.name}.`);
    }
  }
  for (const [resId, rawNeed] of Object.entries(def.shipyardBuild)) {
    const need = perks.shipyardCostMult < 1 ? Math.max(1, Math.round(rawNeed * perks.shipyardCostMult)) : rawNeed;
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
  };
  state.rockets.push(vessel);
  st.assemblyUntil = Date.now() + 10000;
  state.stats.orbitalShipsBuilt = (state.stats.orbitalShipsBuilt || 0) + 1;
  pushEvent(state, { type: 'stationAssemble', worldId });
  evaluateContracts(state);
  return ok(state, `Orbital Shipyard completed ${vessel.name} at ${st.name}!`, 'fanfare');
}

export function retireRocket(state, rocketId) {
  const idx = state.rockets.findIndex((x) => x.id === rocketId);
  if (idx === -1) return fail(state, 'Rocket not found.');
  const r = state.rockets[idx];
  if (r.status === 'flying') return fail(state, 'Cannot retire a rocket while in flight.');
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
      const def = ROCKETS[r.typeId];
      refund = Math.round(((def && def.cost) || 15000) * 0.35);
    }
    if (r.fuelLoaded > 0) {
      state.earthInventory.fuel = (state.earthInventory.fuel || 0) + Math.floor(r.fuelLoaded);
    }
    state.credits += refund;
  }
  state.rockets.splice(idx, 1);
  return ok(state, `Retired ${r.name}${refund > 0 ? ` (+$${refund.toLocaleString()} salvage)` : ''}.`);
}

export function refurbishRocket(state, rocketId) {
  const r = state.rockets.find((x) => x.id === rocketId);
  if (!r) return fail(state, 'Rocket not found.');
  const def = ROCKETS[r.typeId];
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
  const def = ROCKETS[r.typeId];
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
    const st = state.stations && state.stations[wId];
    if (!st) return fail(state, 'Station not found.');
    const avail = Math.floor(st.fuel || 0);
    const take = Math.min(needed, avail);
    if (take <= 0) return fail(state, 'No propellant in station cryo tank.');
    st.fuel -= take;
    r.fuelLoaded = (r.fuelLoaded || 0) + take;
    return ok(state, `Refueled +${take} fuel from ${st.name}.`);
  }

  const outpost = state.outposts[r.location];
  if (!outpost) return fail(state, 'No outpost at rocket location.');
  if (!(outpost.modules.landing_pad >= 1)) return fail(state, 'Build a Landing Pad at this outpost to refuel.');
  const avail = Math.floor(outpost.inventory.fuel || 0);
  const take = Math.min(needed, avail);
  if (take <= 0) return fail(state, 'No local ISRU fuel available.');
  outpost.inventory.fuel -= take;
  r.fuelLoaded = (r.fuelLoaded || 0) + take;
  return ok(state, `Refueled +${take} ISRU fuel onto ${r.name}.`);
}

export function transferStationFuel(state, worldId, rocketId, amount) {
  const st = state.stations && state.stations[worldId];
  const r = state.rockets.find((x) => x.id === rocketId && x.location === `station:${worldId}` && x.status === 'ready');
  if (!st || !r) return fail(state, 'No ready rocket docked at this station.');
  const def = ROCKETS[r.typeId];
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
  const def = ROCKETS[r.typeId] || ROCKETS.scout_1;
  const stack = r.stack || null;
  const techSet = getTechSet(state);
  const stackEval = stack ? evaluateModularStack(stack, 0, null, techSet, 1.0) : null;
  const maxCrew = stackEval ? stackEval.crewCap : def.crewCap;
  const originLoc = r.location;
  const originW = worldIdFromLoc(originLoc);

  if (missionType === 'return') {
    targetWorldId = 'earth';
  }
  if (!WORLDS[targetWorldId]) return fail(state, 'Unknown destination.');
  if (!isWorldUnlocked(targetWorldId, techSet)) {
    return fail(state, `${WORLDS[targetWorldId].name} requires Deep Space tech first.`);
  }
  if (!Array.isArray(crewIds)) crewIds = [];
  if (new Set(crewIds).size !== crewIds.length) return fail(state, 'Duplicate crew selected.');
  const perksForLaunch = getAgencyStaffPerks(state);
  for (const cid of crewIds) {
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
  if (crewIds.length > maxCrew) {
    return fail(state, `${r.name} supports max ${maxCrew} astronaut(s).`);
  }
  if (missionType === 'orbit') {
    if (!satelliteId || !SATELLITES[satelliteId]) return fail(state, 'Choose a satellite to deploy.');
    const satDef = SATELLITES[satelliteId];
    if (satDef.reqTech && !techSet.has(satDef.reqTech)) return fail(state, `Requires ${TECHS[satDef.reqTech].name}.`);
    if (state.credits < satDef.cost) return fail(state, `Need $${satDef.cost.toLocaleString()} for ${satDef.name}.`);
  }
  if (missionType === 'station_core') {
    if (!techSet.has('tech_orbital_stations')) return fail(state, 'Research Orbital Stations & Depots first.');
    if (state.stations && state.stations[targetWorldId]) return fail(state, `${WORLDS[targetWorldId].shortName} already has a station.`);
    if (state.credits < STATION_CORE_COST.credits) return fail(state, `Need $${STATION_CORE_COST.credits.toLocaleString()} for Station Core.`);
  }

  const effStationMod = stationModuleId ? STATION_PAYLOAD_MODULES[stationModuleId] : null;
  if (missionType === 'station_module' || effStationMod) {
    if (!effStationMod) return fail(state, 'Select a Station Module payload.');
    if (effStationMod.reqTech && !techSet.has(effStationMod.reqTech)) {
      return fail(state, `Requires ${TECHS[effStationMod.reqTech].name}.`);
    }
    const tgtSt = state.stations && state.stations[targetWorldId];
    if (effStationMod.isCore && tgtSt) {
      return fail(state, `${WORLDS[targetWorldId].shortName} already has a Gateway Core.`);
    }
    if (!effStationMod.isCore && !tgtSt) {
      return fail(state, `Deploy Gateway Core Node at ${WORLDS[targetWorldId].shortName} first.`);
    }
    if (effStationMod.reqMod && !(tgtSt?.modules?.[effStationMod.reqMod] >= 1)) {
      return fail(state, `Berth PPE Solar & Ion Truss at ${WORLDS[targetWorldId].shortName} Station first.`);
    }
    if (effStationMod.modKey && tgtSt && (tgtSt.modules[effStationMod.modKey] || 0) >= (effStationMod.maxLevel || 5)) {
      return fail(state, `${effStationMod.name} is already at max count on ${tgtSt.name}.`);
    }
    if (state.credits < effStationMod.cost) {
      return fail(state, `Need $${effStationMod.cost.toLocaleString()} for ${effStationMod.name}.`);
    }
  }

  if (missionType === 'dock') {
    const tgtSt = state.stations && state.stations[targetWorldId];
    if (!tgtSt && !(effStationMod && effStationMod.isCore)) {
      return fail(state, `Deploy an Orbital Station at ${WORLDS[targetWorldId].shortName} first.`);
    }
    if (tgtSt) {
      const dockedCount = state.rockets.filter((x) => x.location === `station:${targetWorldId}`).length;
      const maxBerths = getStationBerths(tgtSt);
      if (dockedCount >= maxBerths) {
        return fail(state, `${tgtSt.name} docking berths full (${dockedCount}/${maxBerths}).`);
      }
    }
  }

  const cleanCargo = {};
  const srcInv = originLoc === 'earth'
    ? state.earthInventory
    : isStationLoc(originLoc)
      ? (state.stations[originW] && state.stations[originW].inventory)
      : (state.outposts[originLoc] && state.outposts[originLoc].inventory);
  if (!srcInv) return fail(state, 'Source inventory unavailable.');
  for (const [resId, qty] of Object.entries(cargo || {})) {
    const n = Math.floor(qty || 0);
    if (!(n > 0)) continue;
    if (resId !== 'fuel' && !RESOURCES[resId]) continue;
    if (isStationLoc(originLoc) && resId === 'fuel') {
      if ((state.stations[originW].fuel || 0) < n) return fail(state, 'Not enough fuel in station.');
    } else if ((srcInv[resId] || 0) < n) {
      return fail(state, `Not enough ${RESOURCES[resId].name} at ${WORLDS[originW].shortName}.`);
    }
    cleanCargo[resId] = n;
  }

  if (missionType === 'land' && crewIds.length > 0) {
    const existing = state.outposts[targetWorldId];
    const beds = existing ? getOutpostBeds(existing) : 2;
    const currentCrew = existing ? getWorldCrew(state, targetWorldId, true).length : 0;
    if (currentCrew + crewIds.length > beds && (cleanCargo.module_kit || 0) === 0) {
      return fail(state, `Not enough Habitat beds at ${WORLDS[targetWorldId].shortName} (${currentCrew}/${beds}). Pack a Module Kit or expand Habitat.`);
    }
  }

  const targetLoc = (missionType === 'dock' || missionType === 'station_core' || missionType === 'station_module')
    ? `station:${targetWorldId}`
    : (missionType === 'return' ? 'earth' : targetWorldId);

  const payloadMass = calcPayloadMass(
    cleanCargo,
    missionType === 'orbit' ? satelliteId : null,
    crewIds.length,
    missionType === 'station_core',
    effStationMod ? effStationMod.id : null
  );
  const fuelNeeded = Math.floor(fuelUnits);

  const leoStation = state.stations && state.stations.earth;
  const usePitstop = Boolean(!stack && leoPitstop && originLoc === 'earth' && targetWorldId !== 'earth' && leoStation);
  const padDiscount = (!isStationLoc(originLoc) && originLoc !== 'earth' && (state.outposts[originLoc]?.modules.landing_pad || 0) >= 3)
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
  });
  if (!plan.valid) return fail(state, plan.reason);

  const staticFireCost = (staticFire && originLoc === 'earth') ? 3000 : 0;
  const satCost = missionType === 'orbit' ? SATELLITES[satelliteId].cost : 0;
  const coreCost = missionType === 'station_core' ? STATION_CORE_COST.credits : 0;
  const modCost = effStationMod ? effStationMod.cost : 0;

  const inTank = Math.floor(r.fuelLoaded || 0);
  const extraFuelNeeded = Math.max(0, fuelNeeded - inTank);
  const excessInTank = Math.max(0, inTank - fuelNeeded);
  const cargoFuel = cleanCargo.fuel || 0;
  const totalSrcFuelNeeded = extraFuelNeeded + cargoFuel;
  const srcFuel = isStationLoc(originLoc) ? Math.floor(state.stations[originW].fuel || 0) : Math.floor(srcInv.fuel || 0);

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

  // Evaluate launch reliability, Squad Synergies, & recoverable malfunction roll
  const crewObjs = crewIds.map((id) => state.astronauts.find((a) => a.id === id)).filter(Boolean);
  const synergies = evaluateSquadSynergies(crewObjs);
  let reliability = calcLaunchReliability(state, crewIds, staticFire);
  if (synergies.some((s) => s.id === 'ironclad')) reliability = Math.min(99.5, reliability + 2);
  let flightDur = plan.durationDays * (crewObjs.length > 0 ? perksForLaunch.transitTimeMult : 1.0);
  if (Math.random() * 100 > reliability) {
    if (crewObjs.some((a) => a.role === 'engineer')) {
      pushEvent(state, { type: 'toast', level: 'good', message: `🔧 In-Flight Repair averted a valve anomaly on ${r.name}!` });
    } else {
      flightDur *= 1.15;
      pushEvent(state, { type: 'toast', level: 'warn', message: `⚠️ Minor valve anomaly on ${r.name}: +15% transit time.` });
    }
  }

  let recoveryCredit = 0;
  if (stack && originLoc === 'earth') {
    const core = VAB_CORES[stack.coreId];
    const side = VAB_SIDES[stack.sideId || 'side_none'];
    if (core && core.reusable) recoveryCredit += core.recoveryCredit || 0;
    if (side && side.reusable) recoveryCredit += side.recoveryCredit || 0;
    if (recoveryCredit > 0) {
      recoveryCredit += perksForLaunch.recoveryBonus || 0;
      state.credits += recoveryCredit;
      state.stats.totalCreditsEarned += recoveryCredit;
    }
  }

  if (isStationLoc(originLoc)) {
    state.stations[originW].fuel = Math.max(0, (state.stations[originW].fuel || 0) - extraFuelNeeded + excessInTank);
  } else {
    srcInv.fuel = Math.max(0, (srcInv.fuel || 0) - extraFuelNeeded + excessInTank);
  }
  r.fuelLoaded = 0;

  if (usePitstop && plan.pitstopFuelUsed > 0) {
    leoStation.fuel = Math.max(0, (leoStation.fuel || 0) - plan.pitstopFuelUsed);
  }

  for (const [resId, qty] of Object.entries(cleanCargo)) {
    if (isStationLoc(originLoc) && resId === 'fuel') {
      state.stations[originW].fuel = Math.max(0, (state.stations[originW].fuel || 0) - qty);
    } else {
      srcInv[resId] = Math.max(0, (srcInv[resId] || 0) - qty);
    }
  }
  for (const cid of crewIds) {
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
    isCapsule: Boolean(def.isCapsule || (stack && VAB_TOPS[stack.topId]?.craftTypeId?.endsWith('_pod'))),
    missionType,
    originLoc,
    originWorldId: originW,
    targetLoc,
    targetWorldId,
    satelliteId: missionType === 'orbit' ? satelliteId : null,
    stationModuleId: effStationMod ? effStationMod.id : null,
    cargo: cleanCargo,
    crewIds: [...crewIds],
    fuelOnArrival: plan.fuelRemainingOnArrival,
    progress: 0,
    durationDays: Math.max(0.02, flightDur),
    arrivalSlowed: false,
  };
  state.flights.push(flight);
  state.trackedFlightId = flight.id;

  pushEvent(state, { type: 'launchAnim', worldId: originW, rocketTypeId: r.typeId });
  pushEvent(state, { type: 'sfx', sfx: 'launch' });
  const recNote = recoveryCredit > 0 ? ` (+$${recoveryCredit.toLocaleString()} booster recovery)` : '';
  const modNote = effStationMod ? ` w/ ${effStationMod.name}` : '';
  return ok(state, `Liftoff! ${r.name}${modNote} → ${WORLDS[targetWorldId].shortName}.${recNote}`, null);
}

export function buyMarketItem(state, resourceId, qty = 1) {
  const def = RESOURCES[resourceId];
  if (!def || !def.buyPrice) return fail(state, 'Item not sold on Earth market.');
  const techSet = getTechSet(state);
  if (def.reqTech && !techSet.has(def.reqTech)) return fail(state, `Requires ${TECHS[def.reqTech].name}.`);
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
  state.earthInventory[resourceId] = (state.earthInventory[resourceId] || 0) + buyQty;
  return ok(state, `Purchased ${buyQty} ${def.name}.`);
}

export function sellMarketItem(state, resourceId, qty = 1) {
  const def = RESOURCES[resourceId];
  if (!def) return fail(state, 'Unknown item.');
  const avail = Math.floor(state.earthInventory[resourceId] || 0);
  const reqN = Math.floor(Number(qty));
  if (!Number.isFinite(reqN) || reqN < 1) return fail(state, 'Invalid quantity.');
  const n = Math.min(avail, reqN);
  if (n <= 0) return fail(state, `No ${def.name} in Earth warehouse.`);
  const unitPrice = getEffectiveSellPrice(state, resourceId);
  const earned = unitPrice * n;
  state.earthInventory[resourceId] -= n;
  state.credits += earned;
  state.stats.totalCreditsEarned += earned;
  state.stats.resourceSold[resourceId] = (state.stats.resourceSold[resourceId] || 0) + n;
  if (def.scienceYield) state.science += def.scienceYield * n;
  evaluateContracts(state);
  return ok(state, `Sold ${n} ${def.name} for $${earned.toLocaleString()}!`, 'fanfare');
}

export function sellAllExports(state) {
  let totalEarned = 0;
  let soldAny = false;
  for (const [resId, qty] of Object.entries(state.earthInventory)) {
    const def = RESOURCES[resId];
    if (!def || (def.category !== 'ore' && def.category !== 'science')) continue;
    const n = Math.floor(qty || 0);
    if (!(n > 0)) continue;
    if (resId !== 'fuel' && !RESOURCES[resId]) continue;
    state.earthInventory[resId] -= n;
    totalEarned += getEffectiveSellPrice(state, resId) * n;
    state.stats.resourceSold[resId] = (state.stats.resourceSold[resId] || 0) + n;
    if (def.scienceYield) state.science += def.scienceYield * n;
    soldAny = true;
  }
  if (!soldAny) return fail(state, 'No export ores or samples in Earth warehouse.');
  state.credits += totalEarned;
  state.stats.totalCreditsEarned += totalEarned;
  evaluateContracts(state);
  return ok(state, `Exported cargo for $${totalEarned.toLocaleString()}!`, 'fanfare');
}

export function upgradeHqFacility(state, facilityId) {
  const def = HQ_FACILITIES[facilityId];
  if (!def) return fail(state, 'Unknown facility.');
  const cur = state.hq[facilityId] || 1;
  if (cur >= def.maxLevel) return fail(state, `${def.name} is already max level.`);
  const cost = def.costs[cur];
  if (state.credits < cost) return fail(state, `Need $${cost.toLocaleString()} Credits.`);
  state.credits -= cost;
  state.hq[facilityId] = cur + 1;
  return ok(state, `Upgraded ${def.name} to Lv.${cur + 1}!`, 'build');
}

export function buildOrUpgradeSlotModule(state, worldId, slotIndex, modId) {
  const outpost = state.outposts[worldId];
  if (!outpost || !Array.isArray(outpost.slots)) return fail(state, 'Land on this world first to establish an outpost.');
  const slot = outpost.slots[slotIndex];
  if (!slot) return fail(state, 'Invalid terrain plot.');
  if (!isSlotUnlocked(outpost, slotIndex)) return fail(state, 'Upgrade Landing Pad to Lv.2 to unlock frontier plots.');
  const def = OUTPOST_MODULES[modId];
  if (!def) return fail(state, 'Unknown module.');
  const techSet = getTechSet(state);
  if (def.reqTech && !techSet.has(def.reqTech)) return fail(state, `Requires ${TECHS[def.reqTech].name}.`);

  if (slot.plotType === 'pad_zone' && modId !== 'landing_pad') {
    return fail(state, 'The center Flat Landing Zone is reserved for the Landing Pad.');
  }
  if (modId === 'landing_pad' && slot.plotType !== 'pad_zone') {
    return fail(state, 'Landing Pad must be built on the center Flat Landing Zone.');
  }
  if (modId === 'solar_array' && slot.plotType === 'lava_tube') {
    return fail(state, 'Solar Arrays cannot generate power inside a Lava Tube.');
  }
  if (slot.level > 0 && slot.moduleId !== modId) {
    return fail(state, 'Plot occupied. Demolish first or upgrade existing module.');
  }
  if (slot.level >= def.maxLevel) return fail(state, `${def.name} is already at max level.`);

  const mult = slot.level === 0 ? 1 : slot.level;
  for (const [resId, qty] of Object.entries(def.cost)) {
    const need = qty * mult;
    if ((outpost.inventory[resId] || 0) < need) {
      return fail(state, `Need ${need} ${RESOURCES[resId].name} at ${outpost.name}.`);
    }
  }
  for (const [resId, qty] of Object.entries(def.cost)) {
    outpost.inventory[resId] -= qty * mult;
  }
  slot.moduleId = modId;
  slot.level += 1;
  if (modId === 'mine_rig' && !slot.mineResource) {
    slot.mineResource = outpost.mineResource || WORLDS[worldId].resources[0];
  }
  syncOutpostModules(outpost);
  evaluateContracts(state);
  return ok(state, `${slot.level === 1 ? 'Built' : 'Upgraded'} ${def.name} (Lv.${slot.level}) on Plot ${slotIndex + 1}!`, 'build');
}

// Backwards-compatible helper: auto-selects best matching empty or existing slot
export function buildOrUpgradeOutpostModule(state, worldId, modId) {
  const outpost = state.outposts[worldId];
  if (!outpost) return fail(state, 'Land on this world first to establish an outpost.');
  if (modId === 'landing_pad') return buildOrUpgradeSlotModule(state, worldId, 3, 'landing_pad');

  // Prefer existing slot of same module under max level
  const def = OUTPOST_MODULES[modId];
  const existing = outpost.slots.find((s) => s.moduleId === modId && s.level > 0 && s.level < def.maxLevel);
  if (existing) return buildOrUpgradeSlotModule(state, worldId, existing.index, modId);

  // Otherwise pick best empty unlocked terrain slot
  const preferred = modId === 'solar_array' ? ['ridge', 'vein', 'crater']
    : modId === 'habitat' || modId === 'storage_depot' ? ['lava_tube', 'ridge', 'vein', 'crater']
    : modId === 'sabatier_plant' ? ['crater', 'vein', 'ridge', 'lava_tube']
    : modId === 'refinery' ? ['vein', 'ridge', 'crater', 'lava_tube']
    : modId === 'greenhouse' ? ['ridge', 'lava_tube', 'vein', 'crater']
    : ['crater', 'vein', 'ridge', 'lava_tube'];

  const empties = outpost.slots.filter((s) => s.plotType !== 'pad_zone' && s.level === 0 && isSlotUnlocked(outpost, s.index));
  empties.sort((a, b) => preferred.indexOf(a.plotType) - preferred.indexOf(b.plotType));
  if (empties.length === 0) return fail(state, 'No empty terrain plots available. Upgrade Landing Pad or demolish a plot.');
  return buildOrUpgradeSlotModule(state, worldId, empties[0].index, modId);
}

export function demolishSlotModule(state, worldId, slotIndex) {
  const outpost = state.outposts[worldId];
  const slot = outpost && outpost.slots && outpost.slots[slotIndex];
  if (!slot || slot.level <= 0) return fail(state, 'Nothing built on this plot.');
  if (slot.plotType === 'pad_zone') return fail(state, 'Cannot demolish the central Landing Pad.');
  const def = OUTPOST_MODULES[slot.moduleId];
  const refundKits = Math.max(1, Math.floor(((def && def.cost.module_kit) || 1) * slot.level * 0.5));
  outpost.inventory.module_kit = (outpost.inventory.module_kit || 0) + refundKits;
  slot.moduleId = null;
  slot.level = 0;
  slot.mineProgress = 0;
  syncOutpostModules(outpost);
  return ok(state, `Cleared Plot ${slotIndex + 1} (refunded ${refundKits} Module Kit).`);
}

export function setSlotMineResource(state, worldId, slotIndex, resourceId) {
  const outpost = state.outposts[worldId];
  const world = WORLDS[worldId];
  const slot = outpost && outpost.slots && outpost.slots[slotIndex];
  if (!outpost || !world || !slot) return fail(state, 'Plot not found.');
  if (!world.resources.includes(resourceId)) return fail(state, 'Resource not found on this world.');
  slot.mineResource = resourceId;
  outpost.mineResource = resourceId;
  return ok(state, `Plot ${slotIndex + 1} Mining Rig set to ${RESOURCES[resourceId].name}.`);
}

export function setMineResource(state, worldId, resourceId) {
  const outpost = state.outposts[worldId];
  const world = WORLDS[worldId];
  if (!outpost || !world) return fail(state, 'Outpost not found.');
  if (!world.resources.includes(resourceId)) return fail(state, 'Resource not found on this world.');
  outpost.mineResource = resourceId;
  if (Array.isArray(outpost.slots)) {
    for (const s of outpost.slots) {
      if (s.moduleId === 'mine_rig') s.mineResource = resourceId;
    }
  }
  return ok(state, `Mining Rig set to ${RESOURCES[resourceId].name}.`);
}

export function upgradeStationModule(state, worldId, modId) {
  const st = state.stations && state.stations[worldId];
  if (!st) return fail(state, 'Station not deployed yet.');
  const def = STATION_MODULES[modId];
  if (!def) return fail(state, 'Unknown station module.');
  const cur = st.modules[modId] || 0;
  if (cur >= def.maxLevel) return fail(state, `${def.name} is at max level.`);

  const hasKit = (st.inventory.module_kit || 0) >= 1;
  const baseCredit = def.creditCost[Math.min(cur, def.creditCost.length - 1)] || 25000;
  const surcharge = (worldId === 'earth' || hasKit) ? 1.0 : 1.35;
  const cost = Math.round(baseCredit * surcharge);

  if (state.credits < cost) return fail(state, `Need $${cost.toLocaleString()} Credits.`);
  state.credits -= cost;
  if (hasKit) st.inventory.module_kit -= 1;
  st.modules[modId] = cur + 1;
  return ok(state, `Upgraded ${st.name} ${def.name} to Lv.${cur + 1}!`, 'build');
}

export function queueCraft(state, worldId, recipeId) {
  const outpost = state.outposts[worldId];
  const recipe = RECIPES[recipeId];
  if (!outpost || !recipe) return fail(state, 'Invalid crafting request.');
  const techSet = getTechSet(state);
  if (recipe.reqTech && !techSet.has(recipe.reqTech)) return fail(state, `Requires ${TECHS[recipe.reqTech].name}.`);
  if (!(outpost.modules[recipe.reqModule] >= 1)) {
    return fail(state, `Requires ${OUTPOST_MODULES[recipe.reqModule].name} at this outpost.`);
  }
  if (outpost.craftQueue.length >= 6) return fail(state, 'Crafting queue is full (6).');
  for (const [resId, qty] of Object.entries(recipe.inputs)) {
    if ((outpost.inventory[resId] || 0) < qty) {
      return fail(state, `Need ${qty} ${RESOURCES[resId].name}.`);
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
    roleId = cand.role;
    name = cand.name;
    trait = cand.trait || 'methodical';
    cost = cand.cost || 12000;
  } else {
    const mapped = roleOrCandId === 'director' || roleOrCandId === 'surgeon' ? 'commander' : roleOrCandId;
    roleId = ASTRONAUT_ROLES[mapped] ? mapped : 'engineer';
    cost = (ASTRONAUT_ROLES[roleId] && ASTRONAUT_ROLES[roleId].hireCost) || 12000;
    const used = new Set(state.astronauts.map((a) => a.name));
    name = ASTRONAUT_NAMES.find((n) => !used.has(n)) || `Spec. Crew #${state.astronauts.length + 1}`;
    if (roleOrCandId === 'surgeon') trait = 'minimalist';
  }

  const roleDef = ASTRONAUT_ROLES[roleId];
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
  return ok(state, `Recruited ${name} (${roleDef.name}${CREW_TRAITS[trait] ? ` · ${CREW_TRAITS[trait].name}` : ''})!`, 'fanfare');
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
  a.xp = Math.max(a.xp || 0, STAFF_LEVEL_XP[lv]);
  const role = ASTRONAUT_ROLES[a.role];
  const unlocked = role && role.unlocks ? role.unlocks[lv] : `Lv.${lv + 1}`;
  return ok(state, `${a.name} promoted to Lv.${lv + 1}! ${unlocked}`, 'fanfare');
}

export function assignAstronautJob(state, astroId, jobId) {
  const a = state.astronauts.find((x) => x.id === astroId);
  if (!a) return fail(state, 'Astronaut not found.');
  if (a.status !== 'idle') return fail(state, `${a.name} is busy right now.`);
  if (!['mine', 'craft', 'research', 'rest'].includes(jobId)) return fail(state, 'Invalid job.');
  a.job = jobId;
  return ok(state, `${a.name} assigned to ${jobId}.`);
}

export function startExpedition(state, worldId, siteId, astroId, useRover = false) {
  const outpost = state.outposts[worldId];
  const world = WORLDS[worldId];
  if (!outpost || !world) return fail(state, 'Establish an outpost first.');
  const discovered = state.discoveredSites[worldId] || [];
  if (!discovered.includes(siteId)) return fail(state, 'Scan this world from orbit to discover the site first.');
  if (state.expeditions.some((e) => e.worldId === worldId && e.siteId === siteId)) {
    return fail(state, 'An expedition is already active at this site.');
  }
  const site = (world.scanSites || []).find((s) => s.id === siteId);
  if (!site) return fail(state, 'Site not found.');
  let astro = astroId ? state.astronauts.find((a) => a.id === astroId && a.location === worldId && a.status === 'idle') : null;
  if (!astro) {
    // Prefer Pilots for faster expeditions
    const idles = state.astronauts.filter((a) => a.location === worldId && a.status === 'idle');
    idles.sort((a, b) => (a.role === 'pilot' ? -1 : 1) - (b.role === 'pilot' ? -1 : 1));
    astro = idles[0];
  }
  if (!astro) return fail(state, 'Select an idle astronaut at this outpost.');
  if (site.roverRequired && !useRover) return fail(state, `${site.name} requires a Surface Rover.`);
  if (useRover && (outpost.inventory.rover_unit || 0) < 1) return fail(state, 'No Surface Rover at this outpost.');
  if (useRover) outpost.inventory.rover_unit -= 1;

  astro.status = 'expedition';
  const pilotLv = astro.role === 'pilot' ? getStaffLevel(astro) : 0;
  const pilotMult = pilotLv >= 3 ? 0.45 : pilotLv === 2 ? 0.60 : pilotLv === 1 ? 0.75 : 1.0;
  const speedMult = (useRover ? 0.6 : 1.0) * pilotMult;
  state.expeditions.push({
    id: nextId(state, 'exp'),
    worldId,
    siteId: site.id,
    siteName: site.name,
    astronautId: astro.id,
    usedRover: useRover,
    progress: 0,
    durationDays: Math.max(0.6, site.durationDays * speedMult),
    samples: site.samples,
    ore: { ...site.ore },
  });
  return ok(state, `${astro.name} departed for ${site.name}${useRover ? ' by Rover' : ''}!`, 'launch');
}

export function startOrbitalScan(state, worldId) {
  const world = WORLDS[worldId];
  if (!world || world.isHome) return fail(state, 'Select an off-world body to scan.');
  if (state.activeScans[worldId]) return fail(state, 'Orbital scan already in progress.');
  const hasRecon = state.satellites.some(
    (s) => s.worldId === worldId && s.lifeRemaining > 0 && SATELLITES[s.typeId] && SATELLITES[s.typeId].scanPower > 0
  );
  if (!hasRecon) return fail(state, `Deploy a Recon Survey Sat in ${world.shortName} orbit first.`);
  const perks = getAgencyStaffPerks(state);
  state.activeScans[worldId] = { progress: 0, durationDays: Math.max(0.6, 1.5 / (perks.scanSpeedMult || 1)) };
  return ok(state, `Orbital surface scan initiated at ${world.shortName}!`);
}

export function unlockTech(state, techId) {
  const def = TECHS[techId];
  if (!def) return fail(state, 'Unknown technology.');
  if (state.unlockedTechs.includes(techId)) return fail(state, 'Already researched.');
  for (const req of def.requires) {
    if (!state.unlockedTechs.includes(req)) return fail(state, `Requires ${TECHS[req].name} first.`);
  }
  if (state.science < def.cost) return fail(state, `Need ${def.cost} ⚗️ Science.`);
  state.science -= def.cost;
  state.unlockedTechs.push(techId);
  evaluateContracts(state);
  seedInitialContracts(state);
  return ok(state, `Researched: ${def.name}!`, 'fanfare');
}

export function claimContract(state, contractId) {
  const idx = state.activeContracts.findIndex((c) => c.id === contractId);
  if (idx === -1) return fail(state, 'Contract not found.');
  const c = state.activeContracts[idx];
  if (!c.ready) return fail(state, 'Contract objectives not complete yet.');
  const perks = getAgencyStaffPerks(state);
  const pay = Math.round(c.rewardCredits * perks.contractPayMult);
  state.credits += pay;
  state.stats.totalCreditsEarned += pay;
  state.science += c.rewardScience;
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
  return ok(state, `Claimed $${pay.toLocaleString()} + ${c.rewardScience} ⚗️!`, 'fanfare');
}

export function configureAutoRoute(state, rocketId, targetWorldId, exportResource) {
  const techSet = getTechSet(state);
  const perks = getAgencyStaffPerks(state);
  if (!techSet.has('tech_auto_routes') && perks.maxCommander < 1) {
    return fail(state, 'Research Automated Logistics OR hire a Commander.');
  }
  const r = state.rockets.find((x) => x.id === rocketId);
  if (!r) return fail(state, 'Rocket not found.');
  const def = ROCKETS[r.typeId];
  if (!def || !def.reusable || def.isVacuumOnly || def.isVacuumLander || def.isCapsule) {
    return fail(state, 'Automated Earth routes require an Earth-capable reusable rocket (e.g. Selene, Ares, Titan).');
  }
  if (!targetWorldId) {
    r.autoRoute = null;
    return ok(state, `Cleared auto-route on ${r.name}.`);
  }
  const w = WORLDS[targetWorldId];
  if (!w) return fail(state, 'Unknown world.');
  const validRes = (exportResource && w.resources.includes(exportResource))
    ? exportResource
    : ((state.outposts[targetWorldId] && state.outposts[targetWorldId].mineResource) || w.resources[0]);
  r.autoRoute = { targetWorldId, exportResource: validRes || null };
  return ok(state, `${r.name} assigned to auto-route: Earth ↔ ${w.shortName} (${RESOURCES[validRes]?.name || 'auto'}).`);
}

export function isEmergencyGrantEligible(state) {
  const aliveSats = (state.satellites || []).filter((s) => s.lifeRemaining > 0).length;
  const hasActiveEarthRocket = (state.rockets || []).some((r) =>
    r.status === 'flying' ||
    (r.location === 'earth' && (r.stack || !(ROCKETS[r.typeId]?.isCapsule || ROCKETS[r.typeId]?.isVacuumLander)))
  );
  return state.credits < 15000 && !hasActiveEarthRocket && (aliveSats === 0);
}

export function claimEmergencyGrant(state) {
  if (!isEmergencyGrantEligible(state)) {
    return fail(state, 'Emergency Grant is only available when funds & Earth launch capability are depleted.');
  }
  state.credits += 45000;
  state.earthInventory.fuel = Math.max(state.earthInventory.fuel || 0, 36);
  return ok(state, 'Emergency Agency Grant approved: +$45,000 & 36 fuel!', 'fanfare');
}
