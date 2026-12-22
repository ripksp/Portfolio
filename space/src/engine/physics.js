// Multi-stage Tsiolkovsky delta-V, Liftoff TWR, Fairing/Co-Manifest & Live Flight Telemetry
import { RESOURCES, SATELLITES, STATION_CORE_COST } from '../data/catalog.js';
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

export function calcCargoMass(cargoMap = {}) {
  let total = 0;
  for (const [resId, qty] of Object.entries(cargoMap)) {
    if (!qty || qty <= 0) continue;
    const def = RESOURCES[resId];
    if (def) total += def.mass * qty;
  }
  return round2(total);
}

export function calcPayloadMass(cargoMap = {}, satelliteId = null, crewCount = 0, includeStationCore = false, stationModuleId = null) {
  let total = calcCargoMass(cargoMap);
  if (satelliteId && SATELLITES[satelliteId]) {
    total += SATELLITES[satelliteId].mass;
  }
  if (includeStationCore) {
    total += STATION_CORE_COST.mass;
  }
  if (stationModuleId && STATION_PAYLOAD_MODULES[stationModuleId]) {
    total += STATION_PAYLOAD_MODULES[stationModuleId].mass;
  }
  total += Math.max(0, crewCount) * CREW_UNIT_MASS;
  return round2(total);
}

export function getEffectiveIsp(isp, techSet) {
  const mult = techSet && techSet.has('tech_methalox_isp') ? 1.15 : 1.0;
  return isp * mult;
}

export function calcLaunchReliability(state, crewIds = [], staticFire = false) {
  const padLvl = (state && state.hq && state.hq.launch_pad) || 1;
  let rel = 88 + padLvl * 2;
  if (staticFire) rel += 6;
  for (const cid of crewIds || []) {
    const a = state && state.astronauts && state.astronauts.find((x) => x.id === cid);
    if (!a) continue;
    if (a.role === 'pilot' || a.role === 'engineer') rel += 1.5;
    if (a.trait === 'calm') rel += 3;
  }
  return Math.max(85, Math.min(99.5, Math.round(rel * 10) / 10));
}

export function calcRocketDeltaV(rocketDef, payloadMass, fuelUnits, techSet) {
  const isp = getEffectiveIsp(rocketDef.isp, techSet);
  const dry = rocketDef.dryMass + Math.max(0, payloadMass);
  const propMass = Math.max(0, fuelUnits) * FUEL_UNIT_MASS;
  if (propMass <= 0 || dry <= 0) return 0;
  return Math.round(isp * G0 * Math.log((dry + propMass) / dry));
}

export function calcRequiredFuelUnits(rocketDef, payloadMass, targetDv, techSet) {
  const isp = getEffectiveIsp(rocketDef.isp, techSet);
  const dry = rocketDef.dryMass + Math.max(0, payloadMass);
  const ratio = Math.exp(Math.max(0, targetDv) / (isp * G0));
  return Math.ceil((dry * (ratio - 1)) / FUEL_UNIT_MASS);
}

export function calcFuelLeftAfterBurn(rocketDef, payloadMass, startFuelUnits, burnDv, techSet) {
  const isp = getEffectiveIsp(rocketDef.isp, techSet);
  const dry = rocketDef.dryMass + Math.max(0, payloadMass);
  const wet = dry + Math.max(0, startFuelUnits) * FUEL_UNIT_MASS;
  const postMass = wet / Math.exp(Math.max(0, burnDv) / (isp * G0));
  return Math.floor(Math.max(0, postMass - dry) / FUEL_UNIT_MASS);
}

export function getStackParts(stack) {
  if (!stack) return null;
  const top = VAB_TOPS[stack.topId];
  const upper = VAB_UPPERS[stack.upperId] || VAB_UPPERS.upper_none;
  const core = VAB_CORES[stack.coreId];
  const side = VAB_SIDES[stack.sideId] || VAB_SIDES.side_none;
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
export function evaluateModularStack(stack, payloadMass = 0, totalFuelOverride = null, techSet = null, gravityG = 1.0) {
  const parts = getStackParts(stack);
  if (!parts) return null;
  const { top, upper, core, side } = parts;

  const stage1MaxFuel = core.maxFuelUnits + side.maxFuelUnits;
  const stage2MaxFuel = upper.maxFuelUnits;
  const topMaxFuel = top.maxFuelUnits || 0;
  const maxFuelUnits = stage1MaxFuel + stage2MaxFuel + topMaxFuel;

  // Allocate fuel across stages (fill top -> stage 2 -> stage 1? No: fill bottom-up OR proportional!)
  // For predictable player control: fill proportionally across stages so slider 0..max scales smoothly
  const useFuel = totalFuelOverride === null ? maxFuelUnits : Math.min(maxFuelUnits, Math.max(0, totalFuelOverride));
  const frac = maxFuelUnits > 0 ? useFuel / maxFuelUnits : 0;
  const stage1Fuel = Math.round(stage1MaxFuel * frac);
  const stage2Fuel = Math.round(stage2MaxFuel * frac);
  const topFuel = Math.max(0, useFuel - stage1Fuel - stage2Fuel);

  const stage1PropMass = stage1Fuel * FUEL_UNIT_MASS;
  const stage2PropMass = stage2Fuel * FUEL_UNIT_MASS;
  const topPropMass = topFuel * FUEL_UNIT_MASS;

  const stage1Dry = core.dryMass + side.dryMass;
  const upperDry = upper.dryMass;
  const topDry = top.dryMass + (top.shroudMass || 0);

  const totalWetMass = stage1Dry + upperDry + topDry + stage1PropMass + stage2PropMass + topPropMass + Math.max(0, payloadMass);
  const totalThrustKn = core.thrustKn + side.thrustKn;
  const twr = gravityG > 0 ? round2(totalThrustKn / (totalWetMass * G0 * gravityG)) : 99;
  const minTwrOk = twr >= 1.15;

  // Stage 1 effective thrust-weighted Isp
  const s1IspRaw = totalThrustKn > 0
    ? (core.thrustKn * core.isp + side.thrustKn * side.isp) / totalThrustKn
    : core.isp;
  const s1Isp = getEffectiveIsp(s1IspRaw, techSet);
  const s1AfterBurn = Math.max(0.1, totalWetMass - stage1PropMass);
  const stage1Dv = stage1PropMass > 0 ? Math.round(s1Isp * G0 * Math.log(totalWetMass / s1AfterBurn)) : 0;

  // Stage 2 (drops Stage 1 dry mass, side boosters & fairing shroud!)
  const s2DryMass = upperDry + top.dryMass + topPropMass + Math.max(0, payloadMass);
  const s2WetMass = s2DryMass + stage2PropMass;
  const s2Isp = upper.isp > 0 ? getEffectiveIsp(upper.isp, techSet) : 0;
  const stage2Dv = stage2PropMass > 0 && s2Isp > 0 ? Math.round(s2Isp * G0 * Math.log(s2WetMass / s2DryMass)) : 0;

  // Top spacecraft internal service module / descent stage
  const cDryMass = top.dryMass + Math.max(0, payloadMass);
  const cWetMass = cDryMass + topPropMass;
  const cIsp = top.isp > 0 ? getEffectiveIsp(top.isp, techSet) : 0;
  const craftDv = topPropMass > 0 && cIsp > 0 ? Math.round(cIsp * G0 * Math.log(cWetMass / cDryMass)) : 0;

  const totalCost = top.cost + upper.cost + core.cost + side.cost;
  const recoverySavings = (core.reusable ? core.recoveryCredit : 0) + (side.reusable ? side.recoveryCredit : 0);
  const coManifestSize = getStackCoManifestSize(stack);
  // Universal Stage Adapter carries co-manifested station modules below the capsule!
  const coManifestMassBonus = coManifestSize === 2 ? 3.6 : coManifestSize === 1 ? 1.8 : 0;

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
}) {
  const effOrigin = originLoc || originWorldId || 'earth';
  const effOriginW = worldIdFromLoc(effOrigin);
  const effTargetW = worldIdFromLoc(targetLoc || targetWorldId || 'earth');
  const origin = WORLDS[effOriginW];
  const target = WORLDS[effTargetW];
  const emptyTw = { hasWindow: false, status: 'always', dvMult: 1.0, label: 'Anytime', nextInDays: 0 };
  if ((!rocketDef && !stack) || !origin || !target) {
    return { valid: false, status: 'invalid', reason: 'Select valid rocket and world.', deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass: payloadMass || 0, maxPayload: (rocketDef && rocketDef.maxPayload) || 0, transferWindow: emptyTw };
  }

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
        deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass, maxPayload: rocketDef.maxPayload,
      };
    }
    if (rocketDef.isVacuumOnly && (missionType === 'land' || (missionType === 'return' && !isStationLoc(effTarget)))) {
      return {
        valid: false,
        status: 'vacuum_only',
        reason: 'Vacuum-only vessel lacks heatshield & landing legs — dock at an Orbital Station!',
        deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass, maxPayload: rocketDef.maxPayload,
      };
    }
    if (rocketDef.isVacuumLander) {
      if (missionType === 'return' && effTarget === 'earth') {
        return {
          valid: false,
          status: 'no_heatshield',
          reason: 'Vacuum lander lacks Earth heatshield — dock at Station and return crew in Orion/Gemini!',
          deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass, maxPayload: rocketDef.maxPayload,
        };
      }
      if (missionType === 'land' && effTargetW === 'venus') {
        return {
          valid: false,
          status: 'no_heatshield',
          reason: 'Vacuum lander cannot survive Venus entry atmosphere!',
          deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass, maxPayload: rocketDef.maxPayload,
        };
      }
    }
    if (rocketDef.isCapsule && missionType === 'land' && effTargetW !== 'earth') {
      return {
        valid: false,
        status: 'capsule_only',
        reason: 'Reentry capsule cannot land on off-world terrain — dock at Station & transfer to an HLS/Valkyrie Lander!',
        deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass, maxPayload: rocketDef.maxPayload,
      };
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
      return { valid: false, status: 'invalid', reason: 'Already docked at this station.', deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass: payloadMass || 0, maxPayload: (rocketDef && rocketDef.maxPayload) || 0, transferWindow: emptyTw };
    }
    const leg = getOrbitalLeg(effOrigin, `station:${effTargetW}`);
    if (!leg) {
      return { valid: false, status: 'invalid', reason: 'Invalid orbital transfer.', deltaV: 0, requiredDv: 0, durationDays: 1, payloadMass: payloadMass || 0, maxPayload: (rocketDef && rocketDef.maxPayload) || 0, transferWindow: emptyTw };
    }
    requiredDv = Math.round(leg.dv * (isStationLoc(effOrigin) ? 1.0 : padDiscount));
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
    requiredDv = Math.round((leg ? leg.dv : origin.returnDv) * (isStationLoc(effOrigin) ? 1.0 : padDiscount));
    durationDays = leg ? leg.days : origin.transitDays;
  } else {
    return invalid('Unknown mission type.');
  }

  // Transfer Window Δv modifier (Mars/Venus/Ceres) when gameDay is provided (exclude local Mars<->Phobos hops!)
  let transferWindow = { hasWindow: false, status: 'always', dvMult: 1.0, label: 'Anytime', nextInDays: 0 };
  const isLocalMarsPhobos = (effOriginW === 'phobos' && effTargetW === 'mars') || (effOriginW === 'mars' && effTargetW === 'phobos');
  if (gameDay !== null && effOriginW !== effTargetW && missionType !== 'return' && !isLocalMarsPhobos) {
    transferWindow = getTransferWindow(effTargetW, gameDay);
    if (transferWindow.hasWindow) {
      const mult = (transferWindow.status === 'off_window' && pilotLv >= 5) ? 1.0 : transferWindow.dvMult;
      requiredDv = Math.round(requiredDv * mult);
    }
  }
  // Pilot Lv.3 Aerobraking bonus on Mars/Venus landing
  if (pilotLv >= 3 && missionType === 'land' && (effTargetW === 'mars' || effTargetW === 'venus')) {
    requiredDv = Math.round(requiredDv * 0.85);
  }

  // Modular VAB Stack evaluation path
  if (stack) {
    const evalStack = evaluateModularStack(stack, payloadMass, fuelUnits, techSet, origin.gravity);
    const maxPayload = evalStack.maxPayload;
    const payloadOver = payloadMass > maxPayload + 0.001;
    const fuelOver = fuelUnits > evalStack.maxFuelUnits;

    // Fairing & Co-Manifest size validation
    let fairingError = null;
    if (missionType === 'orbit' && satelliteId && SATELLITES[satelliteId]) {
      const reqF = SATELLITES[satelliteId].fairingSize || 1;
      if (evalStack.fairingSize < reqF) {
        fairingError = `${SATELLITES[satelliteId].name} requires Fairing Size ${reqF === 2 ? 'M' : reqF === 3 ? 'L' : 'S'}.`;
      }
    } else if (missionType === 'station_core') {
      if (evalStack.fairingSize < 2) {
        fairingError = 'Gateway Core Node requires Fairing Size M!';
      }
    } else if (missionType === 'station_module' && stationModuleId && STATION_PAYLOAD_MODULES[stationModuleId]) {
      const mod = STATION_PAYLOAD_MODULES[stationModuleId];
      if (evalStack.fairingSize < mod.fairingSize) {
        fairingError = `${mod.name} requires Fairing Size ${mod.fairingSize === 3 ? 'L' : 'M'}!`;
      }
    } else if (stationModuleId && STATION_PAYLOAD_MODULES[stationModuleId]) {
      // Co-manifested module under a crew capsule
      const mod = STATION_PAYLOAD_MODULES[stationModuleId];
      if (evalStack.coManifestSize < mod.fairingSize) {
        fairingError = `Co-manifesting ${mod.name} requires Orion/Gemini + EUS/NERVA adapter (Size ${mod.fairingSize === 2 ? 'M' : 'S'}).`;
      }
    }

    // Accurate fuel remaining in top spacecraft on arrival (never fabricates fuel from empty tanks!)
    const topPart = evalStack.parts.top;
    let fuelRemainingOnArrival = 0;
    if (topPart.kind === 'craft' && evalStack.topFuel > 0 && evalStack.totalDv >= requiredDv) {
      const burnByCraft = Math.max(0, requiredDv - (evalStack.stage1Dv + evalStack.stage2Dv));
      fuelRemainingOnArrival = burnByCraft <= 0
        ? evalStack.topFuel
        : calcFuelLeftAfterBurn({ dryMass: topPart.dryMass, isp: topPart.isp }, payloadMass, evalStack.topFuel, burnByCraft, techSet);
    }

    let valid = false;
    let status = 'insufficient';
    let reason = `Need ${requiredDv.toLocaleString()} m/s Δv (stack has ${evalStack.totalDv.toLocaleString()} m/s).`;

    if (fairingError) {
      status = 'fairing';
      reason = fairingError;
    } else if (payloadOver) {
      status = 'overweight';
      reason = `Payload ${payloadMass.toFixed(2)}t exceeds max ${maxPayload.toFixed(1)}t.`;
    } else if (fuelOver) {
      status = 'overfuel';
      reason = `Fuel ${fuelUnits} exceeds stack capacity ${evalStack.maxFuelUnits}.`;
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
      minFuelNeeded: valid ? fuelUnits : evalStack.maxFuelUnits,
      roundTripReady: false,
      fuelRemainingOnArrival,
      durationDays,
      payloadMass,
      maxPayload,
      twr: evalStack.twr,
      stage1Dv: evalStack.stage1Dv,
      stage2Dv: evalStack.stage2Dv,
      craftDv: evalStack.craftDv,
      pitstopFuelUsed: 0,
      transferWindow,
    };
  }

  // Legacy / Persistent single-stage rocket evaluation path
  const maxPayload = rocketDef.maxPayload;
  const payloadOver = payloadMass > maxPayload + 0.001;
  const fuelOver = fuelUnits > rocketDef.maxFuelUnits;
  const clampedFuel = Math.min(Math.max(0, fuelUnits), rocketDef.maxFuelUnits);

  const canPitstop = leoPitstop && effOrigin === 'earth' && effTargetW !== 'earth'
    && ['land', 'orbit', 'station_core', 'dock'].includes(missionType);

  let leg1Dv = 0;
  let leg2Dv = 0;
  let pitstopFuelUsed = 0;
  let deltaV = calcRocketDeltaV(rocketDef, payloadMass, clampedFuel, techSet);
  let minFuelNeeded = calcRequiredFuelUnits(rocketDef, payloadMass, requiredDv, techSet);
  let canReach = deltaV >= requiredDv;
  let fuelRemainingOnArrival = 0;
  let pitstopLabel = '';

  if (canPitstop) {
    leg1Dv = WORLDS.earth.orbitDv;
    const leg2Target = (missionType === 'land') ? effTargetW : `station:${effTargetW}`;
    const leg2 = getOrbitalLeg('station:earth', leg2Target);
    leg2Dv = leg2.dv;
    durationDays = WORLDS.earth.orbitTransitDays + leg2.days;
    minFuelNeeded = calcRequiredFuelUnits(rocketDef, payloadMass, leg1Dv, techSet);
    const dvLeg1 = calcRocketDeltaV(rocketDef, payloadMass, clampedFuel, techSet);
    if (dvLeg1 >= leg1Dv) {
      const remainLeg1 = calcFuelLeftAfterBurn(rocketDef, payloadMass, clampedFuel, leg1Dv, techSet);
      const topUpRoom = Math.max(0, rocketDef.maxFuelUnits - remainLeg1);
      pitstopFuelUsed = Math.min(topUpRoom, Math.max(0, Math.floor(leoStationFuel)));
      const fuelAfterPitstop = remainLeg1 + pitstopFuelUsed;
      const dvLeg2 = calcRocketDeltaV(rocketDef, payloadMass, fuelAfterPitstop, techSet);
      deltaV = dvLeg2;
      requiredDv = leg2Dv;
      canReach = dvLeg2 >= leg2Dv;
      fuelRemainingOnArrival = canReach
        ? calcFuelLeftAfterBurn(rocketDef, payloadMass, fuelAfterPitstop, leg2Dv, techSet)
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
      ? calcFuelLeftAfterBurn(rocketDef, payloadMass, clampedFuel, requiredDv, techSet)
      : 0;
  }

  const roundTripDv = missionType === 'land' ? requiredDv + returnDv : requiredDv;
  const roundTripFuelNeeded = missionType === 'land'
    ? calcRequiredFuelUnits(rocketDef, payloadMass, roundTripDv, techSet)
    : minFuelNeeded;
  const returnDvAvailable = calcRocketDeltaV(rocketDef, payloadMass, fuelRemainingOnArrival, techSet);
  const roundTripReady = missionType === 'land' && canReach && returnDvAvailable >= returnDv;

  let status = 'insufficient';
  let reason = `Need ${requiredDv.toLocaleString()} m/s dV (have ${deltaV.toLocaleString()} m/s).`;
  let valid = false;

  if (payloadOver) {
    status = 'overweight';
    reason = `Payload ${payloadMass.toFixed(2)}t exceeds max ${maxPayload.toFixed(1)}t.`;
  } else if (fuelOver) {
    status = 'overfuel';
    reason = `Fuel ${fuelUnits} exceeds tank ${rocketDef.maxFuelUnits}.`;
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
    payloadMass,
    maxPayload,
    canPitstop,
    leg1Dv,
    leg2Dv,
    pitstopFuelUsed,
    pitstopLabel,
  };
}

// Compute live flight telemetry + multi-stage separation & parachute flags
export function computeFlightTelemetry(flight) {
  const dur = Math.max(0.01, flight.durationDays || 1);
  const p = Math.max(0, Math.min(1, flight.progress || 0));
  const metDays = p * dur;
  const etaDays = (1 - p) * dur;
  const origW = WORLDS[worldIdFromLoc(flight.originLoc || flight.originWorldId)] || WORLDS.earth;
  const tgtW = WORLDS[worldIdFromLoc(flight.targetLoc || flight.targetWorldId)] || WORLDS.earth;
  const originInOrbit = isStationLoc(flight.originLoc);
  const targetInOrbit = isStationLoc(flight.targetLoc)
    || ['orbit', 'station_core', 'station_module', 'dock'].includes(flight.missionType);

  const ascentDur = originInOrbit ? 0 : Math.min(dur * 0.35, 0.03125);
  const entryDur = targetInOrbit ? 0.008 : Math.min(dur * 0.35, 0.021);
  const totalDistKm = (origW.id === tgtW.id) ? 400 : Math.max(origW.distanceKm || 384400, tgtW.distanceKm || 384400);

  let phase = 'cruise';
  let phaseLabel = 'Interplanetary Cruise';
  let altitudeKm = 200;
  let velocityMs = 10800;
  let distanceRemainingKm = Math.round(totalDistKm * (1 - p));
  let gLoad = 0.0;
  let hasPlasma = false;
  let boosterSeparated = true;
  let fairingJettisoned = true;
  let chutesDeployed = false;

  if (!originInOrbit && metDays < ascentDur) {
    const t = metDays / Math.max(0.001, ascentDur);
    phase = 'ascent';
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
    const t = 1 - (etaDays / Math.max(0.001, entryDur));
    if (targetInOrbit) {
      phase = 'insertion';
      phaseLabel = flight.missionType === 'dock' ? 'Rendezvous & Docking' : 'Orbital Capture Burn';
      altitudeKm = Math.round(280 - t * 80);
      velocityMs = Math.round(7700 - t * 200);
      gLoad = 0.4;
    } else {
      phase = 'entry';
      hasPlasma = Boolean(tgtW.palette && tgtW.palette.atmosphere && t < 0.68);
      altitudeKm = Math.max(0, Math.round((1 - t) * 120));
      chutesDeployed = Boolean(flight.isCapsule && tgtW.id === 'earth' && altitudeKm <= 16);
      phaseLabel = chutesDeployed ? 'Main Parachutes · Splashdown'
        : hasPlasma ? 'Atmospheric Entry'
        : t < 0.85 ? 'Powered Descent'
        : 'Final Touchdown';
      velocityMs = chutesDeployed ? 8 : Math.max(2, Math.round(Math.pow(1 - t, 1.8) * (hasPlasma ? 6200 : 1850)));
      gLoad = chutesDeployed ? 1.1 : hasPlasma ? 3.8 : 1.6;
    }
    distanceRemainingKm = altitudeKm;
  } else {
    const cruiseSpan = Math.max(0.001, dur - ascentDur - entryDur);
    const ct = Math.max(0, Math.min(1, (metDays - ascentDur) / cruiseSpan));
    phase = 'cruise';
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
