// Deterministic simulation engine with curated colonies, orbital stations, audit fixes & arrival auto-slow
import {
  COLONY_SYNERGIES,
  EXPEDITION_EVENTS,
  HQ_FACILITIES,
  METAL_RESOURCES,
  OUTPOST_MODULES,
  RECIPES,
  RESOURCES,
  ROCKETS,
  ROVER_TIERS,
  SATELLITES,
  VOLATILE_RESOURCES,
  evaluateSquadSynergies,
  getStaffLevel,
} from '../data/catalog.js';
import { STATION_PAYLOAD_MODULES, VAB_TOPS } from '../data/parts.js';
import { WORLDS, WORLD_ORDER, isAirlessLowGWorld, isStationLoc, worldIdFromLoc } from '../data/worlds.js';
import { evaluateFlightPlan } from './physics.js';
import {
  ensureOutpost,
  ensureStation,
  getAgencyStaffPerks,
  getCuratedSiteBonuses,
  getOutpostBeds,
  getOutpostStorageCap,
  getOutpostStorageUsed,
  getParkedRocketForAstronaut,
  getStationBerths,
  getStationFuelCap,
  getStationMetrics,
  getTechSet,
  hasCargoItems,
  nextId,
  pushEvent,
  refreshRecruitPool,
  syncOutpostModules,
} from './state.js';
import { evaluateTrophies } from './trophies.js';

export const LS_PER_CREW_PER_DAY = 0.10;         // 1 unit (0.2t) = 10 crew-days
export const STATION_LS_PER_CREW_PER_DAY = 0.02; // closed-loop centrifuge station

const hasOwn = (obj, key) => typeof key === 'string' && obj != null && Object.prototype.hasOwnProperty.call(obj, key);
const own = (obj, key) => (hasOwn(obj, key) ? obj[key] : undefined);

export function addScience(state, amount) {
  if (!state || !(amount > 0) || !Number.isFinite(amount)) return 0;
  state.science = (Number.isFinite(state.science) ? state.science : 0) + amount;
  if (!state.stats) state.stats = {};
  state.stats.totalScienceEarned = (Number.isFinite(state.stats.totalScienceEarned) ? state.stats.totalScienceEarned : 0) + amount;
  return amount;
}

// Audit #1: Shared Minimalist trait (-20% LS consumption) across all 3 LS loops
export function getCrewLsBurnPerDay(crewList, baseRate) {
  if (!Array.isArray(crewList) || crewList.length === 0 || !(baseRate > 0)) return 0;
  let total = 0;
  for (const a of crewList) {
    if (!a) continue;
    total += baseRate * (a.trait === 'minimalist' ? 0.8 : 1.0);
  }
  return total;
}

// Audit #2: Shared Veteran trait (+25% mission/expedition XP) across all 6 XP grants
export function awardCrewXp(astro, baseXp) {
  if (!astro || !(baseXp > 0)) return 0;
  const gain = Math.round(baseXp * (astro.trait === 'veteran' ? 1.25 : 1.0));
  astro.xp = (Number.isFinite(astro.xp) ? astro.xp : 0) + gain;
  return gain;
}

// Audit #14: Shared world science multiplier (wires venus.scienceMult = 2.5)
export function getWorldScienceMult(worldId) {
  const w = own(WORLDS, worldId);
  if (!w) return 1.0;
  return w.scienceMult || w.worldBonus || 1.0;
}

// Audit #17: Flag-driven dust storm check (replaces hardcoded worldId === 'mars')
export function isWorldInDustStorm(state, worldId) {
  return Boolean(own(WORLDS, worldId)?.hasDustStorms) && (state.gameDay || 0) < (state.marsDustStormUntil || 0);
}

// Audit #13 + Curated colonies: Natural Lava Tube shelter check (strictly false on Venus Aerostats!)
export function hasOutpostNaturalShelter(outpost, worldId = null) {
  const wId = worldId || (outpost && outpost.worldId);
  const w = own(WORLDS, wId);
  if (!w || w.cloudStationOnly) return false;
  return Boolean(w.hasLavaTubeShelter || (outpost && outpost.siteBonuses && outpost.siteBonuses.hasLavaTube));
}

// Audit #5: Flagship squad detection (active flights & deployed off-world crews; excludes Earth HQ)
export function getFlagshipAstroIds(state) {
  const ids = new Set();
  if (!state || !Array.isArray(state.astronauts)) return ids;

  // 1. Active in-flight squads (note: astronaut.location stays at originLoc while status === 'flying')
  for (const f of state.flights || []) {
    const fCrew = (f.crewIds || [])
      .map((id) => state.astronauts.find((x) => x.id === id))
      .filter(Boolean);
    if (evaluateSquadSynergies(fCrew).some((s) => s.id === 'flagship')) {
      for (const a of fCrew) ids.add(a.id);
    }
  }

  // 2. Deployed off-world outposts & orbital stations (excludes Earth HQ a.location === 'earth')
  const byLoc = new Map();
  for (const a of state.astronauts) {
    if (!a || a.status === 'flying' || a.location === 'earth') continue;
    if (!byLoc.has(a.location)) byLoc.set(a.location, []);
    byLoc.get(a.location).push(a);
  }
  for (const group of byLoc.values()) {
    if (evaluateSquadSynergies(group).some((s) => s.id === 'flagship')) {
      for (const a of group) ids.add(a.id);
    }
  }
  return ids;
}

export function hasActiveFlagship(state) {
  return getFlagshipAstroIds(state).size > 0;
}

function readOutpostBldgLvl(outpost, key) {
  if (!outpost) return 0;
  const raw = outpost.buildings?.[key] ?? outpost.modules?.[key] ?? 0;
  const n = Math.floor(Number(raw) || 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export function getAllOutpostSynergyStatuses(state, worldId) {
  const w = own(WORLDS, worldId);
  if (!w || worldId === 'earth') return [];
  const op = own(state && state.outposts, worldId);
  const st = own(state && state.stations, worldId);
  const isAero = Boolean(w.cloudStationOnly);
  const isAirless = isAirlessLowGWorld(w);

  const hasRover = Boolean(
    op && (
      (op.inventory?.rover_unit || 0) >= 1 ||
      (op.roverLevel || 1) >= 2 ||
      (state?.expeditions || []).some((e) => e && e.worldId === worldId && e.usedRover)
    )
  );

  const out = [];
  for (const syn of COLONY_SYNERGIES) {
    if (syn.airlessOnly && !isAirless) continue;
    if (syn.aerostatOnly && !isAero) continue;
    let active = false;
    switch (syn.id) {
      case 'biosphere_wellness':
        active = Boolean(op && readOutpostBldgLvl(op, 'habitat') >= 1 && readOutpostBldgLvl(op, 'greenhouse') >= 1 && readOutpostBldgLvl(op, 'med_dome') >= 1);
        break;
      case 'industrial_catapult':
        active = Boolean(op && isAirless && readOutpostBldgLvl(op, 'mass_driver') >= 1 && (readOutpostBldgLvl(op, 'mine_rig') >= 1 || readOutpostBldgLvl(op, 'refinery') >= 1));
        break;
      case 'field_science_network':
        active = Boolean(op && readOutpostBldgLvl(op, 'surface_lab') >= 1 && hasRover);
        break;
      case 'aerostat_sky_refinery':
        active = Boolean(op && isAero && readOutpostBldgLvl(op, 'cloud_scoop') >= 1 && (readOutpostBldgLvl(op, 'sabatier_plant') >= 1 || readOutpostBldgLvl(op, 'refinery') >= 1 || readOutpostBldgLvl(op, 'greenhouse') >= 1));
        break;
      case 'orbital_resort':
        active = Boolean((st?.modules?.space_hotel || 0) >= 1 && ((st?.modules?.centrifuge || 0) >= 1 || readOutpostBldgLvl(op, 'med_dome') >= 1));
        break;
      default:
        break;
    }
    out.push({ ...syn, active });
  }
  return out;
}

export function getOutpostSynergies(state, worldId) {
  return getAllOutpostSynergyStatuses(state, worldId).filter((s) => s.active);
}

export function getOutpostRadWarning(outpost) {
  // Curated colony dioramas place the Fission Reactor on an isolated shielded perimeter anchor
  if (!outpost) return false;
  return false;
}

export function getOutpostPower(state, worldId) {
  const outpost = own(state && state.outposts, worldId);
  const world = own(WORLDS, worldId);
  if (!outpost || !world) return { gen: 0, use: 0, efficiency: 1 };
  const sb = outpost.siteBonuses || getCuratedSiteBonuses(worldId);
  const b = (outpost.buildings && Object.keys(outpost.buildings).some((k) => outpost.buildings[k] > 0))
    ? outpost.buildings
    : (outpost.modules || outpost.buildings || {});
  let gen = 0;
  let use = 0;

  for (const [modId, rawLvl] of Object.entries(b)) {
    const lvl = Math.floor(Number(rawLvl) || 0);
    if (lvl <= 0) continue;
    const def = own(OUTPOST_MODULES, modId);
    if (!def) continue;
    if (modId === 'solar_array') {
      const siteMult = (sb && sb.solarMult) || 1.0;
      const dustMult = isWorldInDustStorm(state, worldId) ? 0.40 : 1.0;
      gen += def.powerGen * lvl * world.solarFactor * siteMult * dustMult;
    } else if (def.powerGen > 0) {
      gen += def.powerGen * lvl;
    }
    if (def.powerUse > 0) {
      use += def.powerUse * lvl;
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

export function getEffectiveOutpostLsRate(outpost, worldId = null) {
  if (!outpost) return LS_PER_CREW_PER_DAY;
  const wId = worldId || outpost.worldId;
  const ghLvl = readOutpostBldgLvl(outpost, 'greenhouse');
  const habLvl = readOutpostBldgLvl(outpost, 'habitat');
  const medLvl = readOutpostBldgLvl(outpost, 'med_dome');
  const closedLoopMult = Math.max(0.2, 1 - ghLvl * 0.2);
  const sb = outpost.siteBonuses || getCuratedSiteBonuses(wId);
  const shelterMult = (habLvl > 0 && hasOutpostNaturalShelter(outpost, wId))
    ? ((sb && sb.habitatLsMult) || 0.85)
    : 1.0;
  const biosphereMult = (habLvl >= 1 && ghLvl >= 1 && medLvl >= 1) ? 0.75 : 1.0;
  return LS_PER_CREW_PER_DAY * closedLoopMult * shelterMult * biosphereMult;
}

export function getOutpostLsDays(state, worldId) {
  const outpost = own(state && state.outposts, worldId);
  if (!outpost) return Infinity;
  const crew = getWorldCrew(state, worldId, true);
  if (crew.length <= 0) return Infinity;
  const stock = outpost.inventory.life_support || 0;
  const perks = getAgencyStaffPerks(state);
  const perCrew = getEffectiveOutpostLsRate(outpost, worldId) * perks.lifeSupportBurnMult;
  const burnPerDay = getCrewLsBurnPerDay(crew, perCrew);
  return burnPerDay > 0 ? stock / burnPerDay : Infinity;
}

export function getVeinMultiplier(state, worldId, resourceId) {
  const w = own(WORLDS, worldId);
  const rawBase = w && w.veinMultipliers ? own(w.veinMultipliers, resourceId) : undefined;
  const base = (typeof rawBase === 'number' && Number.isFinite(rawBase) && rawBase > 0) ? rawBase : 1.0;
  const worldBonuses = state && state.veinBonuses ? own(state.veinBonuses, worldId) : undefined;
  const rawBonus = worldBonuses ? own(worldBonuses, resourceId) : undefined;
  const bonus = (typeof rawBonus === 'number' && Number.isFinite(rawBonus) && rawBonus > 0) ? rawBonus : 0;
  return Math.round((base + bonus) * 100) / 100;
}

function getCrewEffMult(state, astro) {
  if (!astro) return 1.0;
  const fat = astro.fatigue || 0;
  if (fat >= 61 && !getAgencyStaffPerks(state).fatigueCohesionUnlocked) return 0.5;
  return 1.0;
}

function calcCuratedMineRate(state, worldId, mineLvl, resId) {
  const outpost = own(state && state.outposts, worldId);
  if (!outpost || !(mineLvl > 0)) return 0;
  const techSet = getTechSet(state);
  const { efficiency } = getOutpostPower(state, worldId);
  const activeOutpostCrew = getWorldCrew(state, worldId, false).filter(
    (a) => !getParkedRocketForAstronaut(state, a.id)
  );
  const workers = activeOutpostCrew.filter((a) => a.job === 'mine');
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
  // Audit #4: Ironclad synergy (+20% mining when Engineer + Geologist present at active outpost)
  const ironcladMult = (!outpost.hibernating && evaluateSquadSynergies(activeOutpostCrew).some((s) => s.id === 'ironclad'))
    ? 1.2
    : 1.0;

  const techMult = techSet.has('tech_drills') ? 1.6 : 1.0;
  const veinMult = getVeinMultiplier(state, worldId, resId);
  const sb = outpost.siteBonuses || getCuratedSiteBonuses(worldId);
  let siteMult = 1.0;
  if (VOLATILE_RESOURCES.has(resId)) siteMult = (sb && sb.volatileMineMult) || 1.0;
  else if (METAL_RESOURCES.has(resId)) siteMult = (sb && sb.metalMineMult) || 1.0;

  const base = 0.45 * mineLvl;
  const hibeMult = outpost.hibernating ? 0.25 : 1.0;
  const radMult = outpost.radWarning ? 0.85 : 1.0;
  const unboardedCount = getWorldCrew(state, worldId, true).filter(
    (a) => !getParkedRocketForAstronaut(state, a.id)
  ).length;
  const crowdMult = unboardedCount > getOutpostBeds(outpost) ? 0.5 : 1.0;
  return Math.round(base * veinMult * siteMult * crewMult * ironcladMult * techMult * efficiency * hibeMult * radMult * crowdMult * 100) / 100;
}

export function getSlotMineRatePerDay(state, worldId, slot) {
  const outpost = own(state && state.outposts, worldId);
  if (!outpost || !slot || slot.moduleId !== 'mine_rig' || slot.level <= 0) return 0;
  const resId = slot.mineResource || outpost.mineResource || (own(WORLDS, worldId)?.resources?.[0]);
  return calcCuratedMineRate(state, worldId, slot.level, resId);
}

export function getMineRatePerDay(state, worldId) {
  const outpost = own(state && state.outposts, worldId);
  if (!outpost) return 0;
  const mineLvl = readOutpostBldgLvl(outpost, 'mine_rig');
  if (mineLvl <= 0) return 0;
  const resId = outpost.mineResource || (own(WORLDS, worldId)?.resources?.[0]);
  return calcCuratedMineRate(state, worldId, mineLvl, resId);
}

export function getOutpostSciencePerDay(state, worldId) {
  const outpost = own(state && state.outposts, worldId);
  if (!outpost || outpost.hibernating) return 0;
  const labLvl = readOutpostBldgLvl(outpost, 'surface_lab');
  if (labLvl <= 0) return 0;
  const { efficiency } = getOutpostPower(state, worldId);
  if (efficiency <= 0) return 0;
  const basePerLvl = (OUTPOST_MODULES.surface_lab && OUTPOST_MODULES.surface_lab.sciPerDay) || 1.4;
  const worldSciMult = getWorldScienceMult(worldId);
  const syns = getOutpostSynergies(state, worldId);
  const synMult = syns.some((s) => s.id === 'field_science_network') ? 1.25 : 1.0;
  const scientists = getWorldCrew(state, worldId, false).filter(
    (a) => a.role === 'scientist' && !getParkedRocketForAstronaut(state, a.id)
  ).length;
  return Math.round(basePerLvl * labLvl * efficiency * worldSciMult * synMult * (1 + scientists * 0.2) * 100) / 100;
}

export function getStationTourismPerDay(state, worldId) {
  const st = own(state && state.stations, worldId);
  if (!st) return 0;
  const metrics = getStationMetrics(st);
  if (metrics.tourismIncomePerDay <= 0) return 0;
  const scenicMap = { earth: 1.0, moon: 1.25, phobos: 1.35, mars: 1.5, venus: 1.6, ceres: 1.45 };
  const scenicMult = scenicMap[worldId] || 1.5;
  const op = own(state && state.outposts, worldId);
  const hasResort = (st.modules?.centrifuge || 0) >= 1 || readOutpostBldgLvl(op, 'med_dome') >= 1;
  return Math.round(metrics.tourismIncomePerDay * scenicMult * (hasResort ? 1.25 : 1.0));
}

// Audit #10 + #14 + Station Refits: Zero-G Lab + Centrifuge (+1.5/d even when zero_g_lab === 0)
export function getStationSciencePerDay(state, worldId) {
  const st = own(state && state.stations, worldId);
  if (!st) return 0;
  const metrics = getStationMetrics(st);
  if (metrics.baseSciencePerDay <= 0) return 0;
  const worldSciMult = getWorldScienceMult(worldId);
  const scientists = getStationCrew(state, worldId).filter(
    (a) => a.role === 'scientist' && !getParkedRocketForAstronaut(state, a.id)
  ).length;
  return Math.round(metrics.baseSciencePerDay * worldSciMult * (1 + scientists * 0.5) * 100) / 100;
}

export function getSatelliteEffectiveIncome(sat, sameClassIndex) {
  const def = sat ? own(SATELLITES, sat.typeId) : null;
  if (!def || sat.lifeRemaining <= 0) return { credits: 0, science: 0 };
  const softCapMult = sameClassIndex < 2 ? 1.0 : 0.25;
  const scaled = (def.id === 'deepspace_relay' || def.id === 'orbital_telescope');
  const creditWorldBonus = scaled ? (own(WORLDS, sat.worldId)?.worldBonus || 1.0) : 1.0;
  const sciWorldBonus = scaled ? getWorldScienceMult(sat.worldId) : 1.0;
  return {
    credits: def.dailyCredits * softCapMult * creditWorldBonus,
    science: def.dailyScience * softCapMult * sciWorldBonus,
  };
}

export function getEffectiveSellPrice(state, resId) {
  const def = own(RESOURCES, resId);
  if (!def || !def.sellPrice) return 0;
  const custom = state && state.marketPrices && own(state.marketPrices, resId);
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
  const rawLabLvl = state.hq && typeof state.hq.research_lab === 'number' ? state.hq.research_lab : 1;
  if (rawLabLvl > 0) {
    science += HQ_FACILITIES.research_lab.sciencePerDay[rawLabLvl - 1] || 0.5;
  }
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
    credits += getStationTourismPerDay(state, wId);
  }

  for (const [worldId, outpost] of Object.entries(state.outposts)) {
    if (outpost.hibernating) continue;
    science += getOutpostSciencePerDay(state, worldId);
    const worldSciMult = getWorldScienceMult(worldId);
    const researchers = getWorldCrew(state, worldId, false).filter(
      (a) => a.job === 'research' && !getParkedRocketForAstronaut(state, a.id)
    );
    for (const r of researchers) {
      let rate = 0.6;
      if (r.role === 'scientist') {
        const lv = getStaffLevel(r);
        rate = [1.2, 1.8, 2.4, 3.0, 3.8][lv - 1] || 1.2;
      }
      if (r.trait === 'methodical') rate *= 1.15;
      rate *= getCrewEffMult(state, r);
      science += rate * worldSciMult;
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
  evaluateTrophies(state);
}

function stepChunk(state, dt) {
  state.gameDay += dt;
  const techSet = getTechSet(state);
  let interruptWarp = false;

  // 1. Earth HQ passive Science & capped Propellant Plant
  const rawLabLvl = state.hq && typeof state.hq.research_lab === 'number' ? state.hq.research_lab : 1;
  if (rawLabLvl > 0) {
    const labSci = (HQ_FACILITIES.research_lab.sciencePerDay[rawLabLvl - 1] || 0.5) * dt;
    addScience(state, labSci);
  }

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

  // 1c. Crew fatigue buildup / Rest relief (Audit #5 Flagship + Audit #11 Rest + Phase 2 med_dome & synergies)
  const simPerks = getAgencyStaffPerks(state);
  if ((state.gameDay || 0) - (state.lastPoolRefreshDay || 0) >= 15) {
    refreshRecruitPool(state);
  }
  const acadLvl = (state.hq && state.hq.astronaut_center) || 1;
  const rnrRate = 12 + acadLvl * 5;
  const flagshipIds = getFlagshipAstroIds(state);
  for (const a of state.astronauts || []) {
    if (typeof a.fatigue !== 'number' || !Number.isFinite(a.fatigue)) a.fatigue = 0;
    const traitMult = a.trait === 'low_g' ? 0.75 : 1.0;
    const flagshipMult = flagshipIds.has(a.id) ? 0.75 : 1.0;

    if (a.location === 'earth' && a.status === 'idle') {
      a.fatigue = Math.max(0, a.fatigue - rnrRate * dt);
    } else if (a.status === 'flying') {
      a.fatigue = Math.min(100, a.fatigue + 0.8 * traitMult * simPerks.fatigueBuildMult * flagshipMult * dt);
    } else if (isStationLoc(a.location)) {
      const st = own(state.stations, worldIdFromLoc(a.location));
      const hasCent = (st?.modules?.centrifuge || 0) >= 1;
      const hasHalo = (st?.modules?.hab_ring || 0) >= 1;
      const isSeated = Boolean(getParkedRocketForAstronaut(state, a.id));
      const isResting = a.status === 'idle' && a.job === 'rest' && !isSeated;
      if (isResting) {
        if (hasCent) {
          const centRefitMult = 1 + Math.min(2, Math.max(0, st?.refits?.centrifuge || 0)) * 0.15;
          a.fatigue = Math.max(0, a.fatigue - 5.5 * centRefitMult * dt);
        } else if (hasHalo) {
          a.fatigue = Math.max(0, a.fatigue - 2.5 * dt);
        } else {
          a.fatigue = Math.min(100, a.fatigue + 1.8 * 0.25 * traitMult * simPerks.fatigueBuildMult * flagshipMult * dt);
        }
      } else {
        const baseBuild = (hasCent || hasHalo) ? 0.9 : 1.8;
        a.fatigue = Math.min(100, a.fatigue + baseBuild * traitMult * simPerks.fatigueBuildMult * flagshipMult * dt);
      }
    } else if (a.location !== 'earth') {
      const op = own(state.outposts, a.location);
      const hasHab = readOutpostBldgLvl(op, 'habitat') >= 1;
      const medLvl = readOutpostBldgLvl(op, 'med_dome');
      const ghLvl = readOutpostBldgLvl(op, 'greenhouse');
      const hasShelter = hasHab && hasOutpostNaturalShelter(op, a.location);
      const isSeated = Boolean(getParkedRocketForAstronaut(state, a.id));
      const isResting = a.status === 'idle' && a.job === 'rest' && !isSeated;
      const { efficiency: pwrEff } = op ? getOutpostPower(state, a.location) : { efficiency: 1 };
      const medEff = Math.max(0.4, pwrEff);
      const hasBiosphere = hasHab && ghLvl >= 1 && medLvl >= 1;
      const stOrbit = own(state.stations, a.location);
      const hasResort = (stOrbit?.modules?.space_hotel || 0) >= 1 && ((stOrbit?.modules?.centrifuge || 0) >= 1 || medLvl >= 1);
      if (isResting && op && !op.hibernating && (hasHab || medLvl >= 1)) {
        const baseRelief = (hasShelter ? 6.0 : (hasHab ? 4.5 : 2.5)) + medLvl * 3.2 * medEff;
        const synMult = (hasBiosphere ? 1.40 : 1.0) * (hasResort ? 1.15 : 1.0);
        a.fatigue = Math.max(0, a.fatigue - baseRelief * synMult * dt);
      } else if (isResting) {
        a.fatigue = Math.min(100, a.fatigue + 3.2 * 0.25 * traitMult * simPerks.fatigueBuildMult * flagshipMult * dt);
      } else {
        const medWorkMult = medLvl > 0 ? Math.max(0.65, 1 - medLvl * 0.10 * medEff) : 1.0;
        a.fatigue = Math.min(100, a.fatigue + 3.2 * medWorkMult * traitMult * simPerks.fatigueBuildMult * flagshipMult * dt);
      }
    }
  }

  // 1d. Flag-driven periodic dust storms (Audit #17: WORLDS[wId].hasDustStorms)
  const dustWorldIds = Object.keys(state.outposts || {}).filter((wId) => Boolean(own(WORLDS, wId)?.hasDustStorms));
  if (dustWorldIds.length > 0) {
    const stormWorld = own(WORLDS, dustWorldIds[0]);
    const day = state.gameDay || 0;
    if (stormWorld && day >= (state.marsNextStormDay || 45) && day >= (state.marsDustStormUntil || 0)) {
      state.marsDustStormUntil = day + 7;
      state.marsNextStormDay = day + 52;
      state.marsDustWarned = true;
      pushEvent(state, { type: 'toast', level: 'warn', message: `${stormWorld.shortName} Dust Storm! Solar output reduced 60% for 7 SOLs.` });
      if (state.autoPauseEvents && state.timeWarp >= 3600) {
        state.timeWarp = 0;
        interruptWarp = true;
      }
      state.uiDirty = true;
    } else if (stormWorld && state.marsDustWarned && day >= (state.marsDustStormUntil || 0)) {
      state.marsDustWarned = false;
      pushEvent(state, { type: 'toast', level: 'good', message: `${stormWorld.shortName} dust storm cleared — solar power restored!` });
      state.uiDirty = true;
    }
  }

  // 2. Refurbishing rockets
  for (const rocket of state.rockets) {
    if (rocket.status === 'refurb') {
      const def = own(ROCKETS, rocket.typeId);
      const dur = (def && def.refurbDays) || 1.5;
      const curRefurb = (typeof rocket.refurbProgress === 'number' && Number.isFinite(rocket.refurbProgress)) ? rocket.refurbProgress : 0;
      rocket.refurbProgress = curRefurb + (dt * simPerks.refurbSpeedMult) / dur;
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
    const def = own(SATELLITES, sat.typeId);
    if (!def) continue;
    const key = `${sat.worldId}:${sat.typeId}`;
    const idx = classCounters[key] || 0;
    classCounters[key] = idx + 1;

    sat.lifeRemaining = Math.max(0, sat.lifeRemaining - dt);
    const inc = getSatelliteEffectiveIncome(sat, idx);
    const earned = inc.credits * dt;
    state.credits += earned;
    state.stats.totalCreditsEarned += earned;
    addScience(state, inc.science * dt);
    if (def.scanPower > 0 && hasOwn(WORLDS, sat.worldId)) {
      scanPowerByWorld[sat.worldId] = (own(scanPowerByWorld, sat.worldId) || 0) + def.scanPower;
    }
    if (sat.lifeRemaining === 0) {
      const wShort = own(WORLDS, sat.worldId)?.shortName || sat.worldId;
      pushEvent(state, { type: 'toast', level: 'warn', message: `${sat.name} orbiting ${wShort} retired.` });
      state.uiDirty = true;
    }
  }

  // 3a. Orbital Station Space Hotel tourism revenue (before upkeep so hotels offset station overhead!)
  for (const wId of Object.keys(state.stations || {})) {
    const st = own(state.stations, wId);
    if (!st) continue;
    const tourismRate = getStationTourismPerDay(state, wId);
    if (tourismRate > 0) {
      const rev = tourismRate * dt;
      state.credits += rev;
      state.stats.totalCreditsEarned = (state.stats.totalCreditsEarned || 0) + rev;
      const metrics = getStationMetrics(st);
      state.stats.touristsHosted = Math.round(((state.stats.touristsHosted || 0) + metrics.touristCap * 0.15 * dt) * 100) / 100;
    }
  }

  // 3b. Daily recurring upkeep applied AFTER satellite & tourism income (prevents false bankruptcy at $0 when net-positive!)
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

  // 4. Orbital Stations (Zero-G Lab + Centrifuge science & closed-loop LS with Minimalist trait)
  for (const wId of Object.keys(state.stations || {})) {
    const st = own(state.stations, wId);
    if (!st) continue;
    const sciRate = getStationSciencePerDay(state, wId);
    if (sciRate > 0) addScience(state, sciRate * dt);
    const stCrew = getStationCrew(state, wId);
    if (stCrew.length > 0 && (st.inventory.life_support || 0) > 0) {
      const stBurn = getCrewLsBurnPerDay(stCrew, STATION_LS_PER_CREW_PER_DAY);
      st.inventory.life_support = Math.max(0, st.inventory.life_support - stBurn * dt);
    }
  }

  // 5. Active orbital surface scans
  const reconBonus = techSet.has('tech_recon') ? 1.5 : 1.0;
  for (const [worldId, scan] of Object.entries(state.activeScans || {})) {
    if (
      !hasOwn(WORLDS, worldId) || worldId === 'earth' ||
      !scan || typeof scan !== 'object' || Array.isArray(scan) ||
      typeof scan.durationDays !== 'number' || !Number.isFinite(scan.durationDays) || scan.durationDays <= 0
    ) {
      delete state.activeScans[worldId];
      continue;
    }
    const power = own(scanPowerByWorld, worldId) || 0;
    if (power <= 0) continue;
    const curProg = (typeof scan.progress === 'number' && Number.isFinite(scan.progress)) ? scan.progress : 0;
    scan.progress = curProg + (dt * power * reconBonus) / scan.durationDays;
    if (scan.progress >= 1) {
      completeOrbitalScan(state, worldId);
    }
  }

  // 6. Active flights + Auto-Slow on Arrival
  const completedFlights = [];
  for (const flight of state.flights || []) {
    if (!flight || typeof flight !== 'object') continue;
    const dur = (typeof flight.durationDays === 'number' && Number.isFinite(flight.durationDays) && flight.durationDays > 0)
      ? Math.max(0.01, flight.durationDays)
      : 1;
    const curProg = (typeof flight.progress === 'number' && Number.isFinite(flight.progress)) ? flight.progress : 0;
    flight.progress = curProg + dt / dur;
    const remainingDays = (1 - flight.progress) * dur;
    const threshold = dur < 0.2 ? 0.008 : 0.021;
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

  // 7. Outposts (life support, power, terrain-modified mining, crafting, science, mass driver, cloud scoop)
  for (const worldId of Object.keys(state.outposts || {})) {
    if (!hasOwn(WORLDS, worldId) || worldId === 'earth') continue;
    if (stepOutpost(state, worldId, dt, techSet)) {
      interruptWarp = true;
    }
  }

  // 8. Surface Expeditions + Mid-Traverse Anomaly Discovery Events
  const doneExp = [];
  const validExp = [];
  for (const exp of state.expeditions || []) {
    if (
      !exp || typeof exp !== 'object' ||
      !hasOwn(WORLDS, exp.worldId) || exp.worldId === 'earth' ||
      typeof exp.durationDays !== 'number' || !Number.isFinite(exp.durationDays) || exp.durationDays <= 0
    ) {
      const orphanAstro = exp && exp.astronautId ? (state.astronauts || []).find((a) => a.id === exp.astronautId) : null;
      if (orphanAstro && orphanAstro.status === 'expedition') orphanAstro.status = 'idle';
      continue;
    }
    validExp.push(exp);
    const curProg = (typeof exp.progress === 'number' && Number.isFinite(exp.progress)) ? exp.progress : 0;
    exp.progress = curProg + dt / Math.max(0.2, exp.durationDays);
    if (exp.progress >= 0.5 && !exp.anomalyChecked) {
      exp.anomalyChecked = true;
      if (maybeTriggerExpeditionEvent(state, exp)) {
        interruptWarp = true;
      }
    }
    if (exp.progress >= 1) doneExp.push(exp);
  }
  if (validExp.length !== (state.expeditions || []).length) state.expeditions = validExp;
  for (const exp of doneExp) completeExpedition(state, exp);

  // 9. Automated Logistics Routes (unlocked by tech OR Lv.1+ Commander)
  if (techSet.has('tech_auto_routes') || simPerks.maxCommander >= 1) {
    stepAutoRoutes(state, techSet);
  }

  return interruptWarp;
}

function completeOrbitalScan(state, worldId) {
  delete state.activeScans[worldId];
  const world = own(WORLDS, worldId);
  if (!world) return;
  const discovered = own(state.discoveredSites, worldId) || [];
  state.discoveredSites[worldId] = discovered;
  state.stats.scansByWorld[worldId] = (own(state.stats.scansByWorld, worldId) || 0) + 1;

  const labLvl = (state.hq && state.hq.research_lab) || 1;
  const bonusMult = HQ_FACILITIES.research_lab.analysisBonus[labLvl - 1] || 1.0;

  const nextSite = (world.scanSites || []).find((s) => !discovered.includes(s.id));
  if (nextSite) {
    discovered.push(nextSite.id);
    if (nextSite.veinBonus) {
      if (!hasOwn(state.veinBonuses, worldId) || !state.veinBonuses[worldId]) state.veinBonuses[worldId] = {};
      for (const [resId, bonus] of Object.entries(nextSite.veinBonus)) {
        if (!hasOwn(RESOURCES, resId)) continue;
        state.veinBonuses[worldId][resId] = (own(state.veinBonuses[worldId], resId) || 0) + bonus;
      }
    }
    const sciGain = Math.round(8 * bonusMult * getWorldScienceMult(worldId));
    addScience(state, sciGain);
    pushEvent(state, { type: 'sfx', sfx: 'fanfare' });
    pushEvent(state, {
      type: 'toast',
      level: 'good',
      message: `Scan complete on ${world.shortName}: discovered ${nextSite.name}! (+${sciGain} ⚗️)`,
    });
  } else {
    const sciGain = Math.round(10 * bonusMult * getWorldScienceMult(worldId));
    addScience(state, sciGain);
    pushEvent(state, {
      type: 'toast',
      level: 'good',
      message: `Survey sweep on ${world.shortName} yielded +${sciGain} ⚗️ bonus data!`,
    });
  }
  state.uiDirty = true;
}

function installStationPayload(state, worldId, stationModuleId) {
  const mod = own(STATION_PAYLOAD_MODULES, stationModuleId);
  if (!mod) return null;
  const st = ensureStation(state, worldId);
  if (!st) return null;
  if (!mod.isCore && mod.modKey) {
    st.modules[mod.modKey] = Math.min(mod.maxLevel || 5, (own(st.modules, mod.modKey) || 0) + (mod.incBy || 1));
    if (mod.alsoInc) {
      st.modules[mod.alsoInc] = Math.min(6, (own(st.modules, mod.alsoInc) || 0) + 1);
    }
  }
  st.assemblyUntil = Date.now() + 9000;
  pushEvent(state, { type: 'stationAssemble', worldId, moduleId: stationModuleId });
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
  const rocketDef = rocket ? own(ROCKETS, rocket.typeId) : null;
  const targetWorldId = worldIdFromLoc(flight.targetLoc || flight.targetWorldId);
  if (!hasOwn(WORLDS, targetWorldId)) {
    releaseCrew(state, flight, 'earth');
    if (rocket) {
      rocket.location = 'earth';
      rocket.status = 'ready';
      rocket.fuelLoaded = 0;
    }
    state.uiDirty = true;
    return;
  }
  const targetWorld = WORLDS[targetWorldId];
  const arrivalFuel = (typeof flight.fuelOnArrival === 'number' && Number.isFinite(flight.fuelOnArrival) && flight.fuelOnArrival > 0)
    ? flight.fuelOnArrival
    : 0;

  // Handle co-manifested OR primary physical Station Module payload!
  let installedMod = null;
  if (flight.stationModuleId && (flight.missionType === 'station_module' || flight.missionType === 'dock' || flight.missionType === 'station_core')) {
    installedMod = installStationPayload(state, targetWorldId, flight.stationModuleId);
  }

  // Unload Orbital Station Core or standalone Station Module
  if (flight.missionType === 'station_core' || flight.missionType === 'station_module') {
    const st = ensureStation(state, targetWorldId);
    if (!st) return;
    if (flight.missionType === 'station_core' && !installedMod) {
      pushEvent(state, { type: 'stationAssemble', worldId: targetWorldId, moduleId: 'st_core' });
    }
    for (const [resId, qty] of Object.entries(flight.cargo || {})) {
      if (typeof qty !== 'number' || !Number.isFinite(qty) || qty <= 0 || !hasOwn(RESOURCES, resId)) continue;
      if (resId === 'fuel') st.fuel = Math.min(getStationFuelCap(st), (st.fuel || 0) + qty);
      else st.inventory[resId] = (own(st.inventory, resId) || 0) + qty;
    }
    if (rocket) {
      if (rocket.stack) {
        const top = own(VAB_TOPS, rocket.stack.topId);
        if (top && top.kind === 'craft') {
          rocket.stack = null;
          rocket.typeId = top.craftTypeId;
          rocket.location = `station:${targetWorldId}`;
          rocket.status = 'ready';
          rocket.fuelLoaded = arrivalFuel;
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
        rocket.fuelLoaded = arrivalFuel;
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
    evaluateTrophies(state);
    state.uiDirty = true;
    return;
  }

  // Dock at Orbital Station (converts modular stack capsule/lander into persistent spacecraft!)
  if (flight.missionType === 'dock') {
    const st = ensureStation(state, targetWorldId);
    if (!st) return;
    if (rocket) {
      if (rocket.stack) {
        const top = own(VAB_TOPS, rocket.stack.topId);
        const craftDef = top && top.kind === 'craft' ? own(ROCKETS, top.craftTypeId) : null;
        if (top && top.kind === 'craft' && craftDef) {
          rocket.stack = null;
          rocket.typeId = top.craftTypeId;
          rocket.name = `${craftDef.name.split(' ')[0]}-${rocket.id.slice(-3)}`;
        }
      }
      rocket.location = `station:${targetWorldId}`;
      rocket.status = 'ready';
      rocket.fuelLoaded = arrivalFuel;
    }

    const keepAboard = Boolean(rocket && state.autoUnloadOnArrival === false && !rocket.autoRoute);
    if (keepAboard) {
      const bayCargo = { ...(rocket.cargo || {}) };
      for (const [resId, qty] of Object.entries(flight.cargo || {})) {
        if (typeof qty !== 'number' || !Number.isFinite(qty) || qty <= 0 || !hasOwn(RESOURCES, resId)) continue;
        const n = Math.floor(qty);
        if (n > 0) bayCargo[resId] = (own(bayCargo, resId) || 0) + n;
      }
      rocket.cargo = bayCargo;
      const seated = [];
      for (const crewId of flight.crewIds || []) {
        const a = state.astronauts.find((x) => x.id === crewId);
        if (a) {
          a.location = `station:${targetWorldId}`;
          a.status = 'idle';
          a.job = 'rest';
          awardCrewXp(a, 15);
          seated.push(a.id);
        }
      }
      rocket.crewIds = seated;
    } else {
      for (const [resId, qty] of Object.entries(flight.cargo || {})) {
        if (typeof qty !== 'number' || !Number.isFinite(qty) || qty <= 0 || !hasOwn(RESOURCES, resId)) continue;
        if (resId === 'fuel') st.fuel = Math.min(getStationFuelCap(st), (st.fuel || 0) + qty);
        else st.inventory[resId] = (own(st.inventory, resId) || 0) + qty;
      }
      for (const crewId of flight.crewIds || []) {
        const a = state.astronauts.find((x) => x.id === crewId);
        if (a) {
          a.location = `station:${targetWorldId}`;
          a.status = 'idle';
          a.job = 'research';
          awardCrewXp(a, 15);
        }
      }
      if (rocket) {
        rocket.cargo = {};
        rocket.crewIds = [];
      }
    }

    pushEvent(state, { type: 'sfx', sfx: 'fanfare' });
    const coMsg = installedMod ? ` + berthed ${installedMod.mod.name}!` : '!';
    pushEvent(state, {
      type: 'toast',
      level: 'good',
      message: `${rocket ? rocket.name : 'Ship'} docked at ${st.name}${coMsg}`,
    });
    evaluateTrophies(state);
    state.uiDirty = true;
    return;
  }

  // Deploy Satellite in orbit
  if (flight.missionType === 'orbit') {
    const satDef = own(SATELLITES, flight.satelliteId);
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
        (own(state.stats.satDeployedByWorld, targetWorldId) || 0) + 1;
      pushEvent(state, {
        type: 'toast',
        level: 'good',
        message: `${satDef.name} deployed in ${targetWorld.shortName} orbit!`,
      });
      pushEvent(state, { type: 'sfx', sfx: 'fanfare' });
    }
    if (rocket) {
      rocket.cargo = {};
      rocket.crewIds = [];
      if (rocket.stack) {
        // Modular fairing satellite stack — booster recovery credit already issued at liftoff
        state.rockets = state.rockets.filter((r) => r.id !== rocket.id);
      } else if (rocketDef && rocketDef.reusable && targetWorldId === 'earth') {
        rocket.location = 'earth';
        rocket.status = 'refurb';
        rocket.refurbProgress = 0;
        rocket.fuelLoaded = 0;
      } else if (rocketDef && rocketDef.reusable && hasOwn(state.stations, targetWorldId)) {
        rocket.location = `station:${targetWorldId}`;
        rocket.status = 'ready';
        rocket.fuelLoaded = arrivalFuel;
      } else if (rocketDef && rocketDef.reusable) {
        rocket.location = 'earth';
        rocket.status = 'refurb';
        rocket.refurbProgress = 0;
        rocket.fuelLoaded = 0;
      } else {
        state.rockets = state.rockets.filter((r) => r.id !== rocket.id);
      }
    }
    releaseCrew(state, flight, hasOwn(state.stations, targetWorldId) ? `station:${targetWorldId}` : 'earth');
    evaluateTrophies(state);
    state.uiDirty = true;
    return;
  }

  // Landing on off-world surface
  if (flight.missionType === 'land') {
    const outpost = ensureOutpost(state, targetWorldId);
    if (!outpost) {
      releaseCrew(state, flight, 'earth');
      if (rocket) {
        rocket.location = 'earth';
        rocket.status = 'ready';
        rocket.fuelLoaded = 0;
      }
      state.uiDirty = true;
      return;
    }
    if (!state.stats.landingsByWorld) state.stats.landingsByWorld = {};
    state.stats.landingsByWorld[targetWorldId] = (own(state.stats.landingsByWorld, targetWorldId) || 0) + 1;
    if (Array.isArray(flight.crewIds) && flight.crewIds.length > 0) {
      if (!state.stats.crewedLandingsByWorld) state.stats.crewedLandingsByWorld = {};
      state.stats.crewedLandingsByWorld[targetWorldId] = (own(state.stats.crewedLandingsByWorld, targetWorldId) || 0) + 1;
    }

    let rocketPersists = false;
    if (rocket) {
      if (rocket.stack) {
        const top = own(VAB_TOPS, rocket.stack.topId);
        if (top && top.kind === 'craft') {
          rocket.stack = null;
          rocket.typeId = top.craftTypeId;
          rocket.location = targetWorldId;
          rocket.status = 'ready';
          rocket.fuelLoaded = arrivalFuel;
          rocketPersists = true;
        } else {
          // Expendable fairing stack — discard booster after landing payload/crew
          state.rockets = state.rockets.filter((r) => r.id !== rocket.id);
        }
      } else {
        rocket.location = targetWorldId;
        rocket.status = 'ready';
        rocket.fuelLoaded = arrivalFuel;
        rocketPersists = true;
      }
    }

    const keepAboard = Boolean(rocketPersists && rocket && state.autoUnloadOnArrival === false && !rocket.autoRoute);
    if (keepAboard) {
      const bayCargo = { ...(rocket.cargo || {}) };
      for (const [resId, qty] of Object.entries(flight.cargo || {})) {
        if (typeof qty !== 'number' || !Number.isFinite(qty) || qty <= 0 || !hasOwn(RESOURCES, resId)) continue;
        const n = Math.floor(qty);
        if (n > 0) bayCargo[resId] = (own(bayCargo, resId) || 0) + n;
      }
      // Prevent immediate 0.0d O2 alarm when landing crew on a dry outpost in manual-unload mode
      if ((flight.crewIds || []).length > 0 && (outpost.inventory.life_support || 0) < 0.5 && (bayCargo.life_support || 0) > 0) {
        const seedLs = Math.min(2, bayCargo.life_support);
        outpost.inventory.life_support = (outpost.inventory.life_support || 0) + seedLs;
        bayCargo.life_support -= seedLs;
        if (bayCargo.life_support <= 0) delete bayCargo.life_support;
      }
      rocket.cargo = bayCargo;
      const seated = [];
      for (const crewId of flight.crewIds || []) {
        const a = state.astronauts.find((x) => x.id === crewId);
        if (a) {
          a.location = targetWorldId;
          a.status = 'idle';
          a.job = 'rest';
          awardCrewXp(a, 15);
          seated.push(a.id);
        }
      }
      rocket.crewIds = seated;
    } else {
      for (const [resId, qty] of Object.entries(flight.cargo || {})) {
        if (typeof qty !== 'number' || !Number.isFinite(qty) || qty <= 0 || !hasOwn(RESOURCES, resId)) continue;
        outpost.inventory[resId] = (own(outpost.inventory, resId) || 0) + qty;
      }
      for (const crewId of flight.crewIds || []) {
        const a = state.astronauts.find((x) => x.id === crewId);
        if (a) {
          a.location = targetWorldId;
          a.status = 'idle';
          a.job = a.role === 'miner' ? 'mine' : a.role === 'scientist' ? 'research' : a.role === 'engineer' ? 'craft' : 'mine';
          awardCrewXp(a, 15);
        }
      }
      if (rocket && rocketPersists) {
        rocket.cargo = {};
        rocket.crewIds = [];
      }
    }

    pushEvent(state, {
      type: 'landAnim',
      worldId: targetWorldId,
      rocketTypeId: rocket ? rocket.typeId : (flight.rocketTypeId || 'selene_lander'),
      stack: flight.stack ? { ...flight.stack } : null,
    });
    pushEvent(state, { type: 'sfx', sfx: 'fanfare' });
    pushEvent(state, {
      type: 'toast',
      level: 'good',
      message: `${rocket ? rocket.name : 'Ship'} landed at ${outpost.name}!`,
    });
    evaluateTrophies(state);
    state.uiDirty = true;
    return;
  }

  // Return to Earth
  if (flight.missionType === 'return') {
    const origWorldId = worldIdFromLoc(flight.originLoc || flight.originWorldId);
    const origW = own(WORLDS, origWorldId) || WORLDS.moon;
    const labLvl = (state.hq && state.hq.research_lab) || 1;
    const retPerks = getAgencyStaffPerks(state);
    if (!state.stats.landingsByWorld) state.stats.landingsByWorld = {};
    state.stats.landingsByWorld.earth = (state.stats.landingsByWorld.earth || 0) + 1;

    // Audit #3: Survey Team (+20% sample-return science) for returning crew OR off-world origin squad
    const returningCrew = (flight.crewIds || [])
      .map((id) => state.astronauts.find((x) => x.id === id))
      .filter(Boolean);
    const originCrew = isStationLoc(flight.originLoc)
      ? getStationCrew(state, origWorldId)
      : (origWorldId !== 'earth' ? getWorldCrew(state, origWorldId, true) : []);
    const hasSurveyTeam =
      evaluateSquadSynergies(returningCrew).some((s) => s.id === 'survey_team') ||
      evaluateSquadSynergies(originCrew).some((s) => s.id === 'survey_team');
    const surveyMult = hasSurveyTeam ? 1.2 : 1.0;

    const bonusMult = (HQ_FACILITIES.research_lab.analysisBonus[labLvl - 1] || 1.0) * retPerks.sampleScienceMult * surveyMult;
    // Audit #16: Origin-tracked export value multiplier (e.g. Ceres 1.35x, zero buy/resell arbitrage)
    const exportMult = origW.exportValueMult || 1.0;
    let sampleCount = 0;

    for (const [resId, qty] of Object.entries(flight.cargo || {})) {
      if (typeof qty !== 'number' || !Number.isFinite(qty) || qty <= 0 || !hasOwn(RESOURCES, resId)) continue;
      if (resId === 'science_sample') {
        sampleCount += qty;
        const pay = Math.round((origW.samplePay || RESOURCES.science_sample.sellPrice) * qty * exportMult);
        const sci = Math.round((origW.sampleSci || RESOURCES.science_sample.scienceYield || 40) * qty * bonusMult);
        state.credits += pay;
        state.stats.totalCreditsEarned += pay;
        addScience(state, sci);
        state.stats.samplesReturned += qty;
      } else {
        state.earthInventory[resId] = (own(state.earthInventory, resId) || 0) + qty;
        const resDef = own(RESOURCES, resId);
        if (exportMult > 1 && resDef && !resDef.buyPrice) {
          if (!state.exportBonusStock || typeof state.exportBonusStock !== 'object') {
            state.exportBonusStock = {};
          }
          state.exportBonusStock[resId] = (own(state.exportBonusStock, resId) || 0) + Math.floor(qty);
        }
      }
    }
    for (const crewId of flight.crewIds || []) {
      const a = state.astronauts.find((x) => x.id === crewId);
      if (a) {
        a.location = 'earth';
        a.status = 'idle';
        a.job = 'rest';
        awardCrewXp(a, 20);
      }
    }
    if (rocket) {
      rocket.location = 'earth';
      rocket.fuelLoaded = 0;
      rocket.cargo = {};
      rocket.crewIds = [];
      rocket.status = (rocketDef && rocketDef.reusable) ? 'refurb' : 'ready';
      rocket.refurbProgress = 0;
      if (!rocketDef) rocket.stack = null;
    }
    const sampleMsg = sampleCount > 0 ? ` Analyzed ${sampleCount} Sample(s)!` : '';
    pushEvent(state, {
      type: 'landAnim',
      worldId: 'earth',
      rocketTypeId: rocket ? rocket.typeId : (flight.rocketTypeId || 'selene_lander'),
      stack: flight.stack ? { ...flight.stack } : null,
    });
    pushEvent(state, { type: 'sfx', sfx: 'fanfare' });
    pushEvent(state, {
      type: 'toast',
      level: 'good',
      message: `${rocket ? rocket.name : 'Crew ship'} safely returned to Earth!${sampleMsg}`,
    });
    evaluateTrophies(state);
    state.uiDirty = true;
  }
}

export function calcPendingCraftOutputMass(outpost) {
  if (!outpost || !Array.isArray(outpost.craftQueue)) return 0;
  let total = 0;
  for (const item of outpost.craftQueue) {
    const recipe = item ? own(RECIPES, item.recipeId) : null;
    if (!recipe || !recipe.outputs) continue;
    for (const [resId, qty] of Object.entries(recipe.outputs)) {
      const def = own(RESOURCES, resId);
      if (def && typeof qty === 'number' && Number.isFinite(qty) && qty > 0) {
        total += qty * def.mass;
      }
    }
  }
  return Math.round(total * 100) / 100;
}

function stepOutpost(state, worldId, dt, techSet) {
  const outpost = own(state.outposts, worldId);
  if (!outpost) return false;
  syncOutpostModules(outpost);
  outpost.radWarning = getOutpostRadWarning(outpost);

  let interruptWarp = false;
  const crew = getWorldCrew(state, worldId, true);

  // Life support consumption (closed-loop Hydroponics + Lava Tube shelter + Minimalist trait)
  if (crew.length > 0) {
    const lsPerks = getAgencyStaffPerks(state);
    const perCrew = getEffectiveOutpostLsRate(outpost, worldId) * lsPerks.lifeSupportBurnMult;
    const consume = getCrewLsBurnPerDay(crew, perCrew) * dt;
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

  // Surface Science Lab autonomous planetary research + Crew Research output
  const activeOutpostCrew = getWorldCrew(state, worldId, false).filter(
    (a) => !getParkedRocketForAstronaut(state, a.id)
  );
  const activeSynergies = getOutpostSynergies(state, worldId);
  const hasCatapultSyn = activeSynergies.some((s) => s.id === 'industrial_catapult');
  const hasSkyRefinerySyn = activeSynergies.some((s) => s.id === 'aerostat_sky_refinery');
  const hasFieldSciSyn = activeSynergies.some((s) => s.id === 'field_science_network');

  if (!outpost.hibernating) {
    const labSciPerDay = getOutpostSciencePerDay(state, worldId);
    if (labSciPerDay > 0) {
      addScience(state, labSciPerDay * dt);
    }
    const worldSciMult = getWorldScienceMult(worldId);
    const radMult = outpost.radWarning ? 0.85 : 1.0;
    const researchers = activeOutpostCrew.filter((a) => a.job === 'research');
    for (const r of researchers) {
      let baseRate = 0.6;
      if (r.role === 'scientist') {
        const lv = getStaffLevel(r);
        baseRate = [1.2, 1.8, 2.4, 3.0, 3.8][lv - 1] || 1.2;
      }
      if (r.trait === 'methodical') baseRate *= 1.15;
      baseRate *= getCrewEffMult(state, r);
      const rate = baseRate * worldSciMult * radMult * (hasFieldSciSyn ? 1.15 : 1.0);
      addScience(state, rate * dt);
    }
  }

  const { efficiency } = getOutpostPower(state, worldId);
  const storageCap = getOutpostStorageCap(outpost);
  const hasIsruOrGh = (outpost.modules.sabatier_plant || 0) > 0 || (outpost.modules.greenhouse || 0) > 0;
  // Reserve 2.0t headroom when ISRU/Hydroponics present so storage never deadlocks life support
  const mineCap = hasIsruOrGh ? Math.max(0, storageCap - 2.0) : storageCap;

  // Curated Mining Rig extraction (accounts for pending craft outputs so storageCap is never exceeded)
  const mineLvl = readOutpostBldgLvl(outpost, 'mine_rig');
  if (mineLvl > 0) {
    const resId = outpost.mineResource || (own(WORLDS, worldId)?.resources?.[0]);
    const rate = getMineRatePerDay(state, worldId);
    outpost.mineProgress = (outpost.mineProgress || 0) + rate * dt;
    if (outpost.mineProgress >= 1) {
      const whole = Math.floor(outpost.mineProgress);
      const resDef = own(RESOURCES, resId);
      const usedWithPending = Math.round((getOutpostStorageUsed(outpost) + calcPendingCraftOutputMass(outpost)) * 100) / 100;
      if (resDef && Math.round((usedWithPending + resDef.mass) * 100) / 100 <= mineCap) {
        const canFit = Math.floor((mineCap - usedWithPending + 1e-6) / resDef.mass);
        const add = Math.min(whole, canFit);
        if (add > 0) {
          outpost.inventory[resId] = (own(outpost.inventory, resId) || 0) + add;
        }
      }
      outpost.mineProgress -= whole;
    }
  }

  // Phase 2: Airless Low-G Electromagnetic Mass Driver (launches local ore directly to Earth warehouse)
  const massDriverLvl = readOutpostBldgLvl(outpost, 'mass_driver');
  const worldDef = own(WORLDS, worldId);
  if (massDriverLvl > 0 && !outpost.hibernating && efficiency > 0 && isAirlessLowGWorld(worldDef)) {
    const catapultRate = 0.65 * massDriverLvl * efficiency * (hasCatapultSyn ? 1.35 : 1.0);
    outpost.massDriverProgress = (outpost.massDriverProgress || 0) + catapultRate * dt;
    if (outpost.massDriverProgress >= 1) {
      let shots = Math.floor(outpost.massDriverProgress);
      outpost.massDriverProgress -= shots;
      const orePriority = ['helium3', 'gold_ore', 'rare_earths', 'titanium_ore', 'iron_ore', 'water_ice'];
      for (const oreId of orePriority) {
        if (shots <= 0) break;
        const avail = Math.floor(own(outpost.inventory, oreId) || 0);
        // Keep a small water_ice buffer if ISRU/Hydroponics depend on it
        const floorKeep = (oreId === 'water_ice' && hasIsruOrGh) ? 3 : 0;
        const sendable = Math.max(0, avail - floorKeep);
        if (sendable <= 0) continue;
        const sent = Math.min(shots, sendable);
        outpost.inventory[oreId] -= sent;
        state.earthInventory[oreId] = (own(state.earthInventory, oreId) || 0) + sent;
        if ((worldDef.exportValueMult || 1) > 1 && !RESOURCES[oreId]?.buyPrice) {
          if (!state.exportBonusStock) state.exportBonusStock = {};
          state.exportBonusStock[oreId] = (own(state.exportBonusStock, oreId) || 0) + sent;
        }
        shots -= sent;
        state.uiDirty = true;
      }
    }
  }

  // Phase 2: Venus Aerostat Cloud Scoop (condenses atmospheric Propellant, Water Ice & Life Support)
  const scoopLvl = readOutpostBldgLvl(outpost, 'cloud_scoop');
  if (scoopLvl > 0 && !outpost.hibernating && efficiency > 0 && worldDef && worldDef.cloudStationOnly) {
    const scoopRate = 0.85 * scoopLvl * efficiency * (hasSkyRefinerySyn ? 1.35 : 1.0);
    outpost.scoopProgress = (outpost.scoopProgress || 0) + scoopRate * dt;
    if (outpost.scoopProgress >= 1) {
      const cycles = Math.floor(outpost.scoopProgress);
      outpost.scoopProgress -= cycles;
      for (let c = 0; c < cycles; c++) {
        const curMass = getOutpostStorageUsed(outpost) + calcPendingCraftOutputMass(outpost);
        const remMass = storageCap - curMass;
        if (remMass >= RESOURCES.fuel.mass * 2) {
          outpost.inventory.fuel = (outpost.inventory.fuel || 0) + 2;
          state.stats.fuelCraftedOffworld = (state.stats.fuelCraftedOffworld || 0) + 2;
        }
        const remAfterFuel = storageCap - (getOutpostStorageUsed(outpost) + calcPendingCraftOutputMass(outpost));
        if (remAfterFuel >= RESOURCES.water_ice.mass) {
          outpost.inventory.water_ice = (outpost.inventory.water_ice || 0) + 1;
        }
        if (hasSkyRefinerySyn) {
          const remAfterIce = storageCap - (getOutpostStorageUsed(outpost) + calcPendingCraftOutputMass(outpost));
          if (remAfterIce >= RESOURCES.life_support.mass) {
            outpost.inventory.life_support = (outpost.inventory.life_support || 0) + 1;
          }
        }
      }
      state.uiDirty = true;
    }
  }

  // Passive auto-ISRU (Sabatier & Hydroponics) checking exact net mass delta + pending craftQueue output mass
  if (outpost.autoFuel && (outpost.modules.sabatier_plant || 0) > 0 && (outpost.inventory.water_ice || 0) >= 1) {
    const hasFuelTask = outpost.craftQueue.some((q) => q && q.recipeId === 'isru_fuel');
    const netDelta = 3 * RESOURCES.fuel.mass - RESOURCES.water_ice.mass;
    const projectedMass = Math.round((getOutpostStorageUsed(outpost) + calcPendingCraftOutputMass(outpost) + netDelta) * 100) / 100;
    if (!hasFuelTask && (outpost.inventory.fuel || 0) < 90 && projectedMass <= storageCap) {
      outpost.inventory.water_ice -= 1;
      outpost.craftQueue.push({ recipeId: 'isru_fuel', progress: 0 });
    }
  }
  if (outpost.autoLifeSupport && (outpost.modules.greenhouse || 0) > 0 && (outpost.inventory.water_ice || 0) >= 1) {
    const hasLsTask = outpost.craftQueue.some((q) => q && q.recipeId === 'grow_life_support');
    const lsCap = Math.max(20, crew.length * 40);
    const netDelta = 3 * RESOURCES.life_support.mass - RESOURCES.water_ice.mass;
    const projectedMass = Math.round((getOutpostStorageUsed(outpost) + calcPendingCraftOutputMass(outpost) + netDelta) * 100) / 100;
    if (!hasLsTask && (outpost.inventory.life_support || 0) < lsCap && projectedMass <= storageCap) {
      outpost.inventory.water_ice -= 1;
      outpost.craftQueue.push({ recipeId: 'grow_life_support', progress: 0 });
    }
  }

  // Crafting Queue (curated site bonuses + Audit #4 Ironclad + Industrial Catapult + Audit #15 moon.isruFuelMult)
  if (outpost.craftQueue && outpost.craftQueue.length > 0 && efficiency > 0) {
    const crafters = activeOutpostCrew.filter((a) => a.job === 'craft');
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
    const ironcladCraftMult = (!outpost.hibernating && evaluateSquadSynergies(activeOutpostCrew).some((s) => s.id === 'ironclad'))
      ? 1.2
      : 1.0;
    const catapultCraftMult = hasCatapultSyn ? 1.20 : 1.0;
    const sb = outpost.siteBonuses || getCuratedSiteBonuses(worldId);
    const techMult = techSet.has('tech_metallurgy') ? 1.5 : 1.0;
    let remDt = dt;
    let guard = 0;

    while (remDt > 1e-6 && outpost.craftQueue.length > 0 && guard++ < 8) {
      const head = outpost.craftQueue[0];
      const recipe = (head && typeof head === 'object') ? own(RECIPES, head.recipeId) : null;
      if (!recipe || typeof recipe.durationDays !== 'number' || !Number.isFinite(recipe.durationDays) || recipe.durationDays <= 0) {
        outpost.craftQueue.shift();
        continue;
      }
      if (typeof head.progress !== 'number' || !Number.isFinite(head.progress) || head.progress < 0) {
        head.progress = 0;
      }
      const modLvl = Math.max(1, (outpost.buildings?.[recipe.reqModule] ?? outpost.modules?.[recipe.reqModule]) || 1);
      let siteSpeed = 1.0;
      if (recipe.reqModule === 'sabatier_plant') siteSpeed = (sb && sb.sabatierMult) || 1.0;
      else if (recipe.reqModule === 'refinery') siteSpeed = ((sb && sb.refineryMult) || 1.0) * catapultCraftMult;
      else if (recipe.reqModule === 'greenhouse') siteSpeed = (sb && sb.greenhouseMult) || 1.0;

      const isruWorldMult = (head.recipeId === 'isru_fuel')
        ? (own(WORLDS, worldId)?.isruFuelMult || 1.0)
        : 1.0;
      const ratePerDay = (efficiency * crewMult * ironcladCraftMult * techMult * siteSpeed * isruWorldMult * (1 + (modLvl - 1) * 0.45)) / recipe.durationDays;
      const neededDt = (1 - head.progress) / Math.max(1e-6, ratePerDay);
      if (remDt >= neededDt) {
        remDt -= neededDt;
        outpost.craftQueue.shift();
        for (const [resId, qty] of Object.entries(recipe.outputs)) {
          outpost.inventory[resId] = (own(outpost.inventory, resId) || 0) + qty;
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

function maybeTriggerExpeditionEvent(state, exp) {
  if (!state || !exp) return false;
  const outpost = own(state.outposts, exp.worldId);
  const world = own(WORLDS, exp.worldId);
  if (!outpost || !world || outpost.activeExpeditionEvent) return false;

  const chance = exp.usedRover ? 0.45 : 0.35;
  if (Math.random() >= chance) return false;

  const isAero = Boolean(world.cloudStationOnly);
  const pool = EXPEDITION_EVENTS.filter((ev) => Boolean(ev.aerostatOnly) === isAero);
  if (pool.length === 0) return false;
  const tpl = pool[Math.floor(Math.random() * pool.length)];

  outpost.activeExpeditionEvent = {
    id: nextId(state, 'ev'),
    eventId: tpl.id,
    worldId: exp.worldId,
    siteId: exp.siteId,
    siteName: exp.siteName,
    astronautId: exp.astronautId || null,
    title: tpl.title,
    desc: tpl.desc,
    choices: tpl.choices.map((c) => ({
      id: c.id,
      label: c.label,
      desc: c.desc,
      science: c.science || 0,
      credits: c.credits || 0,
      xp: c.xp || 0,
      fatigue: c.fatigue || 0,
      resources: c.resources ? { ...c.resources } : {},
    })),
  };

  pushEvent(state, { type: 'expeditionEvent', worldId: exp.worldId, eventId: tpl.id });
  pushEvent(state, { type: 'sfx', sfx: 'event' });
  pushEvent(state, {
    type: 'toast',
    level: 'info',
    message: `🧭 Anomaly on ${world.shortName}: ${tpl.title}! Choose response in Base tab.`,
  });
  state.uiDirty = true;
  if (state.autoPauseEvents && state.timeWarp >= 3600) {
    state.timeWarp = 0;
    return true;
  }
  return false;
}

function completeExpedition(state, exp) {
  state.expeditions = state.expeditions.filter((e) => e.id !== exp.id);
  const astro = state.astronauts.find((a) => a.id === exp.astronautId);
  const outpost = ensureOutpost(state, exp.worldId);
  if (!outpost) {
    if (astro && astro.status === 'expedition') astro.status = 'idle';
    return;
  }
  if (!exp.anomalyChecked) {
    exp.anomalyChecked = true;
    maybeTriggerExpeditionEvent(state, exp);
  }
  if (astro) {
    astro.status = 'idle';
    awardCrewXp(astro, 25);
  }
  state.stats.expeditionsCompleted = (state.stats.expeditionsCompleted || 0) + 1;
  if (!state.sampledSites) state.sampledSites = {};
  if (!hasOwn(state.sampledSites, exp.worldId) || !Array.isArray(state.sampledSites[exp.worldId])) {
    state.sampledSites[exp.worldId] = [];
  }
  const alreadySampled = state.sampledSites[exp.worldId].includes(exp.siteId);
  if (!alreadySampled) {
    state.sampledSites[exp.worldId].push(exp.siteId);
  }

  const roverTier = exp.usedRover ? (ROVER_TIERS[exp.roverLevel || outpost.roverLevel || 1] || ROVER_TIERS[1]) : null;
  const yieldMult = roverTier ? (roverTier.yieldMult || 1.0) : 1.0;
  const bonusSamples = (!alreadySampled && roverTier) ? (roverTier.bonusSamples || 0) : 0;

  const rawSamples = (typeof exp.samples === 'number' && Number.isFinite(exp.samples) && exp.samples > 0) ? Math.floor(exp.samples) : 0;
  const samplesGot = alreadySampled ? 0 : (rawSamples + bonusSamples);
  if (samplesGot > 0) {
    outpost.inventory.science_sample = (outpost.inventory.science_sample || 0) + samplesGot;
  }
  const oreMult = (alreadySampled ? 0.5 : 1.0) * yieldMult;
  for (const [resId, qty] of Object.entries(exp.ore || {})) {
    if (!hasOwn(RESOURCES, resId) || typeof qty !== 'number' || !Number.isFinite(qty) || qty <= 0) continue;
    const add = Math.max(1, Math.round(qty * oreMult));
    outpost.inventory[resId] = (own(outpost.inventory, resId) || 0) + add;
  }
  if (exp.usedRover) {
    outpost.inventory.rover_unit = (outpost.inventory.rover_unit || 0) + 1;
  }

  // Audit #3 Survey Team (+20% expedition science) + Field Science Network (+20%) + Rover yield + World Science Mult
  const outpostCrew = getWorldCrew(state, exp.worldId, true);
  const surveyMult = evaluateSquadSynergies(outpostCrew).some((s) => s.id === 'survey_team') ? 1.2 : 1.0;
  const fieldSciMult = getOutpostSynergies(state, exp.worldId).some((s) => s.id === 'field_science_network') ? 1.2 : 1.0;
  const baseSci = alreadySampled ? 4 : 10;
  const sciBonus = Math.round(baseSci * getWorldScienceMult(exp.worldId) * surveyMult * fieldSciMult * yieldMult);
  addScience(state, sciBonus);
  pushEvent(state, { type: 'sfx', sfx: 'fanfare' });
  pushEvent(state, {
    type: 'toast',
    level: 'good',
    message: `Expedition to ${exp.siteName} returned! (${samplesGot > 0 ? `${samplesGot} Sample(s) & ore` : 'repeat survey ore'}, +${sciBonus} ⚗️)`,
  });
  evaluateTrophies(state);
  state.uiDirty = true;
}

function packBatchWithinDv({ def, originLoc, targetLoc, missionType, candidates, maxPayload, fuelCap, techSet, padDiscount = 1.0, gameDay = null, pilotLv = 0, launchFuelMult = null }) {
  const cargo = {};
  let curMass = 0;
  for (const { resId, avail, minBatch } of candidates) {
    const res = own(RESOURCES, resId);
    if (!res || avail < minBatch) continue;
    const maxByCap = Math.min(avail, Math.floor((maxPayload - curMass + 0.0001) / res.mass));
    if (maxByCap < minBatch) continue;
    // Find largest qty in [minBatch..maxByCap] that passes evaluateFlightPlan at fuelCap
    let best = 0;
    let lo = minBatch;
    let hi = maxByCap;
    while (lo <= hi) {
      const mid = Math.floor((lo + hi) / 2);
      const ev = evaluateFlightPlan({
        rocketDef: def,
        originLoc,
        targetLoc,
        missionType,
        payloadMass: curMass + mid * res.mass,
        fuelUnits: fuelCap,
        techSet,
        padDiscount,
        gameDay,
        pilotLv,
        launchFuelMult,
      });
      if (ev.valid) {
        best = mid;
        lo = mid + 1;
      } else {
        hi = mid - 1;
      }
    }
    if (best >= minBatch) {
      cargo[resId] = best;
      curMass += best * res.mass;
    }
  }
  return { cargo, payloadMass: Math.round(curMass * 100) / 100 };
}

function stepAutoRoutes(state, techSet) {
  const routePerks = getAgencyStaffPerks(state);
  const pilotLv = routePerks.maxPilot;
  const launchFuelMult = routePerks.launchFuelMult;

  for (const rocket of state.rockets) {
    if (!rocket.autoRoute || rocket.status !== 'ready' || rocket.stack) continue;
    // Never hijack a ship that has astronauts or manually staged cargo aboard
    if ((Array.isArray(rocket.crewIds) && rocket.crewIds.length > 0) || hasCargoItems(rocket.cargo)) continue;

    const route = rocket.autoRoute;
    if (!route || typeof route !== 'object') continue;
    const def = own(ROCKETS, rocket.typeId);
    if (!def || !def.reusable) continue;

    // 1. Station <-> Surface Shuttle Route (HLS, Valkyrie, Selene, Ares, Titan)
    if (route.mode === 'station_surface') {
      const wId = route.worldId || route.targetWorldId;
      const world = own(WORLDS, wId);
      const st = own(state.stations, wId);
      const outpost = own(state.outposts, wId);
      if (!world || !st || !outpost) continue;
      const stLoc = `station:${wId}`;
      const padDiscount = (outpost.modules.landing_pad || 0) >= 3 ? 0.85 : 1.0;
      const hasPad = (outpost.modules.landing_pad || 0) >= 1;

      const exportOrder = Array.from(new Set([
        'science_sample',
        ...(route.exportResource ? [route.exportResource] : []),
        'steel', 'titanium', 'electronics',
        'helium3', 'gold_ore', 'rare_earths', 'titanium_ore', 'iron_ore', 'water_ice',
      ]));

      const surfaceHasExports = exportOrder.some((resId) =>
        Math.floor(outpost.inventory[resId] || 0) >= (resId === 'science_sample' ? 1 : 2)
      ) || (hasPad && Math.floor(outpost.inventory.fuel || 0) >= 30 && (st.fuel || 0) < getStationFuelCap(st) - 20);

      if (rocket.location === stLoc) {
        const downCandidates = [];
        if ((outpost.inventory.life_support || 0) < 8 && (st.inventory.life_support || 0) >= 3) {
          downCandidates.push({ resId: 'life_support', avail: Math.min(4, Math.floor(st.inventory.life_support - 1)), minBatch: 1 });
        }
        if ((outpost.inventory.module_kit || 0) < 2 && (st.inventory.module_kit || 0) >= 1) {
          downCandidates.push({ resId: 'module_kit', avail: Math.min(2, Math.floor(st.inventory.module_kit)), minBatch: 1 });
        }
        if ((outpost.inventory.rover_unit || 0) < 1 && (st.inventory.rover_unit || 0) >= 1) {
          downCandidates.push({ resId: 'rover_unit', avail: 1, minBatch: 1 });
        }

        const availStFuel = Math.min(def.maxFuelUnits, Math.floor((rocket.fuelLoaded || 0) + (st.fuel || 0)));
        const { cargo, payloadMass } = packBatchWithinDv({
          def,
          originLoc: stLoc,
          targetLoc: wId,
          missionType: 'land',
          candidates: downCandidates,
          maxPayload: def.maxPayload,
          fuelCap: availStFuel,
          techSet,
          pilotLv,
          launchFuelMult,
        });

        if (!hasCargoItems(cargo) && !surfaceHasExports) continue;

        const planDown = evaluateFlightPlan({
          rocketDef: def,
          originLoc: stLoc,
          targetLoc: wId,
          missionType: 'land',
          payloadMass,
          fuelUnits: availStFuel,
          techSet,
          pilotLv,
          launchFuelMult,
        });
        if (!planDown.valid) continue;

        // If surface lacks a pad or ISRU fuel, carry round-trip ascent propellant from the station
        const surfaceCanRefuel = hasPad && Math.floor(outpost.inventory.fuel || 0) >= 14;
        let ascentReserve = 2;
        if (!surfaceCanRefuel) {
          const probeUp = evaluateFlightPlan({
            rocketDef: def,
            originLoc: wId,
            targetLoc: stLoc,
            missionType: 'dock',
            payloadMass: Math.min(def.maxPayload, 2.5),
            fuelUnits: def.maxFuelUnits,
            techSet,
            padDiscount,
            pilotLv,
            launchFuelMult,
          });
          ascentReserve = probeUp.valid ? probeUp.minFuelNeeded + 2 : 16;
        }
        const fuelToLoad = Math.min(def.maxFuelUnits, planDown.minFuelNeeded + ascentReserve);
        if (availStFuel < fuelToLoad) continue;

        const exactPlan = evaluateFlightPlan({
          rocketDef: def,
          originLoc: stLoc,
          targetLoc: wId,
          missionType: 'land',
          payloadMass,
          fuelUnits: fuelToLoad,
          techSet,
          pilotLv,
          launchFuelMult,
        });
        if (!exactPlan.valid) continue;

        const fromTank = Math.min(Math.floor(rocket.fuelLoaded || 0), fuelToLoad);
        rocket.fuelLoaded = Math.max(0, (rocket.fuelLoaded || 0) - fromTank);
        st.fuel = Math.max(0, (st.fuel || 0) - (fuelToLoad - fromTank));
        for (const [k, v] of Object.entries(cargo)) st.inventory[k] -= v;

        rocket.status = 'flying';
        state.flights.push({
          id: `fl_${state.nextUid++}`,
          rocketId: rocket.id,
          rocketTypeId: rocket.typeId,
          rocketName: rocket.name,
          missionType: 'land',
          originLoc: stLoc,
          originWorldId: wId,
          targetLoc: wId,
          targetWorldId: wId,
          satelliteId: null,
          cargo,
          crewIds: [],
          fuelOnArrival: exactPlan.fuelRemainingOnArrival,
          progress: 0,
          durationDays: exactPlan.durationDays,
        });
        state.stats.launches += 1;
        state.uiDirty = true;
      } else if (rocket.location === wId) {
        const dockedCount = state.rockets.filter((x) => x.location === stLoc).length;
        if (dockedCount >= getStationBerths(st)) continue;

        const tankFuel = Math.floor(rocket.fuelLoaded || 0);
        const padFuel = hasPad ? Math.floor(outpost.inventory.fuel || 0) : 0;
        const maxAvailEngineFuel = Math.min(def.maxFuelUnits, tankFuel + padFuel);
        if (maxAvailEngineFuel <= 0) continue;

        const upCandidates = exportOrder.map((resId) => ({
          resId,
          avail: Math.floor(outpost.inventory[resId] || 0),
          minBatch: resId === 'science_sample' ? 1 : 2,
        }));
        if (hasPad && padFuel >= 30 && (st.fuel || 0) < getStationFuelCap(st) - 20) {
          upCandidates.push({
            resId: 'fuel',
            avail: Math.min(20, padFuel - 16),
            minBatch: 6,
          });
        }

        const { cargo, payloadMass } = packBatchWithinDv({
          def,
          originLoc: wId,
          targetLoc: stLoc,
          missionType: 'dock',
          candidates: upCandidates,
          maxPayload: def.maxPayload,
          fuelCap: maxAvailEngineFuel,
          techSet,
          padDiscount,
          pilotLv,
          launchFuelMult,
        });
        if (!hasCargoItems(cargo)) continue;

        const cargoFuel = cargo.fuel || 0;
        const engineAvail = Math.min(def.maxFuelUnits, tankFuel + Math.max(0, padFuel - cargoFuel));
        const planUp = evaluateFlightPlan({
          rocketDef: def,
          originLoc: wId,
          targetLoc: stLoc,
          missionType: 'dock',
          payloadMass,
          fuelUnits: engineAvail,
          techSet,
          padDiscount,
          pilotLv,
          launchFuelMult,
        });
        if (!planUp.valid || engineAvail < planUp.minFuelNeeded) continue;

        const neededFuel = planUp.minFuelNeeded;
        const exactUp = evaluateFlightPlan({
          rocketDef: def,
          originLoc: wId,
          targetLoc: stLoc,
          missionType: 'dock',
          payloadMass,
          fuelUnits: neededFuel,
          techSet,
          padDiscount,
          pilotLv,
          launchFuelMult,
        });

        for (const [k, v] of Object.entries(cargo)) outpost.inventory[k] -= v;
        const fromTank = Math.min(tankFuel, neededFuel);
        rocket.fuelLoaded = Math.max(0, (rocket.fuelLoaded || 0) - fromTank);
        if (neededFuel > fromTank) {
          outpost.inventory.fuel = Math.max(0, (outpost.inventory.fuel || 0) - (neededFuel - fromTank));
        }

        rocket.status = 'flying';
        state.flights.push({
          id: `fl_${state.nextUid++}`,
          rocketId: rocket.id,
          rocketTypeId: rocket.typeId,
          rocketName: rocket.name,
          missionType: 'dock',
          originLoc: wId,
          originWorldId: wId,
          targetLoc: stLoc,
          targetWorldId: wId,
          satelliteId: null,
          cargo,
          crewIds: [],
          fuelOnArrival: exactUp.valid ? exactUp.fuelRemainingOnArrival : 0,
          progress: 0,
          durationDays: planUp.durationDays,
        });
        state.stats.launches += 1;
        pushEvent(state, {
          type: 'launchAnim',
          worldId: wId,
          rocketTypeId: rocket.typeId,
          stack: null,
          reusableStage1: false,
          reusableSides: false,
          rocketId: rocket.id,
          crewed: false,
        });
        state.uiDirty = true;
      }
      continue;
    }

    // 2. Station <-> Station Orbital Hauler Route (Hermes, Clydesdale, etc.)
    if (route.mode === 'station_station') {
      const wA = route.fromWorldId;
      const wB = route.toWorldId;
      const stA = own(state.stations, wA);
      const stB = own(state.stations, wB);
      if (!stA || !stB || !hasOwn(WORLDS, wA) || !hasOwn(WORLDS, wB)) continue;
      if (rocket.location !== `station:${wA}` && rocket.location !== `station:${wB}`) continue;

      const hereW = worldIdFromLoc(rocket.location);
      const thereW = hereW === wA ? wB : wA;
      const stHere = own(state.stations, hereW);
      const stThere = own(state.stations, thereW);
      if (!stHere || !stThere) continue;
      const hereLoc = `station:${hereW}`;
      const thereLoc = `station:${thereW}`;

      const dockedThere = state.rockets.filter((x) => x.location === thereLoc).length;
      if (dockedThere >= getStationBerths(stThere)) continue;

      const isOutbound = WORLD_ORDER.indexOf(hereW) < WORLD_ORDER.indexOf(thereW);
      const hereHasDrydock = (stHere.modules?.drydock || 0) >= 1;
      const thereHasDrydock = (stThere.modules?.drydock || 0) >= 1;

      const buildStationCandidates = (srcSt, dstSt, outbound, srcDrydock, dstDrydock) => {
        const list = [];
        if (outbound) {
          if ((dstSt.inventory.life_support || 0) < 8 && (srcSt.inventory.life_support || 0) >= 4) {
            list.push({ resId: 'life_support', avail: Math.min(6, Math.floor(srcSt.inventory.life_support - 2)), minBatch: 2 });
          }
          if ((dstSt.inventory.module_kit || 0) < 3 && (srcSt.inventory.module_kit || 0) >= 1) {
            list.push({ resId: 'module_kit', avail: Math.min(3, Math.floor(srcSt.inventory.module_kit)), minBatch: 1 });
          }
          if ((dstSt.inventory.rover_unit || 0) < 1 && (srcSt.inventory.rover_unit || 0) >= 1) {
            list.push({ resId: 'rover_unit', avail: 1, minBatch: 1 });
          }
          if (dstDrydock && !srcDrydock) {
            for (const alloy of ['steel', 'titanium', 'electronics']) {
              list.push({ resId: alloy, avail: Math.floor(srcSt.inventory[alloy] || 0), minBatch: 2 });
            }
          }
        } else {
          list.push({ resId: 'science_sample', avail: Math.floor(srcSt.inventory.science_sample || 0), minBatch: 1 });
          const exportIds = route.exportResource
            ? [route.exportResource, 'helium3', 'gold_ore', 'rare_earths', 'titanium_ore', 'iron_ore', 'water_ice']
            : ['helium3', 'gold_ore', 'rare_earths', 'titanium_ore', 'iron_ore', 'water_ice'];
          for (const resId of Array.from(new Set(exportIds))) {
            list.push({ resId, avail: Math.floor(srcSt.inventory[resId] || 0), minBatch: 2 });
          }
          if (!(srcDrydock && !dstDrydock)) {
            for (const alloy of ['steel', 'titanium', 'electronics']) {
              list.push({ resId: alloy, avail: Math.floor(srcSt.inventory[alloy] || 0), minBatch: 2 });
            }
          }
        }
        // Surplus orbital cryo fuel transfer
        if ((srcSt.fuel || 0) >= 110 && (dstSt.fuel || 0) < getStationFuelCap(dstSt) - 35) {
          list.push({ resId: 'fuel', avail: Math.min(40, Math.floor(srcSt.fuel - 70)), minBatch: 10 });
        }
        return list;
      };

      const availFuel = Math.min(def.maxFuelUnits, Math.floor((rocket.fuelLoaded || 0) + (stHere.fuel || 0)));
      if (availFuel <= 0) continue;

      const hereCandidates = buildStationCandidates(stHere, stThere, isOutbound, hereHasDrydock, thereHasDrydock);
      const { cargo, payloadMass } = packBatchWithinDv({
        def,
        originLoc: hereLoc,
        targetLoc: thereLoc,
        missionType: 'dock',
        candidates: hereCandidates,
        maxPayload: def.maxPayload,
        fuelCap: availFuel,
        techSet,
        gameDay: state.gameDay,
        pilotLv,
        launchFuelMult,
      });

      if (!hasCargoItems(cargo)) {
        // Only reposition empty if the opposite station has a waiting export batch AND propellant for the return burn
        const thereCandidates = buildStationCandidates(stThere, stHere, !isOutbound, thereHasDrydock, hereHasDrydock);
        const thereHasBatch = thereCandidates.some((c) => c.avail >= c.minBatch);
        if (!thereHasBatch || Math.floor(stThere.fuel || 0) < 25) continue;
      }

      const cargoFuel = cargo.fuel || 0;
      const engineAvail = Math.min(def.maxFuelUnits, Math.floor(rocket.fuelLoaded || 0) + Math.max(0, Math.floor(stHere.fuel || 0) - cargoFuel));
      const plan = evaluateFlightPlan({
        rocketDef: def,
        originLoc: hereLoc,
        targetLoc: thereLoc,
        missionType: 'dock',
        payloadMass,
        fuelUnits: engineAvail,
        techSet,
        gameDay: state.gameDay,
        pilotLv,
        launchFuelMult,
      });
      if (!plan.valid || engineAvail < plan.minFuelNeeded) continue;

      const fuelToLoad = Math.min(engineAvail, plan.minFuelNeeded + 2);
      const exactPlan = evaluateFlightPlan({
        rocketDef: def,
        originLoc: hereLoc,
        targetLoc: thereLoc,
        missionType: 'dock',
        payloadMass,
        fuelUnits: fuelToLoad,
        techSet,
        gameDay: state.gameDay,
        pilotLv,
        launchFuelMult,
      });
      if (!exactPlan.valid) continue;

      for (const [k, v] of Object.entries(cargo)) {
        if (k === 'fuel') stHere.fuel = Math.max(0, (stHere.fuel || 0) - v);
        else stHere.inventory[k] = Math.max(0, (stHere.inventory[k] || 0) - v);
      }
      const fromTank = Math.min(Math.floor(rocket.fuelLoaded || 0), fuelToLoad);
      rocket.fuelLoaded = Math.max(0, (rocket.fuelLoaded || 0) - fromTank);
      stHere.fuel = Math.max(0, (stHere.fuel || 0) - (fuelToLoad - fromTank));

      rocket.status = 'flying';
      state.flights.push({
        id: `fl_${state.nextUid++}`,
        rocketId: rocket.id,
        rocketTypeId: rocket.typeId,
        rocketName: rocket.name,
        missionType: 'dock',
        originLoc: hereLoc,
        originWorldId: hereW,
        targetLoc: thereLoc,
        targetWorldId: thereW,
        satelliteId: null,
        cargo,
        crewIds: [],
        fuelOnArrival: exactPlan.fuelRemainingOnArrival,
        progress: 0,
        durationDays: exactPlan.durationDays,
      });
      state.stats.launches += 1;
      state.uiDirty = true;
      continue;
    }

    // 3. Default / Legacy Earth <-> Outpost Route
    const targetWorld = own(WORLDS, route.targetWorldId);
    const outpost = own(state.outposts, route.targetWorldId);
    if (!targetWorld || !outpost || !(outpost.modules && outpost.modules.landing_pad >= 1)) continue;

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
        gameDay: state.gameDay,
        pilotLv,
        launchFuelMult,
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
        pushEvent(state, {
          type: 'launchAnim',
          worldId: 'earth',
          rocketTypeId: rocket.typeId,
          stack: null,
          reusableStage1: false,
          reusableSides: false,
          rocketId: rocket.id,
          crewed: false,
        });
        state.uiDirty = true;
      }
    } else if (rocket.location === route.targetWorldId) {
      const exportRes = (route.exportResource && targetWorld.resources.includes(route.exportResource))
        ? route.exportResource
        : (outpost.mineResource || targetWorld.resources[0]);
      const padDiscount = (outpost.modules.landing_pad || 0) >= 3 ? 0.85 : 1.0;
      const localFuel = Math.min(def.maxFuelUnits, Math.floor((outpost.inventory.fuel || 0) + (rocket.fuelLoaded || 0)));
      if (localFuel <= 0) continue;

      const candidates = [
        { resId: 'science_sample', avail: Math.floor(outpost.inventory.science_sample || 0), minBatch: 1 },
      ];
      if (exportRes && hasOwn(RESOURCES, exportRes)) {
        candidates.push({ resId: exportRes, avail: Math.floor(own(outpost.inventory, exportRes) || 0), minBatch: 2 });
      }
      const { cargo, payloadMass } = packBatchWithinDv({
        def,
        originLoc: route.targetWorldId,
        targetLoc: 'earth',
        missionType: 'return',
        candidates,
        maxPayload: def.maxPayload,
        fuelCap: localFuel,
        techSet,
        padDiscount,
        pilotLv,
        launchFuelMult,
      });
      if (!hasCargoItems(cargo)) continue;

      const plan = evaluateFlightPlan({
        rocketDef: def,
        originLoc: route.targetWorldId,
        targetLoc: 'earth',
        missionType: 'return',
        payloadMass,
        fuelUnits: localFuel,
        techSet,
        padDiscount,
        pilotLv,
        launchFuelMult,
      });
      if (!plan.valid) continue;
      const neededFuel = plan.minFuelNeeded;
      if (localFuel >= neededFuel) {
        for (const [k, v] of Object.entries(cargo)) outpost.inventory[k] -= v;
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
          cargo,
          crewIds: [],
          fuelOnArrival: 0,
          progress: 0,
          durationDays: plan.durationDays,
        });
        state.stats.launches += 1;
        pushEvent(state, {
          type: 'launchAnim',
          worldId: route.targetWorldId,
          rocketTypeId: rocket.typeId,
          stack: null,
          reusableStage1: false,
          reusableSides: false,
          rocketId: rocket.id,
          crewed: false,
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
  const c = contract && contract.check;
  if (!c || typeof c !== 'object') return false;
  switch (c.type) {
    case 'sat_count_world':
      if (!hasOwn(WORLDS, c.worldId)) return false;
      return (state.satellites || []).filter((s) => s && s.worldId === c.worldId && s.lifeRemaining > 0).length >= c.count;
    case 'sat_type_world':
      if (!hasOwn(WORLDS, c.worldId) || !hasOwn(SATELLITES, c.satType)) return false;
      return (state.satellites || []).filter((s) => s && s.worldId === c.worldId && s.typeId === c.satType && s.lifeRemaining > 0).length >= c.count;
    case 'tech_count':
      return (state.unlockedTechs || []).length >= c.count;
    case 'scan_count_world': {
      if (!hasOwn(WORLDS, c.worldId)) return false;
      const n = own(state.stats && state.stats.scansByWorld, c.worldId) || 0;
      return n >= c.count;
    }
    case 'station_count':
      return Object.keys(state.stations || {}).length >= c.count;
    case 'station_docked_craft':
      return (state.rockets || []).filter((r) => {
        const def = r && own(ROCKETS, r.typeId);
        return isStationLoc(r?.location) && def && (def.isCapsule || def.isVacuumLander);
      }).length >= c.count;
    case 'outpost_exists':
      return hasOwn(WORLDS, c.worldId) && hasOwn(state.outposts, c.worldId) && Boolean(state.outposts[c.worldId]);
    case 'outpost_crew':
      if (!hasOwn(WORLDS, c.worldId)) return false;
      return getWorldCrew(state, c.worldId, true).length >= c.count;
    case 'outpost_modules': {
      if (!hasOwn(WORLDS, c.worldId)) return false;
      const op = own(state.outposts, c.worldId);
      if (!op) return false;
      const sum = Object.values(op.modules || {}).reduce((acc, n) => acc + (Number.isFinite(n) ? n : 0), 0);
      return sum >= c.count;
    }
    case 'stat_gte': {
      if (!hasOwn(state.stats, c.key)) return false;
      const val = own(state.stats, c.key);
      return typeof val === 'number' && Number.isFinite(val) && val >= c.value;
    }
    case 'sat_deployed_since': {
      if (!hasOwn(WORLDS, c.worldId)) return false;
      const cur = own(state.stats && state.stats.satDeployedByWorld, c.worldId) || 0;
      return cur - ((contract.snapshot && contract.snapshot.base) || 0) >= c.targetDelta;
    }
    case 'resource_sold_since': {
      if (!hasOwn(RESOURCES, c.resourceId)) return false;
      const cur = own(state.stats && state.stats.resourceSold, c.resourceId) || 0;
      return cur - ((contract.snapshot && contract.snapshot.base) || 0) >= c.targetDelta;
    }
    case 'stat_delta': {
      if (!hasOwn(state.stats, c.key)) return false;
      const rawCur = own(state.stats, c.key);
      const cur = (typeof rawCur === 'number' && Number.isFinite(rawCur)) ? rawCur : 0;
      return cur - ((contract.snapshot && contract.snapshot.base) || 0) >= c.targetDelta;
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
