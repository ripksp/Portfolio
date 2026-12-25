// Pure HTML template renderers for Launch, Base (Curated Colony + Orbital Station), Crew, Missions & Tech tabs
import {
  ASTRONAUT_JOBS,
  ASTRONAUT_ROLES,
  CREW_TRAITS,
  HQ_FACILITIES,
  evaluateSquadSynergies,
  HQ_ORDER,
  MODULE_ORDER,
  OUTPOST_MODULES,
  RECIPES,
  RECIPE_ORDER,
  RESOURCES,
  RESOURCE_ORDER,
  ROCKETS,
  ROCKET_ORDER,
  ROVER_TIERS,
  SATELLITES,
  SATELLITE_ORDER,
  STATION_CORE_COST,
  STATION_REFITS,
  STAFF_LEVEL_XP,
  STAFF_TRAIN_COST,
  getStaffLevel,
  getStaffStars,
  isGroundRole,
} from '../data/catalog.js';
import {
  FAIRING_NAMES,
  SHIPYARD_VESSEL_ORDER,
  STATION_PAYLOAD_MODULES,
  STATION_PAYLOAD_ORDER,
  VAB_CORES,
  VAB_CORE_ORDER,
  VAB_PRESETS,
  VAB_SIDES,
  VAB_SIDE_ORDER,
  VAB_TOPS,
  VAB_TOP_ORDER,
  VAB_UPPERS,
  VAB_UPPER_ORDER,
} from '../data/parts.js';
import { TECHS, TECH_BRANCHES, TECH_ORDER } from '../data/tech.js';
import { getMissionTitle, getMissionUnlockLabels, getTutorialGuide } from '../data/tutorial.js';
import { WORLDS, WORLD_ORDER, getTransferWindow, isAirlessLowGWorld, isStationLoc, isWorldUnlocked, locLabel, worldIdFromLoc } from '../data/worlds.js';
import {
  calcLaunchReliability,
  calcPayloadMass,
  calcRequiredFuelUnits,
  evaluateFlightPlan,
  evaluateModularStack,
  formatDuration,
  getStackCoManifestSize,
} from '../engine/physics.js';
import {
  getAgencyEra,
  getEraMeta,
  isCustomVabUnlocked,
  isPresetVisible,
  isStationViewUnlocked,
  isTechVisible,
  isWorldVisible,
} from '../engine/progression.js';
import { getTrophyWallSummary } from '../engine/trophies.js';
import {
  getAutoRouteOptions,
  getDefaultShipDestination,
  getRocketAutoRouteKey,
  getStationRefitCost,
  isEmergencyGrantEligible,
} from '../engine/actions.js';
import {
  getAllOutpostSynergyStatuses,
  getEffectiveSellPrice,
  getMineRatePerDay,
  getOutpostLsDays,
  getOutpostPower,
  getOutpostSciencePerDay,
  getStationCrew,
  getStationSciencePerDay,
  getStationTourismPerDay,
  getWorldCrew,
} from '../engine/simulation.js';
import {
  getAgencyStaffPerks,
  getCuratedSiteBonuses,
  getHqCapacity,
  getOutpostBeds,
  getOutpostStorageCap,
  getOutpostStorageUsed,
  getParkedRocketForAstronaut,
  getStationBeds,
  getStationBerths,
  getStationFuelCap,
  getTechSet,
  hasCargoItems,
} from '../engine/state.js';

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtMoney(n) {
  return '$' + Math.floor(n).toLocaleString();
}

function fmtInvQty(resId, qty) {
  if (resId === 'fuel' || resId === 'life_support') {
    return qty < 10 ? qty.toFixed(1) : String(Math.floor(qty));
  }
  return String(Math.floor(qty));
}

function renderSegGauge(pct, kind = 'fuel') {
  const pips = 20;
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const filled = Math.round((clamped / 100) * pips);
  const out = [];
  for (let i = 0; i < pips; i++) {
    let cls = 'seg-pip';
    if (i < filled) {
      if (kind === 'fuel') cls += i >= 13 ? ' fuel-hi' : ' fuel-on';
      else if (kind === 'good') cls += ' dv-good';
      else if (kind === 'amber') cls += ' dv-amber';
      else cls += ' dv-red';
    }
    out.push(`<span class="${cls}"></span>`);
  }
  return `<div class="seg-gauge" aria-hidden="true">${out.join('')}</div>`;
}

export function renderTutorialBanner(state, ui) {
  const guide = getTutorialGuide(state);
  if (!guide) return '';
  if (state.tutorial && state.tutorial.minimized) {
    return `<div class="card guide-bar">
      <span class="guide-bar-title">🧭 ${guide.step}/${guide.total}: ${esc(guide.title)}</span>
      <div class="guide-head-actions">
        <button class="btn sm primary" data-action="tutorial-expand">Show</button>
        <button class="btn sm" data-action="tutorial-skip">Skip</button>
      </div>
    </div>`;
  }
  const activeTab = ui ? ui.activeTab : 'launch';
  const selectedWorld = ui ? ui.selectedWorld : 'earth';
  let ctaHtml = '';
  if (guide.cta) {
    const hideTab = guide.cta.hideOnTargetTab && activeTab === guide.targetTab;
    const hideExact = guide.cta.hideOnExactMatch && activeTab === guide.targetTab && (!guide.targetWorld || selectedWorld === guide.targetWorld);
    if (!hideTab && !hideExact) {
      const dataAttrs = [
        `data-action="${esc(guide.cta.action)}"`,
        guide.cta.tab ? `data-tab="${esc(guide.cta.tab)}"` : '',
        guide.cta.world ? `data-world="${esc(guide.cta.world)}"` : '',
        guide.cta.warp ? `data-warp="${Number(guide.cta.warp)}"` : '',
      ].filter(Boolean).join(' ');
      ctaHtml = `<button class="btn sm primary" ${dataAttrs}>${esc(guide.cta.label)}</button>`;
    }
  }
  return `<div class="card guide-card">
    <div class="card-header">
      <span class="tag">🧭 ${esc(guide.chapter || 'Flight Director')} · ${guide.step}/${guide.total}</span>
      <div class="guide-head-actions">
        <button class="btn sm" data-action="tutorial-minimize">Hide</button>
        <button class="btn sm" data-action="tutorial-skip">Skip</button>
      </div>
    </div>
    <div class="guide-step-title">${esc(guide.title)}</div>
    <div class="sub">${guide.body}</div>
    <div class="guide-actions">
      ${ctaHtml || '<span></span>'}
      <span class="guide-note">Optional guide — explore freely or skip anytime.</span>
    </div>
  </div>`;
}

export function saveRocketPlanSnapshot(ui) {
  if (!ui || !ui.planner || !ui.planner.rocketId) return;
  if (!ui.shipPlans) ui.shipPlans = {};
  ui.shipPlans[ui.planner.rocketId] = {
    missionType: ui.planner.missionType,
    targetWorldId: ui.planner.targetWorldId,
    satelliteId: ui.planner.satelliteId,
    stationModuleId: ui.planner.stationModuleId,
    fuelUnits: ui.planner.fuelUnits,
    autoFuel: ui.planner.autoFuel,
    packReturn: ui.planner.packReturn,
    leoPitstop: ui.planner.leoPitstop,
    staticFire: ui.planner.staticFire,
  };
}

export function loadRocketPlanSnapshot(state, ui, rocket) {
  if (!ui || !rocket) return;
  if (!ui.shipPlans) ui.shipPlans = {};
  const snap = ui.shipPlans[rocket.id];
  ui.planner.rocketId = rocket.id;
  if (snap) {
    ui.planner.missionType = snap.missionType;
    ui.planner.targetWorldId = snap.targetWorldId;
    ui.planner.satelliteId = snap.satelliteId || 'commsat_1';
    ui.planner.stationModuleId = snap.stationModuleId || '';
    ui.planner.fuelUnits = snap.fuelUnits ?? 30;
    ui.planner.autoFuel = snap.autoFuel !== false;
    ui.planner.packReturn = Boolean(snap.packReturn);
    ui.planner.leoPitstop = Boolean(snap.leoPitstop);
    ui.planner.staticFire = Boolean(snap.staticFire);
  } else {
    const defDest = getDefaultShipDestination(state, rocket);
    ui.planner.missionType = defDest.missionType;
    ui.planner.targetWorldId = defDest.targetWorldId;
    ui.planner.stationModuleId = '';
    ui.planner.autoFuel = true;
    ui.planner.packReturn = false;
  }
}

export function renderShipBayCard(state, ui, scopeLoc, opts = {}) {
  const context = opts.context || 'launch'; // 'launch' | 'outpost' | 'station'
  const collapsible = Boolean(opts.collapsible);
  const techSet = getTechSet(state);
  const perks = getAgencyStaffPerks(state);

  const shipsInScope = state.rockets.filter(
    (r) => r.status !== 'flying' && (scopeLoc === 'all' || r.location === scopeLoc)
  );

  if (shipsInScope.length === 0) {
    if (context === 'outpost') return '';
    if (context === 'station') {
      const berths = opts.berths || 3;
      return `<div class="card ship-bay-card" id="ship-bay-card">
        <div class="card-header"><span class="card-title">⚓ Docked Ship Bay (0/${berths})</span></div>
        <div class="sub">No spacecraft docked here yet. Dock an Orion/Gemini capsule, HLS lander, or tanker, or build a vessel in the Orbital Shipyard below!</div>
      </div>`;
    }
    const otherParked = state.rockets.filter((r) => r.status !== 'flying');
    const otherLocs = Array.from(new Set(otherParked.map((r) => r.location)));
    return `<div class="card warn ship-bay-card" id="ship-bay-card">
      <div class="card-header">
        <span class="card-title">🚀 No Parked Ships at ${scopeLoc === 'all' ? 'Any Location' : locLabel(scopeLoc)}</span>
        ${scopeLoc !== 'earth' ? `<button class="btn sm primary" data-action="open-earth-vab">🌍 Earth VAB</button>` : ''}
      </div>
      <div class="sub">${state.flights.length > 0 ? 'Ships are currently in transit — use Time Warp or track active flights above.' : 'Assemble a new rocket in the Earth VAB, or switch to a location with parked spacecraft.'}</div>
      ${otherLocs.length > 0 ? `<div class="dest-pill-row">${otherLocs.map((loc) => {
        const wId = worldIdFromLoc(loc);
        const cnt = otherParked.filter((r) => r.location === loc).length;
        return `<button class="btn sm" data-action="launch-scope" data-scope="${esc(loc)}">${isStationLoc(loc) ? '🛰️' : WORLDS[wId].icon} ${esc(locLabel(loc))} (${cnt})</button>`;
      }).join('')}</div>` : ''}
    </div>`;
  }

  let selectedRocket = shipsInScope.find((r) => r.id === ui.planner.rocketId)
    || shipsInScope.find((r) => r.status === 'ready')
    || shipsInScope[0];

  if (ui.planner.rocketId !== selectedRocket.id) {
    saveRocketPlanSnapshot(ui);
    loadRocketPlanSnapshot(state, ui, selectedRocket);
  }

  const bayTitle = context === 'station'
    ? `⚓ Docked Ship Bay (${shipsInScope.length}${opts.berths ? `/${opts.berths}` : ''})`
    : context === 'outpost'
      ? `🚀 Surface Ship Bay (${shipsInScope.length})`
      : `🎯 Launch Pad & Ship Bay`;

  if (collapsible && ui.shipBayCollapsed) {
    const names = shipsInScope.map((r) => {
      const cCnt = Array.isArray(r.crewIds) ? r.crewIds.length : 0;
      return `${esc(r.name)}${cCnt > 0 ? ` (👩‍🚀${cCnt})` : ''}`;
    }).join(' · ');
    return `<div class="card ship-bay-card collapsed" id="ship-bay-card">
      <div class="row">
        <span><strong>${bayTitle}</strong> <span class="sub">${names}</span></span>
        <button class="btn sm primary" data-action="toggle-ship-bay-collapse">Open Bay ▾</button>
      </div>
    </div>`;
  }

  // Ship selector pill strip
  const shipStripHtml = `<div class="ship-pill-strip">
    ${shipsInScope.map((r) => {
      const rDef = ROCKETS[r.typeId] || ROCKETS.scout_1;
      const rStackEval = r.stack ? evaluateModularStack(r.stack, 0, null, techSet, 1.0) : null;
      const rMaxF = rStackEval ? rStackEval.maxFuelUnits : rDef.maxFuelUnits;
      const crewCnt = Array.isArray(r.crewIds) ? r.crewIds.length : 0;
      const hasCargo = hasCargoItems(r.cargo);
      const active = r.id === selectedRocket.id;
      const badges = [
        r.status === 'refurb' ? `🔧${Math.round((r.refurbProgress || 0) * 100)}%` : `⛽${Math.floor(r.fuelLoaded || 0)}/${rMaxF}`,
        crewCnt > 0 ? `👩‍🚀${crewCnt}` : '',
        hasCargo ? '📦' : '',
        r.autoRoute ? '🔁' : '',
      ].filter(Boolean).join(' ');
      return `<button type="button" class="ship-pill ${active ? 'active' : ''} ${r.status === 'refurb' ? 'refurb' : ''}" data-action="select-ship" data-id="${esc(r.id)}">
        <span class="sp-name">${r.status === 'refurb' ? '🔧' : '🚀'} ${esc(r.name)}</span>
        <span class="sp-meta">${badges}</span>
      </button>`;
    }).join('')}
  </div>`;

  // Refurbishing ship state inside Ship Bay
  if (selectedRocket.status === 'refurb') {
    const def = ROCKETS[selectedRocket.typeId] || ROCKETS.scout_1;
    const pct = Math.round((selectedRocket.refurbProgress || 0) * 100);
    const rushCost = Math.round(((def && def.refurbCost) || 5000) * perks.refurbCostMult);
    return `<div class="card highlight ship-bay-card" id="ship-bay-card">
      <div class="card-header">
        <span class="card-title">${bayTitle}</span>
        <div style="display:flex;gap:4px;align-items:center;">
          <span class="tag warn">REFURB ${pct}%</span>
          ${collapsible ? `<button class="btn sm" data-action="toggle-ship-bay-collapse">Hide ▴</button>` : ''}
        </div>
      </div>
      ${shipStripHtml}
      <div class="sub">${esc(selectedRocket.name)} (${esc(def.name)}) is undergoing turnaround inspection at ${locLabel(selectedRocket.location)}.</div>
      <div class="bar amber"><span style="width:${pct}%"></span></div>
      <div class="row">
        <button class="btn sm warn-btn" data-action="refurb-rocket" data-id="${esc(selectedRocket.id)}" ${state.credits >= rushCost ? '' : 'disabled'}>⚡ Rush Refurb (${fmtMoney(rushCost)})</button>
        <button class="btn sm danger" data-action="retire-rocket" data-id="${esc(selectedRocket.id)}">🗑️ Retire</button>
      </div>
    </div>`;
  }

  // Ready ship in Ship Bay
  const def = ROCKETS[selectedRocket.typeId] || ROCKETS.scout_1;
  const originLoc = selectedRocket.location;
  const originW = worldIdFromLoc(originLoc);
  const onStation = isStationLoc(originLoc);
  const stack = selectedRocket.stack || null;
  const stackEval = stack ? evaluateModularStack(stack, 0, null, techSet, 1.0) : null;
  const maxCrew = stackEval ? stackEval.crewCap : def.crewCap;
  const maxFuelUnits = stackEval ? stackEval.maxFuelUnits : def.maxFuelUnits;
  const coManifestMax = stack ? getStackCoManifestSize(stack) : 0;
  const stationUnlocked = techSet.has('tech_orbital_stations');
  const availableStations = WORLD_ORDER.filter((w) => Boolean(state.stations && state.stations[w]));
  const otherStations = availableStations.filter((w) => `station:${w}` !== originLoc);

  // Normalize missionType & targetWorldId smartly for origin & hull capabilities
  if (ui.planner.missionType === 'station_core') {
    ui.planner.missionType = 'station_module';
    ui.planner.stationModuleId = 'st_core';
  }
  if (originLoc === 'earth') {
    if (ui.planner.missionType === 'return') ui.planner.missionType = def.crewCap > 0 ? 'land' : 'orbit';
    if (ui.planner.missionType === 'dock' && availableStations.length === 0) ui.planner.missionType = 'land';
  } else if (onStation) {
    if (!['land', 'dock', 'return'].includes(ui.planner.missionType)) {
      ui.planner.missionType = getDefaultShipDestination(state, selectedRocket).missionType;
    }
    if (def.isCapsule && ui.planner.missionType === 'land') ui.planner.missionType = 'return';
    if (def.isVacuumOnly && ui.planner.missionType !== 'dock') ui.planner.missionType = 'dock';
    if (def.isVacuumLander && ui.planner.missionType === 'return') {
      ui.planner.missionType = (originW !== 'earth' && originW !== 'venus') ? 'land' : (otherStations.length > 0 ? 'dock' : 'land');
    }
    if (ui.planner.missionType === 'dock' && otherStations.length === 0 && !def.isVacuumOnly) {
      ui.planner.missionType = (!def.isCapsule && originW !== 'earth') ? 'land' : 'return';
    }
    if (ui.planner.missionType === 'land' && ui.planner.targetWorldId === 'earth') {
      ui.planner.targetWorldId = originW !== 'earth' ? originW : 'moon';
    }
  } else {
    if (!['return', 'dock'].includes(ui.planner.missionType)) {
      ui.planner.missionType = getDefaultShipDestination(state, selectedRocket).missionType;
    }
    if (def.isVacuumLander && ui.planner.missionType === 'return' && availableStations.length > 0) {
      ui.planner.missionType = 'dock';
    }
    if (ui.planner.missionType === 'dock' && availableStations.length === 0) {
      ui.planner.missionType = 'return';
    }
  }

  if (ui.planner.missionType === 'return') {
    ui.planner.targetWorldId = 'earth';
  } else if (ui.planner.missionType === 'dock') {
    if (!otherStations.includes(ui.planner.targetWorldId)) {
      ui.planner.targetWorldId = otherStations.includes(originW) ? originW : (otherStations[0] || originW);
    }
  } else if (ui.planner.missionType === 'land' && ui.planner.targetWorldId === 'earth') {
    ui.planner.targetWorldId = (onStation && originW !== 'earth') ? originW : 'moon';
  }
  saveRocketPlanSnapshot(ui);

  const srcInv = originLoc === 'earth'
    ? state.earthInventory
    : onStation
      ? (state.stations[originW]?.inventory || {})
      : (state.outposts[originLoc]?.inventory || {});
  const srcFuel = onStation
    ? Math.floor(state.stations[originW]?.fuel || 0)
    : Math.floor(srcInv.fuel || 0);
  const inTank = Math.floor(selectedRocket.fuelLoaded || 0);

  if (!selectedRocket.cargo || typeof selectedRocket.cargo !== 'object') selectedRocket.cargo = {};
  if (!Array.isArray(selectedRocket.crewIds)) selectedRocket.crewIds = [];

  const idleCrewHere = state.astronauts.filter(
    (a) => a.location === originLoc && a.status === 'idle' && !isGroundRole(a.role)
  );
  selectedRocket.crewIds = selectedRocket.crewIds
    .filter((id) => idleCrewHere.some((a) => a.id === id))
    .slice(0, maxCrew);

  const carriesBay = !['orbit', 'station_core', 'station_module'].includes(ui.planner.missionType);
  const activeCargo = carriesBay ? selectedRocket.cargo : {};
  const activeCrewIds = carriesBay ? selectedRocket.crewIds : [];

  const satId = ui.planner.missionType === 'orbit' ? ui.planner.satelliteId : null;
  const isCore = ui.planner.missionType === 'station_core';
  const isModMission = ui.planner.missionType === 'station_module';
  const stModId = (isModMission || (ui.planner.missionType === 'dock' && coManifestMax > 0))
    ? (ui.planner.stationModuleId || null)
    : null;
  const payloadMass = calcPayloadMass(activeCargo, satId, activeCrewIds.length, isCore, stModId);
  const cargoOnlyMass = calcPayloadMass(activeCargo, null, 0);

  const targetLoc = (ui.planner.missionType === 'dock' || isCore || isModMission)
    ? `station:${ui.planner.targetWorldId}`
    : (ui.planner.missionType === 'return' ? 'earth' : ui.planner.targetWorldId);

  const leoStation = state.stations && state.stations.earth;
  const pitstopAvailable = Boolean(!stack && leoStation && originLoc === 'earth' && ui.planner.targetWorldId !== 'earth' && ui.planner.missionType !== 'orbit');
  const usePitstop = pitstopAvailable && Boolean(ui.planner.leoPitstop);
  const padDiscount = (!onStation && originLoc !== 'earth' && (state.outposts[originLoc]?.modules?.landing_pad || 0) >= 3) ? 0.85 : 1.0;

  let minTripFuel = maxFuelUnits;
  if (!stack) {
    const probe = evaluateFlightPlan({
      rocketDef: def,
      originLoc,
      targetLoc,
      missionType: ui.planner.missionType,
      payloadMass,
      fuelUnits: maxFuelUnits,
      techSet,
      leoPitstop: usePitstop,
      leoStationFuel: usePitstop ? Math.floor(leoStation.fuel || 0) : 0,
      padDiscount,
      gameDay: state.gameDay,
      pilotLv: perks.maxPilot,
    });
    let targetDv = usePitstop ? WORLDS.earth.orbitDv : probe.requiredDv;
    if (!usePitstop && ui.planner.missionType === 'land' && ui.planner.packReturn) {
      targetDv += probe.returnDv || 0;
    }
    const rawMin = targetDv > 0 ? calcRequiredFuelUnits(def, payloadMass, targetDv, techSet) : 0;
    minTripFuel = Math.min(maxFuelUnits, Math.max(0, rawMin));
  }

  if (ui.planner.autoFuel) {
    ui.planner.fuelUnits = stack ? maxFuelUnits : Math.min(maxFuelUnits, Math.max(minTripFuel, inTank));
  } else {
    ui.planner.fuelUnits = Math.min(maxFuelUnits, Math.max(0, ui.planner.fuelUnits));
  }

  const plan = evaluateFlightPlan({
    rocketDef: def,
    stack,
    originLoc,
    targetLoc,
    missionType: ui.planner.missionType,
    payloadMass,
    fuelUnits: ui.planner.fuelUnits,
    techSet,
    leoPitstop: usePitstop,
    leoStationFuel: usePitstop ? Math.floor(leoStation.fuel || 0) : 0,
    padDiscount,
    satelliteId: satId,
    stationModuleId: stModId,
    gameDay: state.gameDay,
    pilotLv: perks.maxPilot,
  });

  const dvPct = Math.min(100, Math.round((plan.deltaV / Math.max(1, plan.requiredDv)) * 100));
  const statusClass = plan.valid ? (plan.status === 'oneWayReady' ? 'amber' : 'good') : 'red';

  // Build 1-tap quick destination pills for off-world bases & stations
  const quickDests = [];
  if (onStation) {
    if (originW !== 'earth' && !def.isCapsule && !def.isVacuumOnly && !(def.isVacuumLander && originW === 'venus')) {
      quickDests.push({ mission: 'land', world: originW, label: `🏜️ Land ${WORLDS[originW].shortName}` });
    }
    for (const stW of otherStations) {
      if (isWorldUnlocked(stW, techSet)) {
        quickDests.push({ mission: 'dock', world: stW, label: `🛰️ ${WORLDS[stW].shortName} Stn` });
      }
    }
    if (!def.isVacuumLander && !def.isVacuumOnly) {
      quickDests.push({ mission: 'return', world: 'earth', label: '🌍 Earth Return' });
    }
  } else if (originLoc !== 'earth') {
    if (state.stations && state.stations[originW]) {
      quickDests.push({ mission: 'dock', world: originW, label: `🛰️ ${WORLDS[originW].shortName} Stn` });
    }
    if (!def.isVacuumLander && !def.isVacuumOnly) {
      quickDests.push({ mission: 'return', world: 'earth', label: '🌍 Return to Earth' });
    }
    for (const stW of otherStations) {
      if (stW !== originW && isWorldUnlocked(stW, techSet)) {
        quickDests.push({ mission: 'dock', world: stW, label: `🛰️ ${WORLDS[stW].shortName} Stn` });
      }
    }
  }

  // Cargo items available in local storage or already staged in ship bay (including fuel barrels!)
  const baseEarthItems = ['module_kit', 'life_support', 'steel', 'titanium', 'electronics', 'rover_unit'];
  const cargoItems = [];
  const pushCargoId = (id) => {
    if (RESOURCES[id] && !cargoItems.includes(id)) cargoItems.push(id);
  };
  for (const k of Object.keys(selectedRocket.cargo)) {
    if ((selectedRocket.cargo[k] || 0) > 0) pushCargoId(k);
  }
  if (originLoc === 'earth') {
    for (const k of baseEarthItems) {
      const rDef = RESOURCES[k];
      if (rDef && (!rDef.reqTech || techSet.has(rDef.reqTech))) pushCargoId(k);
    }
    for (const k of RESOURCE_ORDER) {
      if (k !== 'fuel' && Math.floor(srcInv[k] || 0) >= 1) pushCargoId(k);
    }
    if (srcFuel >= 1) pushCargoId('fuel');
  } else {
    for (const k of RESOURCE_ORDER) {
      if (k === 'fuel') {
        if (srcFuel >= 1) pushCargoId('fuel');
      } else if (Math.floor(srcInv[k] || 0) >= 1) {
        pushCargoId(k);
      }
    }
  }

  const satCost = satId ? SATELLITES[satId].cost : 0;
  const coreCost = isCore ? STATION_CORE_COST.credits : 0;
  const stModCost = (stModId && STATION_PAYLOAD_MODULES[stModId]) ? STATION_PAYLOAD_MODULES[stModId].cost : 0;
  const extraFuelNeeded = Math.max(0, ui.planner.fuelUnits - inTank);
  const autoBuyFuelCost = (originLoc === 'earth' && extraFuelNeeded > srcFuel)
    ? (extraFuelNeeded - srcFuel) * RESOURCES.fuel.buyPrice
    : 0;
  const staticFireCost = (originLoc === 'earth' && ui.planner.staticFire) ? 3000 : 0;
  const totalLaunchCredits = satCost + coreCost + stModCost + autoBuyFuelCost + staticFireCost;

  const outpostHere = (!onStation && originLoc !== 'earth') ? state.outposts[originLoc] : null;
  const noPadSurface = Boolean(outpostHere && !((outpostHere.modules?.landing_pad || 0) >= 1));
  const siblingCargoFuel = shipsInScope.reduce((acc, s) => acc + (s.id !== selectedRocket.id ? Math.floor(s.cargo?.fuel || 0) : 0), 0);
  const fieldBarrelsAvail = Math.floor(selectedRocket.cargo?.fuel || 0) + siblingCargoFuel + Math.floor(outpostHere?.inventory?.fuel || 0);

  const routeOpts = getAutoRouteOptions(state, selectedRocket);
  const autoUnlocked = (techSet.has('tech_auto_routes') || perks.maxCommander >= 1) && routeOpts.length > 0;
  const curRouteKey = getRocketAutoRouteKey(selectedRocket.autoRoute);
  const autoPausedByBay = Boolean(selectedRocket.autoRoute && (selectedRocket.crewIds.length > 0 || hasCargoItems(selectedRocket.cargo)));

  const bayTabRaw = ui.shipBayTab || 'launch';
  const crewDisabled = !carriesBay || maxCrew === 0;
  const bayTab = (!carriesBay && bayTabRaw !== 'launch')
    ? 'launch'
    : (crewDisabled && bayTabRaw === 'crew')
      ? 'launch'
      : bayTabRaw;
  ui.shipBayTab = bayTab;

  const cargoBayCount = Object.values(selectedRocket.cargo || {}).reduce((acc, q) => acc + Math.floor(q || 0), 0);
  const fuelPct = maxFuelUnits > 0 ? Math.min(100, Math.round((inTank / maxFuelUnits) * 100)) : 0;
  const relPct = calcLaunchReliability(state, activeCrewIds, Boolean(ui.planner.staticFire));
  const tw = plan.transferWindow;
  const twHtml = (tw && tw.hasWindow)
    ? `<span class="tag ${tw.status === 'optimal' ? 'good' : tw.status === 'off_window' ? 'warn' : ''}">${tw.label}</span>`
    : '';
  const statusTagText = plan.valid
    ? (plan.status === 'oneWayReady' ? 'ONE-WAY GO' : 'READY FOR DEPARTURE')
    : 'CHECK PLAN';
  const statusTagCls = plan.valid ? (plan.status === 'oneWayReady' ? 'warn' : 'good') : 'red';
  const visibleDestWorlds = WORLD_ORDER.filter((id) => (
    (ui.planner.missionType === 'orbit' || isModMission || id !== 'earth') &&
    (isWorldVisible(state, id) || id === ui.planner.targetWorldId)
  ));

  const launchPaneHtml = `
    <div class="bay-vehicle-row">
      <div class="bay-vehicle-id">
        <svg class="bay-ship-svg" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M12 2L8.5 9v7h7V9L12 2z"></path>
          <path d="M8.5 14L5 19h4"></path>
          <path d="M15.5 14L19 19h-4"></path>
          <line x1="10" y1="19" x2="14" y2="19"></line>
        </svg>
        <div>
          <span class="bay-vehicle-name">${esc(selectedRocket.name)}</span>
          <span class="sub"> · ${esc(def.name)}</span>
        </div>
      </div>
      <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;">
        <span class="tag ${statusTagCls}">${statusTagText}</span>
        <button class="btn sm danger" data-action="retire-rocket" data-id="${esc(selectedRocket.id)}" title="Retire / Salvage spacecraft">Retire</button>
      </div>
    </div>

    ${quickDests.length > 0 ? `<div class="dest-pill-row">
      ${quickDests.map((qd) => {
        const isSel = ui.planner.missionType === qd.mission && ui.planner.targetWorldId === qd.world;
        return `<button type="button" class="btn sm ${isSel ? 'primary' : ''}" data-action="quick-dest" data-mission="${qd.mission}" data-world="${qd.world}">${qd.label}</button>`;
      }).join('')}
    </div>` : ''}

    <div class="grid-2">
      <label class="sub">Mission
        <select data-planner="missionType" style="width:100%;margin-top:2px;">
          ${originLoc === 'earth' ? `
            <option value="orbit" ${ui.planner.missionType === 'orbit' ? 'selected' : ''}>Deploy Satellite</option>
            <option value="land" ${ui.planner.missionType === 'land' ? 'selected' : ''}>Land / Resupply</option>
            ${stationUnlocked ? `<option value="station_module" ${ui.planner.missionType === 'station_module' ? 'selected' : ''}>Launch Station Module</option>` : ''}
            ${availableStations.length > 0 ? `<option value="dock" ${ui.planner.missionType === 'dock' ? 'selected' : ''}>Dock at Station</option>` : ''}
          ` : onStation ? `
            ${!def.isCapsule && !def.isVacuumOnly ? `<option value="land" ${ui.planner.missionType === 'land' ? 'selected' : ''}>Land on Surface</option>` : ''}
            <option value="dock" ${ui.planner.missionType === 'dock' ? 'selected' : ''}>Transfer to Station</option>
            ${!def.isVacuumOnly && !def.isVacuumLander ? `<option value="return" ${ui.planner.missionType === 'return' ? 'selected' : ''}>Return to Earth</option>` : ''}
          ` : `
            ${!def.isVacuumLander ? `<option value="return" ${ui.planner.missionType === 'return' ? 'selected' : ''}>Return to Earth</option>` : ''}
            ${availableStations.length > 0 ? `<option value="dock" ${ui.planner.missionType === 'dock' ? 'selected' : ''}>Ascend to Station</option>` : ''}
            ${def.isVacuumLander && availableStations.length === 0 ? `<option value="return" selected>Need Orbital Station</option>` : ''}
          `}
        </select>
      </label>
      <label class="sub">Destination
        <select data-planner="targetWorldId" style="width:100%;margin-top:2px;" ${ui.planner.missionType === 'return' ? 'disabled' : ''}>
          ${ui.planner.missionType === 'return'
            ? `<option value="earth" selected>Earth HQ</option>`
            : ui.planner.missionType === 'dock'
              ? (otherStations.length > 0
                  ? otherStations.map((id) => `<option value="${id}" ${ui.planner.targetWorldId === id ? 'selected' : ''}>${WORLDS[id].shortName} Station</option>`).join('')
                  : `<option value="${originW}" selected>Deploy 2nd Station first</option>`)
              : visibleDestWorlds.map((id) => {
                  const w = WORLDS[id];
                  const unlocked = isWorldUnlocked(id, techSet);
                  return `<option value="${id}" ${ui.planner.targetWorldId === id ? 'selected' : ''} ${unlocked ? '' : 'disabled'}>${w.name}${!unlocked ? ' (Locked)' : ''}</option>`;
                }).join('')}
        </select>
      </label>
    </div>

    ${ui.planner.missionType === 'orbit' ? `
      <label class="sub">Satellite Payload
        <select data-planner="satelliteId" style="width:100%;margin-top:2px;">
          ${SATELLITE_ORDER.map((id) => {
            const s = SATELLITES[id];
            const okTech = !s.reqTech || techSet.has(s.reqTech);
            return `<option value="${id}" ${ui.planner.satelliteId === id ? 'selected' : ''} ${okTech ? '' : 'disabled'}>${s.name} — ${fmtMoney(s.cost)} (${s.mass}t · ${FAIRING_NAMES[s.fairingSize || 1]}) ${okTech ? '' : '[Locked]'}</option>`;
          }).join('')}
        </select>
      </label>
    ` : isModMission ? `
      <label class="sub">Station Module Payload
        <select data-planner="stationModuleId" style="width:100%;margin-top:2px;">
          <option value="">— Select Module —</option>
          ${STATION_PAYLOAD_ORDER.map((id) => {
            const m = STATION_PAYLOAD_MODULES[id];
            const okTech = !m.reqTech || techSet.has(m.reqTech);
            return `<option value="${id}" ${ui.planner.stationModuleId === id ? 'selected' : ''} ${okTech ? '' : 'disabled'}>${m.name} — ${fmtMoney(m.cost)} (${m.mass}t · Fairing ${FAIRING_NAMES[m.fairingSize]}) ${okTech ? '' : '[Locked]'}</option>`;
          }).join('')}
        </select>
      </label>
    ` : ui.planner.missionType === 'dock' && coManifestMax > 0 ? `
      <label class="sub"><strong class="cyan">Co-Manifest Adapter (Size ${coManifestMax === 2 ? 'M' : 'S'})</strong>
        <select data-planner="stationModuleId" style="width:100%;margin-top:2px;">
          <option value="">None (Crew/Cargo Only)</option>
          ${STATION_PAYLOAD_ORDER.filter((id) => STATION_PAYLOAD_MODULES[id].fairingSize <= coManifestMax).map((id) => {
            const m = STATION_PAYLOAD_MODULES[id];
            const okTech = !m.reqTech || techSet.has(m.reqTech);
            return `<option value="${id}" ${ui.planner.stationModuleId === id ? 'selected' : ''} ${okTech ? '' : 'disabled'}>${m.name} (+${m.mass}t · ${fmtMoney(m.cost)}) ${okTech ? '' : '[Locked]'}</option>`;
          }).join('')}
        </select>
      </label>
    ` : ''}

    <!-- Segmented Fuel & Δv Gauges (#3) -->
    <div class="bay-section">
      <div class="row">
        <span class="sub"><strong>FUEL:</strong> <span class="amber">${fuelPct}%</span> (${inTank}/${maxFuelUnits} · Local ${srcFuel})</span>
        <span class="sub">Trip ${ui.planner.fuelUnits}</span>
      </div>
      <div class="seg-gauge-row">
        ${renderSegGauge(fuelPct, 'fuel')}
        <div class="seg-gauge-btns">
          ${noPadSurface ? `
            <button type="button" class="btn sm ${fieldBarrelsAvail > 0 && inTank < minTripFuel ? 'warn-btn' : ''}" data-action="ship-field-refuel" data-rocket="${esc(selectedRocket.id)}" data-fuel="${minTripFuel}" ${(fieldBarrelsAvail > 0 && inTank < Math.max(1, minTripFuel)) ? '' : 'disabled'} title="Pump fuel barrels without a Landing Pad">Field Refuel</button>
          ` : `
            <button type="button" class="btn sm primary" data-action="ship-fuel-trip" data-rocket="${esc(selectedRocket.id)}" data-fuel="${minTripFuel}" ${(inTank >= minTripFuel || srcFuel <= 0 || minTripFuel <= 0) ? 'disabled' : ''}>Fill Trip</button>
          `}
          <button type="button" class="btn sm" data-action="ship-fuel-unload" data-rocket="${esc(selectedRocket.id)}" ${inTank > 0 ? '' : 'disabled'}>Offload</button>
        </div>
      </div>
      ${noPadSurface && inTank < minTripFuel ? `<div class="sub amber">No Landing Pad built — use <strong>Field Refuel</strong> with fuel barrels &amp; an on-site astronaut.</div>` : ''}

      <div class="row" style="gap:8px;flex-wrap:wrap;">
        ${!noPadSurface ? `<button type="button" class="btn sm" data-action="ship-fuel-max" data-rocket="${esc(selectedRocket.id)}" ${(inTank >= maxFuelUnits || srcFuel <= 0) ? 'disabled' : ''}>Fill Max (${maxFuelUnits})</button>` : `<button type="button" class="btn sm" data-action="ship-field-refuel" data-rocket="${esc(selectedRocket.id)}" ${(fieldBarrelsAvail > 0 && inTank < maxFuelUnits) ? '' : 'disabled'}>Field Max</button>`}
        ${pitstopAvailable ? `<label class="sub" style="display:inline-flex;align-items:center;gap:4px;"><input type="checkbox" data-planner="leoPitstop" ${ui.planner.leoPitstop ? 'checked' : ''}> LEO Pitstop</label>` : ''}
        ${ui.planner.missionType === 'land' && !usePitstop && !stack ? `<label class="sub" style="display:inline-flex;align-items:center;gap:4px;"><input type="checkbox" data-planner="packReturn" ${ui.planner.packReturn ? 'checked' : ''} ${ui.planner.autoFuel ? '' : 'disabled'}> Pack Return</label>` : ''}
        <label class="sub" style="display:inline-flex;align-items:center;gap:4px;"><input type="checkbox" data-planner="autoFuel" ${ui.planner.autoFuel ? 'checked' : ''}> Auto-Fill</label>
        ${originLoc === 'earth' ? `<label class="sub" style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" data-planner="staticFire" ${ui.planner.staticFire ? 'checked' : ''}> Static-Fire</label>` : ''}
      </div>

      ${!ui.planner.autoFuel ? `<input type="range" min="0" max="${maxFuelUnits}" value="${ui.planner.fuelUnits}" data-planner="fuelUnits">` : ''}

      <div class="seg-gauge-row">
        ${renderSegGauge(dvPct, statusClass)}
        <span class="seg-dv-readout"><strong class="cyan">${plan.deltaV.toLocaleString()}</strong>/${plan.requiredDv.toLocaleString()} <strong class="${statusClass}">[${plan.valid ? (plan.status === 'oneWayReady' ? '1-WAY' : 'READY') : 'SHORT'}]</strong></span>
      </div>
      <div class="row">
        <span class="sub">Payload ${payloadMass.toFixed(2)}t/${plan.maxPayload}t · Rel <strong class="${relPct >= 95 ? 'green' : relPct >= 90 ? 'cyan' : 'amber'}">${relPct}%</strong></span>
        <span class="sub">ETA ${formatDuration(plan.durationDays)}</span>
      </div>
      ${twHtml ? `<div class="row">${twHtml}<span class="sub ${statusClass}">${esc(plan.reason)}</span></div>` : ''}
    </div>

    <button class="btn-launch-cta" data-action="launch" ${plan.valid ? '' : 'disabled'}>
      &rsaquo;&rsaquo;&rsaquo; LAUNCH ${esc(selectedRocket.name.toUpperCase())}${totalLaunchCredits > 0 ? ` (${fmtMoney(totalLaunchCredits)})` : ''} &lsaquo;&lsaquo;&lsaquo;
    </button>

    <div class="bay-status-footer">
      <span>T-MINUS 00:00:00</span>
      <span>WEATHER: <strong class="green">GO</strong></span>
      <span>TELEMETRY: <strong class="${plan.valid ? 'cyan' : 'amber'}">${plan.valid ? 'OPTIMAL' : 'CHECK PLAN'}</strong></span>
    </div>
  `;

  const cargoPaneHtml = `
    <div class="bay-section">
      <div class="row">
        <span class="sub"><strong>CARGO HOLD (${cargoOnlyMass.toFixed(2)}t / ${plan.maxPayload}t)</strong></span>
        <div style="display:flex;gap:4px;flex-wrap:wrap;">
          ${originLoc === 'earth' && ui.planner.missionType !== 'dock' ? `<button type="button" class="btn sm primary" data-action="ship-cargo-batch" data-rocket="${esc(selectedRocket.id)}" data-mode="starter">Starter Kit</button>` : ''}
          ${originLoc !== 'earth' ? `<button type="button" class="btn sm primary" data-action="ship-cargo-batch" data-rocket="${esc(selectedRocket.id)}" data-mode="exports">Load Exports</button>` : ''}
          ${originLoc !== 'earth' && Math.floor(srcInv.science_sample || 0) > 0 ? `<button type="button" class="btn sm" data-action="ship-cargo-batch" data-rocket="${esc(selectedRocket.id)}" data-mode="samples">Samples</button>` : ''}
          ${hasCargoItems(selectedRocket.cargo) ? `<button type="button" class="btn sm warn-btn" data-action="ship-cargo-batch" data-rocket="${esc(selectedRocket.id)}" data-mode="unload_all">Unload All</button>` : ''}
        </div>
      </div>
      ${cargoItems.length === 0 ? '<div class="sub">No cargo in local storage or ship bay.</div>' : `<div class="cargo-xfer-list">${cargoItems.map((resId) => {
        const res = RESOURCES[resId];
        if (!res) return '';
        const avail = resId === 'fuel' ? srcFuel : Math.floor(srcInv[resId] || 0);
        const inBay = Math.floor(selectedRocket.cargo[resId] || 0);
        return `<div class="cargo-xfer-row ${inBay > 0 ? 'has-bay' : ''}">
          <div class="cx-info">
            <span>${res.icon} <strong>${res.name}</strong></span>
            <span class="sub">${res.mass}t · Local ${avail} · <strong class="${inBay > 0 ? 'cyan' : ''}">Bay ${inBay}</strong></span>
          </div>
          <div class="cx-btns">
            <button type="button" class="btn sm" data-action="ship-cargo-adj" data-rocket="${esc(selectedRocket.id)}" data-res="${resId}" data-delta="-5" ${inBay <= 0 ? 'disabled' : ''}>-5</button>
            <button type="button" class="btn sm" data-action="ship-cargo-adj" data-rocket="${esc(selectedRocket.id)}" data-res="${resId}" data-delta="-1" ${inBay <= 0 ? 'disabled' : ''}>-</button>
            <span class="cargo-qty-pill ${inBay > 0 ? 'active' : ''}">${inBay}</span>
            <button type="button" class="btn sm" data-action="ship-cargo-adj" data-rocket="${esc(selectedRocket.id)}" data-res="${resId}" data-delta="1" ${avail <= 0 ? 'disabled' : ''}>+</button>
            <button type="button" class="btn sm" data-action="ship-cargo-adj" data-rocket="${esc(selectedRocket.id)}" data-res="${resId}" data-delta="5" ${avail <= 0 ? 'disabled' : ''}>+5</button>
            <button type="button" class="btn sm" data-action="ship-cargo-batch" data-rocket="${esc(selectedRocket.id)}" data-mode="item_max" data-res="${resId}" ${avail <= 0 ? 'disabled' : ''}>Max</button>
          </div>
        </div>`;
      }).join('')}</div>`}
    </div>
    <div class="sub">Switch to <strong>LAUNCH</strong> tab when ready to check Δv and depart.</div>
  `;

  const crewPaneHtml = `
    <div class="bay-section">
      <div class="row">
        <span class="sub"><strong>CABIN SEATS (${activeCrewIds.length}/${maxCrew})</strong></span>
        ${activeCrewIds.length > 0 ? `<button class="btn sm" data-action="ship-cargo-batch" data-rocket="${esc(selectedRocket.id)}" data-mode="disembark_all">Step Out All</button>` : ''}
      </div>
      ${maxCrew === 0 ? '<div class="sub">Uncrewed drone / cargo hull (0 cabin seats).</div>' : idleCrewHere.length === 0 ? '<div class="sub">No idle astronauts at this location.</div>' : `
        <div class="dest-pill-row">
          ${idleCrewHere.map((a) => {
            const aboard = activeCrewIds.includes(a.id);
            const otherShip = !aboard ? getParkedRocketForAstronaut(state, a.id) : null;
            const fat = Math.round(a.fatigue || 0);
            const isEvac = ui.planner.missionType === 'return' || (ui.planner.missionType === 'dock' && originLoc !== 'earth' && !onStation);
            const burnt = !aboard && fat >= 86 && !isEvac && !perks.burnoutBypassUnlocked;
            const prefix = aboard ? '✓ ' : otherShip ? '⇄ ' : '+ ';
            const whereNote = otherShip ? ` · ${otherShip.name.slice(0, 7)}` : burnt ? ' · BURNT' : fat >= 61 ? ' · TIRED' : '';
            return `<button type="button" class="btn sm ${aboard ? 'primary' : ''}" data-action="ship-crew-toggle" data-rocket="${esc(selectedRocket.id)}" data-id="${esc(a.id)}" ${burnt ? 'disabled' : ''}>${prefix}${esc(a.name)} (${ASTRONAUT_ROLES[a.role]?.icon || ''}${esc(whereNote)})</button>`;
          }).join('')}
        </div>
      `}
      ${(() => {
        const selObjs = activeCrewIds.map((id) => state.astronauts.find((a) => a.id === id)).filter(Boolean);
        const syns = evaluateSquadSynergies(selObjs);
        if (syns.length === 0) return '';
        return `<div class="dest-pill-row">${syns.map((s) => `<span class="tag good" title="${esc(s.desc)}">${s.icon} ${s.name}</span>`).join('')}</div>`;
      })()}
      ${autoUnlocked || originLoc !== 'earth' ? `<div class="row" style="padding-top:5px;border-top:1px solid rgba(38,63,89,0.7);">
        ${autoUnlocked ? `<div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap;">
          <span class="sub">Auto-Shuttle:</span>
          <select data-action="auto-route" data-id="${esc(selectedRocket.id)}" style="font-size:10px;padding:3px 5px;">
            <option value="">Manual</option>
            ${routeOpts.map((o) => `<option value="${esc(o.key)}" ${curRouteKey === o.key ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
          </select>
          ${autoPausedByBay ? '<span class="tag warn">Bay Staged</span>' : ''}
        </div>` : '<span></span>'}
        <label class="sub" style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;">
          <input type="checkbox" data-action="toggle-autounload" ${state.autoUnloadOnArrival !== false ? 'checked' : ''}> Auto-unpack
        </label>
      </div>` : ''}
    </div>
  `;

  return `<div class="card highlight ship-bay-card" id="ship-bay-card">
    <div class="card-header">
      <span class="card-title">SHIP BAY</span>
      <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;">
        <span class="tag">${esc(locLabel(originLoc))}</span>
        ${collapsible ? `<button class="btn sm" data-action="toggle-ship-bay-collapse">Hide ▴</button>` : ''}
      </div>
    </div>

    ${shipsInScope.length > 1 ? shipStripHtml : ''}

    <div class="bay-mini-tabs" role="tablist" aria-label="Ship Bay Sections">
      <button type="button" class="bay-mini-tab ${bayTab === 'launch' ? 'active' : ''}" data-action="ship-bay-tab" data-tab="launch">LAUNCH</button>
      <button type="button" class="bay-mini-tab ${bayTab === 'cargo' ? 'active' : ''}" data-action="ship-bay-tab" data-tab="cargo" ${carriesBay ? '' : 'disabled'}>CARGO${cargoBayCount > 0 ? ` (${cargoBayCount})` : ''}</button>
      <button type="button" class="bay-mini-tab ${bayTab === 'crew' ? 'active' : ''}" data-action="ship-bay-tab" data-tab="crew" ${crewDisabled ? 'disabled' : ''}>CREW${maxCrew > 0 ? ` (${activeCrewIds.length}/${maxCrew})` : ''}</button>
    </div>

    ${bayTab === 'cargo' ? cargoPaneHtml : bayTab === 'crew' ? crewPaneHtml : launchPaneHtml}
  </div>`;
}

export function renderLaunchTab(state, ui) {
  const techSet = getTechSet(state);
  const parts = [];
  const guideHtml = renderTutorialBanner(state, ui);
  if (guideHtml) parts.push(guideHtml);

  // Active Flights Tracker with 1-tap Live Flight Screen button
  if (state.flights.length > 0) {
    parts.push(`<div class="card highlight">
      <div class="card-header"><span class="card-title">🛰️ Active Flights (${state.flights.length})</span></div>
      ${state.flights.map((f) => {
        const orig = locLabel(f.originLoc || f.originWorldId);
        const tgt = locLabel(f.targetLoc || f.targetWorldId);
        const pct = Math.min(100, Math.round(f.progress * 100));
        const eta = formatDuration(Math.max(0, (1 - f.progress) * f.durationDays));
        const label = f.missionType === 'orbit'
          ? `${SATELLITES[f.satelliteId].icon} ${SATELLITES[f.satelliteId].name} → ${WORLDS[f.targetWorldId].shortName} Orbit`
          : f.missionType === 'station_core'
            ? `🛰️ Station Core → ${WORLDS[f.targetWorldId].shortName} Orbit`
            : `${orig} → ${tgt}`;
        return `<div class="item-line" style="flex-direction:column;align-items:stretch;">
          <div class="row">
            <span><strong>${esc(f.rocketName)}</strong> <span class="sub">${label}</span></span>
            <button class="btn sm primary" data-action="track-flight" data-id="${esc(f.id)}">📺 Track</button>
          </div>
          <div class="bar"><span data-flight-bar="${esc(f.id)}" style="width:${pct}%"></span></div>
          <div class="row"><span class="sub" data-flight-pct="${esc(f.id)}">${pct}% complete</span><span class="sub" data-flight-eta="${esc(f.id)}">ETA ${eta}</span></div>
        </div>`;
      }).join('')}
    </div>`);
  }

  // Location Scope Strip (auto-follows selected world/station, with 1-tap switching across all active pads/stations)
  const parkedRockets = state.rockets.filter((r) => r.status !== 'flying');
  const scopeSet = new Set(['earth']);
  const curWorld = (ui.selectedWorld && ui.selectedWorld !== 'map' && ui.selectedWorld !== 'flight')
    ? worldIdFromLoc(ui.selectedWorld)
    : 'earth';
  const impliedLoc = (ui.baseSubView === 'station' && state.stations && state.stations[curWorld])
    ? `station:${curWorld}`
    : curWorld;
  scopeSet.add(impliedLoc);
  for (const r of parkedRockets) scopeSet.add(r.location);
  const scopeLocs = Array.from(scopeSet);

  let activeScope = ui.launchScope || impliedLoc || 'earth';
  if (activeScope !== 'all' && !scopeSet.has(activeScope)) {
    activeScope = 'earth';
    ui.launchScope = 'earth';
  }

  if (scopeLocs.length > 1) {
    parts.push(`<div class="scope-strip">
      ${scopeLocs.map((loc) => {
        const wId = worldIdFromLoc(loc);
        const cnt = parkedRockets.filter((r) => r.location === loc).length;
        const ico = isStationLoc(loc) ? '🛰️' : (WORLDS[wId]?.icon || '🌍');
        return `<button type="button" class="scope-pill ${activeScope === loc ? 'active' : ''}" data-action="launch-scope" data-scope="${esc(loc)}">${ico} ${esc(locLabel(loc))} (${cnt})</button>`;
      }).join('')}
      <button type="button" class="scope-pill ${activeScope === 'all' ? 'active' : ''}" data-action="launch-scope" data-scope="all">🌌 All (${parkedRockets.length})</button>
    </div>`);
  }

  // Unified Ship Bay Card scoped to activeScope
  parts.push(renderShipBayCard(state, ui, activeScope, { context: 'launch', collapsible: false }));

  // Fleet Roster & Multi-Mode Auto-Routes (scoped cleanly, with 1-tap Show All toggle)
  const hangarCap = getHqCapacity(state, 'hangar');
  const rosterShips = activeScope === 'all'
    ? state.rockets
    : state.rockets.filter((r) => r.location === activeScope || (r.status === 'flying' && (activeScope === 'earth' || r.location === activeScope)));
  const agencyPerks = getAgencyStaffPerks(state);

  parts.push(`<div class="card">
    <div class="card-header">
      <span class="card-title">🚀 ${activeScope === 'all' ? `Agency Fleet (${state.rockets.length})` : `${locLabel(activeScope)} Fleet (${rosterShips.length})`}</span>
      ${activeScope !== 'all' && state.rockets.length > rosterShips.length
        ? `<button class="btn sm" data-action="launch-scope" data-scope="all">All Fleet (${state.rockets.length})</button>`
        : `<span class="sub">Earth Hangar ${state.rockets.filter((r) => r.location === 'earth').length}/${hangarCap}</span>`}
    </div>
    ${rosterShips.length === 0 ? '<div class="sub">No spacecraft at this location.</div>' : rosterShips.map((r) => {
      const def = ROCKETS[r.typeId] || ROCKETS.scout_1;
      const stEval = r.stack ? evaluateModularStack(r.stack, 0, null, techSet, 1.0) : null;
      const maxF = stEval ? stEval.maxFuelUnits : def.maxFuelUnits;
      const maxP = stEval ? stEval.maxPayload : def.maxPayload;
      const maxC = stEval ? stEval.crewCap : def.crewCap;
      const crewCnt = Array.isArray(r.crewIds) ? r.crewIds.length : 0;
      const statusBadge = r.status === 'ready' ? `<span class="tag good">READY</span>`
        : r.status === 'flying' ? `<span class="tag">IN FLIGHT</span>`
        : `<span class="tag warn">REFURB ${Math.round((r.refurbProgress || 0) * 100)}%</span>`;
      const routeOpts = getAutoRouteOptions(state, r);
      const autoUnlocked = (techSet.has('tech_auto_routes') || agencyPerks.maxCommander >= 1) && routeOpts.length > 0;
      const curRouteKey = getRocketAutoRouteKey(r.autoRoute);
      return `<div class="item-line" style="flex-direction:column;align-items:stretch;">
        <div class="row">
          <span><strong>${esc(r.name)}</strong> <span class="sub">${esc(def.name)} · ${WORLDS[worldIdFromLoc(r.location)].icon} ${locLabel(r.location)}</span></span>
          ${statusBadge}
        </div>
        <div class="row">
          <span class="sub">Bay ${calcPayloadMass(r.cargo || {}, null, 0).toFixed(1)}/${maxP}t · Crew ${crewCnt}/${maxC} · Fuel ${Math.floor(r.fuelLoaded || 0)}/${maxF}</span>
          <div style="display:flex;gap:4px;">
            ${r.status !== 'flying' && r.id !== ui.planner.rocketId ? `<button class="btn sm primary" data-action="select-ship" data-id="${esc(r.id)}">Manage</button>` : ''}
            ${r.status === 'refurb' ? `<button class="btn sm warn-btn" data-action="refurb-rocket" data-id="${esc(r.id)}">Rush (${fmtMoney(Math.round(def.refurbCost * agencyPerks.refurbCostMult))})</button>` : ''}
            ${r.status !== 'flying' ? `<button class="btn sm danger" data-action="retire-rocket" data-id="${esc(r.id)}" title="Retire / Salvage">🗑️</button>` : ''}
          </div>
        </div>
        ${autoUnlocked ? `
          <div class="row" style="margin-top:3px;">
            <span class="sub">🔁 Auto-Route:</span>
            <select data-action="auto-route" data-id="${esc(r.id)}" style="font-size:10px;padding:3px;">
              <option value="">Manual</option>
              ${routeOpts.map((o) => `<option value="${esc(o.key)}" ${curRouteKey === o.key ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
            </select>
          </div>
        ` : ''}
      </div>`;
    }).join('')}
  </div>`);

  // Hide Earth-only VAB when viewing an off-world location in Launch tab (keep 1-tap shortcut!)
  const earthFleet = state.rockets.filter((r) => r.location === 'earth').length;
  if (activeScope !== 'earth' && activeScope !== 'all') {
    const stW = isStationLoc(activeScope) ? worldIdFromLoc(activeScope) : null;
    const hasLocalShipyard = Boolean(stW && (state.stations?.[stW]?.modules?.drydock || 0) >= 1);
    parts.push(`<div class="card">
      <div class="row">
        <div>
          <div><strong>🏗️ Vehicle Assembly Building</strong></div>
          <div class="sub">Earth HQ Hangar (${earthFleet}/${hangarCap}) — assemble boosters &amp; lifters on Earth.</div>
        </div>
        <div style="display:flex;gap:4px;flex-wrap:wrap;">
          ${hasLocalShipyard ? `<button class="btn sm good" data-action="open-local-shipyard" data-world="${esc(stW)}">🛸 Shipyard</button>` : ''}
          <button class="btn sm primary" data-action="open-earth-vab">🌍 Open Earth VAB</button>
        </div>
      </div>
    </div>`);
    return parts.join('');
  }

  // Modular VAB Builder Card (Presets & Saved + Custom 3-Stage Stack)
  const vabSub = ui.vabTab || 'presets';
  const vab = ui.vab;

  // VAB Target Mission & Payload Planner (preview before building!)
  const vabTargets = [
    { key: 'earth_leo', label: 'Earth LEO Orbit', dv: WORLDS.earth.orbitDv, reqTech: null },
    { key: 'moon_orbit', label: 'Moon Orbit / Gateway', dv: WORLDS.moon.orbitDv, reqTech: null },
    { key: 'moon_surface', label: 'Moon Surface Landing', dv: WORLDS.moon.landDv, reqTech: null },
    { key: 'phobos_surface', label: 'Phobos Landing', dv: WORLDS.phobos.landDv, reqTech: WORLDS.phobos.reqTech },
    { key: 'mars_orbit', label: 'Mars Orbit / Station', dv: WORLDS.mars.orbitDv, reqTech: WORLDS.mars.reqTech },
    { key: 'mars_surface', label: 'Mars Surface Landing', dv: WORLDS.mars.landDv, reqTech: WORLDS.mars.reqTech },
    { key: 'venus_orbit', label: 'Venus Orbit / Station', dv: WORLDS.venus.orbitDv, reqTech: WORLDS.venus.reqTech },
    { key: 'ceres_surface', label: 'Ceres Surface', dv: WORLDS.ceres.landDv, reqTech: WORLDS.ceres.reqTech },
  ];
  const vabPayloads = [
    { key: 'none', label: 'Empty / Test Stack (0t)', mass: 0, fairing: 0 },
    ...SATELLITE_ORDER.map((id) => {
      const s = SATELLITES[id];
      return { key: `sat:${id}`, label: `${s.icon} ${s.name} (${s.mass}t · ${FAIRING_NAMES[s.fairingSize]})`, mass: s.mass, fairing: s.fairingSize, reqTech: s.reqTech };
    }),
    ...STATION_PAYLOAD_ORDER.map((id) => {
      const m = STATION_PAYLOAD_MODULES[id];
      return { key: `mod:${id}`, label: `${m.icon} ${m.name} (${m.mass}t · ${FAIRING_NAMES[m.fairingSize]})`, mass: m.mass, fairing: m.fairingSize, reqTech: m.reqTech };
    }),
    { key: 'cargo_light', label: '📦 Starter Cargo (2.0t)', mass: 2.0, fairing: 1 },
    { key: 'cargo_heavy', label: '📦 Heavy Outpost Cargo (6.0t)', mass: 6.0, fairing: 2 },
  ];
  const selTarget = vabTargets.find((t) => t.key === vab.targetKey) || vabTargets[1];
  const selPayload = vabPayloads.find((p) => p.key === vab.payloadKey) || vabPayloads[2]; // default Recon Survey Sat

  const vabEval = evaluateModularStack(vab, selPayload.mass, null, techSet, 1.0);
  const vabTechOk = [VAB_TOPS[vab.topId], VAB_UPPERS[vab.upperId], VAB_CORES[vab.coreId], VAB_SIDES[vab.sideId]]
    .every((p) => (!p.reqTech || techSet.has(p.reqTech)) && (!p.reqPadLevel || (state.hq.launch_pad || 1) >= p.reqPadLevel));
  const canBuildCustom = vabTechOk && earthFleet < hangarCap && state.credits >= vabEval.totalCost;

  // Live feasibility verdict for the planned mission + payload
  const fairingFits = selPayload.fairing === 0 || vabEval.fairingSize >= selPayload.fairing || (vabEval.coManifestSize > 0 && vabEval.coManifestSize >= selPayload.fairing);
  const payloadFits = selPayload.mass <= vabEval.maxPayload + 0.001;
  const dvMargin = vabEval.totalDv - selTarget.dv;
  let vabVerdictClass = 'good';
  let vabVerdictText = `✓ Ready for ${selTarget.label} (+${dvMargin.toLocaleString()} m/s margin)`;
  if (!vabTechOk) {
    vabVerdictClass = 'alert';
    vabVerdictText = '✗ One or more selected parts are locked — pick unlocked parts or research tech';
  } else if (earthFleet >= hangarCap) {
    vabVerdictClass = 'warn';
    vabVerdictText = `⚠ Earth Hangar full (${earthFleet}/${hangarCap}) — upgrade Hangar or launch/retire a rocket`;
  } else if (state.credits < vabEval.totalCost) {
    vabVerdictClass = 'warn';
    vabVerdictText = `⚠ Need ${fmtMoney(vabEval.totalCost)} to assemble (have ${fmtMoney(state.credits)})`;
  } else if (!vabEval.minTwrOk) {
    vabVerdictClass = 'alert';
    vabVerdictText = `✗ Liftoff TWR ${vabEval.twr} < 1.15 — add strap-on boosters or stronger core`;
  } else if (!fairingFits) {
    vabVerdictClass = 'alert';
    vabVerdictText = `✗ Fairing too small — needs ${FAIRING_NAMES[selPayload.fairing]} (have ${FAIRING_NAMES[vabEval.fairingSize]})`;
  } else if (!payloadFits) {
    vabVerdictClass = 'alert';
    vabVerdictText = `✗ Payload ${selPayload.mass}t exceeds stack max ${vabEval.maxPayload}t`;
  } else if (dvMargin < 0) {
    vabVerdictClass = 'alert';
    vabVerdictText = `✗ Short by ${Math.abs(dvMargin).toLocaleString()} m/s — need ${selTarget.dv.toLocaleString()} m/s (add an upper stage!)`;
  } else if (dvMargin > 2200) {
    vabVerdictClass = 'warn';
    vabVerdictText = `⚠ Wasteful / overbuilt: +${dvMargin.toLocaleString()} m/s extra — consider a lighter stage to save credits`;
  }

  parts.push(`<div class="card">
    <div class="card-header">
      <span class="card-title">🏗️ Vehicle Assembly Building (VAB)</span>
      <span class="sub">Earth Hangar ${earthFleet}/${hangarCap}</span>
    </div>
    <div class="subview-toggle">
      <button class="btn sm ${!isCustomVabUnlocked(state) || vabSub === 'presets' ? 'primary' : ''}" data-action="vab-tab" data-view="presets">Presets &amp; Saved</button>
      ${isCustomVabUnlocked(state)
        ? `<button class="btn sm ${vabSub === 'custom' ? 'primary' : ''}" data-action="vab-tab" data-view="custom">Custom Stack</button>`
        : `<button class="btn sm" disabled title="Unlocks in Era 3 · Lunar Recon & Crew">Custom Stack (Era 3)</button>`}
    </div>

    ${(!isCustomVabUnlocked(state) || vabSub === 'presets') ? (() => {
      const unlockedPresets = [];
      const lockedPresets = [];
      for (const pr of VAB_PRESETS) {
        if (isPresetVisible(state, pr.id)) unlockedPresets.push(pr);
        else lockedPresets.push({ name: pr.name, desc: pr.desc, unlockMission: pr.unlockMission });
      }
      const unlockedAllInOne = [];
      for (const id of ROCKET_ORDER.filter((x) => !['scout_1', 'falcon_r'].includes(x))) {
        const r = ROCKETS[id];
        if (!r || r.buyableOnEarth === false) continue;
        if (isPresetVisible(state, id)) unlockedAllInOne.push({ id, r });
        else lockedPresets.push({ name: r.name, desc: r.desc, unlockMission: r.unlockMission });
      }
      const out = [];
      for (const pr of unlockedPresets) {
        const pe = evaluateModularStack(pr, 0, null, techSet, 1.0);
        const partsList = [VAB_TOPS[pr.topId], VAB_UPPERS[pr.upperId], VAB_CORES[pr.coreId], VAB_SIDES[pr.sideId]];
        const missTech = partsList.find((p) => p.reqTech && !techSet.has(p.reqTech));
        const missPad = partsList.find((p) => p.reqPadLevel && (state.hq.launch_pad || 1) < p.reqPadLevel);
        const can = !missTech && !missPad && earthFleet < hangarCap && state.credits >= pe.totalCost;
        const lockNote = missTech ? ` · Req ${TECHS[missTech.reqTech].name}` : missPad ? ` · Req Pad Lv.${missPad.reqPadLevel}` : earthFleet >= hangarCap ? ' · Hangar Full' : '';
        out.push(`<div class="item-line">
          <div style="min-width:0;">
            <div><strong>${esc(pr.name)}</strong> ${pe.recoverySavings > 0 ? '<span class="tag good">REUSABLE S1</span>' : ''}</div>
            <div class="sub">${esc(pr.desc)} · Δv ${pe.totalDv.toLocaleString()} · TWR ${pe.twr}${lockNote}</div>
          </div>
          <button class="btn sm ${can ? 'primary' : ''}" data-action="assemble-preset" data-id="${esc(pr.id)}" ${can ? '' : 'disabled'}>${fmtMoney(pe.totalCost)}</button>
        </div>`);
      }
      for (const bp of (state.customBlueprints || [])) {
        const be = evaluateModularStack(bp, 0, null, techSet, 1.0);
        if (!be) continue;
        const partsList = [VAB_TOPS[bp.topId], VAB_UPPERS[bp.upperId], VAB_CORES[bp.coreId], VAB_SIDES[bp.sideId]];
        const okParts = partsList.every((p) => p && (!p.reqTech || techSet.has(p.reqTech)) && (!p.reqPadLevel || (state.hq.launch_pad || 1) >= p.reqPadLevel));
        const can = okParts && earthFleet < hangarCap && state.credits >= be.totalCost;
        out.push(`<div class="item-line">
          <div style="min-width:0;">
            <div><strong>📐 ${esc(bp.name)}</strong></div>
            <div class="sub">Δv ${be.totalDv.toLocaleString()} m/s · TWR ${be.twr} · ${FAIRING_NAMES[be.fairingSize]}</div>
          </div>
          <div style="display:flex;gap:4px;">
            <button class="btn sm ${can ? 'primary' : ''}" data-action="assemble-bp" data-id="${esc(bp.id)}" ${can ? '' : 'disabled'}>${fmtMoney(be.totalCost)}</button>
            <button class="btn sm danger" data-action="del-bp" data-id="${esc(bp.id)}">✕</button>
          </div>
        </div>`);
      }
      for (const { id, r } of unlockedAllInOne) {
        const okTech = !r.reqTech || techSet.has(r.reqTech);
        const okPad = (state.hq.launch_pad || 1) >= r.reqPadLevel;
        const canBuy = okTech && okPad && earthFleet < hangarCap && state.credits >= r.cost;
        out.push(`<div class="item-line">
          <div style="min-width:0;">
            <div><strong>${esc(r.name)}</strong> <span class="tag good">ALL-IN-ONE</span></div>
            <div class="sub">${r.maxPayload}t · ${r.crewCap} crew · Isp ${r.isp}${!okTech ? ` · Req ${TECHS[r.reqTech].name}` : !okPad ? ` · Req Pad Lv.${r.reqPadLevel}` : ''}</div>
          </div>
          <button class="btn sm ${canBuy ? 'primary' : ''}" data-action="buy-rocket" data-id="${id}" ${canBuy ? '' : 'disabled'}>${fmtMoney(r.cost)}</button>
        </div>`);
      }
      if (lockedPresets.length > 0) {
        out.push(`<button type="button" class="locked-presets-toggle" data-action="toggle-locked-presets" aria-expanded="${ui.showLockedPresets ? 'true' : 'false'}">
          <span>🔒 Upcoming Presets (${lockedPresets.length}) — Unlock via Missions</span>
          <span>${ui.showLockedPresets ? '▴' : '▾'}</span>
        </button>`);
        if (ui.showLockedPresets) {
          out.push(`<div class="locked-presets-list">${lockedPresets.map((lp) => `
            <div class="item-line locked-preset">
              <div style="min-width:0;">
                <div><strong>🔒 ${esc(lp.name)}</strong></div>
                <div class="sub">Req Mission: "${esc(getMissionTitle(lp.unlockMission))}"</div>
              </div>
            </div>`).join('')}
          </div>`);
        }
      }
      return out.join('');
    })() : `
      <div class="vab-planner-box">
        <div class="grid-2" style="gap:6px;">
          <label class="sub">Target Mission
            <select data-vab="targetKey" style="width:100%;">
              ${vabTargets.map((t) => {
                const locked = t.reqTech && !techSet.has(t.reqTech);
                return `<option value="${t.key}" ${selTarget.key === t.key ? 'selected' : ''}>${t.label} (${t.dv.toLocaleString()} m/s)${locked ? ' [Locked]' : ''}</option>`;
              }).join('')}
            </select>
          </label>
          <label class="sub">Planned Payload
            <select data-vab="payloadKey" style="width:100%;">
              ${vabPayloads.map((p) => {
                const locked = p.reqTech && !techSet.has(p.reqTech);
                return `<option value="${p.key}" ${selPayload.key === p.key ? 'selected' : ''}>${p.label}${locked ? ' [Tech]' : ''}</option>`;
              }).join('')}
            </select>
          </label>
        </div>
        <div class="verdict-bar ${vabVerdictClass}" style="margin-top:6px;">${vabVerdictText}</div>
      ${(() => {
        const twId = selTarget.key.startsWith('mars') ? 'mars' : selTarget.key.startsWith('venus') ? 'venus' : selTarget.key.startsWith('ceres') ? 'ceres' : null;
        if (!twId) return '';
        const tw = getTransferWindow(twId, state.gameDay || 1);
        const twCls = tw.status === 'optimal' ? 'good' : tw.status === 'off_window' ? 'warn' : '';
        return `<div class="row" style="margin-top:4px;"><span class="tag ${twCls}">🪐 ${tw.label}</span>${tw.nextInDays > 0 ? `<span class="sub">Next optimal in ${tw.nextInDays}d</span>` : ''}</div>`;
      })()}
      </div>
      <div class="vab-builder">
        <div class="vab-preview-box">
          <canvas id="vab-preview-canvas" width="90" height="180"></canvas>
          <div class="sub" style="text-align:center;">Live Stack</div>
        </div>
        <div class="vab-selectors">
          <label class="sub">4. Top / Fairing
            <select data-vab="topId" style="width:100%;">
              ${VAB_TOP_ORDER.map((id) => {
                const p = VAB_TOPS[id];
                const ok = (!p.reqTech || techSet.has(p.reqTech)) && (!p.reqPadLevel || (state.hq.launch_pad || 1) >= p.reqPadLevel);
                return `<option value="${id}" ${vab.topId === id ? 'selected' : ''} ${ok ? '' : 'disabled'}>${p.name} (${fmtMoney(p.cost)})${ok ? '' : ' [Locked]'}</option>`;
              }).join('')}
            </select>
          </label>
          <label class="sub">3. Upper Stage
            <select data-vab="upperId" style="width:100%;">
              ${VAB_UPPER_ORDER.map((id) => {
                const p = VAB_UPPERS[id];
                const ok = !p.reqTech || techSet.has(p.reqTech);
                return `<option value="${id}" ${vab.upperId === id ? 'selected' : ''} ${ok ? '' : 'disabled'}>${p.name} (${fmtMoney(p.cost)})${ok ? '' : ' [Locked]'}</option>`;
              }).join('')}
            </select>
          </label>
          <label class="sub">2. Core Booster
            <select data-vab="coreId" style="width:100%;">
              ${VAB_CORE_ORDER.map((id) => {
                const p = VAB_CORES[id];
                const ok = (!p.reqTech || techSet.has(p.reqTech)) && (!p.reqPadLevel || (state.hq.launch_pad || 1) >= p.reqPadLevel);
                return `<option value="${id}" ${vab.coreId === id ? 'selected' : ''} ${ok ? '' : 'disabled'}>${p.name} (${fmtMoney(p.cost)})${ok ? '' : ' [Locked]'}</option>`;
              }).join('')}
            </select>
          </label>
          <label class="sub">1. Strap-Ons
            <select data-vab="sideId" style="width:100%;">
              ${VAB_SIDE_ORDER.map((id) => {
                const p = VAB_SIDES[id];
                const ok = !p.reqTech || techSet.has(p.reqTech);
                return `<option value="${id}" ${vab.sideId === id ? 'selected' : ''} ${ok ? '' : 'disabled'}>${p.name} (${fmtMoney(p.cost)})${ok ? '' : ' [Locked]'}</option>`;
              }).join('')}
            </select>
          </label>
        </div>
      </div>
      <div class="metric-strip">
        <div class="metric-box"><div class="m-label">TWR</div><div class="m-val ${vabEval.minTwrOk ? 'green' : 'red'}">${vabEval.twr}</div></div>
        <div class="metric-box"><div class="m-label">Total Δv</div><div class="m-val cyan">${vabEval.totalDv.toLocaleString()}</div></div>
        <div class="metric-box"><div class="m-label">Payload</div><div class="m-val">${vabEval.maxPayload}t</div></div>
        <div class="metric-box"><div class="m-label">Cost</div><div class="m-val">${fmtMoney(vabEval.totalCost)}</div></div>
      </div>
      <div class="sub">S1 ${vabEval.stage1Dv} + S2 ${vabEval.stage2Dv}${vabEval.craftDv ? ` + Pod ${vabEval.craftDv}` : ''} m/s · Fairing: <strong>${FAIRING_NAMES[vabEval.fairingSize]}</strong>${vabEval.coManifestSize ? ` · Co-Manifest: <strong>Size ${vabEval.coManifestSize === 2 ? 'M' : 'S'}</strong>` : ''}${vabEval.recoverySavings ? ` · Recover: <strong class="green">${fmtMoney(vabEval.recoverySavings)}</strong>` : ''}</div>
      <div class="row">
        <input type="text" id="vab-bp-name" placeholder="Blueprint name..." value="${esc(vab.name || '')}" style="flex:1;min-width:120px;">
        <button class="btn sm" data-action="save-bp">💾 Save</button>
        <button class="btn sm ${canBuildCustom ? 'good' : ''}" data-action="assemble-custom" ${canBuildCustom ? '' : 'disabled'}>Assemble (${fmtMoney(vabEval.totalCost)})</button>
      </div>
    `}
  </div>`);

  return parts.join('');
}

export function renderBaseTab(state, ui) {
  const viewWorld = (ui.selectedWorld === 'map' || ui.selectedWorld === 'flight')
    ? 'earth'
    : worldIdFromLoc(ui.selectedWorld);
  const techSet = getTechSet(state);
  const parts = [];
  const guideHtml = renderTutorialBanner(state, ui);
  if (guideHtml) parts.push(guideHtml);
  const stationUnlocked = isStationViewUnlocked(state, viewWorld);

  // Surface / Orbital Station sub-view toggle
  if (stationUnlocked) {
    const inOrbit = ui.baseSubView === 'station';
    parts.push(`<div class="subview-toggle">
      <button class="btn sm ${!inOrbit ? 'primary' : ''}" data-action="base-subview" data-view="surface">Surface Base</button>
      <button class="btn sm ${inOrbit ? 'primary' : ''}" data-action="base-subview" data-view="station">Orbital Station${state.stations[viewWorld] ? ' ✓' : ''}</button>
    </div>`);
  }

  if (ui.baseSubView === 'station' && stationUnlocked) {
    return parts.join('') + renderStationPanel(state, ui, viewWorld);
  }

  if (viewWorld === 'earth') {
    parts.push(`<div class="card">
      <div class="card-header"><span class="card-title">🌍 Earth HQ Facilities</span></div>
      ${HQ_ORDER.map((id) => {
        const fac = HQ_FACILITIES[id];
        const lvl = state.hq[id] || 1;
        const max = lvl >= fac.maxLevel;
        const cost = max ? 0 : fac.costs[lvl];
        return `<div class="item-line ${ui.focusedFacility === id ? 'item-focus' : ''}" id="hq-fac-${id}">
          <div style="min-width:0;">
            <div><strong>${fac.icon} ${fac.name}</strong> <span class="tag">Lv.${lvl}/${fac.maxLevel}</span></div>
            <div class="sub">${fac.effectLabel(lvl)}</div>
            ${!max ? `<div class="sub good">Next: ${fac.effectLabel(lvl + 1)}</div>` : ''}
          </div>
          ${max
            ? `<span class="tag good">MAX</span>`
            : `<button class="btn sm ${state.credits >= cost ? 'primary' : ''}" data-action="upgrade-hq" data-id="${id}" title="Upgrade to Lv.${lvl + 1}: ${fac.effectLabel(lvl + 1)}" ${state.credits >= cost ? '' : 'disabled'}>Up ${fmtMoney(cost)}</button>`}
        </div>`;
      }).join('')}
    </div>`);

    parts.push(`<div class="card">
      <div class="card-header">
        <span class="card-title">📦 Earth Supply & Export Market</span>
        <button class="btn sm good" data-action="sell-all">Sell All Exports</button>
      </div>
      ${RESOURCE_ORDER.map((id) => {
        const r = RESOURCES[id];
        const locked = r.reqTech && !techSet.has(r.reqTech);
        const have = Math.floor(state.earthInventory[id] || 0);
        if (locked && have === 0) return '';
        if (!r.buyPrice && have === 0) return '';
        const sellP = getEffectiveSellPrice(state, id);
        const trend = state.marketTrends && state.marketTrends[id];
        const trendHtml = trend === 'up' ? ' <span class="green">▲</span>' : trend === 'down' ? ' <span class="amber">▼</span>' : '';
        const fuelCap = id === 'fuel' ? (HQ_FACILITIES.fuel_depot.fuelCap[(state.hq.fuel_depot || 1) - 1] || 90) : null;
        const maxAfford = r.buyPrice ? Math.floor(state.credits / r.buyPrice) : 0;
        const maxBuy = fuelCap !== null ? Math.max(0, Math.min(maxAfford, fuelCap - have)) : maxAfford;
        return `<div class="item-line">
          <div style="min-width:0;">
            <div><strong>${r.icon} ${r.name}</strong> <span class="tag">x${have}${fuelCap !== null ? `/${fuelCap}` : ''}</span></div>
            <div class="sub">${r.buyPrice ? `Buy ${fmtMoney(r.buyPrice)}` : 'Export only'} · Sell ${fmtMoney(sellP)}${trendHtml}${r.scienceYield ? ` +${r.scienceYield}⚗️` : ''}</div>
          </div>
          <div style="display:flex;gap:3px;flex-wrap:wrap;justify-content:flex-end;">
            ${r.buyPrice && !locked ? `<button class="btn sm" data-action="buy-res" data-id="${id}" data-qty="1" ${state.credits < r.buyPrice ? 'disabled' : ''}>+1</button><button class="btn sm" data-action="buy-res" data-id="${id}" data-qty="10" ${state.credits < r.buyPrice * 10 ? 'disabled' : ''}>+10</button>${fuelCap !== null ? `<button class="btn sm" data-action="buy-res" data-id="${id}" data-qty="${Math.max(1, maxBuy)}" ${maxBuy < 1 ? 'disabled' : ''}>Fill</button>` : `<button class="btn sm" data-action="buy-res" data-id="${id}" data-qty="25" ${state.credits < r.buyPrice * 25 ? 'disabled' : ''}>+25</button>`}` : ''}
            ${have > 0 && r.category !== 'supply' ? `<button class="btn sm good" data-action="sell-res" data-id="${id}" data-qty="${have}">Sell All</button>` : ''}
          </div>
        </div>`;
      }).join('')}
    </div>`);

    return parts.join('');
  }

  // Off-world Outpost View with Interactive 7-Plot Terrain Strip
  const world = WORLDS[viewWorld];
  const outpost = state.outposts[viewWorld];
  if (!outpost) {
    return parts.join('') + `<div class="card">
      <div class="card-title">${world.icon} ${world.name} — Unsettled</div>
      <div class="sub">${world.description}</div>
      <div class="sub">Landing ΔV: <strong>${world.landDv.toLocaleString()} m/s</strong> · Return ΔV: <strong>${world.returnDv.toLocaleString()} m/s</strong> · Sunlight: <strong>${Math.round(world.solarFactor * 100)}%</strong></div>
      <button class="btn primary" data-action="plan-to-world" data-id="${viewWorld}">🚀 Plan Landing Mission</button>
    </div>`;
  }

  const pwr = getOutpostPower(state, viewWorld);
  const lsDays = getOutpostLsDays(state, viewWorld);
  const used = getOutpostStorageUsed(outpost);
  const cap = getOutpostStorageCap(outpost);
  const crewCount = getWorldCrew(state, viewWorld, true).length;
  const beds = getOutpostBeds(outpost);
  const ghLvl = (outpost.modules && outpost.modules.greenhouse) || 0;

  const siteBonuses = getCuratedSiteBonuses(viewWorld);
  const bldgMap = outpost.buildings || outpost.modules || {};
  const getBldgLvl = (id) => Math.max(0, Math.floor(Number(bldgMap[id] ?? outpost.modules?.[id] ?? 0) || 0));
  const curMineRes = outpost.mineResource || (world.resources && world.resources[0]) || 'iron_ore';
  const totalMine = getMineRatePerDay(state, viewWorld);
  const labSciRate = getOutpostSciencePerDay(state, viewWorld);
  const synStatuses = getAllOutpostSynergyStatuses(state, viewWorld);
  const activeSynCount = synStatuses.filter((s) => s.active).length;

  parts.push(`<div class="card ${outpost.hibernating ? 'alert' : (pwr.efficiency < 1 || outpost.radWarning) ? 'warn' : ''}">
    <div class="card-header">
      <span class="card-title">${esc(outpost.name)}</span>
      <div style="display:flex;gap:4px;flex-wrap:wrap;">
        ${labSciRate > 0 ? `<span class="tag good">+${labSciRate} SCI/d</span>` : ''}
        ${outpost.radWarning ? '<span class="tag red">RAD BUFFER</span>' : ''}
        ${ghLvl >= 4 ? '<span class="tag good">CLOSED-LOOP</span>' : ''}
        ${outpost.hibernating ? '<span class="tag red">HIBERNATING</span>' : pwr.efficiency < 1 ? `<span class="tag warn">LOW PWR ${Math.round(pwr.efficiency * 100)}%</span>` : '<span class="tag good">NOMINAL</span>'}
      </div>
    </div>
    <div class="metric-strip">
      <div class="metric-box"><div class="m-label">Power</div><div class="m-val ${pwr.gen < pwr.use ? 'amber' : 'green'}">${pwr.gen}/${pwr.use}</div></div>
      <div class="metric-box"><div class="m-label">O2/Food</div><div class="m-val ${lsDays < 3 ? 'red' : 'cyan'}">${Number.isFinite(lsDays) ? lsDays.toFixed(1) + 'd' : '∞'}</div></div>
      <div class="metric-box"><div class="m-label">Storage</div><div class="m-val">${used}/${cap}t</div></div>
      <div class="metric-box"><div class="m-label">Beds</div><div class="m-val ${crewCount > beds ? 'red' : ''}">${crewCount}/${beds}</div></div>
    </div>
    ${siteBonuses.labels.length > 0 ? `<div class="dest-pill-row">${siteBonuses.labels.map((lbl) => `<span class="tag">${esc(lbl)}</span>`).join('')}</div>` : ''}
  </div>`);

  if (outpost.activeExpeditionEvent) {
    parts.push(renderAnomalyEventCard(outpost.activeExpeditionEvent, viewWorld));
  }

  const surfaceBay = renderShipBayCard(state, ui, viewWorld, { context: 'outpost', collapsible: true });
  if (surfaceBay) parts.push(surfaceBay);

  // Colony System Synergies Card
  if (synStatuses.length > 0) {
    parts.push(`<div class="card" id="colony-synergies-card">
      <div class="card-header">
        <span class="card-title">⚡ Colony Synergies</span>
        <span class="tag ${activeSynCount > 0 ? 'good' : ''}">${activeSynCount}/${synStatuses.length} ACTIVE</span>
      </div>
      <div class="synergy-list">
        ${synStatuses.map((syn) => `<div class="synergy-item ${syn.active ? 'active' : 'inactive'}">
          <div style="min-width:0;">
            <div><strong>${syn.icon} ${esc(syn.name)}</strong></div>
            <div class="sub">${esc(syn.desc)}</div>
            ${!syn.active ? `<div class="sub">Req: ${esc(syn.reqText)}</div>` : ''}
          </div>
          <span class="tag ${syn.active ? 'good' : ''}">${syn.active ? 'ACTIVE' : 'LOCKED'}</span>
        </div>`).join('')}
      </div>
    </div>`);
  }

  // Curated Colony Facilities (authoritative on outpost.buildings, mirrored in isometric diorama)
  const isAeroWorld = Boolean(world.cloudStationOnly);
  const isAirlessWorld = isAirlessLowGWorld(world);
  parts.push(`<div class="card" id="colony-facilities-card">
    <div class="card-header">
      <span class="card-title">Colony Facilities</span>
      <span class="sub">Tap diorama or upgrade below</span>
    </div>
    ${MODULE_ORDER.map((modId) => {
      const m = OUTPOST_MODULES[modId];
      if (!m) return '';
      if (m.airlessOnly && !isAirlessWorld) return '';
      if (m.aerostatOnly && !isAeroWorld) return '';
      const lvl = getBldgLvl(modId);
      const locked = m.reqTech && !techSet.has(m.reqTech) && state.mode !== 'sandbox';
      const max = lvl >= m.maxLevel;
      const mult = lvl === 0 ? 1 : lvl;
      const costStr = Object.entries(m.cost).map(([k, v]) => `${v * mult}${RESOURCES[k].icon}`).join('+');
      const canAfford = !locked && !max && Object.entries(m.cost).every(([k, v]) => (outpost.inventory[k] || 0) >= v * mult);
      const isFocused = ui.selectedBuildingId === modId;
      return `<div class="item-line ${isFocused ? 'item-focus' : ''}" id="colony-mod-${modId}" style="flex-direction:column;align-items:stretch;gap:5px;">
        <div class="row">
          <div style="min-width:0;flex:1 1 160px;">
            <div><strong>${m.icon} ${esc(m.name)}</strong> <span class="tag ${lvl > 0 ? 'good' : ''}">Lv.${lvl}/${m.maxLevel}</span></div>
            <div class="sub">${esc(m.desc)}</div>
            ${!max && !locked ? `<div class="sub">Cost: <strong>${costStr}</strong></div>` : locked ? `<div class="sub amber">Requires ${esc(TECHS[m.reqTech]?.name || m.reqTech)}</div>` : ''}
          </div>
          <div style="display:flex;gap:4px;align-items:center;flex-shrink:0;">
            ${lvl > 0 && modId !== 'landing_pad' ? `<button class="btn sm danger" data-action="demolish-outpost-mod" data-world="${viewWorld}" data-id="${modId}" title="Demolish for partial kit refund">✕</button>` : ''}
            ${max
              ? '<span class="tag good">MAX</span>'
              : `<button class="btn sm ${canAfford ? 'primary' : ''}" data-action="build-outpost-mod" data-world="${viewWorld}" data-id="${modId}" ${canAfford ? '' : 'disabled'}>${lvl === 0 ? 'Build' : 'Up'}</button>`}
          </div>
        </div>
        ${modId === 'mine_rig' && lvl >= 1 ? `<div class="row" style="justify-content:flex-start;padding-top:4px;border-top:1px solid rgba(38,63,89,0.55);">
          <span class="sub"><strong>Extracting (+${totalMine}/d):</strong></span>
          ${world.resources.map((resId) => {
            const r = RESOURCES[resId];
            if (!r) return '';
            const active = curMineRes === resId;
            return `<button class="btn sm ${active ? 'primary' : ''}" data-action="set-outpost-mine" data-world="${viewWorld}" data-res="${resId}">${r.icon} ${esc(r.name)}</button>`;
          }).join('')}
        </div>` : ''}
      </div>`;
    }).join('')}
  </div>`);

  // Artemis LTV Rover Bay & Surface Expeditions right in Base Tab
  parts.push(renderRoverAndExpeditionsCard(state, viewWorld));

  // Crafting & ISRU Queue
  const hasCraft = getBldgLvl('refinery') > 0 || getBldgLvl('sabatier_plant') > 0 || getBldgLvl('greenhouse') > 0;
  if (hasCraft) {
    parts.push(`<div class="card">
      <div class="card-header"><span class="card-title">Refinery &amp; ISRU</span></div>
      ${outpost.craftQueue.length > 0 ? outpost.craftQueue.map((q, i) => `
        <div class="item-line" style="flex-direction:column;align-items:stretch;">
          <div class="row"><span class="sub">${i === 0 ? 'Active:' : 'Queued:'} <strong>${RECIPES[q.recipeId].name}</strong></span><span class="sub">${Math.round(q.progress * 100)}%</span></div>
          ${i === 0 ? `<div class="bar"><span style="width:${Math.round(q.progress * 100)}%"></span></div>` : ''}
        </div>
      `).join('') : '<div class="sub">Queue idle.</div>'}
      <div class="grid-2">
        ${RECIPE_ORDER.map((recId) => {
          const rec = RECIPES[recId];
          if (!(getBldgLvl(rec.reqModule) >= 1)) return '';
          if (rec.reqTech && !techSet.has(rec.reqTech)) return '';
          const canCraft = Object.entries(rec.inputs).every(([k, v]) => (outpost.inventory[k] || 0) >= v);
          const inStr = Object.entries(rec.inputs).map(([k, v]) => `${v}${RESOURCES[k].icon}`).join('+');
          const outStr = Object.entries(rec.outputs).map(([k, v]) => `${v}${RESOURCES[k].icon}`).join('+');
          return `<button class="choice-btn" data-action="craft" data-world="${viewWorld}" data-id="${recId}" ${canCraft ? '' : 'disabled'}><span class="choice-title">${rec.name}</span><span class="choice-sub">${inStr} → ${outStr} (${rec.durationDays}d)</span></button>`;
        }).join('')}
      </div>
    </div>`);
  }

  // Outpost Stockpile
  const invEntries = Object.entries(outpost.inventory || {}).filter(([, q]) => q >= 0.1);
  parts.push(`<div class="card">
    <div class="card-header"><span class="card-title">Outpost Stockpile</span></div>
    ${invEntries.length === 0 ? '<div class="sub">Empty. Send a supply flight!</div>' : `<div class="grid-2">
      ${invEntries.map(([resId, qty]) => {
        const r = RESOURCES[resId];
        return r ? `<div class="item-line"><span>${r.icon} ${r.name}</span><strong>${fmtInvQty(resId, qty)}</strong></div>` : '';
      }).join('')}
    </div>`}
  </div>`);

  return parts.join('');
}

function renderAnomalyEventCard(ev, worldId) {
  if (!ev || !Array.isArray(ev.choices)) return '';
  return `<div class="card anomaly-card" id="expedition-event-card">
    <div class="card-header">
      <span class="card-title">🧭 Field Anomaly: ${esc(ev.title)}</span>
      <span class="tag warn">ACTION REQ</span>
    </div>
    <div class="sub">${esc(ev.desc)}</div>
    <div style="display:flex;flex-direction:column;gap:5px;">
      ${ev.choices.map((c) => `<button type="button" class="choice-btn" data-action="resolve-exp-event" data-world="${worldId}" data-choice="${esc(c.id)}">
        <span class="choice-title">${esc(c.label)}</span>
        <span class="choice-sub">${esc(c.desc)}</span>
      </button>`).join('')}
    </div>
  </div>`;
}

function renderRoverAndExpeditionsCard(state, viewWorld) {
  const outpost = state.outposts && state.outposts[viewWorld];
  const world = WORLDS[viewWorld];
  if (!outpost || !world) return '';
  const discovered = state.discoveredSites[viewWorld] || [];
  const sampled = (state.sampledSites && state.sampledSites[viewWorld]) || [];
  const activeExps = state.expeditions.filter((e) => e.worldId === viewWorld);
  const idleCrew = state.astronauts.filter((a) => a.location === viewWorld && a.status === 'idle');
  const roversParked = Math.floor(outpost.inventory.rover_unit || 0);
  const roversInField = activeExps.filter((e) => e.usedRover).length;
  const hasAnyRover = roversParked + roversInField >= 1;
  const rLvl = Math.max(1, Math.min(3, Math.floor(Number(outpost.roverLevel) || 1)));
  const curTier = ROVER_TIERS[rLvl] || ROVER_TIERS[1];
  const nextTier = rLvl < 3 ? ROVER_TIERS[rLvl + 1] : null;
  const canUpgradeRover = Boolean(
    hasAnyRover && nextTier &&
    state.credits >= (nextTier.credits || 0) &&
    Object.entries(nextTier.cost || {}).every(([k, v]) => (outpost.inventory[k] || 0) >= v)
  );
  const nextCostParts = nextTier
    ? [
        nextTier.credits ? fmtMoney(nextTier.credits) : '',
        ...Object.entries(nextTier.cost || {}).map(([k, v]) => `${v}${RESOURCES[k]?.icon || k}`),
      ].filter(Boolean).join(' + ')
    : '';

  return `<div class="card" id="rover-expeditions-card">
    <div class="card-header">
      <span class="card-title">🛞 ${esc(curTier.name)} &amp; Expeditions</span>
      <span class="tag ${hasAnyRover ? 'good' : ''}">${roversParked} Ready${roversInField > 0 ? ` · ${roversInField} Out` : ''}</span>
    </div>
    ${hasAnyRover ? `<div class="item-line">
      <div style="min-width:0;">
        <div><strong>Rover Bay Tier: ${esc(curTier.shortName)}</strong></div>
        <div class="sub">${esc(curTier.desc)}${nextTier ? ` · Next (${esc(nextTier.shortName)}): ${nextCostParts}` : ''}</div>
      </div>
      ${nextTier
        ? `<button class="btn sm ${canUpgradeRover ? 'primary' : ''}" data-action="upgrade-rover" data-world="${viewWorld}" ${canUpgradeRover ? '' : 'disabled'}>Up ${esc(nextTier.shortName)}</button>`
        : '<span class="tag good">MAX Mk.III</span>'}
    </div>` : `<div class="sub">Ship a <strong>Surface Rover</strong> from Earth Market to unlock ${esc(curTier.shortName)}→Mk.III rover upgrades &amp; deep-crater sites.</div>`}
    ${activeExps.map((exp) => `
      <div class="item-line" style="flex-direction:column;align-items:stretch;">
        <div class="row"><strong>${esc(exp.siteName)}${exp.usedRover ? ` (${esc((ROVER_TIERS[exp.roverLevel || rLvl] || curTier).shortName)})` : ''}</strong><span class="sub">${Math.round(exp.progress * 100)}%</span></div>
        <div class="bar amber"><span style="width:${Math.round(exp.progress * 100)}%"></span></div>
      </div>
    `).join('')}
    ${discovered.length === 0 ? `<div class="sub">No sites discovered yet. Deploy a Recon Sat &amp; scan ${esc(world.shortName)} from the Missions tab!</div>` : discovered.map((siteId) => {
      const site = (world.scanSites || []).find((s) => s.id === siteId);
      if (!site) return '';
      const isActive = activeExps.some((e) => e.siteId === siteId);
      const isSampled = sampled.includes(siteId);
      const canFoot = !isActive && !site.roverRequired && idleCrew.length > 0;
      const canRover = !isActive && roversParked > 0 && idleCrew.length > 0;
      return `<div class="item-line">
        <div style="min-width:0;">
          <div><strong>${esc(site.name)}</strong> ${site.roverRequired ? '<span class="tag warn">ROVER REQ</span>' : ''} ${isSampled ? '<span class="tag">SAMPLED</span>' : ''}</div>
          <div class="sub">${isSampled ? 'Repeat survey: 50% ore + 4⚗️' : `First run: ${site.samples} 🧪 + ore`} · ${site.durationDays}d</div>
        </div>
        <div style="display:flex;gap:4px;">
          ${!site.roverRequired ? `<button class="btn sm ${canFoot ? 'primary' : ''}" data-action="expedition" data-world="${viewWorld}" data-site="${site.id}" data-rover="0" ${canFoot ? '' : 'disabled'}>Foot</button>` : ''}
          <button class="btn sm ${canRover ? 'good' : ''}" data-action="expedition" data-world="${viewWorld}" data-site="${site.id}" data-rover="1" ${canRover ? '' : 'disabled'}>🛞 ${esc(curTier.shortName)}</button>
        </div>
      </div>`;
    }).join('')}
  </div>`;
}

function renderStationPanel(state, ui, worldId) {
  const w = WORLDS[worldId];
  const st = state.stations && state.stations[worldId];
  if (!st) {
    return `<div class="card">
      <div class="card-title">🛰️ No Orbital Station at ${w.shortName}</div>
      <div class="sub">Deploy an Orbital Station Core (${fmtMoney(STATION_CORE_COST.credits)}, ${STATION_CORE_COST.mass}t) to establish a fuel depot, Zero-G lab & staging hub for two-stage interplanetary hops!</div>
      <button class="btn primary" data-action="plan-station-core" data-id="${worldId}">🚀 Plan Station Core Launch</button>
    </div>`;
  }

  const fuelCap = getStationFuelCap(st);
  const berths = getStationBerths(st);
  const beds = getStationBeds(st);
  const docked = state.rockets.filter((r) => r.location === `station:${worldId}` && r.status !== 'flying');
  const crew = getStationCrew(state, worldId);
  const sciRate = getStationSciencePerDay(state, worldId);
  const tourismRate = getStationTourismPerDay(state, worldId);
  const hasDrydock = (st.modules.drydock || 0) >= 1;

  const parts = [`<div class="card highlight">
    <div class="card-header">
      <span class="card-title">🛰️ ${esc(st.name)}</span>
      <div style="display:flex;gap:4px;align-items:center;flex-wrap:wrap;">
        <span class="tag good">+${sciRate} SCI/d</span>
        ${tourismRate > 0 ? `<span class="tag good">+${fmtMoney(tourismRate)}/d 🏨</span>` : ''}
        <button class="btn sm primary" data-action="plan-station-module" data-world="${worldId}">+ Launch Module</button>
      </div>
    </div>
    <div class="metric-strip">
      <div class="metric-box"><div class="m-label">Fuel Depot</div><div class="m-val cyan">${Math.floor(st.fuel || 0)}/${fuelCap}</div></div>
      <div class="metric-box"><div class="m-label">Berths</div><div class="m-val">${docked.length}/${berths}</div></div>
      <div class="metric-box"><div class="m-label">Crew Beds</div><div class="m-val">${crew.length}/${beds}</div></div>
      <div class="metric-box"><div class="m-label">Drydock</div><div class="m-val ${hasDrydock ? 'green' : ''}">${hasDrydock ? 'ONLINE' : 'NONE'}</div></div>
    </div>
    <div class="row" style="justify-content:flex-start;">
      <span class="tag">PPE Solar: ${st.modules.ppe_solar || 0}</span>
      <span class="tag">HALO Berths: ${st.modules.docking_hub || 1}</span>
      <span class="tag">Cryo Pods: ${st.modules.cryo_tank || 1}</span>
      <span class="tag">Labs: ${st.modules.zero_g_lab || 0}</span>
      <span class="tag">Hab Ring: ${st.modules.hab_ring || 0}</span>
      ${(st.modules.space_hotel || 0) > 0 ? `<span class="tag good">Space Hotel: ${st.modules.space_hotel}</span>` : ''}
    </div>
  </div>`];

  // Interactive Docked Ship Bay (board/transfer crew, load/unload cargo & alloys, refuel/offload, auto-routes & launch!)
  const stationBay = renderShipBayCard(state, ui, `station:${worldId}`, {
    context: 'station',
    collapsible: true,
    berths,
  });
  if (stationBay) parts.push(stationBay);

  // Orbital Shipyard Card (Vacuum-Only Interplanetary Vessels!)
  parts.push(`<div class="card ${hasDrydock ? 'ready' : ''}">
    <div class="card-header">
      <span class="card-title">🛸 Orbital Shipyard (Zero-G)</span>
      ${hasDrydock ? '<span class="tag good">ACTIVE + TUG</span>' : '<span class="tag warn">NEEDS SPACEDOCK (FAIRING L)</span>'}
    </div>
    ${!hasDrydock
      ? `<div class="sub">Berth a <strong>PPE Solar Truss</strong> + <strong>Orbital Spacedock Truss</strong> (Fairing L, requires Heavy Ship + Pad Lv.2) to build vacuum-only cruisers from Moon/Phobos alloys!</div>
         <button class="btn sm primary" data-action="plan-station-module" data-world="${worldId}">🚀 Launch Station Module</button>`
      : `<div class="grid-2">
          ${SHIPYARD_VESSEL_ORDER.map((vId) => {
            const v = ROCKETS[vId];
            const costStr = Object.entries(v.shipyardBuild).map(([k, n]) => `${n}${RESOURCES[k].icon}`).join('+');
            const can = Object.entries(v.shipyardBuild).every(([k, n]) => (st.inventory[k] || 0) >= n);
            return `<button class="choice-btn" data-action="build-shipyard" data-world="${worldId}" data-id="${vId}" ${can ? '' : 'disabled'}>
              <span class="choice-title">${v.name}</span>
              <span class="choice-sub">Isp ${v.isp} · ${v.maxPayload}t · ${v.crewCap} crew<br>Cost: ${costStr}</span>
            </button>`;
          }).join('')}
        </div>`}
  </div>`);

  // Station Stockpile (shows alloys & samples waiting in orbit)
  const stInv = Object.entries(st.inventory || {}).filter(([, q]) => q >= 0.1);
  if (stInv.length > 0) {
    parts.push(`<div class="card">
      <div class="card-header"><span class="card-title">📦 Station Stockpile</span></div>
      <div class="grid-2">
        ${stInv.map(([k, q]) => RESOURCES[k] ? `<div class="item-line"><span>${RESOURCES[k].icon} ${RESOURCES[k].name}</span><strong>${fmtInvQty(k, q)}</strong></div>` : '').join('')}
      </div>
    </div>`);
  }

  if (crew.length > 0) {
    parts.push(`<div class="card">
      <div class="card-header"><span class="card-title">👩‍🚀 Aboard ${esc(st.name)} (${crew.length}/${beds})</span></div>
      <div class="row" style="justify-content:flex-start;">
        ${crew.map((a) => {
          const ship = getParkedRocketForAstronaut(state, a.id);
          return `<span class="tag">${ASTRONAUT_ROLES[a.role].icon} ${esc(a.name)}${ship ? ` · 🚀 ${esc(ship.name)}` : ''}</span>`;
        }).join('')}
      </div>
    </div>`);
  }

  const refitKeys = ['ppe_solar', 'docking_hub', 'cryo_tank', 'zero_g_lab', 'centrifuge', 'drydock', 'space_hotel'];
  parts.push(`<div class="card">
    <div class="card-header"><span class="card-title">Station Segments &amp; Interior Refits</span></div>
    <div class="sub">Launch new segments via VAB fairing or co-manifest. Refit berthed segments in orbit for +15% efficiency per tier.</div>
    ${refitKeys.map((modId) => {
      const m = STATION_REFITS[modId];
      if (!m) return '';
      const berthed = Math.floor(st.modules[modId] || 0);
      if (berthed < 1) {
        return `<div class="item-line">
          <div style="min-width:0;">
            <div><strong>${m.icon} ${esc(m.name)}</strong> <span class="tag warn">Not Berthed</span></div>
            <div class="sub">${esc(m.desc)}</div>
          </div>
          <button class="btn sm primary" data-action="plan-station-module" data-world="${worldId}">+ Launch</button>
        </div>`;
      }
      const refitLvl = Math.floor((st.refits && st.refits[modId]) || 0);
      const costInfo = getStationRefitCost(state, worldId, modId);
      const isMax = !costInfo || refitLvl >= (m.maxLevel || 2);
      const can = !isMax && state.credits >= costInfo.credits;
      return `<div class="item-line">
        <div style="min-width:0;">
          <div><strong>${m.icon} ${esc(m.name)}</strong> <span class="tag good">Berthed ×${berthed}</span> <span class="tag">Mk.${refitLvl}/${m.maxLevel || 2}</span></div>
          <div class="sub">${esc(m.desc)}${!isMax && costInfo.usesKit ? ' · Uses 1 Module Kit' : ''}</div>
        </div>
        ${isMax ? '<span class="tag good">MAX</span>' : `<button class="btn sm ${can ? 'primary' : ''}" data-action="refit-station" data-world="${worldId}" data-id="${modId}" ${can ? '' : 'disabled'}>Refit ${fmtMoney(costInfo.credits)}</button>`}
      </div>`;
    }).join('')}
  </div>`);

  return parts.join('');
}

export function renderCrewTab(state, ui) {
  const viewWorld = (ui.selectedWorld === 'map' || ui.selectedWorld === 'flight')
    ? 'earth'
    : worldIdFromLoc(ui.selectedWorld);
  const crewCap = getHqCapacity(state, 'astronaut_center');
  const perks = getAgencyStaffPerks(state);
  const parts = [];
  const guideHtml = renderTutorialBanner(state, ui);
  if (guideHtml) parts.push(guideHtml);

  // Agency Perks Summary Card (Kerbal-style unlocked features!)
  const perkChips = [];
  if (perks.maxPilot >= 2) perkChips.push(`<span class="tag good">🕹️ Auto-Pilot (Lv.${perks.maxPilot})</span>`);
  if (perks.launchFuelMult < 1) perkChips.push(`<span class="tag good">⛽ Transfers -${Math.round((1 - perks.launchFuelMult) * 100)}%</span>`);
  if (perks.refurbSpeedMult > 1) perkChips.push(`<span class="tag good">🔧 Refurb +${Math.round((perks.refurbSpeedMult - 1) * 100)}%</span>`);
  if (perks.shipyardCostMult < 1) perkChips.push(`<span class="tag good">🏗️ Shipyard -15%</span>`);
  if (perks.sampleScienceMult > 1) perkChips.push(`<span class="tag good">🧪 Samples +${Math.round((perks.sampleScienceMult - 1) * 100)}%</span>`);
  if (perks.scanSpeedMult > 1) perkChips.push(`<span class="tag good">📡 Scans +${Math.round((perks.scanSpeedMult - 1) * 100)}%</span>`);
  if (perks.maxDirector >= 1) perkChips.push(`<span class="tag good">🎯 Auto-Routes & Pay +${Math.round((perks.contractPayMult - 1) * 100)}%</span>`);
  if (perks.refurbCostMult < 1) perkChips.push(`<span class="tag good">💸 Refurb -${Math.round((1 - perks.refurbCostMult) * 100)}%</span>`);
  if (perks.lifeSupportBurnMult < 1) perkChips.push(`<span class="tag good">🩺 Life Support -${Math.round((1 - perks.lifeSupportBurnMult) * 100)}%</span>`);
  parts.push(`<div class="card">
    <div class="card-header"><span class="card-title">⭐ Agency Staff Perks</span><span class="sub">${state.astronauts.length}/${crewCap} Roster</span></div>
    ${perkChips.length === 0 ? '<div class="sub">Promote staff or hire a Commander to unlock agency-wide perks.</div>' : `<div class="row" style="justify-content:flex-start;flex-wrap:wrap;gap:4px;">${perkChips.join('')}</div>`}
  </div>`);

  if (viewWorld === 'earth') {
    const pool = state.recruitPool || [];
    const roles = Object.values(ASTRONAUT_ROLES);
    parts.push(`<div class="card">
      <div class="card-header">
        <span class="card-title">🧑‍🚀 Recruitment Pool (${state.astronauts.length}/${crewCap})</span>
        <button class="btn sm" data-action="refresh-pool" ${state.credits >= 2500 ? '' : 'disabled'}>🔄 Refresh ($2.5k)</button>
      </div>
      <div class="sub" style="margin-bottom:6px;">Rotates every 15 SOLs. Pool offers varied rare traits; Direct Hire below always grants Methodical.</div>
      ${pool.length === 0 ? '<div class="sub">Pool empty — refresh or wait for next rotation.</div>' : pool.map((cand) => {
        const rDef = ASTRONAUT_ROLES[cand.role] || ASTRONAUT_ROLES.engineer;
        const tr = CREW_TRAITS[cand.trait] || CREW_TRAITS.methodical;
        const can = state.astronauts.length < crewCap && state.credits >= cand.cost;
        return `<div class="item-line">
          <div style="min-width:0;">
            <div><strong>${esc(cand.name)}</strong> <span class="tag">${rDef.icon} ${rDef.name}</span> <span class="tag good">${tr.icon} ${tr.name}</span></div>
            <div class="sub">${rDef.bonus} · ${tr.desc}</div>
          </div>
          <button class="btn sm ${can ? 'primary' : ''}" data-action="hire-astro" data-role="${cand.id}" ${can ? '' : 'disabled'}>${fmtMoney(cand.cost)}</button>
        </div>`;
      }).join('')}
      <div class="card-header" style="margin-top:8px;">
        <span class="card-title">Direct Role Hire</span>
      </div>
      <div class="grid-2">
        ${roles.map((role) => `
          <button class="choice-btn" data-action="hire-astro" data-role="${role.id}" ${state.astronauts.length < crewCap && state.credits >= role.hireCost ? '' : 'disabled'}>
            <span class="choice-title">${role.icon} ${role.name} (${fmtMoney(role.hireCost)})</span>
            <span class="choice-sub">${role.bonus}</span>
          </button>
        `).join('')}
      </div>
    </div>`);
  }

  const list = viewWorld === 'earth'
    ? state.astronauts
    : state.astronauts.filter((a) => worldIdFromLoc(a.location) === viewWorld);
  parts.push(`<div class="card">
    <div class="card-header">
      <span class="card-title">👩‍🚀 ${viewWorld === 'earth' ? 'All Agency Staff' : `${WORLDS[viewWorld].shortName} Crew`}</span>
      ${viewWorld !== 'earth' ? `<button class="btn sm primary" data-action="go-earth">🌍 Recruit on Earth</button>` : ''}
    </div>
    ${list.length === 0 ? '<div class="sub">No crew stationed here.</div>' : list.map((a) => {
      const role = ASTRONAUT_ROLES[a.role] || ASTRONAUT_ROLES.engineer;
      const tr = CREW_TRAITS[a.trait] || CREW_TRAITS.methodical;
      const lv = getStaffLevel(a);
      const stars = getStaffStars(lv);
      const xp = a.xp || 0;
      const nextXp = lv < 5 ? STAFF_LEVEL_XP[lv] : STAFF_LEVEL_XP[4];
      const trainCost = lv < 5 ? STAFF_TRAIN_COST[lv] : 0;
      const acadOk = lv < 2 || (state.hq.astronaut_center || 1) >= 2;
      const canTrain = a.status === 'idle' && lv < 5 && acadOk && state.credits >= trainCost;
      const fat = Math.round(a.fatigue || 0);
      const fatTag = fat >= 86 ? '<span class="tag warn">BURNED OUT</span>' : fat >= 61 ? '<span class="tag warn">TIRED</span>' : '<span class="tag good">FRESH</span>';
      const fatColor = fat >= 86 ? 'var(--red)' : fat >= 61 ? 'var(--amber)' : 'var(--green)';
      const seatedShip = getParkedRocketForAstronaut(state, a.id);
      return `<div class="item-line" style="flex-direction:column;align-items:stretch;gap:4px;">
        <div class="row">
          <span><strong>${esc(a.name)}</strong> <span class="tag">${role.icon} ${role.name}</span> <span class="tag good">${stars} Lv.${lv}</span>${seatedShip ? ` <span class="tag">🚀 ${esc(seatedShip.name)}</span>` : ''}</span>
          <span class="sub">${WORLDS[worldIdFromLoc(a.location)].icon} ${locLabel(a.location)} · ${seatedShip ? 'ABOARD SHIP' : a.status.toUpperCase()}</span>
        </div>
        <div class="sub">${tr.icon} <strong>${tr.name}</strong> · ${role.unlocks ? role.unlocks[lv - 1] : role.bonus} · XP ${xp}${lv < 5 ? `/${nextXp}` : ' (MAX)'}</div>
        <div class="row" style="gap:6px;align-items:center;">
          <span class="sub" style="white-space:nowrap;">Fatigue ${fat}% ${fatTag}</span>
          <div class="bar" style="flex:1;min-width:60px;"><span style="width:${fat}%;background:${fatColor};"></span></div>
          ${a.location === 'earth' && a.status === 'idle' && fat > 0 ? '<span class="sub good">R&R</span>' : ''}
          ${seatedShip ? `<button class="btn sm" data-action="ship-crew-toggle" data-rocket="${esc(seatedShip.id)}" data-id="${esc(a.id)}">Step Out</button>` : ''}
        </div>
        <div class="row" style="justify-content:space-between;gap:6px;">
          ${a.location !== 'earth' && !isStationLoc(a.location) && a.status === 'idle' ? `
            <div style="display:flex;gap:4px;flex-wrap:wrap;">
              ${Object.values(ASTRONAUT_JOBS).map((j) => `
                <button class="btn sm ${!seatedShip && a.job === j.id ? 'primary' : ''}" data-action="set-job" data-id="${a.id}" data-job="${j.id}">${j.icon} ${j.name}</button>
              `).join('')}
            </div>
          ` : '<span class="sub"></span>'}
          ${lv < 5 ? `<button class="btn sm ${canTrain ? 'primary' : ''}" data-action="train-astro" data-id="${a.id}" ${canTrain ? '' : 'disabled'}>${acadOk ? `🎓 Train Lv.${lv + 1} (${fmtMoney(trainCost)})` : 'Req Academy Lv.2'}</button>` : '<span class="tag good">MAX RANK</span>'}
        </div>
      </div>`;
    }).join('')}
  </div>`);

  if (viewWorld !== 'earth' && state.outposts[viewWorld]) {
    if (state.outposts[viewWorld].activeExpeditionEvent) {
      parts.push(renderAnomalyEventCard(state.outposts[viewWorld].activeExpeditionEvent, viewWorld));
    }
    parts.push(renderRoverAndExpeditionsCard(state, viewWorld));
  }

  return parts.join('');
}

export function renderMissionsTab(state, ui) {
  const parts = [];
  const techSet = getTechSet(state);
  const guideHtml = renderTutorialBanner(state, ui);
  const guideExpanded = Boolean(guideHtml && !(state.tutorial && state.tutorial.minimized));
  if (guideHtml) parts.push(guideHtml);

  const nextMilestone = state.activeContracts.find((c) => !c.repeatable);
  if (nextMilestone && !guideExpanded) {
    const msUnlocks = getMissionUnlockLabels(nextMilestone.id);
    parts.push(`<div class="card checklist">
      <div class="card-header">
        <span class="card-title">📋 Mission Director Next Step</span>
        ${nextMilestone.ready ? '<span class="tag good">READY!</span>' : '<span class="tag">ACTIVE</span>'}
      </div>
      <div><strong>${esc(nextMilestone.title)}</strong></div>
      <div class="sub">${esc(nextMilestone.desc)}</div>
      ${msUnlocks.length > 0 ? `<div class="row" style="justify-content:flex-start;"><span class="tag">🔓 Unlocks: ${esc(msUnlocks.join(', '))}</span></div>` : ''}
      <div class="row">
        <span class="sub">Reward: <strong class="cyan">${fmtMoney(nextMilestone.rewardCredits)}</strong> + <strong class="green">${nextMilestone.rewardScience} ⚗️</strong></span>
        ${nextMilestone.ready ? `<button class="btn sm good" data-action="claim-contract" data-id="${nextMilestone.id}">Claim Reward!</button>` : ''}
      </div>
    </div>`);
  }

  const trophyWall = getTrophyWallSummary(state);
  parts.push(`<div class="card">
    <div class="card-header">
      <span class="card-title">📜 Active Contracts</span>
      <button class="btn sm" data-action="open-trophies" title="View Agency Trophies &amp; Telemetry">★ Trophies (${trophyWall.unlockedCount}/${trophyWall.totalCount})</button>
    </div>
    ${state.activeContracts.map((c) => {
      const unlocks = c.repeatable ? [] : getMissionUnlockLabels(c.id);
      return `<div class="item-line ${c.ready ? 'ready' : ''}" style="flex-direction:column;align-items:stretch;">
        <div class="row">
          <strong>${esc(c.title)}</strong>
          <span class="tag ${c.repeatable ? '' : 'good'}">${c.repeatable ? 'COMMERCIAL' : 'MILESTONE'}</span>
        </div>
        <div class="sub">${esc(c.desc)}</div>
        ${unlocks.length > 0 ? `<div class="row" style="justify-content:flex-start;"><span class="tag">🔓 Unlocks: ${esc(unlocks.join(', '))}</span></div>` : ''}
        <div class="row">
          <span class="sub">${fmtMoney(c.rewardCredits)} + ${c.rewardScience} ⚗️</span>
          ${c.ready ? `<button class="btn sm good" data-action="claim-contract" data-id="${c.id}">Claim Reward!</button>` : '<span class="sub">In Progress</span>'}
        </div>
      </div>`;
    }).join('')}
  </div>`);

  parts.push(`<div class="card">
    <div class="card-header"><span class="card-title">Orbital Satellites &amp; Surface Scans</span></div>
    ${WORLD_ORDER.filter((id) => id !== 'earth' && isWorldVisible(state, id) && isWorldUnlocked(id, techSet)).map((wId) => {
      const w = WORLDS[wId];
      const hasRecon = state.satellites.some((s) => s.worldId === wId && s.lifeRemaining > 0 && SATELLITES[s.typeId].scanPower > 0);
      const scan = state.activeScans[wId];
      const discCount = (state.discoveredSites[wId] || []).length;
      const totalSites = (w.scanSites || []).length;
      return `<div class="item-line">
        <div>
          <strong>${w.icon} ${w.shortName}</strong> <span class="sub">${discCount}/${totalSites} sites found</span>
          ${scan ? `<div class="bar" style="width:120px;margin-top:4px;"><span style="width:${Math.round(scan.progress * 100)}%"></span></div>` : ''}
        </div>
        ${scan
          ? `<span class="tag">${Math.round(scan.progress * 100)}%</span>`
          : `<button class="btn sm ${hasRecon ? 'primary' : ''}" data-action="scan-world" data-id="${wId}" ${hasRecon ? '' : 'disabled'}>${hasRecon ? 'Scan Surface' : 'Need Recon Sat'}</button>`}
      </div>`;
    }).join('')}
    ${state.satellites.length === 0 ? '<div class="sub">No satellites in orbit yet. Launch one from the Launch tab!</div>' : state.satellites.map((sat) => {
      const def = SATELLITES[sat.typeId];
      return `<div class="item-line">
        <div><strong>${def.icon} ${esc(sat.name)}</strong> <span class="sub">${WORLDS[sat.worldId].shortName}</span></div>
        <span class="sub">${Math.ceil(sat.lifeRemaining)}d left</span>
      </div>`;
    }).join('')}
  </div>`);

  return parts.join('');
}

export function renderTechTab(state, ui) {
  const parts = [];
  const techSet = getTechSet(state);
  const era = getAgencyEra(state);
  const eraMeta = getEraMeta(era);
  const guideHtml = renderTutorialBanner(state, ui);
  if (guideHtml) parts.push(guideHtml);

  let visibleCount = 0;
  for (const branch of TECH_BRANCHES) {
    const nodes = TECH_ORDER.filter((id) => TECHS[id].branch === branch.id && isTechVisible(state, id));
    if (nodes.length === 0) continue;
    visibleCount += nodes.length;
    parts.push(`<div class="card">
      <div class="card-header"><span class="card-title">${branch.icon} ${branch.name}</span><span class="tag">${esc(eraMeta.shortName)}</span></div>
      ${nodes.map((id) => {
        const t = TECHS[id];
        const done = techSet.has(id);
        const reqsMet = t.requires.every((r) => techSet.has(r));
        const canBuy = !done && reqsMet && state.science >= t.cost;
        return `<div class="item-line ${done ? 'ready' : ''}">
          <div style="min-width:0;">
            <div><strong>${t.icon} ${t.name}</strong> ${done ? '<span class="tag good">DONE</span>' : ''}</div>
            <div class="sub">${t.desc}${!done && !reqsMet ? ` · Req: ${t.requires.map((r) => TECHS[r].name).join(', ')}` : ''}</div>
          </div>
          ${done ? '' : `<button class="btn sm ${canBuy ? 'primary' : ''}" data-action="unlock-tech" data-id="${id}" ${canBuy ? '' : 'disabled'}>${t.cost} SCI</button>`}
        </div>`;
      }).join('')}
    </div>`);
  }
  if (visibleCount < TECH_ORDER.length) {
    parts.push(`<div class="card"><div class="sub">More research branches reveal as you unlock prerequisites (${visibleCount}/${TECH_ORDER.length} visible).</div></div>`);
  }

  const grantEligible = isEmergencyGrantEligible(state);
  const guideDoneOrSkipped = Boolean(state.tutorial && (state.tutorial.dismissed || state.tutorial.completed));
  parts.push(`<div class="card">
    <div class="card-header"><span class="card-title">Agency Save &amp; Settings</span><span class="tag">${esc(state.mode === 'sandbox' ? 'SANDBOX' : 'CAMPAIGN')}</span></div>
    <div class="sub">${esc(state.agencyName || 'Pocket Space Program')} · ${esc(eraMeta.name)}. Auto-saves locally in Slot ${state.slotId || 1}.</div>
    <button class="btn sm primary block" data-action="open-title">Save Slots &amp; Title Screen</button>
    <div class="grid-2">
      <button class="btn sm" data-action="save-now">Save Now</button>
      <button class="btn sm" data-action="export-save">Export JSON</button>
      <button class="btn sm" data-action="import-save">Import JSON</button>
      <button class="btn sm danger" data-action="reset-game">Reset Slot</button>
    </div>
    ${guideDoneOrSkipped
      ? `<button class="btn sm primary" data-action="tutorial-restart">Replay Guided Tutorial</button>`
      : `<button class="btn sm" data-action="tutorial-skip">Skip Guided Tutorial</button>`}
    <label class="sub" style="display:flex;align-items:center;gap:6px;">
      <input type="checkbox" data-action="toggle-unlock-presets" ${state.tutorial && state.tutorial.unlockAllPresets ? 'checked' : ''}> Unlock all VAB presets without missions
    </label>
    <label class="sub" style="display:flex;align-items:center;gap:6px;">
      <input type="checkbox" data-action="toggle-autounload" ${state.autoUnloadOnArrival !== false ? 'checked' : ''}> Auto-unpack cargo &amp; disembark crew on arrival
    </label>
    <label class="sub" style="display:flex;align-items:center;gap:6px;">
      <input type="checkbox" data-action="toggle-offline" ${state.offlineEnabled ? 'checked' : ''}> Enable gentle offline idle progress
    </label>
    <label class="sub" style="display:flex;align-items:center;gap:6px;">
      <input type="checkbox" data-action="toggle-autoslow" ${state.autoSlowArrival ? 'checked' : ''}> Auto-slow Time Warp on final approach
    </label>
    <label class="sub" style="display:flex;align-items:center;gap:6px;">
      <input type="checkbox" data-action="toggle-autopause" ${state.autoPauseEvents ? 'checked' : ''}> Auto-pause Time Warp on major events (arrivals, low funds)
    </label>
    ${grantEligible ? `<button class="btn good block" data-action="emergency-grant">Claim Emergency Agency Grant (+$45,000)</button>` : ''}
  </div>`);

  return parts.join('');
}
