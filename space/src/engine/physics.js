// Multi-stage Tsiolkovsky delta-V, Liftoff TWR, Fairing/Co-Manifest & Live Flight Telemetry
import { RESOURCES, ROCKETS, SATELLITES, STATION_CORE_COST, evaluateSquadSynergies, getStaffLevel } from '../data/catalog.js';
import {
  STATION_PAYLOAD_MODULES,
  VAB_CORES,
  VAB_SIDES,
  VAB_TOPS,
  VAB_UPPERS,
} from '../data/parts.js';
import { WORLDS, getOrbitalLeg, getTransferWindow, isStationLoc, worldIdFromLoc } from '../data/worlds.js';

export const FUEL_UNIT_MASS = 0.25; // tons per unit of propellant
export const CREW_UNIT_MASS = 0.1;  // tons per astronaut (suit + seat)
const G0 = 9.81;

const hasOwn = (obj, key) => typeof key === 'string' && obj != null && Object.prototype.hasOwnProperty.call(obj, key);
const own = (obj, key) => (hasOwn(obj, key) ? obj[key] : undefined);
const nonNeg = (v) => (typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : 0);

export function calcCargoMass(cargoMap = {}) {
  if (!cargoMap || typeof cargoMap !== 'object') return 0;
  let total = 0;
  for (const [resId, qty] of Object.entries(cargoMap)) {
    if (typeof qty !== 'number' || !Number.isFinite(qty) || qty <= 0) continue;
    const def = own(RESOURCES, resId);
    if (def) total += def.mass * qty;
  }
  return round2(total);
}

export function calcPayloadMass(cargoMap = {}, satelliteId = null, crewCount = 0, includeStationCore = false, stationModuleId = null) {
  let total = calcCargoMass(cargoMap);
  const sat = own(SATELLITES, satelliteId);
  if (sat) {
    total += sat.mass;
  }
  const stMod = own(STATION_PAYLOAD_MODULES, stationModuleId);
  if (includeStationCore && !(stMod && stMod.isCore)) {
    total += STATION_CORE_COST.mass;
  }
  if (stMod) {
    total += stMod.mass;
  }
  total += nonNeg(crewCount) * CREW_UNIT_MASS;
  return round2(total);
}

export function getEffectiveIsp(isp, techSet) {
  const mult = techSet && techSet.has('tech_methalox_isp') ? 1.15 : 1.0;
  return isp * mult;
}

export function getPilotLaunchFuelMult(pilotLv = 0) {
  return pilotLv >= 5 ? 0.88 : pilotLv >= 3 ? 0.94 : pilotLv >= 2 ? 0.96 : 1.0;
}

function clampFuelMult(fuelMult) {
  if (typeof fuelMult === 'number' && Number.isFinite(fuelMult) && fuelMult > 0) {
    return Math.max(0.5, Math.min(1.0, fuelMult));
  }
  return 1.0;
}

export function calcLaunchReliability(state, crewIds = [], staticFire = false, perks = null) {
  const padLvl = (state && state.hq && state.hq.launch_pad) || 1;
  let rel = 88 + padLvl * 2;
  if (staticFire) rel += 6;
  const crewObjs = [];
  for (const cid of crewIds || []) {
    const a = typeof cid === 'object' && cid !== null
      ? cid
      : state && state.astronauts && state.astronauts.find((x) => x.id === cid);
    if (!a) continue;
    crewObjs.push(a);
    if (a.role === 'pilot' || a.role === 'engineer') rel += 1.5;
    if (a.trait === 'calm') rel += 3;
  }
  // Audit #4: Ironclad synergy (+2% launch reliability synced across UI & launch roll)
  if (evaluateSquadSynergies(crewObjs).some((s) => s.id === 'ironclad')) {
    rel += 2;
  }
  // Audit #9: Pilot Lv.2 Auto-Pilot Assist (+2% agency-wide launch reliability)
  const hasAutoPilot = (perks && typeof perks.autoPilotUnlocked === 'boolean')
    ? perks.autoPilotUnlocked
    : Boolean(state && Array.isArray(state.astronauts) && state.astronauts.some((a) => a && a.role === 'pilot' && getStaffLevel(a) >= 2));
  if (hasAutoPilot) {
    rel += 2;
  }
  return Math.max(85, Math.min(99.5, Math.round(rel * 10) / 10));
}

export function calcRocketDeltaV(rocketDef, payloadMass, fuelUnits, techSet, fuelMult = 1.0) {
  if (!rocketDef) return 0;
  if (typeof payloadMass !== 'number' || !Number.isFinite(payloadMass) || typeof fuelUnits !== 'number' || !Number.isFinite(fuelUnits)) {
    return 0;
  }
  const isp = getEffectiveIsp(nonNeg(rocketDef.isp), techSet);
  const dry = nonNeg(rocketDef.dryMass) + Math.max(0, payloadMass);
  const effMult = clampFuelMult(fuelMult);
  const propMass = (Math.max(0, fuelUnits) * FUEL_UNIT_MASS) / effMult;
  if (propMass <= 0 || dry <= 0 || isp <= 0) return 0;
  return Math.round(isp * G0 * Math.log((dry + propMass) / dry));
}

export function calcRequiredFuelUnits(rocketDef, payloadMass, targetDv, techSet, fuelMult = 1.0) {
  if (!rocketDef) return 0;
  if (targetDv === Infinity || payloadMass === Infinity) return Number.MAX_SAFE_INTEGER;
  if (typeof targetDv !== 'number' || !Number.isFinite(targetDv) || typeof payloadMass !== 'number' || !Number.isFinite(payloadMass)) {
    return 0;
  }
  const isp = getEffectiveIsp(nonNeg(rocketDef.isp), techSet);
  const dry = nonNeg(rocketDef.dryMass) + Math.max(0, payloadMass);
  const effMult = clampFuelMult(fuelMult);
  const dv = Math.max(0, targetDv);
  if (dv <= 0 || dry <= 0 || isp <= 0) return 0;
  const ratio = Math.exp(dv / (isp * G0));
  if (!Number.isFinite(ratio)) return Number.MAX_SAFE_INTEGER;
  const needed = Math.ceil((dry * (ratio - 1) * effMult) / FUEL_UNIT_MASS);
  return (!Number.isFinite(needed) || needed > Number.MAX_SAFE_INTEGER) ? Number.MAX_SAFE_INTEGER : Math.max(0, needed);
}

export function calcFuelLeftAfterBurn(rocketDef, payloadMass, startFuelUnits, burnDv, techSet, fuelMult = 1.0) {
  if (!rocketDef) return 0;
  if (
    typeof burnDv !== 'number' || !Number.isFinite(burnDv) ||
    typeof payloadMass !== 'number' || !Number.isFinite(payloadMass) ||
    typeof startFuelUnits !== 'number' || !Number.isFinite(startFuelUnits)
  ) {
    return 0;
  }
  const isp = getEffectiveIsp(nonNeg(rocketDef.isp), techSet);
  const dry = nonNeg(rocketDef.dryMass) + Math.max(0, payloadMass);
  const wet = dry + Math.max(0, startFuelUnits) * FUEL_UNIT_MASS;
  const effMult = clampFuelMult(fuelMult);
  const dv = Math.max(0, burnDv);
  if (isp <= 0 || dry <= 0) return 0;
  const ratio = Math.exp(dv / (isp * G0));
  if (!Number.isFinite(ratio)) return 0;
  const effRatio = 1 + (ratio - 1) * effMult;
  const postMass = wet / effRatio;
  const left = Math.floor(Math.max(0, postMass - dry) / FUEL_UNIT_MASS);
  return Number.isFinite(left) ? left : 0;
}

export function getStackParts(stack) {
  if (!stack || typeof stack !== 'object') return null;
  const top = own(VAB_TOPS, stack.topId);
  const upper = own(VAB_UPPERS, stack.upperId) || VAB_UPPERS.upper_none;
  const core = own(VAB_CORES, stack.coreId);
  const side = own(VAB_SIDES, stack.sideId) || VAB_SIDES.side_none;
  if (!top || !core) return null;
  return { top, upper, core, side };
}

export function getStackCoManifestSize(stack) {
  const parts = getStackParts(stack);
  if (!parts) return 0;
  if (!parts.upper.supportsCoManifest || !parts.top.coManifestSize) return 0;
  return Math.min(parts.top.coManifestSize, parts.upper.maxCoManifestSize || 0);
}

// Sequential multi-stage Tsiolkovsky calculation with fairing jettison mass drop & liftoff TWR
export function evaluateModularStack(stack, payloadMass = 0, totalFuelOverride = null, techSet = null, gravityG = 1.0, fuelMult = 1.0) {
  const parts = getStackParts(stack);
  if (!parts) return null;
  const { top, upper, core, side } = parts;
  const effMult = clampFuelMult(fuelMult);
  const safeGravity = (typeof gravityG === 'number' && Number.isFinite(gravityG) && gravityG > 0) ? gravityG : 1.0;

  const stage1MaxFuel = core.maxFuelUnits + side.maxFuelUnits;
  const stage2MaxFuel = upper.maxFuelUnits;
  const topMaxFuel = top.maxFuelUnits || 0;
  const maxFuelUnits = stage1MaxFuel + stage2MaxFuel + topMaxFuel;
  const stage1Dry = core.dryMass + side.dryMass;
  const upperDry = upper.dryMass;
  const topDry = top.dryMass + (top.shroudMass || 0);
  const totalThrustKn = core.thrustKn + side.thrustKn;
  const totalCost = top.cost + upper.cost + core.cost + side.cost;
  const recoverySavings = (core.reusable ? core.recoveryCredit : 0) + (side.reusable ? side.recoveryCredit : 0);
  const coManifestSize = getStackCoManifestSize(stack);
  // Universal Stage Adapter carries co-manifested station modules below the capsule!
  const coManifestMassBonus = coManifestSize === 2 ? 3.6 : coManifestSize === 1 ? 1.8 : 0;

  // Reject non-finite payloadMass (Infinity / NaN) with zeroed delta-V & TWR instead of collapsing to 0t
  if (typeof payloadMass !== 'number' || !Number.isFinite(payloadMass)) {
    return {
      parts,
      totalDv: 0,
      stage1Dv: 0,
      stage2Dv: 0,
      craftDv: 0,
      twr: 0,
      minTwrOk: false,
      totalWetMass: round2(stage1Dry + upperDry + topDry),
      totalThrustKn,
      maxFuelUnits,
      stage1MaxFuel,
      stage2MaxFuel,
      topMaxFuel,
      topFuel: 0,
      maxPayload: round2(top.maxPayload + coManifestMassBonus),
      crewCap: top.crewCap || 0,
      fairingSize: top.fairingSize || 0,
      coManifestSize,
      totalCost,
      recoverySavings,
      reqPadLevel: Math.max(top.reqPadLevel || 1, core.reqPadLevel || 1),
    };
  }

  const safePayload = Math.max(0, payloadMass);
  // Null/undefined override means full tanks; an explicit non-finite override (e.g. NaN/Infinity) yields 0 fuel
  const hasExplicitFuelOverride = totalFuelOverride !== null && totalFuelOverride !== undefined;
  const useFuel = !hasExplicitFuelOverride
    ? maxFuelUnits
    : (typeof totalFuelOverride === 'number' && Number.isFinite(totalFuelOverride)
      ? Math.min(maxFuelUnits, Math.max(0, totalFuelOverride))
      : 0);

  // Allocate fuel proportionally across stages so slider 0..max scales smoothly
  const frac = maxFuelUnits > 0 ? useFuel / maxFuelUnits : 0;
  const stage1Fuel = Math.round(stage1MaxFuel * frac);
  const stage2Fuel = Math.round(stage2MaxFuel * frac);
  const topFuel = Math.max(0, useFuel - stage1Fuel - stage2Fuel);

  const stage1PropMass = stage1Fuel * FUEL_UNIT_MASS;
  const stage2PropMass = stage2Fuel * FUEL_UNIT_MASS;
  const topPropMass = topFuel * FUEL_UNIT_MASS;

  const totalWetMass = stage1Dry + upperDry + topDry + stage1PropMass + stage2PropMass + topPropMass + safePayload;
  const twr = totalWetMass > 0 ? round2(totalThrustKn / (totalWetMass * G0 * safeGravity)) : 99;
  const minTwrOk = twr >= 1.15;

  // Stage 1 effective thrust-weighted Isp
  const s1IspRaw = totalThrustKn > 0
    ? (core.thrustKn * core.isp + side.thrustKn * side.isp) / totalThrustKn
    : core.isp;
  const s1Isp = getEffectiveIsp(s1IspRaw, techSet);
  const s1AfterBurn = Math.max(0.1, totalWetMass - stage1PropMass);
  const stage1Dv = stage1PropMass > 0 ? Math.round(s1Isp * G0 * Math.log(1 + (stage1PropMass / effMult) / s1AfterBurn)) : 0;

  // Stage 2 (drops Stage 1 dry mass, side boosters & fairing shroud!)
  const s2DryMass = upperDry + top.dryMass + topPropMass + safePayload;
  const s2Isp = upper.isp > 0 ? getEffectiveIsp(upper.isp, techSet) : 0;
  const stage2Dv = stage2PropMass > 0 && s2Isp > 0 && s2DryMass > 0 ? Math.round(s2Isp * G0 * Math.log(1 + (stage2PropMass / effMult) / s2DryMass)) : 0;

  // Top spacecraft internal service module / descent stage
  const cDryMass = top.dryMass + safePayload;
  const cIsp = top.isp > 0 ? getEffectiveIsp(top.isp, techSet) : 0;
  const craftDv = topPropMass > 0 && cIsp > 0 && cDryMass > 0 ? Math.round(cIsp * G0 * Math.log(1 + (topPropMass / effMult) / cDryMass)) : 0;

  return {
    parts,
    totalDv: stage1Dv + stage2Dv + craftDv,
    stage1Dv,
    stage2Dv,
    craftDv,
    twr,
    minTwrOk,
    totalWetMass: round2(totalWetMass),
    totalThrustKn,
    maxFuelUnits,
    stage1MaxFuel,
    stage2MaxFuel,
    topMaxFuel,
    topFuel,
    maxPayload: round2(top.maxPayload + coManifestMassBonus),
    crewCap: top.crewCap || 0,
    fairingSize: top.fairingSize || 0,
    coManifestSize,
    totalCost,
    recoverySavings,
    reqPadLevel: Math.max(top.reqPadLevel || 1, core.reqPadLevel || 1),
  };
}

export function evaluateFlightPlan({
  rocketDef,
  stack = null,
  originLoc = null,
  originWorldId = 'earth',
  targetLoc = null,
  targetWorldId = 'earth',
  missionType,
  payloadMass,
  fuelUnits,
  techSet,
  leoPitstop = false,
  leoStationFuel = 0,
  padDiscount = 1.0,
  satelliteId = null,
  stationModuleId = null,
  gameDay = null,
  pilotLv = 0,
  launchFuelMult = null,
} = {}) {
  const emptyTw = { hasWindow: false, status: 'always', dvMult: 1.0, label: 'Anytime', nextInDays: 0 };
  if (typeof payloadMass !== 'number' || !Number.isFinite(payloadMass) || typeof fuelUnits !== 'number' || !Number.isFinite(fuelUnits)) {
    return {
      valid: false,
      status: 'invalid_input',
      reason: 'Invalid payload or fuel value.',
      deltaV: 0,
      requiredDv: 0,
      durationDays: 1,
      payloadMass: 0,
      maxPayload: (rocketDef && rocketDef.maxPayload) || 0,
      transferWindow: emptyTw,
    };
  }

  const effOrigin = originLoc || originWorldId || 'earth';
  const effOriginW = worldIdFromLoc(effOrigin);
  const effTargetW = worldIdFromLoc(targetLoc || targetWorldId || 'earth');
  const origin = own(WORLDS, effOriginW);
  const target = own(WORLDS, effTargetW);
  const safePayloadMass = nonNeg(payloadMass);
  const safeFuelUnits = nonNeg(fuelUnits);
  const safePadDiscount = (typeof padDiscount === 'number' && Number.isFinite(padDiscount) && padDiscount > 0) ? padDiscount : 1.0;
  const safeLeoStationFuel = nonNeg(leoStationFuel);
  const safePilotLv = (typeof pilotLv === 'number' && Number.isFinite(pilotLv) && pilotLv > 0) ? pilotLv : 0;
  const safeGameDay = (typeof gameDay === 'number' && Number.isFinite(gameDay)) ? gameDay : null;

  const invalid = (reason, status = 'invalid') => ({
    valid: false,
    status,
    reason,
    deltaV: 0,
    requiredDv: 0,
    durationDays: 1,
    payloadMass: safePayloadMass,
    maxPayload: (rocketDef && rocketDef.maxPayload) || 0,
    transferWindow: emptyTw,
  });
  if ((!rocketDef && !stack) || !origin || !target) {
    return invalid('Select valid rocket and world.');
  }

  const effFuelMult = (typeof launchFuelMult === 'number' && Number.isFinite(launchFuelMult) && launchFuelMult > 0)
    ? clampFuelMult(launchFuelMult)
    : getPilotLaunchFuelMult(safePilotLv);

  let effTarget = targetLoc;
  if (!effTarget) {
    if (missionType === 'dock' || missionType === 'station_core' || missionType === 'station_module') {
      effTarget = `station:${effTargetW}`;
    } else if (missionType === 'return') {
      effTarget = 'earth';
    } else {
      effTarget = effTargetW;
    }
  }

  // Enforce Atmospheric / Vacuum Hull Boundaries for persistent spacecraft
  if (!stack && rocketDef) {
    if (effOrigin === 'earth' && (rocketDef.isCapsule || rocketDef.isVacuumLander)) {
      return {
        valid: false,
        status: 'needs_booster',
        reason: 'Returned spacecraft needs a VAB booster to launch from Earth (Retire/Salvage in Hangar).',
        deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass: safePayloadMass, maxPayload: rocketDef.maxPayload, transferWindow: emptyTw,
      };
    }
    if (rocketDef.isVacuumOnly && (missionType === 'land' || (missionType === 'return' && !isStationLoc(effTarget)))) {
      return {
        valid: false,
        status: 'vacuum_only',
        reason: 'Vacuum-only vessel lacks heatshield & landing legs — dock at an Orbital Station!',
        deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass: safePayloadMass, maxPayload: rocketDef.maxPayload, transferWindow: emptyTw,
      };
    }
    if (rocketDef.isVacuumLander) {
      if (missionType === 'return' && effTarget === 'earth') {
        return {
          valid: false,
          status: 'no_heatshield',
          reason: 'Vacuum lander lacks Earth heatshield — dock at Station and return crew in Orion/Gemini!',
          deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass: safePayloadMass, maxPayload: rocketDef.maxPayload, transferWindow: emptyTw,
        };
      }
      if (missionType === 'land' && Boolean(target.cloudStationOnly)) {
        return {
          valid: false,
          status: 'no_heatshield',
          reason: `${target.shortName} cloud-deck descent requires a heatshielded atmospheric craft (Selene, Ares, or Titan)!`,
          deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass: safePayloadMass, maxPayload: rocketDef.maxPayload, transferWindow: emptyTw,
        };
      }
    }
    if (missionType === 'land' && Boolean(target.cloudStationOnly) && rocketDef.hasHeatshield === false) {
      return {
        valid: false,
        status: 'no_heatshield',
        reason: `${rocketDef.name} lacks thermal heatshield for ${target.shortName} cloud-deck descent!`,
        deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass: safePayloadMass, maxPayload: rocketDef.maxPayload, transferWindow: emptyTw,
      };
    }
    if (rocketDef.isCapsule && missionType === 'land' && effTargetW !== 'earth') {
      return {
        valid: false,
        status: 'capsule_only',
        reason: 'Reentry capsule cannot land on off-world terrain — dock at Station & transfer to an HLS/Valkyrie Lander!',
        deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass: safePayloadMass, maxPayload: rocketDef.maxPayload, transferWindow: emptyTw,
      };
    }
  }

  // Enforce Atmospheric / Vacuum Hull Boundaries for modular VAB stacks carrying top craft
  if (stack && missionType === 'land') {
    const stackTop = own(VAB_TOPS, stack.topId);
    const topCraft = stackTop && stackTop.craftTypeId ? own(ROCKETS, stackTop.craftTypeId) : null;
    if (topCraft) {
      if (Boolean(target.cloudStationOnly) && (topCraft.isVacuumLander || topCraft.isVacuumOnly || topCraft.hasHeatshield === false)) {
        return {
          valid: false,
          status: 'no_heatshield',
          reason: `${stackTop.name} lacks thermal heatshield for ${target.shortName} cloud-deck descent!`,
          deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass: safePayloadMass, maxPayload: stackTop.maxPayload, transferWindow: emptyTw,
        };
      }
      if (topCraft.isCapsule && effTargetW !== 'earth') {
        return {
          valid: false,
          status: 'capsule_only',
          reason: 'Reentry capsule cannot land off-world — dock at Orbital Station & transfer to an atmospheric/surface lander!',
          deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass: safePayloadMass, maxPayload: stackTop.maxPayload, transferWindow: emptyTw,
        };
      }
    }
  }

  // Compute required Δv & transit days
  let requiredDv = 0;
  let durationDays = 1;
  let returnDv = 0;

  if (missionType === 'orbit' || missionType === 'station_core' || missionType === 'station_module') {
    if (isStationLoc(effOrigin)) {
      const leg = getOrbitalLeg(effOrigin, `station:${effTargetW}`);
      requiredDv = leg ? leg.dv : target.orbitDv;
      durationDays = leg ? leg.days : target.orbitTransitDays;
    } else {
      requiredDv = target.orbitDv;
      durationDays = target.orbitTransitDays;
    }
  } else if (missionType === 'dock') {
    if (effOrigin === `station:${effTargetW}`) {
      return { valid: false, status: 'invalid', reason: 'Already docked at this station.', deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass: safePayloadMass, maxPayload: (rocketDef && rocketDef.maxPayload) || 0, transferWindow: emptyTw };
    }
    const leg = getOrbitalLeg(effOrigin, `station:${effTargetW}`);
    if (!leg) {
      return { valid: false, status: 'invalid', reason: 'Invalid orbital transfer.', deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass: safePayloadMass, maxPayload: (rocketDef && rocketDef.maxPayload) || 0, transferWindow: emptyTw };
    }
    requiredDv = Math.round(leg.dv * (isStationLoc(effOrigin) ? 1.0 : safePadDiscount));
    durationDays = leg.days;
  } else if (missionType === 'land') {
    if (effTargetW === 'earth') return invalid('Choose an off-world destination to land.');
    if (isStationLoc(effOrigin)) {
      const leg = getOrbitalLeg(effOrigin, effTargetW);
      requiredDv = leg.dv;
      durationDays = leg.days;
      returnDv = getOrbitalLeg(effTargetW, 'earth')?.dv || target.returnDv;
    } else if (effOrigin === 'earth') {
      requiredDv = target.landDv;
      durationDays = target.transitDays;
      returnDv = target.returnDv;
    } else {
      return invalid('Launch landings from Earth or an Orbital Station.');
    }
  } else if (missionType === 'return') {
    if (effOrigin === 'earth') return invalid('Already at Earth HQ.');
    const leg = getOrbitalLeg(effOrigin, 'earth');
    requiredDv = Math.round((leg ? leg.dv : origin.returnDv) * (isStationLoc(effOrigin) ? 1.0 : safePadDiscount));
    durationDays = leg ? leg.days : origin.transitDays;
  } else {
    return invalid('Unknown mission type.');
  }

  // Transfer Window Δv modifier (Mars/Venus/Ceres) when gameDay is provided (exclude local Mars<->Phobos hops!)
  let transferWindow = { hasWindow: false, status: 'always', dvMult: 1.0, label: 'Anytime', nextInDays: 0 };
  const isLocalMarsPhobos = (effOriginW === 'phobos' && effTargetW === 'mars') || (effOriginW === 'mars' && effTargetW === 'phobos');
  if (safeGameDay !== null && effOriginW !== effTargetW && missionType !== 'return' && !isLocalMarsPhobos) {
    transferWindow = getTransferWindow(effTargetW, safeGameDay);
    if (transferWindow.hasWindow) {
      const mult = (transferWindow.status === 'off_window' && safePilotLv >= 5) ? 1.0 : transferWindow.dvMult;
      requiredDv = Math.round(requiredDv * mult);
    }
  }
  // Pilot Lv.3 Aerobraking bonus on Mars/Venus landing
  if (safePilotLv >= 3 && missionType === 'land' && (effTargetW === 'mars' || effTargetW === 'venus')) {
    requiredDv = Math.round(requiredDv * 0.85);
  }

  // Modular VAB Stack evaluation path
  if (stack) {
    const evalStack = evaluateModularStack(stack, safePayloadMass, safeFuelUnits, techSet, origin.gravity, effFuelMult);
    if (!evalStack) return invalid('Invalid modular stack.');
    const maxPayload = evalStack.maxPayload;
    const payloadOver = safePayloadMass > maxPayload + 0.001;
    const fuelOver = safeFuelUnits > evalStack.maxFuelUnits;

    // Fairing & Co-Manifest size validation
    let fairingError = null;
    const satDef = own(SATELLITES, satelliteId);
    const modDef = own(STATION_PAYLOAD_MODULES, stationModuleId);
    if (missionType === 'orbit' && satDef) {
      const reqF = satDef.fairingSize || 1;
      if (evalStack.fairingSize < reqF) {
        fairingError = `${satDef.name} requires Fairing Size ${reqF === 2 ? 'M' : reqF === 3 ? 'L' : 'S'}.`;
      }
    } else if (missionType === 'station_core') {
      if (evalStack.fairingSize < 2) {
        fairingError = 'Gateway Core Node requires Fairing Size M!';
      }
    } else if (missionType === 'station_module' && modDef) {
      if (evalStack.fairingSize < modDef.fairingSize) {
        fairingError = `${modDef.name} requires Fairing Size ${modDef.fairingSize === 3 ? 'L' : 'M'}!`;
      }
    } else if (modDef) {
      // Co-manifested module under a crew capsule
      if (evalStack.coManifestSize < modDef.fairingSize) {
        fairingError = `Co-manifesting ${modDef.name} requires Orion/Gemini + EUS/NERVA adapter (Size ${modDef.fairingSize === 2 ? 'M' : 'S'}).`;
      }
    }

    // Accurate fuel remaining in top spacecraft on arrival (never fabricates fuel from empty tanks!)
    const topPart = evalStack.parts.top;
    let fuelRemainingOnArrival = 0;
    if (topPart.kind === 'craft' && evalStack.topFuel > 0 && evalStack.totalDv >= requiredDv) {
      const burnByCraft = Math.max(0, requiredDv - (evalStack.stage1Dv + evalStack.stage2Dv));
      fuelRemainingOnArrival = burnByCraft <= 0
        ? evalStack.topFuel
        : calcFuelLeftAfterBurn({ dryMass: topPart.dryMass, isp: topPart.isp }, safePayloadMass, evalStack.topFuel, burnByCraft, techSet, effFuelMult);
    }

    let valid = false;
    let status = 'insufficient';
    let reason = `Need ${requiredDv.toLocaleString()} m/s Δv (stack has ${evalStack.totalDv.toLocaleString()} m/s).`;

    if (fairingError) {
      status = 'fairing';
      reason = fairingError;
    } else if (payloadOver) {
      status = 'overweight';
      reason = `Payload ${safePayloadMass.toFixed(2)}t exceeds max ${maxPayload.toFixed(1)}t.`;
    } else if (fuelOver) {
      status = 'overfuel';
      reason = `Fuel ${safeFuelUnits} exceeds stack capacity ${evalStack.maxFuelUnits}.`;
    } else if (!isStationLoc(effOrigin) && !evalStack.minTwrOk) {
      status = 'low_twr';
      reason = `Liftoff TWR ${evalStack.twr} < 1.15 — add Twin SRBs or stronger Core!`;
    } else if (evalStack.totalDv >= requiredDv) {
      valid = true;
      status = 'ready';
      reason = `Green! TWR ${evalStack.twr} · S1 ${evalStack.stage1Dv} + S2 ${evalStack.stage2Dv}${evalStack.craftDv ? ` + Pod ${evalStack.craftDv}` : ''} m/s`;
    }

    return {
      valid,
      status,
      reason,
      deltaV: evalStack.totalDv,
      requiredDv,
      returnDv,
      roundTripDv: requiredDv,
      minFuelNeeded: valid ? safeFuelUnits : evalStack.maxFuelUnits,
      roundTripReady: false,
      fuelRemainingOnArrival,
      durationDays,
      payloadMass: safePayloadMass,
      maxPayload,
      twr: evalStack.twr,
      stage1Dv: evalStack.stage1Dv,
      stage2Dv: evalStack.stage2Dv,
      craftDv: evalStack.craftDv,
      pitstopFuelUsed: 0,
      transferWindow,
      launchFuelMult: effFuelMult,
    };
  }

  // Legacy / Persistent single-stage rocket evaluation path
  const maxPayload = rocketDef.maxPayload;
  const payloadOver = safePayloadMass > maxPayload + 0.001;
  const fuelOver = safeFuelUnits > rocketDef.maxFuelUnits;
  const clampedFuel = Math.min(safeFuelUnits, rocketDef.maxFuelUnits);

  const canPitstop = leoPitstop && effOrigin === 'earth' && effTargetW !== 'earth'
    && ['land', 'orbit', 'station_core', 'dock'].includes(missionType);

  let leg1Dv = 0;
  let leg2Dv = 0;
  let pitstopFuelUsed = 0;
  let deltaV = calcRocketDeltaV(rocketDef, safePayloadMass, clampedFuel, techSet, effFuelMult);
  let minFuelNeeded = calcRequiredFuelUnits(rocketDef, safePayloadMass, requiredDv, techSet, effFuelMult);
  let canReach = deltaV >= requiredDv;
  let fuelRemainingOnArrival = 0;
  let pitstopLabel = '';

  if (canPitstop) {
    leg1Dv = WORLDS.earth.orbitDv;
    const leg2Target = (missionType === 'land') ? effTargetW : `station:${effTargetW}`;
    const leg2 = getOrbitalLeg('station:earth', leg2Target);
    leg2Dv = leg2.dv;
    durationDays = WORLDS.earth.orbitTransitDays + leg2.days;
    minFuelNeeded = calcRequiredFuelUnits(rocketDef, safePayloadMass, leg1Dv, techSet, effFuelMult);
    const dvLeg1 = calcRocketDeltaV(rocketDef, safePayloadMass, clampedFuel, techSet, effFuelMult);
    if (dvLeg1 >= leg1Dv) {
      const remainLeg1 = calcFuelLeftAfterBurn(rocketDef, safePayloadMass, clampedFuel, leg1Dv, techSet, effFuelMult);
      const topUpRoom = Math.max(0, rocketDef.maxFuelUnits - remainLeg1);
      pitstopFuelUsed = Math.min(topUpRoom, Math.floor(safeLeoStationFuel));
      const fuelAfterPitstop = remainLeg1 + pitstopFuelUsed;
      const dvLeg2 = calcRocketDeltaV(rocketDef, safePayloadMass, fuelAfterPitstop, techSet, effFuelMult);
      deltaV = dvLeg2;
      requiredDv = leg2Dv;
      canReach = dvLeg2 >= leg2Dv;
      fuelRemainingOnArrival = canReach
        ? calcFuelLeftAfterBurn(rocketDef, safePayloadMass, fuelAfterPitstop, leg2Dv, techSet, effFuelMult)
        : 0;
      pitstopLabel = `Leg 1: ${leg1Dv.toLocaleString()} m/s → LEO +${pitstopFuelUsed} ⛽ → Leg 2: ${leg2Dv.toLocaleString()} m/s`;
    } else {
      deltaV = dvLeg1;
      requiredDv = leg1Dv;
      canReach = false;
      pitstopLabel = `Leg 1 needs ${leg1Dv.toLocaleString()} m/s to reach LEO Depot.`;
    }
  } else {
    fuelRemainingOnArrival = canReach
      ? calcFuelLeftAfterBurn(rocketDef, safePayloadMass, clampedFuel, requiredDv, techSet, effFuelMult)
      : 0;
  }

  const roundTripDv = missionType === 'land' ? requiredDv + returnDv : requiredDv;
  const roundTripFuelNeeded = missionType === 'land'
    ? calcRequiredFuelUnits(rocketDef, safePayloadMass, roundTripDv, techSet, effFuelMult)
    : minFuelNeeded;
  const returnDvAvailable = calcRocketDeltaV(rocketDef, safePayloadMass, fuelRemainingOnArrival, techSet, effFuelMult);
  const roundTripReady = missionType === 'land' && canReach && returnDvAvailable >= returnDv;

  let status = 'insufficient';
  let reason = `Need ${requiredDv.toLocaleString()} m/s dV (have ${deltaV.toLocaleString()} m/s).`;
  let valid = false;

  if (payloadOver) {
    status = 'overweight';
    reason = `Payload ${safePayloadMass.toFixed(2)}t exceeds max ${maxPayload.toFixed(1)}t.`;
  } else if (fuelOver) {
    status = 'overfuel';
    reason = `Fuel ${safeFuelUnits} exceeds tank ${rocketDef.maxFuelUnits}.`;
  } else if (canReach) {
    valid = true;
    if (canPitstop) {
      status = roundTripReady ? 'roundTripReady' : 'ready';
      reason = pitstopLabel;
    } else if (missionType === 'land') {
      status = roundTripReady ? 'roundTripReady' : 'oneWayReady';
      reason = roundTripReady
        ? 'Round-trip capable (return fuel reserved).'
        : 'One-way ready (refuel via ISRU or station to return).';
    } else {
      status = 'ready';
      reason = 'Telemetry green — ready for launch.';
    }
  } else if (canPitstop) {
    reason = pitstopFuelUsed === 0
      ? `LEO Depot needs fuel for Leg 2 (${leg2Dv.toLocaleString()} m/s).`
      : `After LEO +${pitstopFuelUsed} fuel, need ${leg2Dv.toLocaleString()} m/s (have ${deltaV.toLocaleString()}).`;
  } else if (minFuelNeeded > rocketDef.maxFuelUnits) {
    status = 'insufficient';
    reason = `Too heavy for ${rocketDef.name} (needs ${minFuelNeeded}/${rocketDef.maxFuelUnits} fuel).`;
  }

  return {
    valid,
    status,
    reason,
    deltaV,
    requiredDv,
    returnDv,
    roundTripDv,
    minFuelNeeded,
    roundTripFuelNeeded,
    roundTripReady,
    fuelRemainingOnArrival,
    durationDays,
    payloadMass: safePayloadMass,
    maxPayload,
    canPitstop,
    leg1Dv,
    leg2Dv,
    pitstopFuelUsed,
    pitstopLabel,
    transferWindow,
    launchFuelMult: effFuelMult,
  };
}

// Compute live flight telemetry + multi-stage separation & parachute flags
export function computeFlightTelemetry(flight) {
  const f = (flight && typeof flight === 'object') ? flight : {};
  const dur = (typeof f.durationDays === 'number' && Number.isFinite(f.durationDays) && f.durationDays > 0)
    ? Math.max(0.01, f.durationDays)
    : 1;
  const p = (typeof f.progress === 'number' && Number.isFinite(f.progress))
    ? Math.max(0, Math.min(1, f.progress))
    : 0;
  const metDays = p * dur;
  const etaDays = (1 - p) * dur;
  const origW = own(WORLDS, worldIdFromLoc(f.originLoc || f.originWorldId)) || WORLDS.earth;
  const tgtW = own(WORLDS, worldIdFromLoc(f.targetLoc || f.targetWorldId)) || WORLDS.earth;
  const originInOrbit = isStationLoc(f.originLoc);
  const targetInOrbit = isStationLoc(f.targetLoc)
    || ['orbit', 'station_core', 'station_module', 'dock'].includes(f.missionType);

  const ascentDur = originInOrbit ? 0 : Math.min(dur * 0.35, 0.03125);
  const entryDur = targetInOrbit ? Math.min(dur * 0.3, 0.008) : Math.min(dur * 0.35, 0.021);
  const totalDistKm = (origW.id === tgtW.id) ? 400 : Math.max(origW.distanceKm || 384400, tgtW.distanceKm || 384400);

  let phase = 'cruise';
  let phaseLabel = 'Interplanetary Cruise';
  let phaseProgress = p;
  let altitudeKm = 200;
  let velocityMs = 10800;
  let distanceRemainingKm = Math.round(totalDistKm * (1 - p));
  let gLoad = 0.0;
  let hasPlasma = false;
  let boosterSeparated = true;
  let fairingJettisoned = true;
  let chutesDeployed = false;

  if (!originInOrbit && metDays < ascentDur) {
    const t = Math.max(0, Math.min(1, metDays / Math.max(0.001, ascentDur)));
    phase = 'ascent';
    phaseProgress = t;
    boosterSeparated = t >= 0.42;
    fairingJettisoned = t >= 0.68;
    phaseLabel = t < 0.25 ? 'Liftoff & Tower Clear'
      : t < 0.42 ? 'Ascent · Max-Q'
      : t < 0.68 ? 'Stage 1 Sep · Upper Burn'
      : 'Fairing Jettison · Insertion';
    altitudeKm = Math.round(Math.pow(t, 1.45) * 200);
    velocityMs = Math.round(t * 7680);
    gLoad = t < 0.25 ? 1.8 : t < 0.42 ? 2.9 : 3.4;
    distanceRemainingKm = totalDistKm;
  } else if (etaDays <= entryDur) {
    const t = Math.max(0, Math.min(1, 1 - (etaDays / Math.max(0.001, entryDur))));
    phaseProgress = t;
    if (targetInOrbit) {
      phase = 'insertion';
      phaseLabel = f.missionType === 'dock' ? 'Rendezvous & Docking' : 'Orbital Capture Burn';
      altitudeKm = Math.round(280 - t * 80);
      velocityMs = Math.round(7700 - t * 200);
      gLoad = 0.4;
    } else {
      phase = 'entry';
      hasPlasma = Boolean(tgtW.palette && tgtW.palette.atmosphere && t < 0.68);
      altitudeKm = Math.max(0, Math.round((1 - t) * 120));
      chutesDeployed = Boolean(f.isCapsule && tgtW.id === 'earth' && altitudeKm <= 16);
      phaseLabel = chutesDeployed ? 'Main Parachutes · Splashdown'
        : hasPlasma ? 'Atmospheric Entry'
        : t < 0.85 ? (tgtW.cloudStationOnly ? 'Aerostat Cloud Descent' : 'Powered Descent')
        : (tgtW.cloudStationOnly ? 'Aerostat Deck Capture' : 'Final Touchdown');
      velocityMs = chutesDeployed ? 8 : Math.max(2, Math.round(Math.pow(1 - t, 1.8) * (hasPlasma ? 6200 : 1850)));
      gLoad = chutesDeployed ? 1.1 : hasPlasma ? 3.8 : 1.6;
    }
    distanceRemainingKm = altitudeKm;
  } else {
    const cruiseSpan = Math.max(0.001, dur - ascentDur - entryDur);
    const ct = Math.max(0, Math.min(1, (metDays - ascentDur) / cruiseSpan));
    phase = 'cruise';
    phaseProgress = ct;
    phaseLabel = origW.id === tgtW.id ? 'Orbital Co-Phase'
      : (tgtW.id === 'moon' || origW.id === 'moon' ? 'Cislunar Transfer' : 'Interplanetary Cruise');
    altitudeKm = Math.round(400 + Math.sin(ct * Math.PI) * Math.min(totalDistKm * 0.45, 250000));
    velocityMs = origW.id === tgtW.id ? 7680 : Math.round(10800 - Math.sin(ct * Math.PI) * 1400);
    distanceRemainingKm = Math.max(100, Math.round(totalDistKm * (1 - ct)));
    gLoad = 0.0;
  }

  return {
    phase,
    phaseLabel,
    phaseProgress,
    metDays,
    etaDays,
    altitudeKm,
    velocityMs,
    distanceRemainingKm,
    gLoad,
    hasPlasma,
    boosterSeparated,
    fairingJettisoned,
    chutesDeployed,
    originWorld: origW,
    targetWorld: tgtW,
    isTargetOrbit: targetInOrbit,
    isDocking: Boolean(isStationLoc(f.targetLoc) || ['dock', 'station_core', 'station_module'].includes(f.missionType)),
    isCloudDescent: Boolean(!targetInOrbit && tgtW.cloudStationOnly),
    dockingDistanceM: phase === 'insertion' ? Math.max(5, Math.round((1 - phaseProgress) * 450)) : null,
    stack: f.stack || null,
    hasReusableStage1: Boolean(f.stack && own(VAB_CORES, f.stack.coreId)?.reusable),
    hasReusableSides: Boolean(f.stack && own(VAB_SIDES, f.stack.sideId)?.reusable),
  };
}

export function formatDuration(days) {
  if (!Number.isFinite(days) || days <= 0) return '0m';
  if (days < 1 / 24) return `${Math.max(1, Math.round(days * 1440))}m`;
  if (days < 2) {
    const h = Math.floor(days * 24);
    const m = Math.round((days * 24 - h) * 60);
    return m > 0 ? `${h}h ${m}m` : `${h}h`;
  }
  return `${days.toFixed(1)}d`;
}

export function round2(n) {
  return Math.round(n * 100) / 100;
}
