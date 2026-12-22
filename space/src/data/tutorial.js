// Guided (non-forced, skippable) Mission Director tutorial & mission-gated VAB preset unlock helpers
import { ROCKETS, ROCKET_ORDER, SATELLITES } from './catalog.js';
import { MILESTONE_CONTRACTS } from './contracts.js';
import { VAB_PRESETS } from './parts.js';
import { WORLDS } from './worlds.js';
import { evaluateModularStack } from '../engine/physics.js';

export const TUTORIAL_TOTAL_STEPS = 7;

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

export function getTutorialGuide(state) {
  if (!state) return null;
  if (state.tutorial && (state.tutorial.dismissed || state.tutorial.completed)) {
    return null;
  }

  const completed = state.completedContractIds || [];
  const techSet = new Set(state.unlockedTechs || []);
  const sats = state.satellites || [];
  const flights = state.flights || [];

  // Step 1: Launch first satellite into Earth orbit
  const hasAnySat = sats.length >= 1 || completed.includes('ms_first_leo_sat');
  if (!hasAnySat) {
    const orbitFlight = flights.find((f) => f.missionType === 'orbit' && f.targetWorldId === 'earth');
    if (orbitFlight) {
      return {
        step: 1,
        total: TUTORIAL_TOTAL_STEPS,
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
      id: 'launch_first_sat',
      title: 'Launch Your First Satellite',
      body: 'In Flight Planner below, choose <strong>Deploy Satellite → Earth → CommSat I</strong> and tap <strong>LAUNCH MISSION</strong>.',
      targetTab: 'launch',
      cta: { label: 'Open Launch →', action: 'guide-goto', tab: 'launch', hideOnTargetTab: true },
    };
  }

  // Step 2: Claim first milestone contract
  if (!completed.includes('ms_first_leo_sat')) {
    return {
      step: 2,
      total: TUTORIAL_TOTAL_STEPS,
      id: 'claim_first_mission',
      title: 'Claim Your First Milestone',
      body: 'Nice launch! Claim <strong>First Orbital Satellite</strong> for +$32k, +18 ⚗️, and to unlock <strong>Scout Lunar Probe</strong>.',
      targetTab: 'missions',
      cta: { label: 'Open Missions →', action: 'guide-goto', tab: 'missions', hideOnTargetTab: true },
    };
  }

  // Step 3: Research first tech & claim Next-Gen Engineering
  const hasTech = techSet.size >= 1;
  if (!hasTech || !completed.includes('ms_first_tech')) {
    if (!hasTech) {
      return {
        step: 3,
        total: TUTORIAL_TOTAL_STEPS,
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
      id: 'research_first_tech',
      title: 'Claim Next-Gen Engineering',
      body: 'Tech researched! Claim <strong>Next-Gen Engineering</strong> in Missions to unlock the <strong>Kestrel Gateway Lifter</strong>.',
      targetTab: 'missions',
      cta: { label: 'Open Missions →', action: 'guide-goto', tab: 'missions', hideOnTargetTab: true },
    };
  }

  // Step 4: Send a Recon Survey Sat to the Moon
  const hasMoonRecon = sats.some((s) => s.worldId === 'moon' && s.typeId === 'recon_sat')
    || completed.includes('ms_lunar_recon');
  if (!hasMoonRecon) {
    const moonFlight = flights.find((f) => f.missionType === 'orbit' && f.targetWorldId === 'moon');
    if (moonFlight) {
      return {
        step: 4,
        total: TUTORIAL_TOTAL_STEPS,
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
      id: 'lunar_recon',
      title: 'Build a Lunar Recon Rocket',
      body: 'Scroll to <strong>VAB Presets</strong> and assemble <strong>Scout Lunar Probe</strong> (or <strong>Kestrel Gateway Lifter</strong>) for Moon orbit.',
      targetTab: 'launch',
      cta: { label: 'Open Launch →', action: 'guide-goto', tab: 'launch', hideOnTargetTab: true },
    };
  }

  // Step 5: Scan the lunar surface
  const moonScans = (state.stats && state.stats.scansByWorld && state.stats.scansByWorld.moon) || 0;
  if (moonScans < 1 && !completed.includes('ms_lunar_scan')) {
    const activeScan = state.activeScans && state.activeScans.moon;
    if (activeScan) {
      return {
        step: 5,
        total: TUTORIAL_TOTAL_STEPS,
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
      id: 'lunar_scan',
      title: 'Scan the Lunar Surface',
      body: claimHint,
      targetTab: 'missions',
      cta: { label: 'Open Missions →', action: 'guide-goto', tab: 'missions', hideOnTargetTab: true },
    };
  }

  // Step 6: Land crew on the Moon
  const moonOutpost = state.outposts && state.outposts.moon;
  const crewOnMoon = (state.astronauts || []).some((a) => a.location === 'moon');
  if (!(moonOutpost && (crewOnMoon || completed.includes('ms_lunar_landing')))) {
    if (!completed.includes('ms_lunar_recon')) {
      return {
        step: 6,
        total: TUTORIAL_TOTAL_STEPS,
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
      id: 'lunar_landing',
      title: 'Land Crew on the Moon',
      body: 'Choose <strong>Land / Resupply → Moon</strong>, toggle a crew member, tap <strong>Outpost Starter</strong> cargo, and launch!',
      targetTab: 'launch',
      cta: { label: 'Load Moon Landing Plan', action: 'guide-plan-lunar-landing' },
    };
  }

  // Step 7: Build 3 modules at the Lunar Outpost
  const moonModSum = Object.values((moonOutpost && moonOutpost.modules) || {}).reduce((acc, n) => acc + (n || 0), 0);
  if (moonModSum < 3 && !completed.includes('ms_lunar_base')) {
    return {
      step: 7,
      total: TUTORIAL_TOTAL_STEPS,
      id: 'lunar_outpost',
      title: 'Build Your First Lunar Outpost',
      body: 'Switch to <strong>🌙 Moon → 🏗️ Base</strong> and build 3 modules (Solar on Ridge, Mining on Vein/Crater, Habitat in Lava Tube).',
      targetTab: 'base',
      targetWorld: 'moon',
      cta: { label: 'Open Moon Base →', action: 'guide-goto', tab: 'base', world: 'moon', hideOnExactMatch: true },
    };
  }

  return null;
}
