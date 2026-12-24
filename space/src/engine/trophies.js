// Agency Trophies, Firsts & Telemetry Summary Engine
import { ROCKETS } from '../data/catalog.js';
import { isStationLoc } from '../data/worlds.js';
import { getAgencyEra, getEraMeta } from './progression.js';
import { pushEvent } from './state.js';

function hasCompleted(state, id) {
  return Array.isArray(state.completedContractIds) && state.completedContractIds.includes(id);
}

function sumOutpostBuildings(outpost) {
  if (!outpost) return 0;
  const map = outpost.buildings || outpost.modules || {};
  let sum = 0;
  for (const n of Object.values(map)) {
    if (Number.isFinite(n) && n > 0) sum += n;
  }
  return sum;
}

export const TROPHIES = Object.freeze([
  {
    id: 'first_leo_sat',
    title: 'First Signal in Orbit',
    desc: 'Deploy your first satellite into Earth orbit.',
    category: 'milestones',
    icon: 'sat',
    badgeColor: '#22d3ee',
    check: (s) =>
      ((s.stats && s.stats.satellitesDeployed) || 0) >= 1 ||
      (s.satellites || []).some((x) => x && x.worldId === 'earth') ||
      hasCompleted(s, 'ms_first_leo_sat'),
  },
  {
    id: 'first_tech',
    title: 'Breakthrough R&D',
    desc: 'Research your first technology in the Tech Tree.',
    category: 'milestones',
    icon: 'tech',
    badgeColor: '#38bdf8',
    check: (s) =>
      (s.unlockedTechs || []).length >= 1 ||
      hasCompleted(s, 'ms_first_tech'),
  },
  {
    id: 'booster_recovery',
    title: 'Propulsive Recovery',
    desc: 'Land and recover a reusable Stage-1 booster on Earth.',
    category: 'engineering',
    icon: 'booster',
    badgeColor: '#34d399',
    check: (s) => ((s.stats && s.stats.boostersRecovered) || 0) >= 1,
  },
  {
    id: 'lunar_recon',
    title: 'Eyes on Luna',
    desc: 'Deploy a survey satellite into Lunar orbit.',
    category: 'exploration',
    icon: 'moon_sat',
    badgeColor: '#cbd5e1',
    check: (s) =>
      (s.satellites || []).some((x) => x && x.worldId === 'moon') ||
      ((s.stats && s.stats.satDeployedByWorld && s.stats.satDeployedByWorld.moon) || 0) >= 1 ||
      hasCompleted(s, 'ms_lunar_recon'),
  },
  {
    id: 'one_small_step',
    title: 'One Small Step',
    desc: 'Land an astronaut safely on the lunar surface.',
    category: 'exploration',
    icon: 'moon_boot',
    badgeColor: '#f8fafc',
    check: (s) =>
      (s.astronauts || []).some((a) => a && a.location === 'moon' && a.status !== 'flying') ||
      ((s.stats && s.stats.crewedLandingsByWorld && s.stats.crewedLandingsByWorld.moon) || 0) >= 1 ||
      hasCompleted(s, 'ms_lunar_landing'),
  },
  {
    id: 'moonbase_alpha',
    title: 'Moonbase Alpha',
    desc: 'Construct at least 3 building levels at your Lunar Outpost.',
    category: 'engineering',
    icon: 'colony',
    badgeColor: '#60a5fa',
    check: (s) =>
      sumOutpostBuildings(s.outposts && s.outposts.moon) >= 3 ||
      hasCompleted(s, 'ms_lunar_base'),
  },
  {
    id: 'lunar_sample_return',
    title: 'Lunar Sample Return',
    desc: 'Deliver an off-world Science Sample back to Earth HQ.',
    category: 'exploration',
    icon: 'sample',
    badgeColor: '#a78bfa',
    check: (s) =>
      ((s.stats && s.stats.samplesReturned) || 0) >= 1 ||
      hasCompleted(s, 'ms_lunar_sample'),
  },
  {
    id: 'offworld_isru',
    title: 'Living Off the Land',
    desc: 'Synthesize at least 3 units of off-world Sabatier ISRU propellant.',
    category: 'engineering',
    icon: 'isru',
    badgeColor: '#f59e0b',
    check: (s) =>
      ((s.stats && s.stats.fuelCraftedOffworld) || 0) >= 3 ||
      hasCompleted(s, 'ms_lunar_isru'),
  },
  {
    id: 'orbital_gateway',
    title: 'Orbital Gateway',
    desc: 'Deploy a physical Gateway Core Node to establish an Orbital Station.',
    category: 'engineering',
    icon: 'station',
    badgeColor: '#22d3ee',
    check: (s) =>
      Object.keys(s.stations || {}).length >= 1 ||
      hasCompleted(s, 'ms_orbital_station'),
  },
  {
    id: 'artemis_rendezvous',
    title: 'Artemis Rendezvous',
    desc: 'Dock an Orion/Gemini capsule or Artemis HLS lander at an Orbital Station.',
    category: 'milestones',
    icon: 'dock',
    badgeColor: '#fb7185',
    check: (s) =>
      (s.rockets || []).some((r) => {
        const def = r && typeof r.typeId === 'string' && Object.prototype.hasOwnProperty.call(ROCKETS, r.typeId) ? ROCKETS[r.typeId] : null;
        return Boolean(r && isStationLoc(r.location) && def && (def.isCapsule || def.isVacuumLander));
      }) ||
      hasCompleted(s, 'ms_artemis_dock'),
  },
  {
    id: 'zero_g_shipyard',
    title: 'Zero-G Shipyard',
    desc: 'Assemble a deep-space vacuum vessel inside an Orbital Spacedock.',
    category: 'engineering',
    icon: 'shipyard',
    badgeColor: '#818cf8',
    check: (s) =>
      ((s.stats && s.stats.orbitalShipsBuilt) || 0) >= 1 ||
      hasCompleted(s, 'ms_orbital_shipyard'),
  },
  {
    id: 'phobos_depot',
    title: 'Phobos Outpost',
    desc: 'Establish a microgravity logistics outpost on Phobos.',
    category: 'exploration',
    icon: 'phobos',
    badgeColor: '#fb923c',
    check: (s) =>
      Boolean(s.outposts && s.outposts.phobos) ||
      hasCompleted(s, 'ms_phobos_outpost'),
  },
  {
    id: 'mars_colony',
    title: 'Red Frontier',
    desc: 'Establish a Martian outpost with astronauts or surface touchdown.',
    category: 'exploration',
    icon: 'mars',
    badgeColor: '#ef4444',
    check: (s) =>
      (Boolean(s.outposts && s.outposts.mars) && (
        (s.astronauts || []).some((a) => a && a.location === 'mars' && a.status !== 'flying') ||
        ((s.stats && s.stats.landingsByWorld && s.stats.landingsByWorld.mars) || 0) >= 1
      )) ||
      hasCompleted(s, 'ms_mars_colony'),
  },
  {
    id: 'venus_aerostat',
    title: 'Cloud City',
    desc: 'Deploy a floating 52 km cloud-deck Aerostat colony on Venus.',
    category: 'exploration',
    icon: 'venus',
    badgeColor: '#facc15',
    check: (s) => Boolean(s.outposts && s.outposts.venus),
  },
  {
    id: 'ceres_frontier',
    title: 'Main Belt Pioneers',
    desc: 'Establish an asteroid-belt mining outpost on Ceres.',
    category: 'exploration',
    icon: 'ceres',
    badgeColor: '#c084fc',
    check: (s) =>
      Boolean(s.outposts && s.outposts.ceres) ||
      hasCompleted(s, 'ms_ceres_frontier'),
  },
  {
    id: 'veteran_fleet',
    title: 'Ten-Launch Directorate',
    desc: 'Successfully execute 10 orbital or interplanetary launches.',
    category: 'mastery',
    icon: 'fleet',
    badgeColor: '#38bdf8',
    check: (s) => ((s.stats && s.stats.launches) || 0) >= 10,
  },
  {
    id: 'millionaire_agency',
    title: 'Aerospace Titan',
    desc: 'Accumulate $1,000,000 in lifetime agency earnings.',
    category: 'mastery',
    icon: 'credits',
    badgeColor: '#fbbf24',
    check: (s) => ((s.stats && s.stats.totalCreditsEarned) || 0) >= 1_000_000,
  },
  {
    id: 'master_researcher',
    title: 'Scientific Vanguard',
    desc: 'Unlock at least 10 technologies across the R&D tree.',
    category: 'mastery',
    icon: 'science',
    badgeColor: '#2dd4bf',
    check: (s) => (s.unlockedTechs || []).length >= 10,
  },
]);

export const TROPHY_MAP = Object.freeze(
  TROPHIES.reduce((acc, t) => {
    acc[t.id] = t;
    return acc;
  }, {})
);

export function evaluateTrophies(state) {
  if (!state || typeof state !== 'object') return [];
  if (!state.trophies || typeof state.trophies !== 'object') {
    state.trophies = { unlocked: {}, firsts: {} };
  }
  if (!state.trophies.unlocked || typeof state.trophies.unlocked !== 'object') {
    state.trophies.unlocked = {};
  }
  if (!state.trophies.firsts || typeof state.trophies.firsts !== 'object') {
    state.trophies.firsts = {};
  }

  const newlyUnlocked = [];
  for (const t of TROPHIES) {
    if (state.trophies.unlocked[t.id]) continue;
    let passed = false;
    try {
      passed = Boolean(t.check(state));
    } catch {
      passed = false;
    }
    if (!passed) continue;

    const day = Math.max(1, Math.floor(Number.isFinite(state.gameDay) ? state.gameDay : 1));
    const unlockedAt = Date.now();
    const record = {
      id: t.id,
      title: t.title,
      category: t.category,
      day,
      unlockedAt,
    };
    state.trophies.unlocked[t.id] = record;
    if (!state.trophies.firsts[t.id]) {
      state.trophies.firsts[t.id] = { day, unlockedAt, title: t.title };
    }
    pushEvent(state, {
      type: 'trophyUnlocked',
      trophyId: t.id,
      title: t.title,
    });
    newlyUnlocked.push(record);
  }

  if (newlyUnlocked.length > 0) {
    state.uiDirty = true;
  }
  return newlyUnlocked;
}

export function getAgencyTelemetrySummary(state) {
  const s = (state && typeof state === 'object') ? state : {};
  const stats = s.stats || {};
  const era = getAgencyEra(s);
  const eraMeta = getEraMeta(era);
  const unlockedMap = (s.trophies && s.trophies.unlocked) || {};
  const trophiesUnlocked = TROPHIES.filter((t) => Boolean(unlockedMap[t.id])).length;

  return {
    agencyName: s.agencyName || 'Pocket Space Program',
    mode: s.mode === 'sandbox' ? 'sandbox' : 'campaign',
    missionPatch: s.missionPatch || null,
    era,
    eraName: eraMeta.name,
    sol: Math.max(1, Math.floor(Number.isFinite(s.gameDay) ? s.gameDay : 1)),
    credits: Math.floor(Number.isFinite(s.credits) ? s.credits : 0),
    science: Math.round((Number.isFinite(s.science) ? s.science : 0) * 10) / 10,
    reputation: Math.floor(Number.isFinite(s.reputation) ? s.reputation : 0),
    launches: stats.launches || 0,
    boostersRecovered: stats.boostersRecovered || 0,
    satellitesDeployed: stats.satellitesDeployed || 0,
    activeSatellites: (s.satellites || []).filter((x) => x && x.lifeRemaining > 0).length,
    samplesReturned: stats.samplesReturned || 0,
    expeditionsCompleted: stats.expeditionsCompleted || 0,
    fuelCraftedOffworld: stats.fuelCraftedOffworld || 0,
    orbitalShipsBuilt: stats.orbitalShipsBuilt || 0,
    contractsCompleted: Math.max(stats.contractsCompleted || 0, (s.completedContractIds || []).length),
    touristsHosted: stats.touristsHosted || 0,
    totalCreditsEarned: Math.floor(stats.totalCreditsEarned || 0),
    totalScienceEarned: Math.round((stats.totalScienceEarned || 0) * 10) / 10,
    techsUnlocked: (s.unlockedTechs || []).length,
    outpostCount: Object.keys(s.outposts || {}).length,
    stationCount: Object.keys(s.stations || {}).length,
    fleetSize: (s.rockets || []).length,
    crewCount: (s.astronauts || []).length,
    landingsByWorld: { ...(stats.landingsByWorld || {}) },
    crewedLandingsByWorld: { ...(stats.crewedLandingsByWorld || {}) },
    trophiesUnlocked,
    trophiesTotal: TROPHIES.length,
  };
}

export function getTrophyWallSummary(state) {
  const s = (state && typeof state === 'object') ? state : {};
  const unlockedMap = (s.trophies && s.trophies.unlocked) || {};
  const firsts = (s.trophies && s.trophies.firsts) || {};
  const byCategory = {
    milestones: { unlocked: 0, total: 0 },
    exploration: { unlocked: 0, total: 0 },
    engineering: { unlocked: 0, total: 0 },
    mastery: { unlocked: 0, total: 0 },
  };

  let unlockedCount = 0;
  const items = TROPHIES.map((t) => {
    const rec = unlockedMap[t.id] || null;
    const unlocked = Boolean(rec);
    if (!byCategory[t.category]) byCategory[t.category] = { unlocked: 0, total: 0 };
    byCategory[t.category].total += 1;
    if (unlocked) {
      unlockedCount += 1;
      byCategory[t.category].unlocked += 1;
    }
    return {
      id: t.id,
      title: t.title,
      desc: t.desc,
      category: t.category,
      icon: t.icon,
      badgeColor: t.badgeColor,
      unlocked,
      day: rec ? rec.day : null,
      unlockedAt: rec ? rec.unlockedAt : null,
    };
  });

  const totalCount = TROPHIES.length;
  const completionPct = totalCount > 0 ? Math.round((unlockedCount / totalCount) * 100) : 0;

  return {
    unlockedCount,
    totalCount,
    completionPct,
    byCategory,
    items,
    firsts: { ...firsts },
  };
}
