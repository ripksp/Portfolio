// Era 0-6+ Campaign progressive gating & Sandbox bypass single source of truth
import { ROCKETS } from '../data/catalog.js';
import { MILESTONE_CONTRACTS } from '../data/contracts.js';
import { VAB_PRESETS } from '../data/parts.js';
import { TECHS } from '../data/tech.js';
import { WORLDS } from '../data/worlds.js';

const VALID_TABS = new Set(['launch', 'base', 'missions', 'tech', 'crew']);
const hasOwn = (obj, key) => typeof key === 'string' && obj != null && Object.prototype.hasOwnProperty.call(obj, key);
const own = (obj, key) => (hasOwn(obj, key) ? obj[key] : undefined);

export const ERA_META = Object.freeze([
  {
    era: 0,
    id: 'era_leo',
    name: 'Era 0 · Orbital Dawn',
    shortName: 'LEO Dawn',
    summary: 'Earth launch complex, first orbital satellite, and core Mission Control operations.',
  },
  {
    era: 1,
    id: 'era_rnd',
    name: 'Era 1 · Applied R&D',
    shortName: 'R&D',
    summary: 'First LEO satellite operational — Tech Tree unlocked for propulsion and recon research.',
  },
  {
    era: 2,
    id: 'era_cislunar',
    name: 'Era 2 · Cislunar Horizons',
    shortName: 'Cislunar',
    summary: 'First breakthrough researched — Moon corridor, Solar System Map, and Lunar probes revealed.',
  },
  {
    era: 3,
    id: 'era_artemis',
    name: 'Era 3 · Lunar Recon & Crew',
    shortName: 'Lunar Ops',
    summary: 'Moon reconnaissance underway — Astronaut Corps and Custom Modular VAB unlocked.',
  },
  {
    era: 4,
    id: 'era_gateway',
    name: 'Era 4 · Orbital Stations',
    shortName: 'Gateway',
    summary: 'Orbital Stations researched — Gateway sub-view and physical fairing/co-manifest assembly online.',
  },
  {
    era: 5,
    id: 'era_deep_space',
    name: 'Era 5 · Deep Space Frontier',
    shortName: 'Deep Space',
    summary: 'Deep Space Network active — Phobos, Mars, Venus cloud aerostats, and Ceres corridors open.',
  },
  {
    era: 6,
    id: 'era_outer_system',
    name: 'Era 6 · Outer Solar System',
    shortName: 'Outer System',
    summary: 'Fusion torch & outer navigation — Jovian Europa and Saturnian Titan expeditions unlocked.',
  },
]);

export function isSandboxMode(state) {
  return Boolean(state && state.mode === 'sandbox');
}

export function getAgencyEra(state) {
  if (!state || typeof state !== 'object') return 0;
  const techSet = new Set(Array.isArray(state.unlockedTechs) ? state.unlockedTechs : []);
  const completed = Array.isArray(state.completedContractIds) ? state.completedContractIds : [];
  const sats = Array.isArray(state.satellites) ? state.satellites : [];
  const outposts = (state.outposts && typeof state.outposts === 'object') ? state.outposts : {};
  const stations = (state.stations && typeof state.stations === 'object') ? state.stations : {};
  const stats = (state.stats && typeof state.stats === 'object') ? state.stats : {};

  // Era 6: Outer Solar System (Europa / Titan / Fusion Torch)
  if (
    techSet.has('tech_outer_system') ||
    techSet.has('tech_fusion_drive') ||
    Boolean(own(outposts, 'europa') || own(outposts, 'titan')) ||
    sats.some((s) => s && (s.worldId === 'europa' || s.worldId === 'titan'))
  ) {
    return 6;
  }

  // Era 5: Deep Space (Phobos / Mars / Venus / Ceres)
  if (
    techSet.has('tech_tracking') ||
    techSet.has('tech_outer_nav') ||
    completed.includes('ms_mars_recon') ||
    Boolean(own(outposts, 'phobos') || own(outposts, 'mars') || own(outposts, 'venus') || own(outposts, 'ceres')) ||
    sats.some((s) => s && ['phobos', 'mars', 'venus', 'ceres'].includes(s.worldId))
  ) {
    return 5;
  }

  // Era 4: Orbital Stations & Gateway
  if (
    techSet.has('tech_orbital_stations') ||
    Object.keys(stations).length >= 1 ||
    completed.includes('ms_orbital_station')
  ) {
    return 4;
  }

  // Era 3: Lunar Recon & Crewed Ops
  if (
    completed.includes('ms_lunar_recon') ||
    techSet.has('tech_crew_lander') ||
    Boolean(own(outposts, 'moon')) ||
    sats.some((s) => s && s.worldId === 'moon') ||
    ((stats.satDeployedByWorld && own(stats.satDeployedByWorld, 'moon')) || 0) >= 1
  ) {
    return 3;
  }

  // Era 2: First Tech (Moon & Solar Map revealed)
  if (techSet.size >= 1 || completed.includes('ms_first_tech')) {
    return 2;
  }

  // Era 1: First LEO Satellite (Tech Tree unlocked)
  if (
    sats.length >= 1 ||
    (stats.satellitesDeployed || 0) >= 1 ||
    completed.includes('ms_first_leo_sat')
  ) {
    return 1;
  }

  // Era 0: Sol 1 · LEO
  return 0;
}

export function getEraMeta(era) {
  const idx = Math.max(0, Math.min(ERA_META.length - 1, Math.floor(Number(era) || 0)));
  return ERA_META[idx];
}

export function isTabVisible(state, tabId) {
  if (!VALID_TABS.has(tabId)) return false;
  if (isSandboxMode(state)) return true;
  if (tabId === 'launch' || tabId === 'base' || tabId === 'missions') return true;
  const era = getAgencyEra(state);
  if (tabId === 'tech') return era >= 1;
  if (tabId === 'crew') return era >= 3;
  return false;
}

export function isWorldVisible(state, worldId) {
  const world = own(WORLDS, worldId);
  if (!world) return false;
  if (isSandboxMode(state)) return true;
  if (worldId === 'earth') return true;

  const era = getAgencyEra(state);
  const techSet = new Set(Array.isArray(state?.unlockedTechs) ? state.unlockedTechs : []);
  const hasPresence = Boolean(
    hasOwn(state?.outposts, worldId) ||
    hasOwn(state?.stations, worldId) ||
    (Array.isArray(state?.satellites) && state.satellites.some((s) => s && s.worldId === worldId))
  );
  if (hasPresence) return true;

  if (worldId === 'moon') return era >= 2;
  if (worldId === 'phobos' || worldId === 'mars') return techSet.has('tech_tracking');
  if (worldId === 'venus' || worldId === 'ceres') return techSet.has('tech_outer_nav');
  if (worldId === 'europa' || worldId === 'titan') {
    return techSet.has('tech_outer_system') || techSet.has('tech_fusion_drive');
  }
  if (!world.reqTech) return era >= 2;
  return techSet.has(world.reqTech);
}

export function isSolarMapVisible(state) {
  if (isSandboxMode(state)) return true;
  return getAgencyEra(state) >= 2;
}

export function isTechVisible(state, techId) {
  const tech = own(TECHS, techId);
  if (!tech) return false;
  if (isSandboxMode(state)) return true;
  if (getAgencyEra(state) < 1) return false;

  const techSet = new Set(Array.isArray(state?.unlockedTechs) ? state.unlockedTechs : []);
  if (techSet.has(techId)) return true;
  const reqs = Array.isArray(tech.requires) ? tech.requires : [];
  if (reqs.length === 0) return true;
  return reqs.some((r) => techSet.has(r));
}

export function isCustomVabUnlocked(state) {
  if (isSandboxMode(state)) return true;
  return getAgencyEra(state) >= 3;
}

export function isStationViewUnlocked(state, worldId = null) {
  if (worldId !== null && worldId !== undefined && !hasOwn(WORLDS, worldId)) {
    return false;
  }
  if (isSandboxMode(state)) return true;
  if (worldId && hasOwn(state?.stations, worldId)) return true;
  const techSet = new Set(Array.isArray(state?.unlockedTechs) ? state.unlockedTechs : []);
  return getAgencyEra(state) >= 4 || techSet.has('tech_orbital_stations') || Object.keys(state?.stations || {}).length > 0;
}

function hasMilestoneProgress(state, unlockMission) {
  if (!unlockMission) return true;
  const completed = Array.isArray(state?.completedContractIds) ? state.completedContractIds : [];
  if (completed.includes(unlockMission)) return true;

  const reqIdx = MILESTONE_CONTRACTS.findIndex((m) => m.id === unlockMission);
  if (reqIdx >= 0) {
    const highestDone = completed.reduce((best, id) => {
      const i = MILESTONE_CONTRACTS.findIndex((m) => m.id === id);
      return i > best ? i : best;
    }, -1);
    if (highestDone >= reqIdx + 2) return true;
  }
  return false;
}

export function isPresetVisible(state, presetId) {
  if (typeof presetId !== 'string') return false;
  const preset = VAB_PRESETS.find((p) => p.id === presetId) || null;
  const rawRocket = !preset ? own(ROCKETS, presetId) : null;
  const rocket = rawRocket && rawRocket.buyableOnEarth !== false ? rawRocket : null;
  if (!preset && !rocket) return false;
  if (isSandboxMode(state) || Boolean(state?.tutorial?.unlockAllPresets)) return true;

  const era = getAgencyEra(state);
  const completed = Array.isArray(state?.completedContractIds) ? state.completedContractIds : [];
  const hasStation = Object.keys(state?.stations || {}).length > 0;

  if (presetId === 'preset_scout' || presetId === 'scout_1') return true;
  if (presetId === 'preset_scout_lunar') {
    return era >= 2 && hasMilestoneProgress(state, 'ms_first_leo_sat');
  }
  if (presetId === 'preset_kestrel_m' || presetId === 'falcon_r') {
    return era >= 2 && hasMilestoneProgress(state, 'ms_first_tech');
  }
  if (presetId === 'selene_lander') {
    return era >= 3 && hasMilestoneProgress(state, 'ms_lunar_recon');
  }
  if (presetId === 'preset_artemis_hls') {
    return (era >= 3 && hasMilestoneProgress(state, 'ms_lunar_landing')) || hasStation;
  }
  if (presetId === 'preset_artemis_orion') {
    return (era >= 3 && hasMilestoneProgress(state, 'ms_lunar_base')) || hasStation;
  }
  if (presetId === 'preset_heavy_drydock' || presetId === 'ares_heavy') {
    return (era >= 4 && hasMilestoneProgress(state, 'ms_orbital_station')) || hasStation;
  }
  if (presetId === 'titan_freighter') {
    return era >= 5 && (completed.includes('ms_mars_recon') || hasMilestoneProgress(state, 'ms_mars_recon'));
  }

  const unlockMission = preset ? preset.unlockMission : rocket.unlockMission;
  if (!unlockMission) return true;
  if (hasStation && ['ms_lunar_landing', 'ms_lunar_base', 'ms_orbital_station'].includes(unlockMission)) {
    return true;
  }
  return hasMilestoneProgress(state, unlockMission);
}
