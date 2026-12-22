// Deterministic simulation engine with 7-slot terrain modifiers, orbital stations & arrival auto-slow
import {
  HQ_FACILITIES,
  METAL_RESOURCES,
  OUTPOST_MODULES,
  RECIPES,
  RESOURCES,
  ROCKETS,
  SATELLITES,
  STATION_MODULES,
  VOLATILE_RESOURCES,
  getStaffLevel,
} from '../data/catalog.js';
import { STATION_PAYLOAD_MODULES, VAB_TOPS } from '../data/parts.js';
import { WORLDS, isStationLoc, worldIdFromLoc } from '../data/worlds.js';
import { evaluateFlightPlan } from './physics.js';
import {
  ensureOutpost,
  ensureStation,
  getAgencyStaffPerks,
  getOutpostBeds,
  getOutpostStorageCap,
  getOutpostStorageUsed,
  getStationFuelCap,
  getTechSet,
  pushEvent,
  refreshRecruitPool,
  syncOutpostModules,
} from './state.js';

export const LS_PER_CREW_PER_DAY = 0.10;         // 1 unit (0.2t) = 10 crew-days
export const STATION_LS_PER_CREW_PER_DAY = 0.02; // closed-loop centrifuge station

export function getOutpostRadWarning(outpost) {
  if (!outpost || !Array.isArray(outpost.slots)) return false;
  for (let i = 0; i < outpost.slots.length; i++) {
    const a = outpost.slots[i];
    if (a.moduleId === 'fission_reactor' && a.level > 0) {
      for (let j = 0; j < outpost.slots.length; j++) {
        if (Math.abs(i - j) === 1 && outpost.slots[j].moduleId === 'habitat' && outpost.slots[j].level > 0) {
          return true;
        }
      }
    }
  }
  return false;
}

export function getOutpostPower(state, worldId) {
  const outpost = state.outposts[worldId];
  const world = WORLDS[worldId];
  if (!outpost || !world) return { gen: 0, use: 0, efficiency: 1 };
  let gen = 0;
  let use = 0;

  if (Array.isArray(outpost.slots)) {
    for (const slot of outpost.slots) {
      if (!slot.moduleId || slot.level <= 0) continue;
      const def = OUTPOST_MODULES[slot.moduleId];
      if (!def) continue;
      if (slot.moduleId === 'solar_array') {
        const terrainMult = slot.plotType === 'ridge' ? 1.5 : slot.plotType === 'crater' ? 0.5 : slot.plotType === 'lava_tube' ? 0.0 : 1.0;
        const dustMult = (worldId === 'mars' && (state.gameDay || 0) < (state.marsDustStormUntil || 0)) ? 0.40 : 1.0;
        gen += def.powerGen * slot.level * world.solarFactor * terrainMult * dustMult;
      } else if (def.powerGen > 0) {
        gen += def.powerGen * slot.level;
      }
      if (def.powerUse > 0) {
        use += def.powerUse * slot.level;
      }
    }
  }
  gen = Math.round(gen * 10) / 10;
  const efficiency = use <= 0 ? 1 : Math.min(1, gen / use);
  return { gen, use, efficiency };
}

export function getWorldCrew(state, worldId, includeExpedition = true) {
  return state.astronauts.filter(
    (a) => a.location === worldId && a.status !== 'flying' && (includeExpedition || a.status !== 'expedition')
  );
}

export function getStationCrew(state, worldId) {
  return state.astronauts.filter((a) => a.location === `station:${worldId}` && a.status !== 'flying');
}

export function getEffectiveOutpostLsRate(outpost) {
  if (!outpost) return LS_PER_CREW_PER_DAY;
  const ghLvl = (outpost.modules && outpost.modules.greenhouse) || 0;
  const closedLoopMult = Math.max(0.2, 1 - ghLvl * 0.2);
  const hasTubeHab = Array.isArray(outpost.slots) && outpost.slots.some(
    (s) => s.moduleId === 'habitat' && s.level > 0 && s.plotType === 'lava_tube'
  );
  return LS_PER_CREW_PER_DAY * closedLoopMult * (hasTubeHab ? 0.85 : 1.0);
}

export function getOutpostLsDays(state, worldId) {
  const outpost = state.outposts[worldId];
  if (!outpost) return Infinity;
  const crew = getWorldCrew(state, worldId, true).length;
  if (crew <= 0) return Infinity;
  const stock = outpost.inventory.life_support || 0;
  const perks = getAgencyStaffPerks(state);
  const perCrew = getEffectiveOutpostLsRate(outpost) * perks.lifeSupportBurnMult;
  return stock / (crew * perCrew);
}

export function getVeinMultiplier(state, worldId, resourceId) {
  const w = WORLDS[worldId];
  const base = (w && w.veinMultipliers && w.veinMultipliers[resourceId]) || 1.0;
  const bonus = (state.veinBonuses && state.veinBonuses[worldId] && state.veinBonuses[worldId][resourceId]) || 0;
  return Math.round((base + bonus) * 100) / 100;
}

function getCrewEffMult(state, astro) {
  if (!astro) return 1.0;
  const fat = astro.fatigue || 0;
  if (fat >= 61 && !getAgencyStaffPerks(state).fatigueCohesionUnlocked) return 0.5;
  return 1.0;
}

export function getSlotMineRatePerDay(state, worldId, slot) {
  const outpost = state.outposts[worldId];
  if (!outpost || !slot || slot.moduleId !== 'mine_rig' || slot.level <= 0) return 0;
  const resId = slot.mineResource || outpost.mineResource;
  const techSet = getTechSet(state);
  const { efficiency } = getOutpostPower(state, worldId);
  const workers = getWorldCrew(state, worldId, false).filter((a) => a.job === 'mine');
  let crewMult = 1;
  for (const w of workers) {
    const eff = getCrewEffMult(state, w);
    if (w.role === 'miner') {
      const lv = getStaffLevel(w);
      const bonus = [0.40, 0.60, 0.80, 1.00, 1.25][lv - 1] || 0.40;
      crewMult += bonus * eff;
    } else {
      crewMult += 0.2 * eff;
    }
  }
  const techMult = techSet.has('tech_drills') ? 1.6 : 1.0;
  const veinMult = getVeinMultiplier(state, worldId, resId);
  let terrainMult = 1.0;
  if (slot.plotType === 'crater' && VOLATILE_RESOURCES.has(resId)) terrainMult = 1.6;
  else if (slot.plotType === 'vein' && METAL_RESOURCES.has(resId)) terrainMult = 1.5;
  else if (slot.plotType === 'ridge') terrainMult = 0.75;

  const base = 0.45 * slot.level;
  const hibeMult = outpost.hibernating ? 0.25 : 1.0;
  const radMult = outpost.radWarning ? 0.85 : 1.0;
  const crowdMult = getWorldCrew(state, worldId, true).length > getOutpostBeds(outpost) ? 0.5 : 1.0;
  return Math.round(base * veinMult * terrainMult * crewMult * techMult * efficiency * hibeMult * radMult * crowdMult * 100) / 100;
}

export function getMineRatePerDay(state, worldId) {
  const outpost = state.outposts[worldId];
  if (!outpost || !Array.isArray(outpost.slots)) return 0;
  let total = 0;
  for (const slot of outpost.slots) {
    if (slot.moduleId === 'mine_rig' && slot.level > 0) {
      total += getSlotMineRatePerDay(state, worldId, slot);
    }
  }
  return Math.round(total * 100) / 100;
}

export function getStationSciencePerDay(state, worldId) {
  const st = state.stations && state.stations[worldId];
  if (!st) return 0;
  const lvl = (st.modules && st.modules.zero_g_lab) || 0;
  if (lvl <= 0) return 0;
  const base = STATION_MODULES.zero_g_lab.sciPerDay[Math.min(lvl, 3)] || 0;
  const worldBonus = (WORLDS[worldId] && WORLDS[worldId].worldBonus) || 1.0;
  const scientists = getStationCrew(state, worldId).filter((a) => a.role === 'scientist').length;
  return Math.round(base * worldBonus * (1 + scientists * 0.5) * 100) / 100;
}

export function getSatelliteEffectiveIncome(sat, sameClassIndex) {
  const def = SATELLITES[sat.typeId];
  if (!def || sat.lifeRemaining <= 0) return { credits: 0, science: 0 };
  const softCapMult = sameClassIndex < 2 ? 1.0 : 0.25;
  const worldBonus = (def.id === 'deepspace_relay' || def.id === 'orbital_telescope')
    ? ((WORLDS[sat.worldId] && WORLDS[sat.worldId].worldBonus) || 1.0)
    : 1.0;
  return {
    credits: def.dailyCredits * softCapMult * worldBonus,
    science: def.dailyScience * softCapMult * worldBonus,
  };
}

export function getEffectiveSellPrice(state, resId) {
  const def = RESOURCES[resId];
  if (!def || !def.sellPrice) return 0;
  const custom = state && state.marketPrices && state.marketPrices[resId];
  let price = (typeof custom === 'number' && Number.isFinite(custom) && custom > 0) ? custom : def.sellPrice;
  if (def.buyPrice) price = Math.min(price, Math.floor(def.buyPrice * 0.95));
  return Math.max(1, Math.round(price));
}

export function updateMarketPrices(state) {
  if (!state.marketPrices) state.marketPrices = {};
  if (!state.marketTrends) state.marketTrends = {};
  const day = state.gameDay || 0;
  let idx = 0;
  for (const [resId, def] of Object.entries(RESOURCES)) {
    idx++;
    if (def.category !== 'ore' && def.category !== 'refined') continue;
    const prev = state.marketPrices[resId] || def.sellPrice;
    const wave = Math.sin(day * 0.08 + idx * 1.7) * 0.14 + Math.cos(day * 0.03 + idx * 0.9) * 0.06;
    let next = Math.round(def.sellPrice * (1 + wave));
    if (def.buyPrice) next = Math.min(next, Math.floor(def.buyPrice * 0.95));
    next = Math.max(Math.round(def.sellPrice * 0.8), next);
    state.marketPrices[resId] = next;
    state.marketTrends[resId] = next > prev ? 'up' : next < prev ? 'down' : 'flat';
  }
  state.lastMarketRollDay = day;
}

export function getDailyUpkeepSummary(state) {
  let hq = 15; // Base agency overhead
  for (const lvl of Object.values(state.hq || {})) {
    hq += Math.max(0, (lvl || 1) - 1) * 18;
  }
  let outposts = 0;
  for (const op of Object.values(state.outposts || {})) {
    if (!op || op.hibernating) continue;
    outposts += 35;
    for (const lvl of Object.values(op.modules || {})) {
      if ((lvl || 0) > 1) outposts += (lvl - 1) * 10;
    }
  }
  const stations = Object.keys(state.stations || {}).length * 25;
  let crew = 0;
  for (const a of state.astronauts || []) {
    const lv = getStaffLevel(a);
    crew += 15 + Math.max(0, lv - 1) * 8;
  }
  return { total: hq + outposts + stations + crew, hq, outposts, stations, crew };
}

export function getDailyIncomeSummary(state) {
  let credits = 0;
  let science = 0;
  const labLvl = (state.hq && state.hq.research_lab) || 1;
  science += HQ_FACILITIES.research_lab.sciencePerDay[labLvl - 1] || 0.5;
  const fuelLvl = (state.hq && state.hq.fuel_depot) || 1;
  const fuelPerDay = HQ_FACILITIES.fuel_depot.fuelPerDay[fuelLvl - 1] || 4;

  const classCounters = {};
  for (const sat of state.satellites) {
    if (sat.lifeRemaining <= 0) continue;
    const key = `${sat.worldId}:${sat.typeId}`;
    const idx = classCounters[key] || 0;
    classCounters[key] = idx + 1;
    const inc = getSatelliteEffectiveIncome(sat, idx);
    credits += inc.credits;
    science += inc.science;
  }

  for (const wId of Object.keys(state.stations || {})) {
    science += getStationSciencePerDay(state, wId);
  }

  for (const [worldId, outpost] of Object.entries(state.outposts)) {
    if (outpost.hibernating) continue;
    const worldBonus = (WORLDS[worldId] && WORLDS[worldId].worldBonus) || 1.0;
    const researchers = getWorldCrew(state, worldId, false).filter((a) => a.job === 'research');
    for (const r of researchers) {
      let rate = 0.6;
      if (r.role === 'scientist') {
        const lv = getStaffLevel(r);
        rate = [1.2, 1.8, 2.4, 3.0, 3.8][lv - 1] || 1.2;
      }
      if (r.trait === 'methodical') rate *= 1.15;
      rate *= getCrewEffMult(state, r);
      science += rate * worldBonus;
    }
  }
  const upkeep = getDailyUpkeepSummary(state);
  const gross = Math.round(credits);
  return {
    credits: gross,
    grossCredits: gross,
    upkeep: upkeep.total,
    upkeepBreakdown: upkeep,
    netCredits: Math.round(gross - upkeep.total),
    science: Math.round(science * 10) / 10,
    fuelPerDay,
  };
}

export function stepSimulation(state, dtGameDays) {
  if (!dtGameDays || dtGameDays <= 0) return;
  let maxChunk = Math.max(0.01, Math.min(0.25, dtGameDays / 20 || 0.05));
  // Keep fine step precision when a short/approaching flight could trigger Auto-Slow on Arrival
  if (state.autoSlowArrival && state.timeWarp > 60 && state.flights && state.flights.length > 0) {
    const hasNearFlight = state.flights.some((f) => ((1 - f.progress) * f.durationDays) <= Math.max(0.12, dtGameDays + 0.03));
    if (hasNearFlight) maxChunk = Math.min(maxChunk, 0.005);
  }
  let remaining = dtGameDays;
  let stepGuard = 0;
  while (remaining > 0 && stepGuard++ < 400) {
    const dt = Math.min(remaining, Math.max(maxChunk, remaining / Math.max(1, 400 - stepGuard)));
    const shouldStop = stepChunk(state, dt);
    remaining -= dt;
    if (shouldStop) break;
  }
  evaluateContracts(state);
}

function stepChunk(state, dt) {
  state.gameDay += dt;
  const techSet = getTechSet(state);
  let interruptWarp = false;

  // 1. Earth HQ passive Science & capped Propellant Plant
  const labLvl = (state.hq && state.hq.research_lab) || 1;
  const labSci = (HQ_FACILITIES.research_lab.sciencePerDay[labLvl - 1] || 0.5) * dt;
  state.science += labSci;

  const fuelLvl = (state.hq && state.hq.fuel_depot) || 1;
  const standbyMult = state.lowFundsStandby ? 0.5 : 1.0;
  const fuelGain = (HQ_FACILITIES.fuel_depot.fuelPerDay[fuelLvl - 1] || 4) * dt * standbyMult;
  const fuelCap = HQ_FACILITIES.fuel_depot.fuelCap[fuelLvl - 1] || 90;
  if ((state.earthInventory.fuel || 0) < fuelCap) {
    state.earthInventory.fuel = Math.min(fuelCap, (state.earthInventory.fuel || 0) + fuelGain);
  }

  // 1b. Market price drift every 10 SOLs
  if ((state.gameDay || 0) - (state.lastMarketRollDay || 0) >= 10) {
    updateMarketPrices(state);
  }

  // 1c. Crew fatigue buildup off-world, Earth R&R recovery, & 15-SOL Recruit Pool rotation
  const simPerks = getAgencyStaffPerks(state);
  if ((state.gameDay || 0) - (state.lastPoolRefreshDay || 0) >= 15) {
    refreshRecruitPool(state);
  }
  const acadLvl = (state.hq && state.hq.astronaut_center) || 1;
  const rnrRate = 12 + acadLvl * 5;
  for (const a of state.astronauts || []) {
    if (typeof a.fatigue !== 'number' || !Number.isFinite(a.fatigue)) a.fatigue = 0;
    if (a.location === 'earth' && a.status === 'idle') {
      a.fatigue = Math.max(0, a.fatigue - rnrRate * dt);
    } else if (a.location !== 'earth') {
      const onSt = isStationLoc(a.location);
      const stHasRing = onSt && state.stations && state.stations[worldIdFromLoc(a.location)]?.modules?.hab_ring >= 1;
      const baseBuild = onSt ? (stHasRing ? 0.9 : 1.8) : 3.2;
      const traitMult = a.trait === 'low_g' ? 0.75 : 1.0;
      a.fatigue = Math.min(100, a.fatigue + baseBuild * traitMult * simPerks.fatigueBuildMult * dt);
    }
  }

  // 1d. Mars periodic dust storms (7 SOLs, >=45 SOL cooldown)
  if (state.outposts && state.outposts.mars) {
    const day = state.gameDay || 0;
    if (day >= (state.marsNextStormDay || 45) && day >= (state.marsDustStormUntil || 0)) {
      state.marsDustStormUntil = day + 7;
      state.marsNextStormDay = day + 52;
      state.marsDustWarned = true;
      pushEvent(state, { type: 'toast', level: 'warn', message: 'Mars Dust Storm! Solar output reduced 60% for 7 SOLs.' });
      if (state.autoPauseEvents && state.timeWarp >= 3600) {
        state.timeWarp = 0;
        interruptWarp = true;
      }
      state.uiDirty = true;
    } else if (state.marsDustWarned && day >= (state.marsDustStormUntil || 0)) {
      state.marsDustWarned = false;
      pushEvent(state, { type: 'toast', level: 'good', message: 'Mars dust storm cleared — solar power restored!' });
      state.uiDirty = true;
    }
  }

  // 2. Refurbishing rockets
  for (const rocket of state.rockets) {
    if (rocket.status === 'refurb') {
      const def = ROCKETS[rocket.typeId];
      const dur = (def && def.refurbDays) || 1.5;
      rocket.refurbProgress = (rocket.refurbProgress || 0) + (dt * simPerks.refurbSpeedMult) / dur;
      if (rocket.refurbProgress >= 1) {
        rocket.status = 'ready';
        rocket.refurbProgress = 0;
        pushEvent(state, { type: 'toast', level: 'good', message: `${rocket.name} refurbishment complete!` });
        state.uiDirty = true;
      }
    }
  }

  // 3. Satellites passive income (soft-capped) & multi-year lifespan
  const scanPowerByWorld = {};
  const classCounters = {};
  for (const sat of state.satellites) {
    if (sat.lifeRemaining <= 0) continue;
    const def = SATELLITES[sat.typeId];
    if (!def) continue;
    const key = `${sat.worldId}:${sat.typeId}`;
    const idx = classCounters[key] || 0;
    classCounters[key] = idx + 1;

    sat.lifeRemaining = Math.max(0, sat.lifeRemaining - dt);
    const inc = getSatelliteEffectiveIncome(sat, idx);
    const earned = inc.credits * dt;
    state.credits += earned;
    state.stats.totalCreditsEarned += earned;
    state.science += inc.science * dt;
    if (def.scanPower > 0) {
      scanPowerByWorld[sat.worldId] = (scanPowerByWorld[sat.worldId] || 0) + def.scanPower;
    }
    if (sat.lifeRemaining === 0) {
      pushEvent(state, { type: 'toast', level: 'warn', message: `${sat.name} orbiting ${WORLDS[sat.worldId].shortName} retired.` });
      state.uiDirty = true;
    }
  }

  // 3b. Daily recurring upkeep applied AFTER satellite income (prevents false bankruptcy at $0 when net-positive!)
  const upkeep = getDailyUpkeepSummary(state);
  if (upkeep.total > 0) {
    state.credits -= upkeep.total * dt;
    if (state.credits < 0) {
      state.credits = 0;
      if (!state.lowFundsStandby) {
        state.lowFundsStandby = true;
        pushEvent(state, { type: 'toast', level: 'warn', message: 'Funds depleted — agency entered Low-Power Standby.' });
        if (state.autoPauseEvents && state.timeWarp > 0) state.timeWarp = 0;
      }
    } else if (state.lowFundsStandby && state.credits >= 2000) {
      state.lowFundsStandby = false;
    }
  }

  // 4. Orbital Stations (Zero-G Lab science & closed-loop LS)
  for (const wId of Object.keys(state.stations || {})) {
    const st = state.stations[wId];
    const sciRate = getStationSciencePerDay(state, wId);
    if (sciRate > 0) state.science += sciRate * dt;
    const stCrew = getStationCrew(state, wId);
    if (stCrew.length > 0 && (st.inventory.life_support || 0) > 0) {
      st.inventory.life_support = Math.max(0, st.inventory.life_support - stCrew.length * STATION_LS_PER_CREW_PER_DAY * dt);
    }
  }

  // 5. Active orbital surface scans
  const reconBonus = techSet.has('tech_recon') ? 1.5 : 1.0;
  for (const [worldId, scan] of Object.entries(state.activeScans)) {
    const power = scanPowerByWorld[worldId] || 0;
    if (power <= 0) continue;
    scan.progress += (dt * power * reconBonus) / scan.durationDays;
    if (scan.progress >= 1) {
      completeOrbitalScan(state, worldId);
    }
  }

  // 6. Active flights + Auto-Slow on Arrival
  const completedFlights = [];
  for (const flight of state.flights) {
    flight.progress += dt / Math.max(0.01, flight.durationDays);
    const remainingDays = (1 - flight.progress) * flight.durationDays;
    const threshold = flight.durationDays < 0.2 ? 0.008 : 0.021;
    if (state.autoSlowArrival && state.timeWarp > 60 && !flight.arrivalSlowed && remainingDays > 0 && remainingDays <= threshold) {
      flight.arrivalSlowed = true;
      state.timeWarp = 60;
      state.trackedFlightId = flight.id;
      pushEvent(state, {
        type: 'toast',
        level: 'info',
        message: `Final approach: ${flight.rocketName} — warp slowed to 1m/s.`,
      });
      state.uiDirty = true;
      interruptWarp = true;
    }
    if (flight.progress >= 1) {
      completedFlights.push(flight);
    }
  }
  for (const flight of completedFlights) {
    completeFlight(state, flight);
    if (state.autoPauseEvents && state.timeWarp >= 3600) {
      state.timeWarp = 0;
      interruptWarp = true;
      pushEvent(state, { type: 'toast', level: 'info', message: 'Auto-paused on flight arrival.' });
    }
  }

  // 7. Outposts (life support, power, terrain-modified mining, crafting, science)
  for (const worldId of Object.keys(state.outposts)) {
    if (stepOutpost(state, worldId, dt, techSet)) {
      interruptWarp = true;
    }
  }

  // 8. Surface Expeditions
  const doneExp = [];
  for (const exp of state.expeditions) {
    exp.progress += dt / Math.max(0.2, exp.durationDays);
    if (exp.progress >= 1) doneExp.push(exp);
  }
  for (const exp of doneExp) completeExpedition(state, exp);

  // 9. Automated Logistics Routes (unlocked by tech OR Lv.1+ Commander)
  if (techSet.has('tech_auto_routes') || simPerks.maxCommander >= 1) {
    stepAutoRoutes(state, techSet);
  }

  return interruptWarp;
}

function completeOrbitalScan(state, worldId) {
  delete state.activeScans[worldId];
  const world = WORLDS[worldId];
  const discovered = state.discoveredSites[worldId] || [];
  state.discoveredSites[worldId] = discovered;
  state.stats.scansByWorld[worldId] = (state.stats.scansByWorld[worldId] || 0) + 1;

  const labLvl = (state.hq && state.hq.research_lab) || 1;
  const bonusMult = HQ_FACILITIES.research_lab.analysisBonus[labLvl - 1] || 1.0;

  const nextSite = (world.scanSites || []).find((s) => !discovered.includes(s.id));
  if (nextSite) {
    discovered.push(nextSite.id);
    if (nextSite.veinBonus) {
      if (!state.veinBonuses[worldId]) state.veinBonuses[worldId] = {};
      for (const [resId, bonus] of Object.entries(nextSite.veinBonus)) {
        state.veinBonuses[worldId][resId] = (state.veinBonuses[worldId][resId] || 0) + bonus;
      }
    }
    const sciGain = Math.round(8 * bonusMult);
    state.science += sciGain;
    pushEvent(state, { type: 'sfx', sfx: 'fanfare' });
    pushEvent(state, {
      type: 'toast',
      level: 'good',
      message: `Scan complete on ${world.shortName}: discovered ${nextSite.name}! (+${sciGain} ⚗️)`,
    });
  } else {
    const sciGain = Math.round(10 * bonusMult);
    state.science += sciGain;
    pushEvent(state, {
      type: 'toast',
      level: 'good',
      message: `Survey sweep on ${world.shortName} yielded +${sciGain} ⚗️ bonus data!`,
    });
  }
  state.uiDirty = true;
}

function installStationPayload(state, worldId, stationModuleId) {
  const mod = STATION_PAYLOAD_MODULES[stationModuleId];
  if (!mod) return null;
  const st = ensureStation(state, worldId);
  if (!mod.isCore && mod.modKey) {
    st.modules[mod.modKey] = Math.min(mod.maxLevel || 5, (st.modules[mod.modKey] || 0) + (mod.incBy || 1));
    if (mod.alsoInc) {
      st.modules[mod.alsoInc] = Math.min(6, (st.modules[mod.alsoInc] || 0) + 1);
    }
  }
  st.assemblyUntil = Date.now() + 9000;
  pushEvent(state, { type: 'stationAssemble', worldId });
  return { st, mod };
}

function releaseCrew(state, flight, loc) {
  for (const id of flight.crewIds || []) {
    const a = state.astronauts.find((x) => x.id === id);
    if (a) { a.location = loc; a.status = 'idle'; a.job = 'rest'; }
  }
}

function completeFlight(state, flight) {
  state.flights = state.flights.filter((f) => f.id !== flight.id);
  const rocket = state.rockets.find((r) => r.id === flight.rocketId);
  const rocketDef = rocket ? ROCKETS[rocket.typeId] : null;
  const targetWorldId = worldIdFromLoc(flight.targetLoc || flight.targetWorldId);
  const targetWorld = WORLDS[targetWorldId] || WORLDS.earth;

  // Handle co-manifested OR primary physical Station Module payload!
  let installedMod = null;
  if (flight.stationModuleId && (flight.missionType === 'station_module' || flight.missionType === 'dock' || flight.missionType === 'station_core')) {
    installedMod = installStationPayload(state, targetWorldId, flight.stationModuleId);
  }

  // Unload Orbital Station Core or standalone Station Module
  if (flight.missionType === 'station_core' || flight.missionType === 'station_module') {
    const st = ensureStation(state, targetWorldId);
    for (const [resId, qty] of Object.entries(flight.cargo || {})) {
      if (qty > 0) {
        if (resId === 'fuel') st.fuel = Math.min(getStationFuelCap(st), (st.fuel || 0) + qty);
        else st.inventory[resId] = (st.inventory[resId] || 0) + qty;
      }
    }
    if (rocket) {
      if (rocket.stack) {
        const top = VAB_TOPS[rocket.stack.topId];
        if (top && top.kind === 'craft') {
          rocket.stack = null;
          rocket.typeId = top.craftTypeId;
          rocket.location = `station:${targetWorldId}`;
          rocket.status = 'ready';
          rocket.fuelLoaded = flight.fuelOnArrival || 0;
        } else {
          // Fairing upper stage expended after deploying module
          state.rockets = state.rockets.filter((r) => r.id !== rocket.id);
        }
      } else if (rocketDef && rocketDef.reusable && targetWorldId === 'earth') {
        rocket.location = 'earth';
        rocket.status = 'refurb';
        rocket.refurbProgress = 0;
        rocket.fuelLoaded = 0;
      } else if (rocketDef && rocketDef.reusable) {
        rocket.location = `station:${targetWorldId}`;
        rocket.status = 'ready';
        rocket.fuelLoaded = flight.fuelOnArrival || 0;
      } else {
        state.rockets = state.rockets.filter((r) => r.id !== rocket.id);
      }
    }
    pushEvent(state, { type: 'sfx', sfx: 'fanfare' });
    releaseCrew(state, flight, `station:${targetWorldId}`);
    pushEvent(state, {
      type: 'toast',
      level: 'good',
      message: `${installedMod ? installedMod.mod.name : 'Station Core'} berthed at ${st.name}!`,
    });
    state.uiDirty = true;
    return;
  }

  // Dock at Orbital Station (converts modular stack capsule/lander into persistent spacecraft!)
  if (flight.missionType === 'dock') {
    const st = ensureStation(state, targetWorldId);
    for (const [resId, qty] of Object.entries(flight.cargo || {})) {
      if (qty > 0) {
        if (resId === 'fuel') st.fuel = Math.min(getStationFuelCap(st), (st.fuel || 0) + qty);
        else st.inventory[resId] = (st.inventory[resId] || 0) + qty;
      }
    }
    for (const crewId of flight.crewIds || []) {
      const a = state.astronauts.find((x) => x.id === crewId);
      if (a) {
        a.location = `station:${targetWorldId}`;
        a.status = 'idle';
        a.job = 'research';
        a.xp += 15;
      }
    }
    if (rocket) {
      if (rocket.stack) {
        const top = VAB_TOPS[rocket.stack.topId];
        if (top && top.kind === 'craft') {
          rocket.stack = null;
          rocket.typeId = top.craftTypeId;
          rocket.name = `${ROCKETS[top.craftTypeId].name.split(' ')[0]}-${rocket.id.slice(-3)}`;
        }
      }
      rocket.location = `station:${targetWorldId}`;
      rocket.status = 'ready';
      rocket.fuelLoaded = flight.fuelOnArrival || 0;
    }
    pushEvent(state, { type: 'sfx', sfx: 'fanfare' });
    const coMsg = installedMod ? ` + berthed ${installedMod.mod.name}!` : '!';
    pushEvent(state, {
      type: 'toast',
      level: 'good',
      message: `${rocket ? rocket.name : 'Ship'} docked at ${st.name}${coMsg}`,
    });
    state.uiDirty = true;
    return;
  }

  // Deploy Satellite in orbit
  if (flight.missionType === 'orbit') {
    const satDef = SATELLITES[flight.satelliteId];
    if (satDef) {
      state.satellites.push({
        id: `sat_${state.nextUid++}`,
        typeId: satDef.id,
        name: `${satDef.name} #${state.satellites.length + 1}`,
        worldId: targetWorldId,
        lifeRemaining: satDef.lifespanDays,
        maxLife: satDef.lifespanDays,
        orbitAngle: Math.random() * Math.PI * 2,
      });
      state.stats.satellitesDeployed += 1;
      state.stats.satDeployedByWorld[targetWorldId] =
        (state.stats.satDeployedByWorld[targetWorldId] || 0) + 1;
      pushEvent(state, {
        type: 'toast',
        level: 'good',
        message: `${satDef.name} deployed in ${targetWorld.shortName} orbit!`,
      });
      pushEvent(state, { type: 'sfx', sfx: 'fanfare' });
    }
    if (rocket) {
      if (rocket.stack) {
        // Modular fairing satellite stack — booster recovery credit already issued at liftoff
        state.rockets = state.rockets.filter((r) => r.id !== rocket.id);
      } else if (rocketDef && rocketDef.reusable && targetWorldId === 'earth') {
        rocket.location = 'earth';
        rocket.status = 'refurb';
        rocket.refurbProgress = 0;
        rocket.fuelLoaded = 0;
      } else if (rocketDef && rocketDef.reusable && state.stations[targetWorldId]) {
        rocket.location = `station:${targetWorldId}`;
        rocket.status = 'ready';
        rocket.fuelLoaded = flight.fuelOnArrival || 0;
      } else if (rocketDef && rocketDef.reusable) {
        rocket.location = 'earth';
        rocket.status = 'refurb';
        rocket.refurbProgress = 0;
        rocket.fuelLoaded = 0;
      } else {
        state.rockets = state.rockets.filter((r) => r.id !== rocket.id);
      }
    }
    releaseCrew(state, flight, state.stations[targetWorldId] ? `station:${targetWorldId}` : 'earth');
    state.uiDirty = true;
    return;
  }

  // Landing on off-world surface
  if (flight.missionType === 'land') {
    const outpost = ensureOutpost(state, targetWorldId);
    for (const [resId, qty] of Object.entries(flight.cargo || {})) {
      if (qty > 0) outpost.inventory[resId] = (outpost.inventory[resId] || 0) + qty;
    }
    for (const crewId of flight.crewIds || []) {
      const a = state.astronauts.find((x) => x.id === crewId);
      if (a) {
        a.location = targetWorldId;
        a.status = 'idle';
        a.job = a.role === 'miner' ? 'mine' : a.role === 'scientist' ? 'research' : a.role === 'engineer' ? 'craft' : 'mine';
        a.xp += 15;
      }
    }
    if (rocket) {
      if (rocket.stack) {
        const top = VAB_TOPS[rocket.stack.topId];
        if (top && top.kind === 'craft') {
          rocket.stack = null;
          rocket.typeId = top.craftTypeId;
          rocket.location = targetWorldId;
          rocket.status = 'ready';
          rocket.fuelLoaded = flight.fuelOnArrival || 0;
        } else {
          // Expendable fairing stack — discard booster after landing payload/crew
          state.rockets = state.rockets.filter((r) => r.id !== rocket.id);
        }
      } else {
        rocket.location = targetWorldId;
        rocket.status = 'ready';
        rocket.fuelLoaded = flight.fuelOnArrival || 0;
      }
    }
    pushEvent(state, { type: 'landAnim', worldId: targetWorldId, rocketTypeId: rocket ? rocket.typeId : 'selene_lander' });
    pushEvent(state, { type: 'sfx', sfx: 'fanfare' });
    pushEvent(state, {
      type: 'toast',
      level: 'good',
      message: `${rocket ? rocket.name : 'Ship'} landed at ${outpost.name}!`,
    });
    state.uiDirty = true;
    return;
  }

  // Return to Earth
  if (flight.missionType === 'return') {
    const origW = WORLDS[worldIdFromLoc(flight.originLoc || flight.originWorldId)] || WORLDS.moon;
    const labLvl = (state.hq && state.hq.research_lab) || 1;
    const retPerks = getAgencyStaffPerks(state);
    const bonusMult = (HQ_FACILITIES.research_lab.analysisBonus[labLvl - 1] || 1.0) * retPerks.sampleScienceMult;
    let sampleCount = 0;

    for (const [resId, qty] of Object.entries(flight.cargo || {})) {
      if (qty <= 0) continue;
      if (resId === 'science_sample') {
        sampleCount += qty;
        const pay = (origW.samplePay || RESOURCES.science_sample.sellPrice) * qty;
        const sci = Math.round((origW.sampleSci || RESOURCES.science_sample.scienceYield || 40) * qty * bonusMult);
        state.credits += pay;
        state.stats.totalCreditsEarned += pay;
        state.science += sci;
        state.stats.samplesReturned += qty;
      } else {
        state.earthInventory[resId] = (state.earthInventory[resId] || 0) + qty;
      }
    }
    for (const crewId of flight.crewIds || []) {
      const a = state.astronauts.find((x) => x.id === crewId);
      if (a) {
        a.location = 'earth';
        a.status = 'idle';
        a.job = 'rest';
        a.xp += 20;
      }
    }
    if (rocket) {
      rocket.location = 'earth';
      rocket.fuelLoaded = 0;
      rocket.status = (rocketDef && rocketDef.reusable) ? 'refurb' : 'ready';
      rocket.refurbProgress = 0;
      if (!rocketDef) rocket.stack = null;
    }
    const sampleMsg = sampleCount > 0 ? ` Analyzed ${sampleCount} Sample(s)!` : '';
    pushEvent(state, { type: 'landAnim', worldId: 'earth', rocketTypeId: rocket ? rocket.typeId : 'selene_lander' });
    pushEvent(state, { type: 'sfx', sfx: 'fanfare' });
    pushEvent(state, {
      type: 'toast',
      level: 'good',
      message: `${rocket ? rocket.name : 'Crew ship'} safely returned to Earth!${sampleMsg}`,
    });
    state.uiDirty = true;
  }
}

function stepOutpost(state, worldId, dt, techSet) {
  const outpost = state.outposts[worldId];
  if (!outpost) return false;
  syncOutpostModules(outpost);
  outpost.radWarning = getOutpostRadWarning(outpost);

  let interruptWarp = false;
  const crew = getWorldCrew(state, worldId, true);

  // Life support consumption (closed-loop Greenhouse + Lava Tube hab reductions)
  if (crew.length > 0) {
    const lsPerks = getAgencyStaffPerks(state);
    const perCrew = getEffectiveOutpostLsRate(outpost) * lsPerks.lifeSupportBurnMult;
    const consume = crew.length * perCrew * dt;
    outpost.inventory.life_support = Math.max(0, (outpost.inventory.life_support || 0) - consume);
    const daysLeft = getOutpostLsDays(state, worldId);
    const warnThreshold = Math.max(2.0, Math.min(8.0, (state.timeWarp / 86400) * 1.5));

    if (daysLeft < warnThreshold && !outpost.lowLsWarned) {
      outpost.lowLsWarned = true;
      if (state.timeWarp > 60) {
        state.timeWarp = 60;
        interruptWarp = true;
      }
      pushEvent(state, { type: 'sfx', sfx: 'warn' });
      pushEvent(state, {
        type: 'toast',
        level: 'alert',
        message: `Low Life Support at ${outpost.name} (${daysLeft.toFixed(1)}d left)! Warp slowed.`,
      });
      state.uiDirty = true;
    } else if (daysLeft >= warnThreshold + 1.5) {
      outpost.lowLsWarned = false;
    }

    outpost.hibernating = (outpost.inventory.life_support || 0) <= 0.001;
  } else {
    outpost.hibernating = false;
    outpost.lowLsWarned = false;
  }

  // Crew Research output
  if (!outpost.hibernating) {
    const worldBonus = (WORLDS[worldId] && WORLDS[worldId].worldBonus) || 1.0;
    const radMult = outpost.radWarning ? 0.85 : 1.0;
    const researchers = getWorldCrew(state, worldId, false).filter((a) => a.job === 'research');
    for (const r of researchers) {
      let baseRate = 0.6;
      if (r.role === 'scientist') {
        const lv = getStaffLevel(r);
        baseRate = [1.2, 1.8, 2.4, 3.0, 3.8][lv - 1] || 1.2;
      }
      if (r.trait === 'methodical') baseRate *= 1.15;
      baseRate *= getCrewEffMult(state, r);
      const rate = baseRate * worldBonus * radMult;
      state.science += rate * dt;
    }
  }

  const { efficiency } = getOutpostPower(state, worldId);
  const storageCap = getOutpostStorageCap(outpost);
  const hasIsruOrGh = (outpost.modules.sabatier_plant || 0) > 0 || (outpost.modules.greenhouse || 0) > 0;
  // Reserve 2.0t headroom when ISRU/Greenhouse present so storage never deadlocks life support
  const mineCap = hasIsruOrGh ? Math.max(0, storageCap - 2.0) : storageCap;

  // Per-slot Mining Rigs
  if (Array.isArray(outpost.slots)) {
    for (const slot of outpost.slots) {
      if (slot.moduleId !== 'mine_rig' || slot.level <= 0) continue;
      const resId = slot.mineResource || outpost.mineResource;
      const rate = getSlotMineRatePerDay(state, worldId, slot);
      slot.mineProgress = (slot.mineProgress || 0) + rate * dt;
      if (slot.mineProgress >= 1) {
        const whole = Math.floor(slot.mineProgress);
        const resDef = RESOURCES[resId];
        const used = getOutpostStorageUsed(outpost);
        if (resDef && used + resDef.mass <= mineCap) {
          const canFit = Math.floor((mineCap - used) / resDef.mass);
          const add = Math.min(whole, canFit);
          if (add > 0) {
            outpost.inventory[resId] = (outpost.inventory[resId] || 0) + add;
          }
        }
        slot.mineProgress -= whole;
      }
    }
  }

  // Passive auto-ISRU (Sabatier & Greenhouse) checking exact net mass delta
  if (outpost.autoFuel && (outpost.modules.sabatier_plant || 0) > 0 && (outpost.inventory.water_ice || 0) >= 1) {
    const hasFuelTask = outpost.craftQueue.some((q) => q.recipeId === 'isru_fuel');
    const netDelta = 3 * RESOURCES.fuel.mass - RESOURCES.water_ice.mass;
    if (!hasFuelTask && (outpost.inventory.fuel || 0) < 90 && getOutpostStorageUsed(outpost) + netDelta <= storageCap) {
      outpost.inventory.water_ice -= 1;
      outpost.craftQueue.push({ recipeId: 'isru_fuel', progress: 0 });
    }
  }
  if (outpost.autoLifeSupport && (outpost.modules.greenhouse || 0) > 0 && (outpost.inventory.water_ice || 0) >= 1) {
    const hasLsTask = outpost.craftQueue.some((q) => q.recipeId === 'grow_life_support');
    const lsCap = Math.max(20, crew.length * 40);
    const netDelta = 3 * RESOURCES.life_support.mass - RESOURCES.water_ice.mass;
    if (!hasLsTask && (outpost.inventory.life_support || 0) < lsCap && getOutpostStorageUsed(outpost) + netDelta <= storageCap) {
      outpost.inventory.water_ice -= 1;
      outpost.craftQueue.push({ recipeId: 'grow_life_support', progress: 0 });
    }
  }

  // Crafting Queue (with terrain bonus & overflow progress carry-over at high warp)
  if (outpost.craftQueue && outpost.craftQueue.length > 0 && efficiency > 0) {
    const crafters = getWorldCrew(state, worldId, false).filter((a) => a.job === 'craft');
    let crewMult = 1;
    if (!outpost.hibernating) {
      for (const c of crafters) {
        const eff = getCrewEffMult(state, c);
        if (c.role === 'engineer') {
          const lv = getStaffLevel(c);
          const bonus = [0.35, 0.50, 0.65, 0.80, 0.95][lv - 1] || 0.35;
          crewMult += bonus * eff * (c.trait === 'methodical' ? 1.15 : 1.0);
        } else {
          crewMult += 0.18 * eff * (c.trait === 'methodical' ? 1.15 : 1.0);
        }
      }
    } else {
      crewMult = 0.25;
    }
    const techMult = techSet.has('tech_metallurgy') ? 1.5 : 1.0;
    let remDt = dt;
    let guard = 0;

    while (remDt > 1e-6 && outpost.craftQueue.length > 0 && guard++ < 8) {
      const head = outpost.craftQueue[0];
      const recipe = RECIPES[head.recipeId];
      if (!recipe) {
        outpost.craftQueue.shift();
        continue;
      }
      const modLvl = Math.max(1, outpost.modules[recipe.reqModule] || 1);
      let terrainSpeed = 1.0;
      if (Array.isArray(outpost.slots)) {
        if (recipe.reqModule === 'sabatier_plant' && outpost.slots.some((s) => s.moduleId === 'sabatier_plant' && s.level > 0 && s.plotType === 'crater')) {
          terrainSpeed = 1.25;
        } else if (recipe.reqModule === 'refinery' && outpost.slots.some((s) => s.moduleId === 'refinery' && s.level > 0 && s.plotType === 'vein')) {
          terrainSpeed = 1.25;
        } else if (recipe.reqModule === 'greenhouse' && outpost.slots.some((s) => s.moduleId === 'greenhouse' && s.level > 0 && s.plotType === 'ridge')) {
          terrainSpeed = 1.2;
        }
      }
      const ratePerDay = (efficiency * crewMult * techMult * terrainSpeed * (1 + (modLvl - 1) * 0.45)) / recipe.durationDays;
      const neededDt = (1 - head.progress) / Math.max(1e-6, ratePerDay);
      if (remDt >= neededDt) {
        remDt -= neededDt;
        outpost.craftQueue.shift();
        for (const [resId, qty] of Object.entries(recipe.outputs)) {
          outpost.inventory[resId] = (outpost.inventory[resId] || 0) + qty;
          if (resId === 'fuel') {
            state.stats.fuelCraftedOffworld = (state.stats.fuelCraftedOffworld || 0) + qty;
          }
        }
        state.uiDirty = true;
      } else {
        head.progress += remDt * ratePerDay;
        remDt = 0;
      }
    }
  }

  return interruptWarp;
}

function completeExpedition(state, exp) {
  state.expeditions = state.expeditions.filter((e) => e.id !== exp.id);
  const outpost = ensureOutpost(state, exp.worldId);
  const astro = state.astronauts.find((a) => a.id === exp.astronautId);
  if (astro) {
    astro.status = 'idle';
    astro.xp += 25;
  }
  if (!state.sampledSites) state.sampledSites = {};
  if (!state.sampledSites[exp.worldId]) state.sampledSites[exp.worldId] = [];
  const alreadySampled = state.sampledSites[exp.worldId].includes(exp.siteId);
  if (!alreadySampled) {
    state.sampledSites[exp.worldId].push(exp.siteId);
  }

  const samplesGot = alreadySampled ? 0 : exp.samples;
  if (samplesGot > 0) {
    outpost.inventory.science_sample = (outpost.inventory.science_sample || 0) + samplesGot;
  }
  const oreMult = alreadySampled ? 0.5 : 1.0;
  for (const [resId, qty] of Object.entries(exp.ore || {})) {
    const add = Math.max(1, Math.round(qty * oreMult));
    outpost.inventory[resId] = (outpost.inventory[resId] || 0) + add;
  }
  if (exp.usedRover) {
    outpost.inventory.rover_unit = (outpost.inventory.rover_unit || 0) + 1;
  }
  const sciBonus = alreadySampled ? 4 : 10;
  state.science += sciBonus;
  pushEvent(state, { type: 'sfx', sfx: 'fanfare' });
  pushEvent(state, {
    type: 'toast',
    level: 'good',
    message: `Expedition to ${exp.siteName} returned! (${samplesGot > 0 ? `${samplesGot} Sample(s) & ore` : 'repeat survey ore'}, +${sciBonus} ⚗️)`,
  });
  state.uiDirty = true;
}

function stepAutoRoutes(state, techSet) {
  for (const rocket of state.rockets) {
    if (!rocket.autoRoute || rocket.status !== 'ready') continue;
    const route = rocket.autoRoute;
    const targetWorld = WORLDS[route.targetWorldId];
    const outpost = state.outposts[route.targetWorldId];
    if (!targetWorld || !outpost || !(outpost.modules.landing_pad >= 1)) continue;
    const def = ROCKETS[rocket.typeId];
    if (!def || !def.reusable) continue;

    if (rocket.location === 'earth') {
      const cargo = {};
      if ((outpost.inventory.life_support || 0) < 8 && (state.earthInventory.life_support || 0) >= 2) {
        cargo.life_support = 2;
      }
      const plan = evaluateFlightPlan({
        rocketDef: def,
        originLoc: 'earth',
        targetLoc: route.targetWorldId,
        missionType: 'land',
        payloadMass: (cargo.life_support || 0) * RESOURCES.life_support.mass,
        fuelUnits: def.maxFuelUnits,
        techSet,
      });
      if (!plan.valid) continue;
      const fuelNeeded = Math.min(def.maxFuelUnits, plan.minFuelNeeded + 4);
      if ((state.earthInventory.fuel || 0) >= fuelNeeded) {
        state.earthInventory.fuel -= fuelNeeded;
        for (const [k, v] of Object.entries(cargo)) state.earthInventory[k] -= v;
        const arriveFuel = Math.max(0, fuelNeeded - plan.minFuelNeeded);
        rocket.status = 'flying';
        state.flights.push({
          id: `fl_${state.nextUid++}`,
          rocketId: rocket.id,
          rocketTypeId: rocket.typeId,
          rocketName: rocket.name,
          missionType: 'land',
          originLoc: 'earth',
          originWorldId: 'earth',
          targetLoc: route.targetWorldId,
          targetWorldId: route.targetWorldId,
          satelliteId: null,
          cargo,
          crewIds: [],
          fuelOnArrival: arriveFuel,
          progress: 0,
          durationDays: plan.durationDays,
        });
        state.stats.launches += 1;
        state.uiDirty = true;
      }
    } else if (rocket.location === route.targetWorldId) {
      // Pick valid export resource (use configured if present on world, else mined resource)
      const exportRes = (route.exportResource && targetWorld.resources.includes(route.exportResource))
        ? route.exportResource
        : (outpost.mineResource || targetWorld.resources[0]);
      const avail = Math.floor(outpost.inventory[exportRes] || 0);
      const resDef = RESOURCES[exportRes];
      if (avail < 2 || !resDef) continue;
      const qty = Math.min(avail, Math.floor(def.maxPayload / resDef.mass));
      if (qty <= 0) continue;
      const padDiscount = (outpost.modules.landing_pad || 0) >= 3 ? 0.85 : 1.0;
      const plan = evaluateFlightPlan({
        rocketDef: def,
        originLoc: route.targetWorldId,
        targetLoc: 'earth',
        missionType: 'return',
        payloadMass: qty * resDef.mass,
        fuelUnits: def.maxFuelUnits,
        techSet,
        padDiscount,
      });
      if (!plan.valid) continue;
      const neededFuel = plan.minFuelNeeded;
      const localFuel = Math.floor((outpost.inventory.fuel || 0) + (rocket.fuelLoaded || 0));
      if (localFuel >= neededFuel) {
        outpost.inventory[exportRes] -= qty;
        const fromTank = Math.min(rocket.fuelLoaded || 0, neededFuel);
        rocket.fuelLoaded -= fromTank;
        outpost.inventory.fuel = Math.max(0, (outpost.inventory.fuel || 0) - (neededFuel - fromTank));
        rocket.status = 'flying';
        state.flights.push({
          id: `fl_${state.nextUid++}`,
          rocketId: rocket.id,
          rocketTypeId: rocket.typeId,
          rocketName: rocket.name,
          missionType: 'return',
          originLoc: route.targetWorldId,
          originWorldId: route.targetWorldId,
          targetLoc: 'earth',
          targetWorldId: 'earth',
          satelliteId: null,
          cargo: { [exportRes]: qty },
          crewIds: [],
          fuelOnArrival: 0,
          progress: 0,
          durationDays: plan.durationDays,
        });
        state.uiDirty = true;
      }
    }
  }
}

export function evaluateContracts(state) {
  let anyChanged = false;
  for (const contract of state.activeContracts) {
    if (contract.ready) continue;
    if (isContractComplete(state, contract)) {
      contract.ready = true;
      anyChanged = true;
      pushEvent(state, { type: 'sfx', sfx: 'fanfare' });
      pushEvent(state, {
        type: 'toast',
        level: 'good',
        message: `Contract Ready to Claim: ${contract.title}!`,
      });
    }
  }
  if (anyChanged) state.uiDirty = true;
}

export function isContractComplete(state, contract) {
  const c = contract.check;
  if (!c) return false;
  switch (c.type) {
    case 'sat_count_world':
      return state.satellites.filter((s) => s.worldId === c.worldId && s.lifeRemaining > 0).length >= c.count;
    case 'sat_type_world':
      return state.satellites.filter((s) => s.worldId === c.worldId && s.typeId === c.satType && s.lifeRemaining > 0).length >= c.count;
    case 'tech_count':
      return (state.unlockedTechs || []).length >= c.count;
    case 'scan_count_world':
      return ((state.stats.scansByWorld && state.stats.scansByWorld[c.worldId]) || 0) >= c.count;
    case 'station_count':
      return Object.keys(state.stations || {}).length >= c.count;
    case 'station_docked_craft':
      return state.rockets.filter((r) => isStationLoc(r.location) && ROCKETS[r.typeId] && (ROCKETS[r.typeId].isCapsule || ROCKETS[r.typeId].isVacuumLander)).length >= c.count;
    case 'outpost_exists':
      return Boolean(state.outposts[c.worldId]);
    case 'outpost_crew':
      return getWorldCrew(state, c.worldId, true).length >= c.count;
    case 'outpost_modules': {
      const op = state.outposts[c.worldId];
      if (!op) return false;
      const sum = Object.values(op.modules || {}).reduce((acc, n) => acc + (n || 0), 0);
      return sum >= c.count;
    }
    case 'stat_gte':
      return (state.stats[c.key] || 0) >= c.value;
    case 'sat_deployed_since': {
      const cur = (state.stats.satDeployedByWorld && state.stats.satDeployedByWorld[c.worldId]) || 0;
      return cur - (contract.snapshot.base || 0) >= c.targetDelta;
    }
    case 'resource_sold_since': {
      const cur = (state.stats.resourceSold && state.stats.resourceSold[c.resourceId]) || 0;
      return cur - (contract.snapshot.base || 0) >= c.targetDelta;
    }
    case 'stat_delta': {
      const cur = state.stats[c.key] || 0;
      return cur - (contract.snapshot.base || 0) >= c.targetDelta;
    }
    default:
      return false;
  }
}

export function applyOfflineProgress(state, elapsedSeconds) {
  if (!state.offlineEnabled || !elapsedSeconds || elapsedSeconds < 15) return null;
  const rawDays = Math.min(5.0, (elapsedSeconds / 60) * 0.25);
  if (rawDays < 0.08) return null;

  const startCredits = state.credits;
  const startScience = state.science;
  const startDay = state.gameDay;
  let simulated = 0;
  let stoppedForSafety = false;
  const step = 0.05;

  while (simulated < rawDays) {
    for (const worldId of Object.keys(state.outposts)) {
      if (getOutpostLsDays(state, worldId) < 2.0) {
        stoppedForSafety = true;
        break;
      }
    }
    if (stoppedForSafety) break;
    const dt = Math.min(step, rawDays - simulated);
    stepSimulation(state, dt);
    simulated += dt;
  }

  return {
    daysElapsed: Math.round((state.gameDay - startDay) * 10) / 10,
    creditsEarned: Math.round(state.credits - startCredits),
    scienceEarned: Math.round((state.science - startScience) * 10) / 10,
    stoppedForSafety,
  };
}
