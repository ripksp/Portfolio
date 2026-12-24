// Static catalogs for Resources, Satellites, Rockets, Facilities, Outpost Modules, Stations & Crafting

export const RESOURCES = {
  fuel: { id: 'fuel', name: 'Propellant', icon: '⛽', mass: 0.25, buyPrice: 80, sellPrice: 50, category: 'supply', reqTech: null },
  life_support: { id: 'life_support', name: 'Life Support', icon: '🫧', mass: 0.2, buyPrice: 400, sellPrice: 280, category: 'supply', reqTech: null },
  module_kit: { id: 'module_kit', name: 'Module Kit', icon: '🧱', mass: 1.0, buyPrice: 2500, sellPrice: 1800, category: 'supply', reqTech: null },
  rover_unit: { id: 'rover_unit', name: 'Surface Rover', icon: '🛞', mass: 1.2, buyPrice: 8000, sellPrice: 5500, category: 'supply', reqTech: 'tech_rovers' },

  iron_ore: { id: 'iron_ore', name: 'Iron Ore', icon: '⛏️', mass: 0.5, buyPrice: null, sellPrice: 600, category: 'ore', reqTech: null },
  water_ice: { id: 'water_ice', name: 'Water Ice', icon: '🧊', mass: 0.4, buyPrice: null, sellPrice: 500, category: 'ore', reqTech: null },
  titanium_ore: { id: 'titanium_ore', name: 'Titanium Ore', icon: '🪨', mass: 0.5, buyPrice: null, sellPrice: 1400, category: 'ore', reqTech: null },
  rare_earths: { id: 'rare_earths', name: 'Rare Earths', icon: '💎', mass: 0.4, buyPrice: null, sellPrice: 3200, category: 'ore', reqTech: null },
  helium3: { id: 'helium3', name: 'Helium-3', icon: '⚛️', mass: 0.25, buyPrice: null, sellPrice: 7500, category: 'ore', reqTech: null },
  gold_ore: { id: 'gold_ore', name: 'Gold Ore', icon: '🪙', mass: 0.4, buyPrice: null, sellPrice: 6000, category: 'ore', reqTech: null },

  steel: { id: 'steel', name: 'Steel', icon: '🔩', mass: 0.4, buyPrice: 1200, sellPrice: 1100, category: 'refined', reqTech: null },
  titanium: { id: 'titanium', name: 'Titanium Alloy', icon: '🛡️', mass: 0.35, buyPrice: 2800, sellPrice: 2600, category: 'refined', reqTech: null },
  electronics: { id: 'electronics', name: 'Electronics', icon: '🎛️', mass: 0.2, buyPrice: 3500, sellPrice: 3200, category: 'refined', reqTech: null },
  science_sample: { id: 'science_sample', name: 'Science Sample', icon: '🧪', mass: 0.2, buyPrice: null, sellPrice: 6000, scienceYield: 40, category: 'science', reqTech: null },
};

export const RESOURCE_ORDER = [
  'fuel', 'life_support', 'module_kit', 'rover_unit',
  'steel', 'titanium', 'electronics',
  'iron_ore', 'water_ice', 'titanium_ore', 'rare_earths', 'gold_ore', 'helium3',
  'science_sample',
];

export const VOLATILE_RESOURCES = new Set(['water_ice', 'helium3']);
export const METAL_RESOURCES = new Set(['iron_ore', 'titanium_ore', 'gold_ore', 'rare_earths']);

export const SATELLITES = {
  commsat_1: {
    id: 'commsat_1',
    name: 'CommSat I',
    icon: '🛰️',
    cost: 8000,
    mass: 0.8,
    fairingSize: 1,
    dailyCredits: 180,
    dailyScience: 0.15,
    scanPower: 0,
    lifespanDays: 720,
    reqTech: null,
    desc: 'Reliable commercial relay generating steady credits for 2 years.',
  },
  recon_sat: {
    id: 'recon_sat',
    name: 'Recon Survey Sat',
    icon: '📡',
    cost: 14000,
    mass: 1.1,
    fairingSize: 1,
    dailyCredits: 110,
    dailyScience: 0.4,
    scanPower: 1.0,
    lifespanDays: 900,
    reqTech: null,
    desc: 'Enables orbital surface scanning to discover rich veins & sites.',
  },
  deepspace_relay: {
    id: 'deepspace_relay',
    name: 'Deep Space Relay',
    icon: '📶',
    cost: 24000,
    mass: 1.6,
    fairingSize: 2,
    dailyCredits: 340,
    dailyScience: 0.75,
    scanPower: 2.0,
    lifespanDays: 1440,
    reqTech: 'tech_tracking',
    desc: 'Long-life relay scaled by deep-space distance with fast scans.',
  },
  orbital_telescope: {
    id: 'orbital_telescope',
    name: 'Orbital Telescope',
    icon: '🔭',
    cost: 38000,
    mass: 2.4,
    fairingSize: 2,
    dailyCredits: 220,
    dailyScience: 1.6,
    scanPower: 1.5,
    lifespanDays: 1800,
    reqTech: 'tech_telescope',
    desc: '5-year deep-space observatory producing steady astrophysics science.',
  },
};

export const SATELLITE_ORDER = ['commsat_1', 'recon_sat', 'deepspace_relay', 'orbital_telescope'];

export const STATION_CORE_COST = { credits: 28000, mass: 2.4 };

export const STATION_MODULES = {
  cryo_tank: {
    id: 'cryo_tank',
    name: 'Cryo Fuel Depot',
    icon: '⛽',
    maxLevel: 4,
    fuelCap: [180, 400, 800, 1500],
    creditCost: [0, 24000, 48000, 85000],
    refitMaxLevel: 2,
    refitCosts: [18000, 36000],
    kitCost: 1,
    desc: 'Expands orbital propellant storage for Pitstops & staging.',
  },
  docking_hub: {
    id: 'docking_hub',
    name: 'Docking Hub',
    icon: '⚓',
    maxLevel: 4,
    berths: [3, 5, 7, 9],
    creditCost: [0, 26000, 55000, 90000],
    refitMaxLevel: 2,
    refitCosts: [20000, 40000],
    kitCost: 1,
    desc: 'Increases docked ship berths & staging throughput.',
  },
  zero_g_lab: {
    id: 'zero_g_lab',
    name: 'Zero-G Lab',
    icon: '🔬',
    maxLevel: 3,
    sciPerDay: [0, 1.8, 3.6, 6.0],
    creditCost: [22000, 42000, 75000],
    refitMaxLevel: 2,
    refitCosts: [24000, 48000],
    kitCost: 1,
    desc: 'Generates orbital Science (scaled by world science mult & crew).',
  },
  hab_ring: {
    id: 'hab_ring',
    name: 'HALO Crew Habitat',
    icon: '🏠',
    maxLevel: 4,
    beds: [0, 3, 6, 9, 12],
    creditCost: [24000, 46000, 80000, 120000],
    refitMaxLevel: 2,
    refitCosts: [20000, 40000],
    kitCost: 1,
    desc: 'Houses orbital crew with closed-loop life support (0.02/d).',
  },
  ppe_solar: {
    id: 'ppe_solar',
    name: 'PPE Solar & Ion Truss',
    icon: '☀️',
    maxLevel: 3,
    powerPerLevel: 12,
    creditCost: [22000, 42000, 72000],
    refitMaxLevel: 2,
    refitCosts: [16000, 32000],
    kitCost: 1,
    desc: 'Generates +12 ⚡ orbital power per truss (Refit: +15% power/lvl).',
  },
  centrifuge: {
    id: 'centrifuge',
    name: 'Centrifuge Gravity Ring',
    icon: '🎡',
    maxLevel: 2,
    bedsPerLevel: 6,
    sciPerDayPerLevel: 1.5,
    creditCost: [52000, 95000],
    refitMaxLevel: 2,
    refitCosts: [32000, 62000],
    kitCost: 1,
    desc: '+6 deep-space beds, active fatigue recovery & +1.5 ⚗️/d bio-research (Refit: +15%/lvl).',
  },
  drydock: {
    id: 'drydock',
    name: 'Orbital Spacedock',
    icon: '🏗️',
    maxLevel: 1,
    creditCost: [68000],
    refitMaxLevel: 2,
    refitCosts: [40000, 76000],
    kitCost: 1,
    desc: 'Unlocks Zero-G Shipyard & Assembly Tug (Refit: +15% efficiency / -8% alloy cost/lvl).',
  },
  space_hotel: {
    id: 'space_hotel',
    name: 'Orbital Space Hotel',
    icon: '🏨',
    maxLevel: 2,
    creditCost: [48000, 88000],
    refitMaxLevel: 2,
    refitCosts: [30000, 58000],
    kitCost: 1,
    desc: 'Hosts orbital tourists for passive credits (Refit: +15% tourism revenue/lvl).',
  },
};

export const STATION_MODULE_ORDER = ['cryo_tank', 'docking_hub', 'zero_g_lab', 'hab_ring'];

export const STATION_REFIT_ORDER = [
  'ppe_solar', 'docking_hub', 'cryo_tank', 'zero_g_lab', 'centrifuge', 'drydock', 'space_hotel',
];

export const STATION_REFITS = {
  ppe_solar:   { id: 'ppe_solar',   name: 'PPE Solar Array Refit',         icon: '☀️', maxLevel: 2, bonusPerLevel: 0.15, costs: [16000, 32000], kitCost: 1, desc: '+15% orbital power output per refit.' },
  docking_hub: { id: 'docking_hub', name: 'Docking & HALO Interior Refit', icon: '⚓', maxLevel: 2, bonusPerLevel: 0.15, costs: [20000, 40000], kitCost: 1, desc: '+1 berth & +15% crew bunk/transfer capacity per refit.' },
  cryo_tank:   { id: 'cryo_tank',   name: 'Cryo Subcooler Refit',          icon: '⛽', maxLevel: 2, bonusPerLevel: 0.15, costs: [18000, 36000], kitCost: 1, desc: '+15% orbital propellant storage capacity per refit.' },
  zero_g_lab:  { id: 'zero_g_lab',  name: 'Zero-G Instrument Refit',       icon: '🔬', maxLevel: 2, bonusPerLevel: 0.15, costs: [24000, 48000], kitCost: 1, desc: '+15% Zero-G Lab science output per refit.' },
  centrifuge:  { id: 'centrifuge',  name: 'Centrifuge Bio-Bay Refit',      icon: '🎡', maxLevel: 2, bonusPerLevel: 0.15, costs: [32000, 62000], kitCost: 1, desc: '+15% bio-research science & crew recovery per refit.' },
  drydock:     { id: 'drydock',     name: 'Spacedock Gantry Refit',        icon: '🏗️', maxLevel: 2, bonusPerLevel: 0.15, costs: [40000, 76000], kitCost: 1, desc: '+15% Orbital Shipyard efficiency (-8% alloy cost/refit).' },
  space_hotel: { id: 'space_hotel', name: 'Orbital Suite Refit',           icon: '🏨', maxLevel: 2, bonusPerLevel: 0.15, costs: [30000, 58000], kitCost: 1, desc: '+15% Space Hotel tourism revenue per refit.' },
};

export const ROCKETS = {
  scout_1: {
    id: 'scout_1',
    name: 'Scout I',
    cost: 18000,
    dryMass: 1.6,
    maxPayload: 1.5,
    maxFuelUnits: 36,
    isp: 345,
    crewCap: 0,
    reusable: false,
    hasHeatshield: true,
    refurbCost: 0,
    refurbDays: 0,
    reqPadLevel: 1,
    reqTech: null,
    desc: 'Expendable light launcher ideal for LEO & Lunar satellites.',
  },
  falcon_r: {
    id: 'falcon_r',
    name: 'Kestrel Reusable',
    cost: 36000,
    dryMass: 2.6,
    maxPayload: 3.5,
    maxFuelUnits: 84,
    isp: 375,
    crewCap: 0,
    reusable: true,
    hasHeatshield: true,
    refurbCost: 5500,
    refurbDays: 1.5,
    reqPadLevel: 1,
    reqTech: 'tech_reusable',
    desc: 'Propulsive-landing reusable cargo, tanker & satellite booster.',
  },
  selene_lander: {
    id: 'selene_lander',
    name: 'Selene Crew Lander',
    cost: 58000,
    dryMass: 3.5,
    maxPayload: 6.0,
    maxFuelUnits: 160,
    isp: 410,
    crewCap: 2,
    reusable: true,
    hasHeatshield: true,
    refurbCost: 8000,
    refurbDays: 2.0,
    reqPadLevel: 1,
    reqTech: 'tech_crew_lander',
    unlockMission: 'ms_lunar_recon',
    desc: 'Crew-rated reusable lander for Lunar & orbital station missions.',
  },
  ares_heavy: {
    id: 'ares_heavy',
    name: 'Ares Starship',
    cost: 115000,
    dryMass: 6.0,
    maxPayload: 12.0,
    maxFuelUnits: 320,
    isp: 435,
    crewCap: 4,
    reusable: true,
    hasHeatshield: true,
    refurbCost: 14000,
    refurbDays: 3.5,
    reqPadLevel: 2,
    reqTech: 'tech_heavy_ship',
    unlockMission: 'ms_orbital_station',
    desc: 'Fully reusable interplanetary vessel built for Mars and beyond.',
  },
  titan_freighter: {
    id: 'titan_freighter',
    name: 'Titan Freighter',
    cost: 140000,
    dryMass: 8.0,
    maxPayload: 20.0,
    maxFuelUnits: 520,
    isp: 450,
    crewCap: 1,
    reusable: true,
    hasHeatshield: true,
    refurbCost: 16000,
    refurbDays: 4.5,
    reqPadLevel: 2,
    reqTech: 'tech_freighter',
    unlockMission: 'ms_mars_recon',
    desc: 'Massive bulk hauler designed for automated ore export routes.',
  },
  // Persistent v3 Artemis capsules, reusable surface landers & Orbital Shipyard vacuum ships
  gemini_pod: {
    id: 'gemini_pod',
    name: 'Gemini Crew Pod',
    cost: 0,
    dryMass: 1.6,
    maxPayload: 1.2,
    maxFuelUnits: 18,
    isp: 340,
    crewCap: 2,
    reusable: true,
    hasHeatshield: true,
    isCapsule: true,
    buyableOnEarth: false,
    refurbCost: 3000,
    refurbDays: 1.0,
    reqPadLevel: 1,
    reqTech: 'tech_crew_lander',
    desc: '2-crew heatshielded reentry capsule (dock at Stations & splash down on Earth).',
  },
  orion_pod: {
    id: 'orion_pod',
    name: 'Orion MPCV Capsule',
    cost: 0,
    dryMass: 2.6,
    maxPayload: 2.5,
    maxFuelUnits: 34,
    isp: 365,
    crewCap: 4,
    reusable: true,
    hasHeatshield: true,
    isCapsule: true,
    buyableOnEarth: false,
    refurbCost: 4500,
    refurbDays: 1.2,
    reqPadLevel: 1,
    reqTech: 'tech_orbital_stations',
    desc: '4-crew deep-space capsule with heatshield & service module.',
  },
  hls_lander: {
    id: 'hls_lander',
    name: 'Artemis HLS Lander',
    cost: 0,
    dryMass: 3.0,
    maxPayload: 5.5,
    maxFuelUnits: 120,
    isp: 415,
    crewCap: 2,
    reusable: true,
    hasHeatshield: false,
    isVacuumLander: true,
    buyableOnEarth: false,
    refurbCost: 0,
    refurbDays: 0,
    reqPadLevel: 1,
    reqTech: 'tech_crew_lander',
    desc: 'Station-based vacuum surface lander (Gateway ↔ Moon/Mars).',
  },
  valkyrie_lander: {
    id: 'valkyrie_lander',
    name: 'Valkyrie Surface Shuttle',
    cost: 0,
    dryMass: 2.6,
    maxPayload: 6.5,
    maxFuelUnits: 130,
    isp: 430,
    crewCap: 3,
    reusable: true,
    hasHeatshield: false,
    isVacuumLander: true,
    buyableOnEarth: false,
    shipyardBuild: { steel: 4, titanium: 3, electronics: 2 },
    refurbCost: 0,
    refurbDays: 0,
    reqPadLevel: 1,
    reqTech: 'tech_orbital_shipyard',
    desc: 'Zero-G built surface shuttle (Station ↔ Moon/Mars/Phobos/Ceres).',
  },
  hermes_cruiser: {
    id: 'hermes_cruiser',
    name: 'Hermes NERVA Cruiser',
    cost: 0,
    dryMass: 6.5,
    maxPayload: 14.0,
    maxFuelUnits: 260,
    isp: 820,
    crewCap: 6,
    reusable: true,
    hasHeatshield: false,
    isVacuumOnly: true,
    buyableOnEarth: false,
    shipyardBuild: { steel: 6, titanium: 6, electronics: 4 },
    refurbCost: 0,
    refurbDays: 0,
    reqPadLevel: 1,
    reqTech: 'tech_orbital_shipyard',
    desc: 'Vacuum-only 820s Isp nuclear cruiser (Orbit ↔ Orbit interplanetary).',
  },
  clydesdale_freighter: {
    id: 'clydesdale_freighter',
    name: 'Clydesdale Freighter',
    cost: 0,
    dryMass: 8.0,
    maxPayload: 36.0,
    maxFuelUnits: 440,
    isp: 760,
    crewCap: 1,
    reusable: true,
    hasHeatshield: false,
    isVacuumOnly: true,
    buyableOnEarth: false,
    shipyardBuild: { steel: 8, titanium: 6, electronics: 3 },
    refurbCost: 0,
    refurbDays: 0,
    reqPadLevel: 1,
    reqTech: 'tech_orbital_shipyard',
    desc: 'Vacuum-only 36t bulk orbital freighter & cryo fuel hauler.',
  },
};

export const ROCKET_ORDER = ['scout_1', 'falcon_r', 'selene_lander', 'ares_heavy', 'titan_freighter'];

export const HQ_FACILITIES = {
  launch_pad: {
    id: 'launch_pad',
    name: 'Launch Complex',
    icon: '🗼',
    maxLevel: 4,
    costs: [0, 32000, 75000, 150000],
    effectLabel: (lvl) => `Max pad class Lv.${lvl} (${lvl >= 2 ? 'Heavy ships unlocked' : 'Light/Medium ships'})`,
  },
  hangar: {
    id: 'hangar',
    name: 'Vehicle Hangar',
    icon: '🏭',
    maxLevel: 4,
    costs: [0, 28000, 68000, 130000],
    capacity: [3, 5, 8, 12],
    effectLabel: (lvl) => `Fleet capacity: ${[3, 5, 8, 12][lvl - 1]} rockets`,
  },
  astronaut_center: {
    id: 'astronaut_center',
    name: 'Crew Academy',
    icon: '🧑‍🚀',
    maxLevel: 4,
    costs: [0, 25000, 60000, 115000],
    capacity: [2, 4, 8, 12],
    effectLabel: (lvl) => `Max astronauts: ${[2, 4, 8, 12][lvl - 1]}`,
  },
  research_lab: {
    id: 'research_lab',
    name: 'Research Lab',
    icon: '🔬',
    maxLevel: 4,
    costs: [0, 22000, 58000, 120000],
    sciencePerDay: [0.5, 1.1, 2.0, 3.2],
    analysisBonus: [1.0, 1.15, 1.3, 1.5],
    effectLabel: (lvl) => `+${[0.5, 1.1, 2.0, 3.2][lvl - 1]} ⚗️/d · Sample/Scan +${[0, 15, 30, 50][lvl - 1]}%`,
  },
  fuel_depot: {
    id: 'fuel_depot',
    name: 'Propellant Plant',
    icon: '⛽',
    maxLevel: 4,
    costs: [0, 20000, 52000, 105000],
    fuelPerDay: [4, 9, 18, 32],
    fuelCap: [90, 220, 450, 900],
    effectLabel: (lvl) => `+${[4, 9, 18, 32][lvl - 1]} fuel/d (Cap ${[90, 220, 450, 900][lvl - 1]})`,
  },
};

export const HQ_ORDER = ['launch_pad', 'hangar', 'astronaut_center', 'research_lab', 'fuel_depot'];

export const OUTPOST_MODULES = {
  landing_pad: {
    id: 'landing_pad',
    name: 'Landing Pad',
    icon: '🛬',
    maxLevel: 3,
    powerGen: 0,
    powerUse: 0,
    cost: { module_kit: 1 },
    reqTech: null,
    desc: 'Lv.1: Refuel/auto-route · Lv.2: Frontier plots · Lv.3: -15% launch fuel.',
  },
  solar_array: {
    id: 'solar_array',
    name: 'Solar Array',
    icon: '☀️',
    maxLevel: 6,
    powerGen: 6,
    powerUse: 0,
    cost: { module_kit: 1 },
    reqTech: null,
    desc: '+6 ⚡ base power (+50% on Ridge, -50% Crater, blocked in Tube).',
  },
  fission_reactor: {
    id: 'fission_reactor',
    name: 'Fission Reactor',
    icon: '☢️',
    maxLevel: 4,
    powerGen: 18,
    powerUse: 0,
    cost: { module_kit: 2, titanium: 2, electronics: 1 },
    reqTech: 'tech_nuclear',
    desc: '+18 ⚡ steady power. Keep 1 plot away from Habitats!',
  },
  habitat: {
    id: 'habitat',
    name: 'Habitat Dome',
    icon: '🏠',
    maxLevel: 4,
    powerGen: 0,
    powerUse: 2,
    bedsPerLevel: 3,
    cost: { module_kit: 1, steel: 1 },
    reqTech: null,
    desc: '+3 beds/lvl (+2 bonus & -15% O2 drain in Lava Tube).',
  },
  storage_depot: {
    id: 'storage_depot',
    name: 'Storage Depot',
    icon: '📦',
    maxLevel: 5,
    powerGen: 0,
    powerUse: 0,
    storagePerLevel: 45,
    cost: { module_kit: 1 },
    reqTech: null,
    desc: '+45t cargo capacity/lvl (+40% inside Lava Tube).',
  },
  mine_rig: {
    id: 'mine_rig',
    name: 'Mining Rig',
    icon: '⛏️',
    maxLevel: 5,
    powerGen: 0,
    powerUse: 3,
    cost: { module_kit: 1, steel: 1 },
    reqTech: null,
    desc: 'Extracts ore (+60% Volatiles in Crater, +50% Metals in Vein).',
  },
  refinery: {
    id: 'refinery',
    name: 'Refinery',
    icon: '🔥',
    maxLevel: 3,
    powerGen: 0,
    powerUse: 3,
    cost: { module_kit: 1, steel: 1 },
    reqTech: null,
    desc: 'Crafts alloys/kits (+25% speed on Metallic Vein).',
  },
  sabatier_plant: {
    id: 'sabatier_plant',
    name: 'Sabatier ISRU',
    icon: '🧪',
    maxLevel: 4,
    powerGen: 0,
    powerUse: 3,
    cost: { module_kit: 1, electronics: 1 },
    reqTech: 'tech_isru',
    desc: 'Water Ice → Propellant (+25% speed in Shadowed Crater).',
  },
  greenhouse: {
    id: 'greenhouse',
    name: 'Hydroponics',
    icon: '🌱',
    maxLevel: 4,
    powerGen: 0,
    powerUse: 2,
    cost: { module_kit: 2 },
    reqTech: 'tech_hydroponics',
    desc: '-20% crew O2 drain/lvl & grows rations (+20% on Ridge).',
  },
};

export const MODULE_ORDER = [
  'landing_pad', 'solar_array', 'fission_reactor', 'habitat',
  'storage_depot', 'mine_rig', 'refinery', 'sabatier_plant', 'greenhouse',
];

export const RECIPES = {
  smelt_steel: {
    id: 'smelt_steel',
    name: 'Smelt Steel',
    reqModule: 'refinery',
    reqTech: null,
    durationDays: 2.0,
    inputs: { iron_ore: 2 },
    outputs: { steel: 2 },
  },
  smelt_titanium: {
    id: 'smelt_titanium',
    name: 'Smelt Titanium',
    reqModule: 'refinery',
    reqTech: null,
    durationDays: 2.5,
    inputs: { titanium_ore: 2 },
    outputs: { titanium: 2 },
  },
  make_electronics: {
    id: 'make_electronics',
    name: 'Fabricate Electronics',
    reqModule: 'refinery',
    reqTech: null,
    durationDays: 3.0,
    inputs: { rare_earths: 1, steel: 1 },
    outputs: { electronics: 2 },
  },
  make_module_kit: {
    id: 'make_module_kit',
    name: 'Assemble Module Kit',
    reqModule: 'refinery',
    reqTech: 'tech_metallurgy',
    durationDays: 3.5,
    inputs: { steel: 1, titanium: 1 },
    outputs: { module_kit: 1 },
  },
  isru_fuel: {
    id: 'isru_fuel',
    name: 'Synthesize Propellant',
    reqModule: 'sabatier_plant',
    reqTech: 'tech_isru',
    durationDays: 1.2,
    inputs: { water_ice: 1 },
    outputs: { fuel: 3 },
  },
  grow_life_support: {
    id: 'grow_life_support',
    name: 'Grow Rations & O2',
    reqModule: 'greenhouse',
    reqTech: 'tech_hydroponics',
    durationDays: 1.5,
    inputs: { water_ice: 1 },
    outputs: { life_support: 3 },
  },
};

export const RECIPE_ORDER = [
  'smelt_steel', 'smelt_titanium', 'make_electronics',
  'make_module_kit', 'isru_fuel', 'grow_life_support',
];

export const STAFF_LEVEL_XP = [0, 25, 65, 130, 220]; // Lv.1..5
export const STAFF_TRAIN_COST = [0, 8000, 16000, 28000, 45000]; // Cost to train to Lv.2..5

export function getStaffLevel(astro) {
  const xp = (astro && astro.xp) || 0;
  for (let i = STAFF_LEVEL_XP.length - 1; i >= 0; i--) {
    if (xp >= STAFF_LEVEL_XP[i]) return i + 1;
  }
  return 1;
}

export function getStaffStars(level) {
  const lv = Math.max(1, Math.min(5, level || 1));
  return '★'.repeat(lv) + '☆'.repeat(5 - lv);
}

export function isGroundRole(roleId) {
  return Boolean(ASTRONAUT_ROLES[roleId] && ASTRONAUT_ROLES[roleId].category === 'ground');
}

export const CREW_TRAITS = {
  low_g: { id: 'low_g', name: 'Low-G Adapted', icon: '🌙', desc: '-25% off-world fatigue buildup' },
  minimalist: { id: 'minimalist', name: 'Minimalist', icon: '🫧', desc: '-20% life support consumption' },
  methodical: { id: 'methodical', name: 'Methodical', icon: '📐', desc: '+15% crafting & research speed' },
  veteran: { id: 'veteran', name: 'Veteran', icon: '🎖️', desc: '+25% XP earned on missions' },
  calm: { id: 'calm', name: 'Steel Nerves', icon: '🧊', desc: '+3% launch reliability bonus' },
};
export const CREW_TRAIT_ORDER = Object.keys(CREW_TRAITS);

export function evaluateSquadSynergies(crewList = []) {
  const roles = new Set(crewList.map((a) => a && a.role).filter(Boolean));
  const list = [];
  if (roles.has('pilot') && roles.has('scientist')) {
    list.push({ id: 'survey_team', name: 'Survey Team', icon: '🔭', desc: 'Pilot + Scientist: +20% expedition & sample science' });
  }
  if (roles.has('engineer') && roles.has('miner')) {
    list.push({ id: 'ironclad', name: 'Ironclad', icon: '🛡️', desc: 'Engineer + Geologist: +20% mining/crafting & +2% launch reliability' });
  }
  const nonCmdCount = [...roles].filter((r) => r !== 'commander').length;
  if (roles.has('commander') && nonCmdCount >= 2) {
    list.push({ id: 'flagship', name: 'Flagship', icon: '🚩', desc: 'Commander + 2 roles: +15% pay & -25% fatigue' });
  }
  return list;
}

export const ASTRONAUT_ROLES = {
  pilot: {
    id: 'pilot',
    name: 'Pilot',
    icon: '🕹️',
    category: 'flight',
    hireCost: 12000,
    bonus: '-6% transit/lv · Auto-Pilot (Lv.2) · Aerobraking (Lv.3) · Off-Window (Lv.5)',
    unlocks: [
      'Lv.1: Crewed Landing · -6% transit',
      'Lv.2: Auto-Pilot (+2% launch rel) · -12% transit · -4% fuel',
      'Lv.3: Aerobraking (-15% Mars/Venus Δv) · -18% transit · -6% fuel',
      'Lv.4: Precision Approach · -24% transit · -6% fuel',
      'Lv.5: Off-Window Launch · -30% transit · -12% fuel',
    ],
  },
  scientist: {
    id: 'scientist',
    name: 'Scientist',
    icon: '🧪',
    category: 'flight',
    hireCost: 12000,
    bonus: '+15% Sci/lv · Labs (Lv.3) · Anomaly Research (Lv.5)',
    unlocks: [
      'Lv.1: Surface Sampling · +1.2 ⚗️/d',
      'Lv.2: Field Lab · +1.8 ⚗️/d · +25% samples',
      'Lv.3: Off-World Lab Boost · +2.4 ⚗️/d · +35% samples',
      'Lv.4: Deep Analysis · +3.0 ⚗️/d · +45% samples',
      'Lv.5: Anomaly Research · +3.8 ⚗️/d · +60% samples',
    ],
  },
  engineer: {
    id: 'engineer',
    name: 'Engineer',
    icon: '🔧',
    category: 'flight',
    hireCost: 12000,
    bonus: 'In-Flight Repair (Lv.1) · ISRU (Lv.3) · Closed-Loop (Lv.5)',
    unlocks: [
      'Lv.1: In-Flight Repair · Craft +35% · Refurb +15%',
      'Lv.2: Booster Recovery (+$2k) · Craft +50% · LS -16%',
      'Lv.3: ISRU Refining · Shipyard -15% · LS -24%',
      'Lv.4: Master Rigging · Craft +75% · LS -32%',
      'Lv.5: Closed-Loop Habitat · -50% base LS · Craft +95%',
    ],
  },
  miner: {
    id: 'miner',
    name: 'Geologist',
    icon: '⛏️',
    category: 'flight',
    hireCost: 12000,
    bonus: 'Core Drilling (Lv.1) · +20% Mining/lv · Scan speed',
    unlocks: [
      'Lv.1: Core Drilling · Mining +40%',
      'Lv.2: Strata Mapping · Mining +60% · Scan +20%',
      'Lv.3: Rich Vein Prospecting · Mining +80% · Scan +35%',
      'Lv.4: Heavy Extraction · Mining +100% · Scan +50%',
      'Lv.5: Deep Mantle Extraction · Mining +125% · Scan +65%',
    ],
  },
  commander: {
    id: 'commander',
    name: 'Commander',
    icon: '🎯',
    category: 'flight',
    hireCost: 15000,
    bonus: 'Auto-Routes (Lv.1) · Cohesion (Lv.3) · No Burnout Lock (Lv.5)',
    unlocks: [
      'Lv.1: High-Tier Contracts & Auto-Routes · +12% pay',
      'Lv.2: Crew Discipline · +24% pay · -16% fatigue',
      'Lv.3: Crew Cohesion (negates Tired) · +36% pay',
      'Lv.4: Mission Ops · +48% pay · -32% fatigue',
      'Lv.5: Deep-Space Command (no burnout lock) · +60% pay',
    ],
  },
};

export const ASTRONAUT_JOBS = {
  mine: { id: 'mine', name: 'Mine', icon: '⛏️' },
  craft: { id: 'craft', name: 'Craft', icon: '🔧' },
  research: { id: 'research', name: 'Research', icon: '🧪' },
  rest: { id: 'rest', name: 'Rest', icon: '💤' },
};

export const ASTRONAUT_NAMES = [
  'Cmdr. Valentina', 'Dr. Aris Thorne', 'Maj. Mei-Ling', 'Eng. Tomas Vega',
  'Lt. Amara Okafor', 'Dr. Soren Lind', 'Capt. Juno Park', 'Eng. Ravi Nair',
  'Spec. Nadia Volkova', 'Dr. Elena Cruz', 'Lt. Kai Tanaka', 'Capt. Samira Haddad',
  'Eng. Owen Mercer', 'Dr. Freya Berg', 'Spec. Devon Brooks', 'Lt. Marco Bellini',
];
