// Celestial bodies, realistic transit timings, terrain slot layouts & orbital leg table

export const TERRAIN_TYPES = {
  pad_zone: {
    id: 'pad_zone',
    name: 'Flat Landing Zone',
    short: 'Pad',
    icon: '🛬',
    desc: 'Reserved for Landing Pad (Lv.2 unlocks frontier slots 1 & 7; Lv.3 cuts local launch fuel -15%).',
  },
  ridge: {
    id: 'ridge',
    name: 'Sunlit Ridge',
    short: 'Ridge',
    icon: '⛰️',
    desc: 'Solar Array +50% ⚡, Greenhouse +20% speed (Mining -25%).',
  },
  crater: {
    id: 'crater',
    name: 'Shadowed Crater',
    short: 'Crater',
    icon: '🕳️',
    desc: 'Mining +60% Volatiles (Ice/He-3), Sabatier +25% speed (Solar -50%).',
  },
  vein: {
    id: 'vein',
    name: 'Metallic Vein',
    short: 'Vein',
    icon: '✨',
    desc: 'Mining +50% Metals/Rare Earths, Refinery +25% speed.',
  },
  lava_tube: {
    id: 'lava_tube',
    name: 'Lava Tube',
    short: 'Tube',
    icon: '🦇',
    desc: 'Habitat +2 beds & -15% crew O2/Food drain, Storage +40% (No Solar).',
  },
};

export const WORLDS = {
  earth: {
    id: 'earth',
    name: 'Earth',
    shortName: 'Earth',
    icon: '🌍',
    tier: 0,
    isHome: true,
    gravity: 1.0,
    solarFactor: 1.0,
    orbitDv: 3400,
    landDv: 0,
    returnDv: 0,
    orbitTransitDays: 0.03125, // 45 minutes to LEO
    transitDays: 0,
    distanceKm: 400,
    worldBonus: 1.0,
    sampleSci: 0,
    samplePay: 0,
    reqTech: null,
    orbitRadius: 1.0,
    orbitPeriod: 365,
    angleOffset: 0.8,
    terrainSlots: [],
    palette: {
      skyTop: '#16356b',
      skyMid: '#3a79c2',
      skyBottom: '#8dc6f2',
      groundTop: '#3e8c4c',
      groundMid: '#2f6e3c',
      groundDeep: '#4e3b2e',
      accent: '#38bdf8',
      planetColor: '#3b82f6',
      planetShade: '#1d4ed8',
      atmosphere: true,
    },
    resources: [],
    veinMultipliers: {},
    scanSites: [],
    description: 'Agency Headquarters, launch complex, and supply market.',
  },
  moon: {
    id: 'moon',
    name: 'Moon (Luna)',
    shortName: 'Moon',
    icon: '🌙',
    tier: 1,
    isHome: false,
    gravity: 0.16,
    solarFactor: 1.0,
    isruFuelMult: 1.35,
    orbitDv: 4900,
    landDv: 6100,
    returnDv: 1400,
    orbitTransitDays: 2.8,
    transitDays: 3.2,
    distanceKm: 384400,
    worldBonus: 1.25,
    sampleSci: 40,
    samplePay: 6000,
    reqTech: null,
    orbitRadius: 1.0,
    orbitPeriod: 28,
    angleOffset: 0.4,
    terrainSlots: ['crater', 'ridge', 'lava_tube', 'pad_zone', 'vein', 'crater', 'ridge'],
    colonyStyle: 'plateau',
    hasLavaTubeShelter: true,
    siteBonuses: {
      isAerostat: false,
      hasLavaTube: true,
      solarMult: 1.35,
      volatileMineMult: 1.35,
      metalMineMult: 1.15,
      habitatBedBonus: 2,
      habitatLsMult: 0.85,
      storageBonusMult: 1.25,
      sabatierMult: 1.0,
      refineryMult: 1.1,
      greenhouseMult: 1.1,
      labels: [
        'Shackleton Ice Rim (+35% Volatiles · +35% ISRU Fuel)',
        'Mare Tranquillitatis Ridge (+35% Solar)',
        'Lava Tube Shelter (+2 Beds · -15% O2 · +25% Depot)',
      ],
    },
    palette: {
      skyTop: '#04060d',
      skyMid: '#080c19',
      skyBottom: '#11182c',
      groundTop: '#a3acb9',
      groundMid: '#7d8796',
      groundDeep: '#505966',
      accent: '#cbd5e1',
      planetColor: '#cbd5e1',
      planetShade: '#64748b',
      atmosphere: false,
    },
    resources: ['iron_ore', 'water_ice', 'titanium_ore', 'helium3'],
    veinMultipliers: {
      iron_ore: 1.1,
      water_ice: 0.9,
      titanium_ore: 1.0,
      helium3: 0.85,
    },
    scanSites: [
      { id: 'shackleton_rim', name: 'Shackleton Ice Rim', difficulty: 1, durationDays: 1.5, roverRequired: false, samples: 1, ore: { water_ice: 6 }, veinBonus: { water_ice: 0.4 } },
      { id: 'mare_tranq', name: 'Mare Tranquillitatis', difficulty: 1, durationDays: 1.2, roverRequired: false, samples: 1, ore: { titanium_ore: 4 }, veinBonus: { titanium_ore: 0.35 } },
      { id: 'aristarchus', name: 'Aristarchus Crater', difficulty: 2, durationDays: 2.5, roverRequired: true, samples: 2, ore: { helium3: 3, rare_earths: 2 }, veinBonus: { helium3: 0.5 } },
      { id: 'lava_tube', name: 'Lava Tube Cavern', difficulty: 2, durationDays: 2.2, roverRequired: true, samples: 2, ore: { iron_ore: 8, titanium_ore: 3 }, veinBonus: { iron_ore: 0.45 } },
    ],
    description: 'Low-gravity stepping stone rich in ice, titanium, and Helium-3.',
  },
  phobos: {
    id: 'phobos',
    name: 'Phobos',
    shortName: 'Phobos',
    icon: '🪨',
    tier: 2,
    isHome: false,
    gravity: 0.01,
    solarFactor: 0.65,
    orbitalDrydockOnly: true,
    orbitDv: 5500,
    landDv: 5900,
    returnDv: 900,
    orbitTransitDays: 170,
    transitDays: 175,
    distanceKm: 77800000,
    worldBonus: 1.6,
    sampleSci: 85,
    samplePay: 12000,
    reqTech: 'tech_tracking',
    orbitRadius: 1.55,
    orbitPeriod: 12,
    angleOffset: 2.4,
    terrainSlots: ['crater', 'vein', 'ridge', 'pad_zone', 'crater', 'vein', 'lava_tube'],
    colonyStyle: 'asteroid',
    hasLavaTubeShelter: false,
    siteBonuses: {
      isAerostat: false,
      hasLavaTube: false,
      solarMult: 1.0,
      volatileMineMult: 1.3,
      metalMineMult: 1.25,
      habitatBedBonus: 0,
      habitatLsMult: 1.0,
      storageBonusMult: 1.2,
      sabatierMult: 1.2,
      refineryMult: 1.15,
      greenhouseMult: 1.0,
      labels: [
        'Stickney Crater Volatiles (+30% Ice · +20% Sabatier)',
        'Microgravity Regolith (+25% Metals · +20% Depot)',
      ],
    },
    palette: {
      skyTop: '#05070e',
      skyMid: '#0d0c16',
      skyBottom: '#1c1524',
      groundTop: '#7a685b',
      groundMid: '#594a40',
      groundDeep: '#3d322b',
      accent: '#fb923c',
      planetColor: '#a8917d',
      planetShade: '#574639',
      atmosphere: false,
    },
    resources: ['water_ice', 'iron_ore', 'titanium_ore'],
    veinMultipliers: {
      water_ice: 1.35,
      iron_ore: 1.2,
      titanium_ore: 0.9,
    },
    scanSites: [
      { id: 'stickney_crater', name: 'Stickney Crater', difficulty: 2, durationDays: 1.8, roverRequired: false, samples: 2, ore: { water_ice: 8, iron_ore: 6 }, veinBonus: { water_ice: 0.5 } },
      { id: 'monolith_ridge', name: 'Monolith Ridge', difficulty: 2, durationDays: 2.0, roverRequired: true, samples: 3, ore: { titanium_ore: 5 }, veinBonus: { iron_ore: 0.4 } },
    ],
    description: 'Tiny Martian moon ideal for a low-gravity orbital fuel depot.',
  },
  mars: {
    id: 'mars',
    name: 'Mars',
    shortName: 'Mars',
    icon: '🔴',
    tier: 2,
    isHome: false,
    gravity: 0.38,
    solarFactor: 0.65,
    hasDustStorms: true,
    windowPeriodDays: 180,
    windowPhaseOffset: 0,
    orbitDv: 5600,
    landDv: 6600,
    returnDv: 2400,
    orbitTransitDays: 175,
    transitDays: 180,
    distanceKm: 78300000,
    worldBonus: 2.0,
    sampleSci: 95,
    samplePay: 14000,
    reqTech: 'tech_tracking',
    orbitRadius: 1.55,
    orbitPeriod: 687,
    angleOffset: 2.2,
    terrainSlots: ['lava_tube', 'ridge', 'crater', 'pad_zone', 'vein', 'ridge', 'crater'],
    colonyStyle: 'canyon',
    hasLavaTubeShelter: true,
    siteBonuses: {
      isAerostat: false,
      hasLavaTube: true,
      solarMult: 1.25,
      volatileMineMult: 1.2,
      metalMineMult: 1.3,
      habitatBedBonus: 2,
      habitatLsMult: 0.85,
      storageBonusMult: 1.25,
      sabatierMult: 1.2,
      refineryMult: 1.2,
      greenhouseMult: 1.15,
      labels: [
        'Valles Marineris Strata (+30% Metals · +20% Refinery)',
        'Jezero Ridge & CO2 Air (+25% Solar · +20% Sabatier)',
        'Olympus Lava Tube (+2 Beds · -15% O2 · +25% Depot)',
      ],
    },
    palette: {
      skyTop: '#2c1717',
      skyMid: '#7d3b2b',
      skyBottom: '#c76f4b',
      groundTop: '#b95c3c',
      groundMid: '#8f412a',
      groundDeep: '#5c281b',
      accent: '#f97316',
      planetColor: '#dc5d3d',
      planetShade: '#7c2d12',
      atmosphere: true,
    },
    resources: ['iron_ore', 'water_ice', 'titanium_ore', 'rare_earths'],
    veinMultipliers: {
      iron_ore: 1.5,
      water_ice: 1.25,
      titanium_ore: 1.2,
      rare_earths: 1.0,
    },
    scanSites: [
      { id: 'jezero_delta', name: 'Jezero Delta', difficulty: 2, durationDays: 2.2, roverRequired: false, samples: 2, ore: { water_ice: 5, iron_ore: 6 }, veinBonus: { water_ice: 0.35 } },
      { id: 'valles_marineris', name: 'Valles Marineris', difficulty: 3, durationDays: 3.0, roverRequired: true, samples: 3, ore: { rare_earths: 5, titanium_ore: 4 }, veinBonus: { rare_earths: 0.5 } },
      { id: 'olympus_foothills', name: 'Olympus Foothills', difficulty: 3, durationDays: 2.8, roverRequired: true, samples: 3, ore: { titanium_ore: 6, iron_ore: 8 }, veinBonus: { titanium_ore: 0.45 } },
      { id: 'polar_ice_cap', name: 'Polar Ice Cap', difficulty: 2, durationDays: 2.6, roverRequired: true, samples: 2, ore: { water_ice: 12 }, veinBonus: { water_ice: 0.6 } },
    ],
    description: 'The Red Planet — aerobraking assists landings, rich iron & rare earths.',
  },
  venus: {
    id: 'venus',
    name: 'Venus',
    shortName: 'Venus',
    icon: '🟡',
    tier: 3,
    isHome: false,
    gravity: 0.9,
    solarFactor: 1.6,
    cloudStationOnly: true,
    scienceMult: 2.5,
    malfunctionRisk: 0.14,
    windowPeriodDays: 140,
    windowPhaseOffset: 45,
    orbitDv: 5400,
    landDv: 6800,
    returnDv: 3800,
    orbitTransitDays: 110,
    transitDays: 115,
    distanceKm: 41400000,
    worldBonus: 2.2,
    sampleSci: 165,
    samplePay: 24000,
    reqTech: 'tech_outer_nav',
    orbitRadius: 0.68,
    orbitPeriod: 225,
    angleOffset: 4.1,
    terrainSlots: ['ridge', 'vein', 'vein', 'pad_zone', 'ridge', 'ridge', 'vein'],
    colonyStyle: 'aerostat',
    hasLavaTubeShelter: false,
    siteBonuses: {
      isAerostat: true,
      hasLavaTube: false,
      solarMult: 1.4,
      volatileMineMult: 1.0,
      metalMineMult: 1.25,
      habitatBedBonus: 0,
      habitatLsMult: 1.0,
      storageBonusMult: 1.0,
      sabatierMult: 1.0,
      refineryMult: 1.2,
      greenhouseMult: 1.25,
      labels: [
        '52 km Aerostat Sky Deck (+40% Solar · +25% Hydroponics)',
        'Upper-Atmosphere Lab (2.5x Science Multiplier)',
        'Cloud-Deck Buoyant Platform (No Lava Tubes)',
      ],
    },
    palette: {
      skyTop: '#4a3210',
      skyMid: '#9a6f24',
      skyBottom: '#d8ad4c',
      groundTop: '#9c783d',
      groundMid: '#735327',
      groundDeep: '#473116',
      accent: '#facc15',
      planetColor: '#eab308',
      planetShade: '#a16207',
      atmosphere: true,
    },
    resources: ['rare_earths', 'gold_ore', 'titanium_ore'],
    veinMultipliers: {
      rare_earths: 1.6,
      gold_ore: 1.5,
      titanium_ore: 1.2,
    },
    scanSites: [
      { id: 'maxwell_montes', name: 'Maxwell Montes', difficulty: 3, durationDays: 2.5, roverRequired: true, samples: 3, ore: { gold_ore: 5, rare_earths: 4 }, veinBonus: { gold_ore: 0.55 } },
      { id: 'ishtar_highlands', name: 'Ishtar Highlands', difficulty: 3, durationDays: 2.4, roverRequired: false, samples: 2, ore: { rare_earths: 5 }, veinBonus: { rare_earths: 0.45 } },
      { id: 'aphrodite_terra', name: 'Aphrodite Terra', difficulty: 4, durationDays: 3.4, roverRequired: true, samples: 4, ore: { gold_ore: 7, titanium_ore: 5 }, veinBonus: { gold_ore: 0.6 } },
    ],
    description: 'Floating 52 km cloud-deck aerostats — intense solar power, 2.5x science & heavy metals.',
  },
  ceres: {
    id: 'ceres',
    name: 'Ceres',
    shortName: 'Ceres',
    icon: '☄️',
    tier: 3,
    isHome: false,
    gravity: 0.03,
    solarFactor: 0.25,
    exportValueMult: 1.35,
    windowPeriodDays: 220,
    windowPhaseOffset: 90,
    orbitDv: 6800,
    landDv: 7400,
    returnDv: 1100,
    orbitTransitDays: 310,
    transitDays: 320,
    distanceKm: 263000000,
    worldBonus: 2.8,
    sampleSci: 185,
    samplePay: 28000,
    reqTech: 'tech_outer_nav',
    orbitRadius: 2.08,
    orbitPeriod: 1680,
    angleOffset: 5.1,
    terrainSlots: ['crater', 'crater', 'vein', 'pad_zone', 'lava_tube', 'crater', 'vein'],
    colonyStyle: 'dwarf',
    hasLavaTubeShelter: true,
    siteBonuses: {
      isAerostat: false,
      hasLavaTube: true,
      solarMult: 1.0,
      volatileMineMult: 1.45,
      metalMineMult: 1.4,
      habitatBedBonus: 2,
      habitatLsMult: 0.85,
      storageBonusMult: 1.35,
      sabatierMult: 1.25,
      refineryMult: 1.25,
      greenhouseMult: 1.0,
      labels: [
        'Occator Cryo-Mantle (+45% Volatiles · +25% Sabatier)',
        'Ahuna Core Vein (+40% Metals · +35% Export Value)',
        'Ice-Cavern Shelter (+2 Beds · -15% O2 · +35% Depot)',
      ],
    },
    palette: {
      skyTop: '#03050c',
      skyMid: '#070b17',
      skyBottom: '#0f1629',
      groundTop: '#6d7382',
      groundMid: '#4f5563',
      groundDeep: '#333845',
      accent: '#a78bfa',
      planetColor: '#94a3b8',
      planetShade: '#475569',
      atmosphere: false,
    },
    resources: ['water_ice', 'rare_earths', 'gold_ore', 'helium3'],
    veinMultipliers: {
      water_ice: 1.7,
      rare_earths: 1.6,
      gold_ore: 1.65,
      helium3: 1.4,
    },
    scanSites: [
      { id: 'occator_bright', name: 'Occator Bright Spot', difficulty: 3, durationDays: 2.6, roverRequired: false, samples: 3, ore: { water_ice: 10, rare_earths: 4 }, veinBonus: { water_ice: 0.5 } },
      { id: 'ahuna_mons', name: 'Ahuna Mons', difficulty: 4, durationDays: 3.2, roverRequired: true, samples: 4, ore: { gold_ore: 6, helium3: 3 }, veinBonus: { gold_ore: 0.65 } },
      { id: 'platinum_vein', name: 'Platinum Vein', difficulty: 4, durationDays: 3.6, roverRequired: true, samples: 4, ore: { rare_earths: 7, helium3: 4 }, veinBonus: { helium3: 0.6 } },
    ],
    description: 'Asteroid-belt dwarf planet — dim sunlight, unmatched deep-space riches.',
  },
};

export const WORLD_ORDER = ['earth', 'moon', 'phobos', 'mars', 'venus', 'ceres'];

const hasOwn = (obj, key) => typeof key === 'string' && obj != null && Object.prototype.hasOwnProperty.call(obj, key);
const own = (obj, key) => (hasOwn(obj, key) ? obj[key] : undefined);

export function isWorldUnlocked(worldId, techSet) {
  const w = own(WORLDS, worldId);
  if (!w) return false;
  if (!w.reqTech) return true;
  return Boolean(techSet && typeof techSet.has === 'function' && techSet.has(w.reqTech));
}

export function getTransferWindow(worldId, gameDay = 1) {
  const w = own(WORLDS, worldId);
  if (!w || !w.windowPeriodDays) {
    return { hasWindow: false, status: 'always', dvMult: 1.0, label: 'Anytime', nextInDays: 0 };
  }
  const period = w.windowPeriodDays;
  const safeDay = (typeof gameDay === 'number' && Number.isFinite(gameDay)) ? gameDay : 0;
  const phase = ((safeDay + (w.windowPhaseOffset || 0)) % period + period) % period;
  const frac = phase / period; // 0..1; optimal near 0 (0.0..0.18 or 0.92..1.0)
  if (frac <= 0.18 || frac >= 0.92) {
    return { hasWindow: true, status: 'optimal', dvMult: 0.75, label: 'Optimal Window (-25% Δv)', nextInDays: 0 };
  }
  const nextInDays = Math.max(1, Math.ceil((0.92 - frac) * period));
  if (frac <= 0.35 || frac >= 0.78) {
    return { hasWindow: true, status: 'shoulder', dvMult: 1.0, label: 'Standard Window', nextInDays };
  }
  return { hasWindow: true, status: 'off_window', dvMult: 1.30, label: 'Off-Window (+30% Δv)', nextInDays };
}

export function isAirlessLowGWorld(worldOrId) {
  const w = typeof worldOrId === 'string' ? own(WORLDS, worldOrId) : worldOrId;
  if (!w || w.isHome || w.cloudStationOnly) return false;
  const hasAtmo = Boolean(w.atmosphere || (w.palette && w.palette.atmosphere));
  return !hasAtmo && (typeof w.gravity !== 'number' || w.gravity <= 0.25);
}

export function isStationLoc(loc) {
  return typeof loc === 'string' && loc.startsWith('station:');
}

export function worldIdFromLoc(loc) {
  if (!loc || typeof loc !== 'string') return 'earth';
  return isStationLoc(loc) ? loc.slice(8) : loc;
}

export function locLabel(loc) {
  const wId = worldIdFromLoc(loc);
  const w = own(WORLDS, wId) || WORLDS.earth;
  return isStationLoc(loc) ? `${w.shortName} Station` : w.shortName;
}

// Coherent delta-V & transit duration lookup for both surface-surface and orbital station legs
const STATION_LEGS = {
  'earth->station:earth': { dv: 3400, days: 0.03125 },
  'station:earth->earth': { dv: 350, days: 0.03125 },
  'moon->station:moon': { dv: 1150, days: 0.21 },
  'station:moon->moon': { dv: 1200, days: 0.21 },
  'phobos->station:phobos': { dv: 450, days: 0.5 },
  'station:phobos->phobos': { dv: 450, days: 0.5 },
  'phobos->station:mars': { dv: 450, days: 0.5 },
  'station:mars->phobos': { dv: 450, days: 0.5 },
  'mars->station:mars': { dv: 1800, days: 0.25 },
  'station:mars->mars': { dv: 1000, days: 0.25 },
  'venus->station:venus': { dv: 3100, days: 0.3 },
  'station:venus->venus': { dv: 1400, days: 0.3 },
  'ceres->station:ceres': { dv: 600, days: 0.3 },
  'station:ceres->ceres': { dv: 600, days: 0.3 },

  'station:earth->station:moon': { dv: 1650, days: 2.8 },
  'station:earth->moon': { dv: 2850, days: 3.2 },
  'station:earth->station:mars': { dv: 2350, days: 175 },
  'station:earth->mars': { dv: 3350, days: 180 },
  'station:earth->station:phobos': { dv: 2350, days: 175 },
  'station:earth->phobos': { dv: 2650, days: 175 },
  'station:earth->station:venus': { dv: 2150, days: 110 },
  'station:earth->venus': { dv: 3550, days: 115 },
  'station:earth->station:ceres': { dv: 3550, days: 310 },
  'station:earth->ceres': { dv: 4150, days: 320 },

  'station:moon->earth': { dv: 450, days: 2.8 },
  'station:moon->station:earth': { dv: 1650, days: 2.8 },
  'station:moon->station:mars': { dv: 1550, days: 175 },
  'station:moon->mars': { dv: 2550, days: 180 },
  'station:moon->station:phobos': { dv: 1550, days: 175 },
  'station:moon->phobos': { dv: 2000, days: 175 },
  'station:moon->station:venus': { dv: 1400, days: 110 },
  'station:moon->venus': { dv: 2800, days: 115 },
  'station:moon->station:ceres': { dv: 2750, days: 300 },
  'station:moon->ceres': { dv: 3350, days: 305 },

  'station:mars->earth': { dv: 950, days: 175 },
  'station:mars->station:earth': { dv: 2350, days: 175 },
  'station:mars->station:moon': { dv: 1550, days: 175 },
  'station:mars->station:ceres': { dv: 1950, days: 160 },
  'station:mars->ceres': { dv: 2550, days: 165 },
  'station:phobos->earth': { dv: 950, days: 175 },
  'station:phobos->station:moon': { dv: 1550, days: 175 },
  'station:phobos->station:ceres': { dv: 1950, days: 160 },
  'station:phobos->ceres': { dv: 2550, days: 165 },

  'station:venus->earth': { dv: 1050, days: 110 },
  'station:venus->station:earth': { dv: 2150, days: 110 },
  'station:venus->station:moon': { dv: 1400, days: 110 },
  'station:ceres->earth': { dv: 1100, days: 310 },
  'station:ceres->station:moon': { dv: 2750, days: 300 },
  'station:ceres->station:mars': { dv: 1950, days: 160 },
};

export function getOrbitalLeg(originLoc, targetLoc) {
  if (typeof originLoc !== 'string' || typeof targetLoc !== 'string') return null;
  const oW = worldIdFromLoc(originLoc);
  const tW = worldIdFromLoc(targetLoc);
  const orig = own(WORLDS, oW);
  const tgt = own(WORLDS, tW);
  if (!orig || !tgt) return null;

  const key = `${originLoc}->${targetLoc}`;
  const direct = own(STATION_LEGS, key);
  if (direct) return direct;

  // Earth surface -> any orbital station (matches target.orbitDv & orbitTransitDays!)
  if (originLoc === 'earth' && isStationLoc(targetLoc)) {
    return { dv: tgt.orbitDv, days: tgt.orbitTransitDays };
  }

  // Off-world surface -> foreign orbital station (ascent to local orbit + inter-station transfer)
  if (!isStationLoc(originLoc) && isStationLoc(targetLoc) && oW !== tW) {
    const ascent = own(STATION_LEGS, `${oW}->station:${oW}`) || { dv: Math.max(800, orig.returnDv), days: 0.25 };
    const xfer = getOrbitalLeg(`station:${oW}`, targetLoc) || { dv: 1600, days: Math.max(2.8, tgt.orbitTransitDays) };
    return { dv: ascent.dv + xfer.dv, days: ascent.days + xfer.days };
  }

  // Direct surface -> surface (legacy/earth launches)
  if (!isStationLoc(originLoc) && !isStationLoc(targetLoc)) {
    if (originLoc === 'earth' && targetLoc !== 'earth') {
      return { dv: tgt.landDv, days: tgt.transitDays };
    }
    if (originLoc !== 'earth' && targetLoc === 'earth') {
      return { dv: orig.returnDv, days: orig.transitDays };
    }
    if (originLoc === targetLoc) {
      return { dv: tgt.orbitDv, days: tgt.orbitTransitDays };
    }
  }

  // Fallback for unlisted station pairs
  const dv = Math.max(950, Math.abs(orig.orbitDv - tgt.orbitDv) + 1200);
  const days = Math.max(2.8, Math.abs(orig.orbitTransitDays - tgt.orbitTransitDays));
  return { dv, days };
}
