// Guided (non-forced, skippable) 4-chapter Mission Director tutorial & mission-gated VAB preset unlock helpers
import { ROCKETS, ROCKET_ORDER, SATELLITES } from './catalog.js';
import { MILESTONE_CONTRACTS } from './contracts.js';
import { VAB_PRESETS, VAB_TOPS } from './parts.js';
import { WORLDS } from './worlds.js';
import { evaluateModularStack } from '../engine/physics.js';

export const TUTORIAL_TOTAL_STEPS = 12;

export function getMissionTitle(missionId) {
  if (!missionId) return '';
  const ms = MILESTONE_CONTRACTS.find((m) => m.id === missionId);
  return ms ? ms.title : missionId;
}

export function isPresetMissionUnlocked(state, unlockMission) {
  if (!unlockMission) return true;
  if (state && state.tutorial && state.tutorial.unlockAllPresets) return true;
  const completed = (state && state.completedContractIds) || [];
  if (completed.includes(unlockMission)) return true;

  // Out-of-order Gateway safeguard: deploying any Orbital Station unlocks Artemis & Heavy presets
  const hasStation = Object.keys((state && state.stations) || {}).length >= 1;
  if (hasStation && ['ms_lunar_landing', 'ms_lunar_base', 'ms_orbital_station'].includes(unlockMission)) {
    return true;
  }

  // Forward compatibility for existing saves that bypassed an earlier milestone (use array index, not .order)
  const reqIdx = MILESTONE_CONTRACTS.findIndex((m) => m.id === unlockMission);
  if (reqIdx === -1) return false;
  return completed.some((id) => {
    const idx = MILESTONE_CONTRACTS.findIndex((m) => m.id === id);
    return idx >= reqIdx + 2;
  });
}

export function getMissionUnlockLabels(missionId) {
  if (!missionId) return [];
  const labels = [];
  for (const pr of VAB_PRESETS) {
    if (pr.unlockMission === missionId) labels.push(pr.name);
  }
  for (const rId of ROCKET_ORDER) {
    const r = ROCKETS[rId];
    if (r && r.buyableOnEarth !== false && r.unlockMission === missionId) {
      labels.push(r.name);
    }
  }
  return labels;
}

export function findLunarReconRocket(state) {
  const techSet = new Set((state && state.unlockedTechs) || []);
  const reconMass = SATELLITES.recon_sat ? SATELLITES.recon_sat.mass : 1.1;
  const reqDv = WORLDS.moon.orbitDv;
  const candidates = ((state && state.rockets) || []).filter(
    (r) => r.status === 'ready' && r.location === 'earth'
  );
  for (const r of candidates) {
    if (r.stack) {
      const ev = evaluateModularStack(r.stack, reconMass, null, techSet, 1.0);
      if (ev && ev.minTwrOk && ev.fairingSize >= (SATELLITES.recon_sat.fairingSize || 1) && ev.maxPayload >= reconMass && ev.totalDv >= reqDv) {
        return r;
      }
    } else {
      const def = ROCKETS[r.typeId];
      if (!def || def.isCapsule || def.isVacuumLander || def.isVacuumOnly) continue;
      if (def.maxPayload < reconMass) continue;
      const wet = def.dryMass + reconMass + def.maxFuelUnits * 0.25;
      const dry = def.dryMass + reconMass;
      const isp = def.isp * (techSet.has('tech_methalox_isp') ? 1.15 : 1.0);
      const dv = isp * 9.81 * Math.log(wet / dry);
      if (dv >= reqDv) return r;
    }
  }
  return null;
}

export function findCrewedEarthRocket(state) {
  const techSet = new Set((state && state.unlockedTechs) || []);
  const candidates = ((state && state.rockets) || []).filter(
    (r) => r.status === 'ready' && r.location === 'earth'
  );
  for (const r of candidates) {
    if (r.stack) {
      const ev = evaluateModularStack(r.stack, 0, null, techSet, 1.0);
      if (ev && ev.crewCap >= 1) return r;
    } else {
      const def = ROCKETS[r.typeId];
      if (def && !def.isCapsule && !def.isVacuumLander && !def.isVacuumOnly && def.crewCap >= 1) {
        return r;
      }
    }
  }
  return null;
}

export function findGatewayLifterRocket(state, minFairingSize = 2) {
  const techSet = new Set((state && state.unlockedTechs) || []);
  const minMass = minFairingSize >= 3 ? 8.0 : 2.4;
  const candidates = ((state && state.rockets) || []).filter(
    (r) => r.status === 'ready' && r.location === 'earth' && r.stack
  );
  let fallback = null;
  for (const r of candidates) {
    const ev = evaluateModularStack(r.stack, minMass, null, techSet, 1.0);
    if (!ev || !ev.minTwrOk || ev.fairingSize < minFairingSize || ev.maxPayload < minMass) continue;
    if (ev.totalDv >= WORLDS.moon.orbitDv) return r;
    if (ev.totalDv >= WORLDS.earth.orbitDv && !fallback) fallback = r;
  }
  return fallback;
}

export function findArtemisDockRocket(state) {
  const candidates = ((state && state.rockets) || []).filter(
    (r) => r.status === 'ready' && r.location === 'earth' && r.stack
  );
  const tops = ['pod_orion', 'pod_gemini', 'pod_hls'];
  let best = null;
  let bestRank = 99;
  for (const r of candidates) {
    const top = VAB_TOPS[r.stack.topId];
    if (!top) continue;
    const rank = tops.indexOf(top.id);
    if (rank >= 0 && rank < bestRank) {
      best = r;
      bestRank = rank;
    }
  }
  return best;
}

export function findMarsReconRocket(state) {
  const techSet = new Set((state && state.unlockedTechs) || []);
  const reqDv = WORLDS.mars.orbitDv;
  const candidates = ((state && state.rockets) || []).filter(
    (r) => r.status === 'ready' && r.location === 'earth'
  );
  // Prefer Fairing M+ capable of Deep Space Relay (1.6t) if unlocked, else Recon Sat (1.1t)
  const relayOk = techSet.has('tech_tracking') && SATELLITES.deepspace_relay;
  const attempts = relayOk
    ? [SATELLITES.deepspace_relay, SATELLITES.recon_sat]
    : [SATELLITES.recon_sat];
  for (const sat of attempts) {
    if (!sat) continue;
    for (const r of candidates) {
      if (r.stack) {
        const ev = evaluateModularStack(r.stack, sat.mass, null, techSet, 1.0);
        if (ev && ev.minTwrOk && ev.fairingSize >= (sat.fairingSize || 1) && ev.maxPayload >= sat.mass && ev.totalDv >= reqDv) {
          return r;
        }
      } else {
        const def = ROCKETS[r.typeId];
        if (!def || def.isCapsule || def.isVacuumLander || def.isVacuumOnly) continue;
        if (def.maxPayload < sat.mass) continue;
        const wet = def.dryMass + sat.mass + def.maxFuelUnits * 0.25;
        const dry = def.dryMass + sat.mass;
        const isp = def.isp * (techSet.has('tech_methalox_isp') ? 1.15 : 1.0);
        const dv = isp * 9.81 * Math.log(wet / dry);
        if (dv >= reqDv) return r;
      }
    }
  }
  return null;
}

export function getTutorialGuide(state) {
  if (!state) return null;
  if (state.tutorial && (state.tutorial.dismissed || state.tutorial.completed)) {
    return null;
  }

  const completed = state.completedContractIds || [];
  const techSet = new Set(state.unlockedTechs || []);
  const sats = state.satellites || [];
  const flights = state.flights || [];
  const stations = state.stations || {};

  // Chapter 1 · Flight School (Steps 1–4)
  const hasAnySat = sats.length >= 1 || completed.includes('ms_first_leo_sat');
  if (!hasAnySat) {
    const orbitFlight = flights.find((f) => f.missionType === 'orbit' && f.targetWorldId === 'earth');
    if (orbitFlight) {
      return {
        step: 1,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 1 · Flight School',
        id: 'launch_first_sat',
        title: 'Wait for Orbit Insertion',
        body: 'Your first satellite is on its way to Earth orbit! Speed up Time Warp to watch it deploy.',
        targetTab: 'launch',
        cta: { label: '⚡ Set 1h Warp', action: 'guide-warp', warp: 3600 },
      };
    }
    return {
      step: 1,
      total: TUTORIAL_TOTAL_STEPS,
      chapter: 'Ch. 1 · Flight School',
      id: 'launch_first_sat',
      title: 'Launch Your First Satellite',
      body: 'In Flight Planner below, choose <strong>Deploy Satellite → Earth → CommSat I</strong> and tap <strong>LAUNCH MISSION</strong>.',
      targetTab: 'launch',
      cta: { label: 'Open Launch →', action: 'guide-goto', tab: 'launch', hideOnTargetTab: true },
    };
  }

  if (!completed.includes('ms_first_leo_sat')) {
    return {
      step: 2,
      total: TUTORIAL_TOTAL_STEPS,
      chapter: 'Ch. 1 · Flight School',
      id: 'claim_first_mission',
      title: 'Claim Your First Milestone',
      body: 'Nice launch! Claim <strong>First Orbital Satellite</strong> for +$32k, +18 ⚗️, and to unlock <strong>Scout Lunar Probe</strong>.',
      targetTab: 'missions',
      cta: { label: 'Open Missions →', action: 'guide-goto', tab: 'missions', hideOnTargetTab: true },
    };
  }

  const hasTech = techSet.size >= 1;
  if (!hasTech || !completed.includes('ms_first_tech')) {
    if (!hasTech) {
      return {
        step: 3,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 1 · Flight School',
        id: 'research_first_tech',
        title: 'Research Your First Tech',
        body: 'Spend Science in the Tech tree. Try <strong>Reusable Boosters</strong> (15 ⚗️) or <strong>Orbital Recon Optics</strong> (12 ⚗️).',
        targetTab: 'tech',
        cta: { label: 'Open Tech →', action: 'guide-goto', tab: 'tech', hideOnTargetTab: true },
      };
    }
    return {
      step: 3,
      total: TUTORIAL_TOTAL_STEPS,
      chapter: 'Ch. 1 · Flight School',
      id: 'research_first_tech',
      title: 'Claim Next-Gen Engineering',
      body: 'Tech researched! Claim <strong>Next-Gen Engineering</strong> in Missions to unlock the <strong>Kestrel Gateway Lifter</strong>.',
      targetTab: 'missions',
      cta: { label: 'Open Missions →', action: 'guide-goto', tab: 'missions', hideOnTargetTab: true },
    };
  }

  const hasMoonRecon = sats.some((s) => s.worldId === 'moon' && s.typeId === 'recon_sat')
    || completed.includes('ms_lunar_recon');
  if (!hasMoonRecon) {
    const moonFlight = flights.find((f) => f.missionType === 'orbit' && f.targetWorldId === 'moon');
    if (moonFlight) {
      return {
        step: 4,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 1 · Flight School',
        id: 'lunar_recon',
        title: 'Lunar Recon In Transit',
        body: 'Your Moon probe is en route! Increase Time Warp to <strong>1d</strong> so it arrives quickly.',
        targetTab: 'launch',
        cta: { label: '⚡ Set 1d Warp', action: 'guide-warp', warp: 86400 },
      };
    }
    const readyMoonRocket = findLunarReconRocket(state);
    if (readyMoonRocket) {
      return {
        step: 4,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 1 · Flight School',
        id: 'lunar_recon',
        title: 'Send a Recon Sat to the Moon',
        body: 'Select <strong>Deploy Satellite → Moon (Luna) → Recon Survey Sat</strong> and launch to map landing sites.',
        targetTab: 'launch',
        cta: { label: 'Load Lunar Recon Plan', action: 'guide-plan-lunar-recon' },
      };
    }
    return {
      step: 4,
      total: TUTORIAL_TOTAL_STEPS,
      chapter: 'Ch. 1 · Flight School',
      id: 'lunar_recon',
      title: 'Build a Lunar Recon Rocket',
      body: 'Scroll to <strong>VAB Presets</strong> and assemble <strong>Scout Lunar Probe</strong> (or <strong>Kestrel Gateway Lifter</strong>) for Moon orbit.',
      targetTab: 'launch',
      cta: { label: 'Open Launch →', action: 'guide-goto', tab: 'launch', hideOnTargetTab: true },
    };
  }

  // Chapter 2 · Lunar Ops (Steps 5–9)
  const moonScans = (state.stats && state.stats.scansByWorld && state.stats.scansByWorld.moon) || 0;
  if (moonScans < 1 && !completed.includes('ms_lunar_scan')) {
    const activeScan = state.activeScans && state.activeScans.moon;
    if (activeScan) {
      return {
        step: 5,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 2 · Lunar Ops',
        id: 'lunar_scan',
        title: 'Orbital Scan In Progress',
        body: 'Your Recon Sat is mapping lunar craters and rich veins. Speed up Time Warp to finish the scan.',
        targetTab: 'missions',
        cta: { label: '⚡ Set 1d Warp', action: 'guide-warp', warp: 86400 },
      };
    }
    const claimHint = !completed.includes('ms_lunar_recon')
      ? 'Claim <strong>Lunar Orbit Survey</strong> (unlocks <strong>Selene Crew Lander</strong>) and tap <strong>Scan Surface</strong> on Moon.'
      : 'Tap <strong>Scan Surface</strong> on Moon in Missions to reveal landing sites and science samples.';
    return {
      step: 5,
      total: TUTORIAL_TOTAL_STEPS,
      chapter: 'Ch. 2 · Lunar Ops',
      id: 'lunar_scan',
      title: 'Scan the Lunar Surface',
      body: claimHint,
      targetTab: 'missions',
      cta: { label: 'Open Missions →', action: 'guide-goto', tab: 'missions', hideOnTargetTab: true },
    };
  }

  const moonOutpost = state.outposts && state.outposts.moon;
  const crewOnMoon = (state.astronauts || []).some((a) => a.location === 'moon');
  if (!completed.includes('ms_lunar_landing') && !(moonOutpost && crewOnMoon)) {
    if (!completed.includes('ms_lunar_recon')) {
      return {
        step: 6,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 2 · Lunar Ops',
        id: 'lunar_landing',
        title: 'Unlock Selene Crew Lander',
        body: 'Claim <strong>Lunar Orbit Survey</strong> in Missions to unlock the <strong>Selene Crew Lander</strong> preset.',
        targetTab: 'missions',
        cta: { label: 'Open Missions →', action: 'guide-goto', tab: 'missions', hideOnTargetTab: true },
      };
    }
    if (!techSet.has('tech_crew_lander')) {
      return {
        step: 6,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 2 · Lunar Ops',
        id: 'lunar_landing',
        title: 'Research Crew Lander Systems',
        body: 'Unlock <strong>Crew Lander Systems</strong> (25 ⚗️) in Tech to carry astronauts to the Moon.',
        targetTab: 'tech',
        cta: { label: 'Open Tech →', action: 'guide-goto', tab: 'tech', hideOnTargetTab: true },
      };
    }
    const crewMoonFlight = flights.find(
      (f) => f.missionType === 'land' && f.targetWorldId === 'moon' && (f.crewIds || []).length > 0
    );
    if (crewMoonFlight) {
      return {
        step: 6,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 2 · Lunar Ops',
        id: 'lunar_landing',
        title: 'Crew En Route to the Moon',
        body: 'Your first crewed lunar landing is underway! Warp to <strong>1d</strong> to touch down.',
        targetTab: 'launch',
        cta: { label: '⚡ Set 1d Warp', action: 'guide-warp', warp: 86400 },
      };
    }
    const crewRocket = findCrewedEarthRocket(state);
    if (!crewRocket) {
      return {
        step: 6,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 2 · Lunar Ops',
        id: 'lunar_landing',
        title: 'Assemble Selene Crew Lander',
        body: 'Head to <strong>VAB Presets</strong> and build a <strong>Selene Crew Lander</strong> to carry your crew and starter kits.',
        targetTab: 'launch',
        cta: { label: 'Open Launch →', action: 'guide-goto', tab: 'launch', hideOnTargetTab: true },
      };
    }
    return {
      step: 6,
      total: TUTORIAL_TOTAL_STEPS,
      chapter: 'Ch. 2 · Lunar Ops',
      id: 'lunar_landing',
      title: 'Land Crew on the Moon',
      body: 'Choose <strong>Land / Resupply → Moon</strong>, toggle a crew member, tap <strong>Outpost Starter</strong> (packs kits, life support &amp; steel), and launch!',
      targetTab: 'launch',
      cta: { label: 'Load Moon Landing Plan', action: 'guide-plan-lunar-landing' },
    };
  }

  const moonModSum = Object.values((moonOutpost && moonOutpost.modules) || {}).reduce((acc, n) => acc + (n || 0), 0);
  if (moonModSum < 3 && !completed.includes('ms_lunar_base')) {
    return {
      step: 7,
      total: TUTORIAL_TOTAL_STEPS,
      chapter: 'Ch. 2 · Lunar Ops',
      id: 'lunar_outpost',
      title: 'Build Your First Lunar Outpost',
      body: 'Switch to <strong>🌙 Moon → 🏗️ Base</strong> and build 3 modules (Solar on Ridge, Mining on Vein/Crater, Habitat in Lava Tube).',
      targetTab: 'base',
      targetWorld: 'moon',
      cta: { label: 'Open Moon Base →', action: 'guide-goto', tab: 'base', world: 'moon', hideOnExactMatch: true },
    };
  }

  // Step 8: Collect & return a Lunar Science Sample
  if (((state.stats && state.stats.samplesReturned) || 0) < 1 && !completed.includes('ms_lunar_sample')) {
    const retSampleFlight = flights.find(
      (f) => f.missionType === 'return' && ((f.cargo && f.cargo.science_sample) || 0) >= 1
    );
    if (retSampleFlight) {
      return {
        step: 8,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 2 · Lunar Ops',
        id: 'lunar_sample',
        title: 'Samples Heading Home',
        body: 'Your Lunar Science Samples are on their way back to Earth! Warp forward to splashdown.',
        targetTab: 'launch',
        cta: { label: '⚡ Set 1d Warp', action: 'guide-warp', warp: 86400 },
      };
    }
    const moonSamples = (moonOutpost && moonOutpost.inventory && moonOutpost.inventory.science_sample) || 0;
    if (moonSamples >= 1) {
      return {
        step: 8,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 2 · Lunar Ops',
        id: 'lunar_sample',
        title: 'Return Science Samples to Earth',
        body: 'Select a Moon rocket, tap <strong>⚡ Load Samples</strong>, and return to Earth (refuel via Landing Pad + ISRU, or send a light return-packed lander if dry).',
        targetTab: 'launch',
        cta: { label: 'Open Launch →', action: 'guide-goto', tab: 'launch', hideOnTargetTab: true },
      };
    }
    if ((state.expeditions || []).some((e) => e.worldId === 'moon')) {
      return {
        step: 8,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 2 · Lunar Ops',
        id: 'lunar_sample',
        title: 'Surface Expedition Underway',
        body: 'Your crew is collecting Lunar Science Samples right now. Speed up Time Warp to finish the sortie.',
        targetTab: 'crew',
        cta: { label: '⚡ Set 1d Warp', action: 'guide-warp', warp: 86400 },
      };
    }
    return {
      step: 8,
      total: TUTORIAL_TOTAL_STEPS,
      chapter: 'Ch. 2 · Lunar Ops',
      id: 'lunar_sample',
      title: 'Collect a Lunar Sample',
      body: 'Open <strong>🌙 Moon → 👩‍🚀 Crew → Surface Expeditions</strong> and send an idle astronaut on a <strong>Foot</strong> sortie to gather Science Samples.',
      targetTab: 'crew',
      targetWorld: 'moon',
      cta: { label: 'Open Moon Crew →', action: 'guide-goto', tab: 'crew', world: 'moon', hideOnExactMatch: true },
    };
  }

  // Step 9: Synthesize off-world propellant (ISRU)
  if (((state.stats && state.stats.fuelCraftedOffworld) || 0) < 3 && !completed.includes('ms_lunar_isru')) {
    if (!techSet.has('tech_isru')) {
      return {
        step: 9,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 2 · Lunar Ops',
        id: 'lunar_isru',
        title: 'Research ISRU Sabatier Fuel',
        body: 'Unlock <strong>ISRU Sabatier Fuel</strong> (30 ⚗️) to turn Lunar Water Ice into rocket propellant locally.',
        targetTab: 'tech',
        cta: { label: 'Open Tech →', action: 'guide-goto', tab: 'tech', hideOnTargetTab: true },
      };
    }
    if (!((moonOutpost && moonOutpost.modules && moonOutpost.modules.sabatier_plant) >= 1)) {
      return {
        step: 9,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 2 · Lunar Ops',
        id: 'lunar_isru',
        title: 'Build a Sabatier ISRU Plant',
        body: 'On <strong>🌙 Moon → 🏗️ Base</strong>, build a <strong>Mining Rig</strong> (Water Ice on a Crater), <strong>Sabatier ISRU</strong> (1 Kit + 1 Electronics), and <strong>Landing Pad</strong>.',
        targetTab: 'base',
        targetWorld: 'moon',
        cta: { label: 'Open Moon Base →', action: 'guide-goto', tab: 'base', world: 'moon', hideOnExactMatch: true },
      };
    }
    return {
      step: 9,
      total: TUTORIAL_TOTAL_STEPS,
      chapter: 'Ch. 2 · Lunar Ops',
      id: 'lunar_isru',
      title: 'Synthesize Off-World Fuel',
      body: 'In <strong>Refinery &amp; ISRU</strong> on Moon, queue <strong>Synthesize Propellant</strong> (needs Water Ice) so docked landers can refuel locally.',
      targetTab: 'base',
      targetWorld: 'moon',
      cta: { label: 'Open Moon Base →', action: 'guide-goto', tab: 'base', world: 'moon', hideOnExactMatch: true },
    };
  }

  // Chapter 3 · Gateway & Artemis (Steps 10–11)
  if (Object.keys(stations).length < 1 && !completed.includes('ms_orbital_station')) {
    if (!techSet.has('tech_orbital_stations')) {
      return {
        step: 10,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 3 · Gateway & Artemis',
        id: 'orbital_gateway',
        title: 'Research Orbital Stations & Depots',
        body: 'Unlock <strong>Orbital Stations &amp; Depots</strong> (65 ⚗️; requires <em>Reusable Boosters</em> + <em>Orbital Recon Optics</em>) to build Gateway stations.',
        targetTab: 'tech',
        cta: { label: 'Open Tech →', action: 'guide-goto', tab: 'tech', hideOnTargetTab: true },
      };
    }
    const coreFlight = flights.find(
      (f) => f.stationModuleId === 'st_core' || f.missionType === 'station_core'
    );
    if (coreFlight) {
      return {
        step: 10,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 3 · Gateway & Artemis',
        id: 'orbital_gateway',
        title: 'Gateway Core In Transit',
        body: 'Your Orbital Gateway Core is heading to orbit! Warp to <strong>1d</strong> to commission the station.',
        targetTab: 'launch',
        cta: { label: '⚡ Set 1d Warp', action: 'guide-warp', warp: 86400 },
      };
    }
    if (findGatewayLifterRocket(state, 2)) {
      return {
        step: 10,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 3 · Gateway & Artemis',
        id: 'orbital_gateway',
        title: 'Deploy Your First Gateway Core',
        body: 'Launch a <strong>Gateway Core Node</strong> (Fairing M) to Earth or Moon orbit to establish a fuel depot &amp; staging hub.',
        targetTab: 'launch',
        cta: { label: 'Load Gateway Core Plan', action: 'guide-plan-gateway-core' },
      };
    }
    return {
      step: 10,
      total: TUTORIAL_TOTAL_STEPS,
      chapter: 'Ch. 3 · Gateway & Artemis',
      id: 'orbital_gateway',
      title: 'Build a Gateway Lifter',
      body: 'In <strong>VAB Presets</strong>, assemble a <strong>Kestrel Gateway Lifter</strong> (Fairing M, reusable Stage 1!) to deploy a Gateway Core Node.',
      targetTab: 'launch',
      cta: { label: 'Open Launch →', action: 'guide-goto', tab: 'launch', hideOnTargetTab: true },
    };
  }

  const hasDockedArtemis = (state.rockets || []).some(
    (r) => typeof r.location === 'string' && r.location.startsWith('station:')
      && ROCKETS[r.typeId] && (ROCKETS[r.typeId].isCapsule || ROCKETS[r.typeId].isVacuumLander)
  ) || completed.includes('ms_artemis_dock');
  const hasPpeSolar = Object.values(stations).some((st) => ((st.modules && st.modules.ppe_solar) || 0) >= 1);
  if (!(hasDockedArtemis && (hasPpeSolar || completed.includes('ms_orbital_shipyard')))) {
    if (!hasDockedArtemis) {
      const dockFlight = flights.find(
        (f) => f.missionType === 'dock'
          && (f.isCapsule || (ROCKETS[f.rocketTypeId] && (ROCKETS[f.rocketTypeId].isCapsule || ROCKETS[f.rocketTypeId].isVacuumLander)))
      );
      if (dockFlight) {
        return {
          step: 11,
          total: TUTORIAL_TOTAL_STEPS,
          chapter: 'Ch. 3 · Gateway & Artemis',
          id: 'artemis_gateway',
          title: 'Artemis Rendezvous Underway',
          body: 'Your Orion/HLS craft is en route to dock at Gateway! Warp forward to berth.',
          targetTab: 'launch',
          cta: { label: '⚡ Set 1d Warp', action: 'guide-warp', warp: 86400 },
        };
      }
      if (findArtemisDockRocket(state)) {
        return {
          step: 11,
          total: TUTORIAL_TOTAL_STEPS,
          chapter: 'Ch. 3 · Gateway & Artemis',
          id: 'artemis_gateway',
          title: 'Dock Orion or HLS at Gateway',
          body: 'Dock your craft at Gateway! Tip: <strong>Orion + EUS</strong> can <strong>Co-Manifest</strong> a <strong>PPE Solar &amp; Ion Truss</strong> on the same launch.',
          targetTab: 'launch',
          cta: { label: 'Load Artemis Dock Plan', action: 'guide-plan-artemis-dock' },
        };
      }
      return {
        step: 11,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 3 · Gateway & Artemis',
        id: 'artemis_gateway',
        title: 'Assemble Artemis SLS + Orion',
        body: 'In <strong>VAB Presets</strong>, assemble <strong>Artemis SLS + Orion</strong> (4 crew + Size M Co-Manifest!) or <strong>HLS Lander Delivery</strong> to dock at Gateway.',
        targetTab: 'launch',
        cta: { label: 'Open Launch →', action: 'guide-goto', tab: 'launch', hideOnTargetTab: true },
      };
    }
    const ppeFlight = flights.find((f) => f.stationModuleId === 'st_ppe');
    if (ppeFlight) {
      return {
        step: 11,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 3 · Gateway & Artemis',
        id: 'artemis_gateway',
        title: 'PPE Solar Truss In Transit',
        body: 'Your station power module is en route to Gateway! Warp forward to install it.',
        targetTab: 'launch',
        cta: { label: '⚡ Set 1d Warp', action: 'guide-warp', warp: 86400 },
      };
    }
    if (findGatewayLifterRocket(state, 2)) {
      return {
        step: 11,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 3 · Gateway & Artemis',
        id: 'artemis_gateway',
        title: 'Power Up Your Gateway',
        body: 'Berth a <strong>PPE Solar &amp; Ion Truss</strong> (Fairing M) to unlock Zero-G Labs, Centrifuge Rings &amp; Spacedocks.',
        targetTab: 'launch',
        cta: { label: 'Load PPE Solar Plan', action: 'guide-plan-ppe' },
      };
    }
    return {
      step: 11,
      total: TUTORIAL_TOTAL_STEPS,
      chapter: 'Ch. 3 · Gateway & Artemis',
      id: 'artemis_gateway',
      title: 'Inspect & Power Your Gateway',
      body: 'Open <strong>Base → 🛰️ Orbital Station</strong> to monitor docked craft, and assemble a <strong>Kestrel Gateway Lifter</strong> for a <strong>PPE Solar &amp; Ion Truss</strong>.',
      targetTab: 'base',
      cta: { label: 'Open Orbital Station →', action: 'guide-goto-station' },
    };
  }

  // Chapter 4 · Shipyard & Deep Space (Step 12)
  const hasMarsSat = sats.some((s) => s.worldId === 'mars') || completed.includes('ms_mars_recon');
  const hasShipyardVessel = ((state.stats && state.stats.orbitalShipsBuilt) || 0) >= 1
    || completed.includes('ms_orbital_shipyard');
  if (!(hasMarsSat && hasShipyardVessel)) {
    if (!hasMarsSat) {
      if (!techSet.has('tech_tracking')) {
        return {
          step: 12,
          total: TUTORIAL_TOTAL_STEPS,
          chapter: 'Ch. 4 · Shipyard & Deep Space',
          id: 'shipyard_and_mars',
          title: 'Open the Mars Corridor',
          body: 'Research <strong>Deep Space Network</strong> (65 ⚗️) in Tech to unlock Phobos, Mars &amp; the Deep Space Relay.',
          targetTab: 'tech',
          cta: { label: 'Open Tech →', action: 'guide-goto', tab: 'tech', hideOnTargetTab: true },
        };
      }
      const marsFlight = flights.find((f) => f.missionType === 'orbit' && f.targetWorldId === 'mars');
      if (marsFlight) {
        return {
          step: 12,
          total: TUTORIAL_TOTAL_STEPS,
          chapter: 'Ch. 4 · Shipyard & Deep Space',
          id: 'shipyard_and_mars',
          title: 'Mars Probe En Route',
          body: 'Your Mars satellite is crossing interplanetary space! Warp to <strong>10d</strong> to arrive.',
          targetTab: 'launch',
          cta: { label: '⚡ Set 10d Warp', action: 'guide-warp', warp: 864000 },
        };
      }
      if (findMarsReconRocket(state)) {
        return {
          step: 12,
          total: TUTORIAL_TOTAL_STEPS,
          chapter: 'Ch. 4 · Shipyard & Deep Space',
          id: 'shipyard_and_mars',
          title: 'Send a Probe to Mars',
          body: 'Deploy a satellite into <strong>🔴 Mars</strong> orbit (check the Transfer Window badge for best Δv!).',
          targetTab: 'launch',
          cta: { label: 'Load Mars Probe Plan', action: 'guide-plan-mars-recon' },
        };
      }
      return {
        step: 12,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 4 · Shipyard & Deep Space',
        id: 'shipyard_and_mars',
        title: 'Build a Mars Probe Stack',
        body: 'Assemble a <strong>Kestrel Gateway Lifter</strong> (or <strong>Scout Lunar Probe</strong>) in VAB Presets to reach Mars orbit.',
        targetTab: 'launch',
        cta: { label: 'Open Launch →', action: 'guide-goto', tab: 'launch', hideOnTargetTab: true },
      };
    }

    if (!techSet.has('tech_orbital_shipyard') || !techSet.has('tech_heavy_ship')) {
      return {
        step: 12,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 4 · Shipyard & Deep Space',
        id: 'shipyard_and_mars',
        title: 'Unlock Zero-G Shipyard Tech',
        body: 'Research <strong>Interplanetary Starship</strong> &amp; <strong>Orbital Drydocks &amp; NERVA</strong> for Heavy Fairing (L) and vacuum cruisers.',
        targetTab: 'tech',
        cta: { label: 'Open Tech →', action: 'guide-goto', tab: 'tech', hideOnTargetTab: true },
      };
    }
    if (((state.hq && state.hq.launch_pad) || 1) < 2) {
      return {
        step: 12,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 4 · Shipyard & Deep Space',
        id: 'shipyard_and_mars',
        title: 'Upgrade Launch Complex to Lv.2',
        body: 'Heavy Fairing (L) launches require <strong>Launch Complex Lv.2</strong> ($32k) at Earth HQ.',
        targetTab: 'base',
        targetWorld: 'earth',
        cta: { label: 'Open Earth HQ →', action: 'guide-goto', tab: 'base', world: 'earth', hideOnExactMatch: true },
      };
    }
    const hasDrydock = Object.values(stations).some((st) => ((st.modules && st.modules.drydock) || 0) >= 1);
    if (!hasDrydock) {
      const ddFlight = flights.find((f) => f.stationModuleId === 'st_drydock');
      if (ddFlight) {
        return {
          step: 12,
          total: TUTORIAL_TOTAL_STEPS,
          chapter: 'Ch. 4 · Shipyard & Deep Space',
          id: 'shipyard_and_mars',
          title: 'Spacedock Truss In Transit',
          body: 'Your Orbital Spacedock Truss is en route to Gateway! Warp forward to bring the shipyard online.',
          targetTab: 'launch',
          cta: { label: '⚡ Set 1d Warp', action: 'guide-warp', warp: 86400 },
        };
      }
      if (findGatewayLifterRocket(state, 3)) {
        return {
          step: 12,
          total: TUTORIAL_TOTAL_STEPS,
          chapter: 'Ch. 4 · Shipyard & Deep Space',
          id: 'shipyard_and_mars',
          title: 'Launch Orbital Spacedock Truss',
          body: 'Berth an <strong>Orbital Spacedock Truss</strong> (Fairing L) on a PPE-powered station to build Zero-G cruisers.',
          targetTab: 'launch',
          cta: { label: 'Load Spacedock Plan', action: 'guide-plan-spacedock' },
        };
      }
      return {
        step: 12,
        total: TUTORIAL_TOTAL_STEPS,
        chapter: 'Ch. 4 · Shipyard & Deep Space',
        id: 'shipyard_and_mars',
        title: 'Assemble Super-Heavy Fairing L',
        body: 'Build a <strong>Super-Heavy Fairing L</strong> in VAB Presets to lift the <strong>Orbital Spacedock Truss</strong> (8t).',
        targetTab: 'launch',
        cta: { label: 'Open Launch →', action: 'guide-goto', tab: 'launch', hideOnTargetTab: true },
      };
    }
    return {
      step: 12,
      total: TUTORIAL_TOTAL_STEPS,
      chapter: 'Ch. 4 · Shipyard & Deep Space',
      id: 'shipyard_and_mars',
      title: 'Build a Zero-G Vacuum Vessel',
      body: 'Dock <strong>Steel, Titanium &amp; Electronics</strong> (buy on Earth Market or haul from Moon) at your Spacedock station, then build a <strong>Valkyrie, Hermes (820s Isp), or Clydesdale</strong>!',
      targetTab: 'base',
      cta: { label: 'Open Orbital Shipyard →', action: 'guide-goto-station' },
    };
  }

  return null;
}
