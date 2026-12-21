// Progressive milestone contracts & repeatable commercial contract generator

export const MILESTONE_CONTRACTS = [
  {
    id: 'ms_first_leo_sat',
    title: 'First Orbital Satellite',
    desc: 'Deploy a CommSat I (or any satellite) into Earth orbit.',
    rewardCredits: 32000,
    rewardScience: 18,
    check: { type: 'sat_count_world', worldId: 'earth', count: 1 },
    order: 1,
  },
  {
    id: 'ms_first_tech',
    title: 'Next-Gen Engineering',
    desc: 'Research any technology in the Tech Tree (try Reusable Boosters).',
    rewardCredits: 22000,
    rewardScience: 10,
    check: { type: 'tech_count', count: 1 },
    order: 2,
  },
  {
    id: 'ms_lunar_recon',
    title: 'Lunar Orbit Survey',
    desc: 'Deploy a Recon Survey Sat in Moon orbit.',
    rewardCredits: 42000,
    rewardScience: 24,
    check: { type: 'sat_type_world', worldId: 'moon', satType: 'recon_sat', count: 1 },
    order: 3,
  },
  {
    id: 'ms_lunar_scan',
    title: 'Map the Lunar Surface',
    desc: 'Complete 1 orbital surface scan on the Moon.',
    rewardCredits: 28000,
    rewardScience: 22,
    check: { type: 'scan_count_world', worldId: 'moon', count: 1 },
    order: 4,
  },
  {
    id: 'ms_lunar_landing',
    title: 'One Small Step',
    desc: 'Land a crewed rocket on the Moon with at least 1 astronaut.',
    rewardCredits: 65000,
    rewardScience: 40,
    check: { type: 'outpost_crew', worldId: 'moon', count: 1 },
    order: 5,
  },
  {
    id: 'ms_lunar_base',
    title: 'Moonbase Alpha',
    desc: 'Construct at least 3 modules at your Lunar Outpost.',
    rewardCredits: 55000,
    rewardScience: 35,
    check: { type: 'outpost_modules', worldId: 'moon', count: 3 },
    order: 6,
  },
  {
    id: 'ms_lunar_sample',
    title: 'Lunar Sample Return',
    desc: 'Return at least 1 Science Sample from an expedition back to Earth.',
    rewardCredits: 50000,
    rewardScience: 45,
    check: { type: 'stat_gte', key: 'samplesReturned', value: 1 },
    order: 7,
  },
  {
    id: 'ms_lunar_isru',
    title: 'Off-World Propellant',
    desc: 'Synthesize propellant locally using a Sabatier Plant on any world.',
    rewardCredits: 60000,
    rewardScience: 40,
    check: { type: 'stat_gte', key: 'fuelCraftedOffworld', value: 3 },
    order: 8,
  },
  {
    id: 'ms_orbital_station',
    title: 'Orbital Fuel Gateway',
    desc: 'Deploy a Gateway Core Node (Fairing M) to Earth or Moon orbit.',
    rewardCredits: 75000,
    rewardScience: 45,
    check: { type: 'station_count', count: 1 },
    order: 9,
  },
  {
    id: 'ms_artemis_dock',
    title: 'Artemis Rendezvous',
    desc: 'Dock an Orion/Gemini Capsule or HLS Lander at an Orbital Station.',
    rewardCredits: 80000,
    rewardScience: 50,
    check: { type: 'station_docked_craft', count: 1 },
    order: 10,
  },
  {
    id: 'ms_orbital_shipyard',
    title: 'Zero-G Shipyard',
    desc: 'Assemble a Vacuum Vessel (Hermes, Clydesdale, or Valkyrie) at an Orbital Spacedock.',
    rewardCredits: 145000,
    rewardScience: 90,
    check: { type: 'stat_gte', key: 'orbitalShipsBuilt', value: 1 },
    order: 11,
  },
  {
    id: 'ms_mars_recon',
    title: 'Eyes on the Red Planet',
    desc: 'Deploy any satellite into Mars orbit.',
    rewardCredits: 95000,
    rewardScience: 60,
    check: { type: 'sat_count_world', worldId: 'mars', count: 1 },
    order: 10,
  },
  {
    id: 'ms_phobos_outpost',
    title: 'Phobos Fueling Stop',
    desc: 'Establish an outpost on Phobos (land on Phobos).',
    rewardCredits: 85000,
    rewardScience: 55,
    check: { type: 'outpost_exists', worldId: 'phobos' },
    order: 11,
  },
  {
    id: 'ms_mars_colony',
    title: 'Martian Footprints',
    desc: 'Land astronauts and establish a crewed outpost on Mars.',
    rewardCredits: 160000,
    rewardScience: 95,
    check: { type: 'outpost_crew', worldId: 'mars', count: 1 },
    order: 12,
  },
  {
    id: 'ms_ceres_frontier',
    title: 'Main Belt Pioneers',
    desc: 'Establish an outpost on Ceres in the asteroid belt.',
    rewardCredits: 260000,
    rewardScience: 150,
    check: { type: 'outpost_exists', worldId: 'ceres' },
    order: 13,
  },
];

export function generateCommercialContract(seq, unlockedWorlds) {
  const worldPool = unlockedWorlds.filter((w) => w !== 'earth');
  const roll = seq % 3;
  if (roll === 0) {
    const target = seq < 4 ? 'earth' : (worldPool[seq % worldPool.length] || 'moon');
    const isEarth = target === 'earth';
    return {
      id: `comm_${seq}`,
      title: isEarth ? 'Commercial LEO Relay' : `Deep Relay (${target.toUpperCase()})`,
      desc: `Launch a new satellite into ${isEarth ? 'Earth' : target.charAt(0).toUpperCase() + target.slice(1)} orbit.`,
      rewardCredits: isEarth ? 26000 : 48000,
      rewardScience: isEarth ? 8 : 18,
      repeatable: true,
      check: { type: 'sat_deployed_since', worldId: target, baseCountKey: `satDeployed_${target}`, targetDelta: 1 },
      snapshot: {},
    };
  }
  if (roll === 1) {
    const oreChoices = seq < 5
      ? [{ id: 'iron_ore', name: 'Iron Ore', qty: 4, pay: 30000, sci: 12 }, { id: 'water_ice', name: 'Water Ice', qty: 4, pay: 28000, sci: 12 }]
      : [{ id: 'titanium_ore', name: 'Titanium Ore', qty: 4, pay: 46000, sci: 20 }, { id: 'helium3', name: 'Helium-3', qty: 2, pay: 58000, sci: 28 }];
    const ore = oreChoices[seq % oreChoices.length];
    return {
      id: `comm_${seq}`,
      title: `Export Contract: ${ore.name}`,
      desc: `Sell ${ore.qty} ${ore.name} on the Earth Market.`,
      rewardCredits: ore.pay,
      rewardScience: ore.sci,
      repeatable: true,
      check: { type: 'resource_sold_since', resourceId: ore.id, targetDelta: ore.qty },
      snapshot: {},
    };
  }
  return {
    id: `comm_${seq}`,
    title: 'Planetary Science Return',
    desc: 'Return 1 additional Science Sample to Earth.',
    rewardCredits: 42000,
    rewardScience: 30,
    repeatable: true,
    check: { type: 'stat_delta', key: 'samplesReturned', targetDelta: 1 },
    snapshot: {},
  };
}
