// Pure HTML template renderers for Launch, Base (7-Slot Terrain + Orbital Station), Crew, Missions & Tech tabs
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
  SATELLITES,
  SATELLITE_ORDER,
  STATION_CORE_COST,
  STATION_MODULES,
  STATION_MODULE_ORDER,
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
import { getMissionTitle, getMissionUnlockLabels, getTutorialGuide, isPresetMissionUnlocked } from '../data/tutorial.js';
import { TERRAIN_TYPES, WORLDS, WORLD_ORDER, getTransferWindow, isStationLoc, isWorldUnlocked, locLabel, worldIdFromLoc } from '../data/worlds.js';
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
  getEffectiveSellPrice,
  getMineRatePerDay,
  getOutpostLsDays,
  getOutpostPower,
  getSlotMineRatePerDay,
  getStationCrew,
  getStationSciencePerDay,
  getVeinMultiplier,
  getWorldCrew,
} from '../engine/simulation.js';
import {
  getAgencyStaffPerks,
  getHqCapacity,
  getOutpostBeds,
  getOutpostStorageCap,
  getOutpostStorageUsed,
  getStationBeds,
  getStationBerths,
  getStationFuelCap,
  getTechSet,
  isSlotUnlocked,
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

  // Flight Planner
  const selectedRocket = state.rockets.find((r) => r.id === ui.planner.rocketId && r.status === 'ready')
    || state.rockets.find((r) => r.status === 'ready')
    || null;

  if (selectedRocket) {
    ui.planner.rocketId = selectedRocket.id;
    const def = ROCKETS[selectedRocket.typeId];
    const originLoc = selectedRocket.location;
    const originW = worldIdFromLoc(originLoc);
    const onStation = isStationLoc(originLoc);
    const stack = selectedRocket.stack || null;
    const stackEval = stack ? evaluateModularStack(stack, 0, null, techSet, 1.0) : null;
    const maxCrew = stackEval ? stackEval.crewCap : def.crewCap;
    const coManifestMax = stack ? getStackCoManifestSize(stack) : 0;

    // Ensure valid mission type for current origin (consolidate legacy station_core into station_module)
    if (ui.planner.missionType === 'station_core') {
      ui.planner.missionType = 'station_module';
      ui.planner.stationModuleId = 'st_core';
    }
    if (originLoc === 'earth') {
      if (ui.planner.missionType === 'return') ui.planner.missionType = 'orbit';
    } else if (onStation) {
      if (!['land', 'dock', 'return'].includes(ui.planner.missionType)) ui.planner.missionType = 'land';
      if (ui.planner.missionType === 'land' && ui.planner.targetWorldId === 'earth') ui.planner.targetWorldId = originW;
    } else {
      if (!['return', 'dock'].includes(ui.planner.missionType)) ui.planner.missionType = 'return';
      if (ui.planner.missionType === 'return') ui.planner.targetWorldId = 'earth';
    }
    if (ui.planner.missionType === 'land' && ui.planner.targetWorldId === 'earth') {
      ui.planner.targetWorldId = 'moon';
    }

    const srcInv = originLoc === 'earth'
      ? state.earthInventory
      : onStation
        ? (state.stations[originW]?.inventory || {})
        : (state.outposts[originLoc]?.inventory || {});
    const srcFuel = onStation
      ? Math.floor(state.stations[originW]?.fuel || 0)
      : Math.floor(srcInv.fuel || 0);

    const idleCrew = state.astronauts.filter((a) => a.location === originLoc && a.status === 'idle' && !isGroundRole(a.role));
    ui.planner.crewIds = ui.planner.crewIds.filter((id) => idleCrew.some((a) => a.id === id)).slice(0, maxCrew);

    const satId = ui.planner.missionType === 'orbit' ? ui.planner.satelliteId : null;
    const isCore = ui.planner.missionType === 'station_core';
    const isModMission = ui.planner.missionType === 'station_module';
    const stModId = (isModMission || (ui.planner.missionType === 'dock' && coManifestMax > 0))
      ? (ui.planner.stationModuleId || null)
      : null;
    const payloadMass = calcPayloadMass(ui.planner.cargo, satId, ui.planner.crewIds.length, isCore, stModId);

    const targetLoc = (ui.planner.missionType === 'dock' || isCore || isModMission)
      ? `station:${ui.planner.targetWorldId}`
      : (ui.planner.missionType === 'return' ? 'earth' : ui.planner.targetWorldId);

    const leoStation = state.stations && state.stations.earth;
    const pitstopAvailable = Boolean(!stack && leoStation && originLoc === 'earth' && ui.planner.targetWorldId !== 'earth' && ui.planner.missionType !== 'orbit');
    const usePitstop = pitstopAvailable && Boolean(ui.planner.leoPitstop);
    const padDiscount = (!onStation && originLoc !== 'earth' && (state.outposts[originLoc]?.modules.landing_pad || 0) >= 3) ? 0.85 : 1.0;
    const maxFuelUnits = stackEval ? stackEval.maxFuelUnits : def.maxFuelUnits;

    if (ui.planner.autoFuel) {
      if (stack) {
        ui.planner.fuelUnits = maxFuelUnits;
      } else {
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
        });
        let targetDv = usePitstop ? WORLDS.earth.orbitDv : probe.requiredDv;
        if (!usePitstop && ui.planner.missionType === 'land' && ui.planner.packReturn) {
          targetDv += probe.returnDv || 0;
        }
        const minF = calcRequiredFuelUnits(def, payloadMass, targetDv, techSet);
        ui.planner.fuelUnits = Math.min(maxFuelUnits, Math.max(0, minF));
      }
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
      pilotLv: getAgencyStaffPerks(state).maxPilot,
    });

    const dvPct = Math.min(100, Math.round((plan.deltaV / Math.max(1, plan.requiredDv)) * 100));
    const statusClass = plan.valid ? (plan.status === 'oneWayReady' ? 'amber' : 'good') : 'red';
    const readyRockets = state.rockets.filter((r) => r.status === 'ready');

    const cargoItems = originLoc === 'earth'
      ? ['module_kit', 'life_support', 'steel', 'titanium', 'electronics', 'rover_unit']
      : Object.keys(srcInv).filter((k) => k !== 'fuel' && (srcInv[k] || 0) >= 0.9);
    // Allow hauling propellant as cargo from Earth, Outposts, AND Stations when docking at another Station!
    const hasFuelCargo = srcFuel > 0 && ui.planner.missionType === 'dock';
    if (hasFuelCargo && !cargoItems.includes('fuel')) cargoItems.unshift('fuel');

    const satCost = satId ? SATELLITES[satId].cost : 0;
    const coreCost = isCore ? STATION_CORE_COST.credits : 0;
    const stModCost = (stModId && STATION_PAYLOAD_MODULES[stModId]) ? STATION_PAYLOAD_MODULES[stModId].cost : 0;
    const extraFuelNeeded = Math.max(0, ui.planner.fuelUnits - Math.floor(selectedRocket.fuelLoaded || 0));
    const autoBuyFuelCost = (originLoc === 'earth' && extraFuelNeeded > srcFuel)
      ? (extraFuelNeeded - srcFuel) * RESOURCES.fuel.buyPrice : 0;
    const stationUnlocked = techSet.has('tech_orbital_stations');
    const availableStations = Object.keys(state.stations || {});

    parts.push(`<div class="card">
      <div class="card-header">
        <span class="card-title">🎯 Flight Planner</span>
        <span class="tag">${WORLDS[originW].icon} ${locLabel(originLoc)}${stackEval && stackEval.fairingSize ? ` · Fairing ${FAIRING_NAMES[stackEval.fairingSize]}` : ''}</span>
      </div>

      <div class="grid-2">
        <label class="sub">Rocket
          <select data-planner="rocketId" style="width:100%;margin-top:2px;">
            ${readyRockets.map((r) => `<option value="${esc(r.id)}" ${r.id === selectedRocket.id ? 'selected' : ''}>${esc(r.name)} (${locLabel(r.location)})</option>`).join('')}
          </select>
        </label>
        <label class="sub">Mission
          <select data-planner="missionType" style="width:100%;margin-top:2px;">
            ${originLoc === 'earth' ? `
              <option value="orbit" ${ui.planner.missionType === 'orbit' ? 'selected' : ''}>Deploy Satellite</option>
              <option value="land" ${ui.planner.missionType === 'land' ? 'selected' : ''}>Land / Resupply</option>
              ${stationUnlocked ? `<option value="station_module" ${ui.planner.missionType === 'station_module' ? 'selected' : ''}>Launch Station Module</option>` : ''}
              ${availableStations.length > 0 ? `<option value="dock" ${ui.planner.missionType === 'dock' ? 'selected' : ''}>Dock at Station</option>` : ''}
            ` : onStation ? `
              <option value="land" ${ui.planner.missionType === 'land' ? 'selected' : ''}>Land on Surface</option>
              <option value="dock" ${ui.planner.missionType === 'dock' ? 'selected' : ''}>Transfer to Station</option>
              <option value="return" ${ui.planner.missionType === 'return' ? 'selected' : ''}>Return to Earth</option>
            ` : `
              <option value="return" ${ui.planner.missionType === 'return' ? 'selected' : ''}>Return to Earth</option>
              ${availableStations.length > 0 ? `<option value="dock" ${ui.planner.missionType === 'dock' ? 'selected' : ''}>Ascend to Station</option>` : ''}
            `}
          </select>
        </label>
      </div>

      <label class="sub">Target Destination
        <select data-planner="targetWorldId" style="width:100%;margin-top:2px;" ${ui.planner.missionType === 'return' ? 'disabled' : ''}>
          ${ui.planner.missionType === 'return'
            ? `<option value="earth" selected>🌍 Earth HQ</option>`
            : ui.planner.missionType === 'dock'
              ? availableStations.filter((id) => `station:${id}` !== originLoc).map((id) => `<option value="${id}" ${ui.planner.targetWorldId === id ? 'selected' : ''}>🛰️ ${WORLDS[id].shortName} Station</option>`).join('')
              : WORLD_ORDER.filter((id) => ui.planner.missionType === 'orbit' || isModMission || id !== 'earth').map((id) => {
                  const w = WORLDS[id];
                  const unlocked = isWorldUnlocked(id, techSet);
                  return `<option value="${id}" ${ui.planner.targetWorldId === id ? 'selected' : ''} ${unlocked ? '' : 'disabled'}>${w.icon} ${w.name}${!unlocked ? ' (Locked)' : ''}</option>`;
                }).join('')}
        </select>
      </label>

      ${ui.planner.missionType === 'orbit' ? `
        <label class="sub">Satellite Payload
          <select data-planner="satelliteId" style="width:100%;margin-top:2px;">
            ${SATELLITE_ORDER.map((id) => {
              const s = SATELLITES[id];
              const okTech = !s.reqTech || techSet.has(s.reqTech);
              return `<option value="${id}" ${ui.planner.satelliteId === id ? 'selected' : ''} ${okTech ? '' : 'disabled'}>${s.icon} ${s.name} — ${fmtMoney(s.cost)} (${s.mass}t · ${FAIRING_NAMES[s.fairingSize || 1]}) ${okTech ? '' : '[Locked]'}</option>`;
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
              return `<option value="${id}" ${ui.planner.stationModuleId === id ? 'selected' : ''} ${okTech ? '' : 'disabled'}>${m.icon} ${m.name} — ${fmtMoney(m.cost)} (${m.mass}t · Fairing ${FAIRING_NAMES[m.fairingSize]}) ${okTech ? '' : '[Locked]'}</option>`;
            }).join('')}
          </select>
        </label>
      ` : `
        ${ui.planner.missionType === 'dock' && coManifestMax > 0 ? `
          <label class="sub"><strong class="cyan">📦 Co-Manifest Adapter (Size ${coManifestMax === 2 ? 'M' : 'S'})</strong>
            <select data-planner="stationModuleId" style="width:100%;margin-top:2px;">
              <option value="">None (Crew/Cargo Only)</option>
              ${STATION_PAYLOAD_ORDER.filter((id) => STATION_PAYLOAD_MODULES[id].fairingSize <= coManifestMax).map((id) => {
                const m = STATION_PAYLOAD_MODULES[id];
                const okTech = !m.reqTech || techSet.has(m.reqTech);
                return `<option value="${id}" ${ui.planner.stationModuleId === id ? 'selected' : ''} ${okTech ? '' : 'disabled'}>${m.icon} ${m.name} (+${m.mass}t · ${fmtMoney(m.cost)}) ${okTech ? '' : '[Locked]'}</option>`;
              }).join('')}
            </select>
          </label>
        ` : ''}

        <div class="sub"><strong>Crew (${ui.planner.crewIds.length}/${maxCrew})</strong>
          ${maxCrew === 0 ? ' — Uncrewed rocket' : idleCrew.length === 0 ? ' — No idle crew here' : `
            <div class="row" style="margin-top:4px;justify-content:flex-start;">
              ${idleCrew.map((a) => {
                const picked = ui.planner.crewIds.includes(a.id);
                const fat = Math.round(a.fatigue || 0);
                const burnt = fat >= 86 && ui.planner.missionType !== 'return' && !(ui.planner.missionType === 'dock' && originLoc !== 'earth' && !onStation) && !getAgencyStaffPerks(state).burnoutBypassUnlocked;
                return `<button class="btn sm ${picked ? 'primary' : ''}" data-action="toggle-crew" data-id="${esc(a.id)}" ${burnt ? 'disabled' : ''}>${picked ? '✓ ' : ''}${esc(a.name)} (${ASTRONAUT_ROLES[a.role]?.icon || '👤'}${burnt ? ' BURNT' : fat >= 61 ? ' TIRED' : ''})</button>`;
              }).join('')}
            </div>
          `}
          ${(() => {
            const selObjs = ui.planner.crewIds.map((id) => state.astronauts.find((a) => a.id === id)).filter(Boolean);
            const syns = evaluateSquadSynergies(selObjs);
            if (syns.length === 0) return '';
            return `<div class="row" style="margin-top:4px;justify-content:flex-start;flex-wrap:wrap;gap:4px;">${syns.map((s) => `<span class="tag good" title="${esc(s.desc)}">${s.icon} ${s.name}</span>`).join('')}</div>`;
          })()}
        </div>
        ${(() => {
          const rel = calcLaunchReliability(state, ui.planner.crewIds, Boolean(ui.planner.staticFire));
          const tw = plan.transferWindow;
          const twHtml = (tw && tw.hasWindow)
            ? `<span class="tag ${tw.status === 'optimal' ? 'good' : tw.status === 'off_window' ? 'warn' : ''}">🪐 ${tw.label}</span>`
            : '';
          return `<div class="row" style="margin-top:4px;gap:6px;flex-wrap:wrap;">
            <span class="sub">Reliability: <strong class="${rel >= 95 ? 'green' : rel >= 90 ? 'cyan' : 'amber'}">${rel}%</strong></span>
            ${originLoc === 'earth' ? `<label class="sub" style="display:inline-flex;align-items:center;gap:4px;cursor:pointer;"><input type="checkbox" data-planner="staticFire" ${ui.planner.staticFire ? 'checked' : ''}> 🔥 Static-Fire (+6% · $3k)</label>` : ''}
            ${twHtml}
          </div>`;
        })()}

        <div>
          <div class="row" style="margin-bottom:4px;">
            <strong class="sub">Cargo Manifest</strong>
            ${originLoc === 'earth' && ui.planner.missionType !== 'dock' ? `<button class="btn sm" data-action="preset-starter">⚡ Outpost Starter</button>` : ''}
            ${originLoc !== 'earth' ? `<button class="btn sm" data-action="preset-samples">⚡ Load Samples</button>` : ''}
            <button class="btn sm" data-action="clear-cargo">Clear</button>
          </div>
          ${cargoItems.length === 0 ? '<div class="sub">No cargo items in storage.</div>' : cargoItems.map((resId) => {
            const res = RESOURCES[resId];
            if (!res) return '';
            const avail = resId === 'fuel' ? srcFuel : Math.floor(srcInv[resId] || 0);
            const cur = ui.planner.cargo[resId] || 0;
            return `<div class="item-line" style="margin-bottom:4px;">
              <span>${res.icon} ${res.name} <span class="sub">(${res.mass}t · have ${avail})</span></span>
              <div style="display:flex;gap:3px;align-items:center;">
                <button class="btn sm" data-action="cargo-adj" data-res="${resId}" data-delta="-5">-5</button>
                <button class="btn sm" data-action="cargo-adj" data-res="${resId}" data-delta="-1">-</button>
                <span style="min-width:18px;text-align:center;font-weight:700;">${cur}</span>
                <button class="btn sm" data-action="cargo-adj" data-res="${resId}" data-delta="1">+</button>
                <button class="btn sm" data-action="cargo-adj" data-res="${resId}" data-delta="5">+5</button>
              </div>
            </div>`;
          }).join('')}
        </div>
      `}

      <!-- Fuel & Delta-V Gauge -->
      <div class="item-line" style="flex-direction:column;align-items:stretch;gap:5px;">
        <div class="row">
          <span class="sub"><strong>Fuel:</strong> ${ui.planner.fuelUnits}/${maxFuelUnits} <span class="sub">(depot ${srcFuel}, tank ${Math.floor(selectedRocket.fuelLoaded || 0)})</span></span>
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
            ${pitstopAvailable ? `<label class="sub" style="display:flex;align-items:center;gap:4px;">
              <input type="checkbox" data-planner="leoPitstop" ${ui.planner.leoPitstop ? 'checked' : ''}> LEO Pitstop (${Math.floor(leoStation.fuel || 0)}⛽)
            </label>` : ''}
            ${ui.planner.missionType === 'land' && !usePitstop && !stack ? `<label class="sub" style="display:flex;align-items:center;gap:4px;">
              <input type="checkbox" data-planner="packReturn" ${ui.planner.packReturn ? 'checked' : ''} ${ui.planner.autoFuel ? '' : 'disabled'}> Pack Return
            </label>` : ''}
            <label class="sub" style="display:flex;align-items:center;gap:4px;">
              <input type="checkbox" data-planner="autoFuel" ${ui.planner.autoFuel ? 'checked' : ''}> Auto-Fill
            </label>
          </div>
        </div>
        <input type="range" min="0" max="${maxFuelUnits}" value="${ui.planner.fuelUnits}" data-planner="fuelUnits" ${ui.planner.autoFuel ? 'disabled' : ''}>
        <div class="row">
          <span class="sub">Payload: <strong>${payloadMass.toFixed(2)}t</strong> / ${plan.maxPayload}t</span>
          <span class="sub">ΔV: <strong>${plan.deltaV.toLocaleString()}</strong> / ${plan.requiredDv.toLocaleString()} m/s</span>
        </div>
        <div class="bar ${statusClass}"><span style="width:${dvPct}%"></span></div>
        <div class="row">
          <span class="sub ${statusClass}">${esc(plan.reason)}</span>
          <span class="sub">ETA ${formatDuration(plan.durationDays)}</span>
        </div>
      </div>

      <button class="btn ${plan.valid ? 'good' : ''} block" data-action="launch" ${plan.valid ? '' : 'disabled'}>
        🚀 LAUNCH MISSION ${satCost + coreCost + stModCost + autoBuyFuelCost > 0 ? `(${fmtMoney(satCost + coreCost + stModCost + autoBuyFuelCost)})` : ''}
      </button>
    </div>`);
  } else {
    parts.push(`<div class="card warn"><div class="card-title">No Ready Rockets</div><div class="sub">Wait for refurbishment/flights to finish, or assemble a new rocket below.</div></div>`);
  }

  // Fleet Roster & Auto Routes
  const hangarCap = getHqCapacity(state, 'hangar');
  parts.push(`<div class="card">
    <div class="card-header"><span class="card-title">Fleet Hangar (${state.rockets.length}/${hangarCap})</span></div>
    ${state.rockets.length === 0 ? '<div class="sub">No rockets owned yet.</div>' : state.rockets.map((r) => {
      const def = ROCKETS[r.typeId];
      const statusBadge = r.status === 'ready' ? `<span class="tag good">READY</span>`
        : r.status === 'flying' ? `<span class="tag">IN FLIGHT</span>`
        : `<span class="tag warn">REFURB ${Math.round((r.refurbProgress || 0) * 100)}%</span>`;
      const agencyPerks = getAgencyStaffPerks(state);
      const autoUnlocked = (techSet.has('tech_auto_routes') || agencyPerks.maxDirector >= 1) && def.reusable && !def.isVacuumOnly && !def.isVacuumLander && !def.isCapsule;
      return `<div class="item-line" style="flex-direction:column;align-items:stretch;">
        <div class="row">
          <span><strong>${esc(r.name)}</strong> <span class="sub">${def.name} · ${WORLDS[worldIdFromLoc(r.location)].icon} ${locLabel(r.location)}</span></span>
          ${statusBadge}
        </div>
        <div class="row">
          <span class="sub">Payload ${def.maxPayload}t · Crew ${def.crewCap} · Fuel ${Math.floor(r.fuelLoaded || 0)}/${def.maxFuelUnits}</span>
          <div style="display:flex;gap:4px;">
            ${r.status === 'refurb' ? `<button class="btn sm warn-btn" data-action="refurb-rocket" data-id="${esc(r.id)}">Rush (${fmtMoney(def.refurbCost)})</button>` : ''}
            ${r.status === 'ready' && r.location !== 'earth' ? `<button class="btn sm" data-action="refuel-max" data-id="${esc(r.id)}">Refuel</button>` : ''}
            ${r.status !== 'flying' ? `<button class="btn sm danger" data-action="retire-rocket" data-id="${esc(r.id)}" title="Retire / Salvage">🗑️</button>` : ''}
          </div>
        </div>
        ${autoUnlocked ? `
          <div class="row" style="margin-top:3px;">
            <span class="sub">Auto-Route:</span>
            <select data-action="auto-route" data-id="${r.id}" style="font-size:10px;padding:3px;">
              <option value="">Manual</option>
              ${Object.keys(state.outposts).map((wId) => `<option value="${wId}" ${r.autoRoute && r.autoRoute.targetWorldId === wId ? 'selected' : ''}>Earth ↔ ${WORLDS[wId].shortName}</option>`).join('')}
            </select>
          </div>
        ` : ''}
      </div>`;
    }).join('')}
  </div>`);

  // Modular VAB Builder Card (Presets & Saved + Custom 3-Stage Stack)
  const vabSub = ui.vabTab || 'presets';
  const earthFleet = state.rockets.filter((r) => r.location === 'earth').length;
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
      <button class="btn sm ${vabSub === 'presets' ? 'primary' : ''}" data-action="vab-tab" data-view="presets">⚡ Presets & Saved</button>
      <button class="btn sm ${vabSub === 'custom' ? 'primary' : ''}" data-action="vab-tab" data-view="custom">🔧 Custom Stack</button>
    </div>

    ${vabSub === 'presets' ? (() => {
      const unlockedPresets = [];
      const lockedPresets = [];
      for (const pr of VAB_PRESETS) {
        if (isPresetMissionUnlocked(state, pr.unlockMission)) unlockedPresets.push(pr);
        else lockedPresets.push({ name: pr.name, desc: pr.desc, unlockMission: pr.unlockMission });
      }
      const unlockedAllInOne = [];
      for (const id of ROCKET_ORDER.filter((x) => !['scout_1', 'falcon_r'].includes(x))) {
        const r = ROCKETS[id];
        if (!r || r.buyableOnEarth === false) continue;
        if (isPresetMissionUnlocked(state, r.unlockMission)) unlockedAllInOne.push({ id, r });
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
  const stationUnlocked = techSet.has('tech_orbital_stations') || Boolean(state.stations && state.stations[viewWorld]);

  // Surface / Orbital Station sub-view toggle
  if (stationUnlocked) {
    const inOrbit = ui.baseSubView === 'station';
    parts.push(`<div class="subview-toggle">
      <button class="btn sm ${!inOrbit ? 'primary' : ''}" data-action="base-subview" data-view="surface">🏜️ Surface Base</button>
      <button class="btn sm ${inOrbit ? 'primary' : ''}" data-action="base-subview" data-view="station">🛰️ Orbital Station${state.stations[viewWorld] ? ' ✓' : ''}</button>
    </div>`);
  }

  if (ui.baseSubView === 'station' && stationUnlocked) {
    return parts.join('') + renderStationPanel(state, viewWorld);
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

  parts.push(`<div class="card ${outpost.hibernating ? 'alert' : (pwr.efficiency < 1 || outpost.radWarning) ? 'warn' : ''}">
    <div class="card-header">
      <span class="card-title">${world.icon} ${esc(outpost.name)}</span>
      <div style="display:flex;gap:4px;flex-wrap:wrap;">
        ${outpost.radWarning ? '<span class="tag red">☢️ RAD BUFFER</span>' : ''}
        ${ghLvl >= 4 ? '<span class="tag good">♻️ CLOSED-LOOP</span>' : ''}
        ${outpost.hibernating ? '<span class="tag red">HIBERNATING</span>' : pwr.efficiency < 1 ? `<span class="tag warn">LOW PWR ${Math.round(pwr.efficiency * 100)}%</span>` : '<span class="tag good">NOMINAL</span>'}
      </div>
    </div>
    <div class="metric-strip">
      <div class="metric-box"><div class="m-label">Power</div><div class="m-val ${pwr.gen < pwr.use ? 'amber' : 'green'}">${pwr.gen}/${pwr.use}</div></div>
      <div class="metric-box"><div class="m-label">O2/Food</div><div class="m-val ${lsDays < 3 ? 'red' : 'cyan'}">${Number.isFinite(lsDays) ? lsDays.toFixed(1) + 'd' : '∞'}</div></div>
      <div class="metric-box"><div class="m-label">Storage</div><div class="m-val">${used}/${cap}t</div></div>
      <div class="metric-box"><div class="m-label">Beds</div><div class="m-val ${crewCount > beds ? 'red' : ''}">${crewCount}/${beds}</div></div>
    </div>
  </div>`);

  // Interactive 7-Plot Terrain Strip
  const selIdx = Math.max(0, Math.min(6, ui.selectedSlot ?? 3));
  const selSlot = outpost.slots[selIdx];
  const selUnlocked = isSlotUnlocked(outpost, selIdx);
  const selTerrain = TERRAIN_TYPES[selSlot.plotType];

  parts.push(`<div class="card">
    <div class="card-header">
      <span class="card-title">🗺️ Surface Layout (7 Plots)</span>
      <span class="sub">Tap plot or canvas</span>
    </div>
    <div class="slot-strip">
      ${outpost.slots.map((s) => {
        const unlocked = isSlotUnlocked(outpost, s.index);
        const t = TERRAIN_TYPES[s.plotType];
        const built = s.level > 0 && s.moduleId;
        const ico = built ? OUTPOST_MODULES[s.moduleId].icon : (unlocked ? t.icon : '🔒');
        const lbl = built ? `Lv.${s.level}` : (unlocked ? t.short : 'Lock');
        return `<button class="slot-tile ${selIdx === s.index ? 'active' : ''} ${built ? 'built' : ''} ${unlocked ? '' : 'locked'}" data-action="select-slot" data-slot="${s.index}">
          <span class="s-ico">${ico}</span>
          <span class="s-lbl">${lbl}</span>
        </button>`;
      }).join('')}
    </div>

    <div class="item-line" style="flex-direction:column;align-items:stretch;gap:6px;">
      <div class="row">
        <strong>Plot ${selIdx + 1}: ${selTerrain.icon} ${selTerrain.name}</strong>
        ${selSlot.level > 0 && selSlot.plotType !== 'pad_zone'
          ? `<button class="btn sm danger" data-action="demolish-slot" data-world="${viewWorld}" data-slot="${selIdx}">Demolish</button>`
          : ''}
      </div>
      <div class="sub">${selUnlocked ? selTerrain.desc : 'Upgrade center Landing Pad (Plot 4) to Lv.2 to unlock this frontier plot.'}</div>

      ${selUnlocked && selSlot.moduleId === 'mine_rig' && selSlot.level > 0 ? `
        <div class="row" style="justify-content:flex-start;">
          <span class="sub"><strong>Mining (+${getSlotMineRatePerDay(state, viewWorld, selSlot)}/d):</strong></span>
          ${world.resources.map((resId) => {
            const r = RESOURCES[resId];
            const active = selSlot.mineResource === resId;
            return `<button class="btn sm ${active ? 'primary' : ''}" data-action="set-slot-mine" data-world="${viewWorld}" data-slot="${selIdx}" data-res="${resId}">${r.icon} ${r.name}</button>`;
          }).join('')}
        </div>
      ` : ''}

      ${selUnlocked ? renderSlotBuildOptions(state, viewWorld, selSlot, techSet) : ''}
    </div>
  </div>`);

  // Total Mining Summary
  const totalMine = getMineRatePerDay(state, viewWorld);
  if (totalMine > 0) {
    parts.push(`<div class="card">
      <div class="card-header"><span class="card-title">⛏️ Colony Mining Output</span><span class="tag good">+${totalMine}/day</span></div>
      ${outpost.slots.filter((s) => s.moduleId === 'mine_rig' && s.level > 0).map((s) => `
        <div class="item-line">
          <span>Plot ${s.index + 1} (${TERRAIN_TYPES[s.plotType].short}) · ${RESOURCES[s.mineResource]?.icon || ''} ${RESOURCES[s.mineResource]?.name || ''}</span>
          <strong>+${getSlotMineRatePerDay(state, viewWorld, s)}/d</strong>
        </div>
      `).join('')}
    </div>`);
  }

  // Crafting & ISRU Queue
  const hasCraft = (outpost.modules.refinery || 0) > 0 || (outpost.modules.sabatier_plant || 0) > 0 || (outpost.modules.greenhouse || 0) > 0;
  if (hasCraft) {
    parts.push(`<div class="card">
      <div class="card-header"><span class="card-title">🔥 Refinery & ISRU</span></div>
      ${outpost.craftQueue.length > 0 ? outpost.craftQueue.map((q, i) => `
        <div class="item-line" style="flex-direction:column;align-items:stretch;">
          <div class="row"><span class="sub">${i === 0 ? 'Active:' : 'Queued:'} <strong>${RECIPES[q.recipeId].name}</strong></span><span class="sub">${Math.round(q.progress * 100)}%</span></div>
          ${i === 0 ? `<div class="bar"><span style="width:${Math.round(q.progress * 100)}%"></span></div>` : ''}
        </div>
      `).join('') : '<div class="sub">Queue idle.</div>'}
      <div class="grid-2">
        ${RECIPE_ORDER.map((recId) => {
          const rec = RECIPES[recId];
          if (!(outpost.modules[rec.reqModule] >= 1)) return '';
          if (rec.reqTech && !techSet.has(rec.reqTech)) return '';
          const canCraft = Object.entries(rec.inputs).every(([k, v]) => (outpost.inventory[k] || 0) >= v);
          const inStr = Object.entries(rec.inputs).map(([k, v]) => `${v}${RESOURCES[k].icon}`).join('+');
          const outStr = Object.entries(rec.outputs).map(([k, v]) => `${v}${RESOURCES[k].icon}`).join('+');
          return `<button class="choice-btn" data-action="craft" data-world="${viewWorld}" data-id="${recId}" ${canCraft ? '' : 'disabled'}><span class="choice-title">${rec.name}</span><span class="choice-sub">${inStr} → ${outStr} (${rec.durationDays}d)</span></button>`;
        }).join('')}
      </div>
    </div>`);
  }

  // Outpost Stockpile (formats fuel/LS decimals cleanly!)
  const invEntries = Object.entries(outpost.inventory || {}).filter(([, q]) => q >= 0.1);
  parts.push(`<div class="card">
    <div class="card-header"><span class="card-title">📦 Outpost Stockpile</span></div>
    ${invEntries.length === 0 ? '<div class="sub">Empty. Send a supply flight!</div>' : `<div class="grid-2">
      ${invEntries.map(([resId, qty]) => {
        const r = RESOURCES[resId];
        return r ? `<div class="item-line"><span>${r.icon} ${r.name}</span><strong>${fmtInvQty(resId, qty)}</strong></div>` : '';
      }).join('')}
    </div>`}
  </div>`);

  return parts.join('');
}

function renderSlotBuildOptions(state, worldId, slot, techSet) {
  const outpost = state.outposts[worldId];
  const candidates = slot.plotType === 'pad_zone'
    ? ['landing_pad']
    : slot.level > 0
      ? [slot.moduleId]
      : MODULE_ORDER.filter((id) => id !== 'landing_pad' && !(slot.plotType === 'lava_tube' && id === 'solar_array'));

  return `<div class="grid-2">
    ${candidates.map((modId) => {
      const m = OUTPOST_MODULES[modId];
      const locked = m.reqTech && !techSet.has(m.reqTech);
      const max = slot.level >= m.maxLevel;
      const mult = slot.level === 0 ? 1 : slot.level;
      const costStr = Object.entries(m.cost).map(([k, v]) => `${v * mult}${RESOURCES[k].icon}`).join('+');
      const canAfford = !locked && !max && Object.entries(m.cost).every(([k, v]) => (outpost.inventory[k] || 0) >= v * mult);
      if (max) return `<div class="item-line"><span>${m.icon} ${m.name}</span><span class="tag good">MAX</span></div>`;
      return `<button class="choice-btn" data-action="build-slot" data-world="${worldId}" data-slot="${slot.index}" data-id="${modId}" ${canAfford ? '' : 'disabled'}>
        <span class="choice-title">${m.icon} ${slot.level === 0 ? 'Build' : 'Up'} ${m.name}</span>
        <span class="choice-sub">${locked ? `Req ${TECHS[m.reqTech].name}` : `Cost: ${costStr}`}</span>
      </button>`;
    }).join('')}
  </div>`;
}

function renderStationPanel(state, worldId) {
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
  const docked = state.rockets.filter((r) => r.location === `station:${worldId}` && r.status === 'ready');
  const crew = getStationCrew(state, worldId);
  const sciRate = getStationSciencePerDay(state, worldId);
  const hasDrydock = (st.modules.drydock || 0) >= 1;

  const parts = [`<div class="card highlight">
    <div class="card-header">
      <span class="card-title">🛰️ ${esc(st.name)}</span>
      <div style="display:flex;gap:4px;">
        <span class="tag good">+${sciRate} ⚗️/d</span>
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
    </div>
  </div>`];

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
        ${crew.map((a) => `<span class="tag">${ASTRONAUT_ROLES[a.role].icon} ${esc(a.name)}</span>`).join('')}
      </div>
    </div>`);
  }

  parts.push(`<div class="card">
    <div class="card-header"><span class="card-title">⚓ Docked Spacecraft (${docked.length}/${berths})</span></div>
    ${docked.length === 0 ? '<div class="sub">No ships docked. Launch a tanker or crew vessel to dock here!</div>' : docked.map((r) => {
      const def = ROCKETS[r.typeId];
      return `<div class="item-line" style="flex-direction:column;align-items:stretch;">
        <div class="row"><strong>${esc(r.name)}</strong><span class="sub">Tank ${Math.floor(r.fuelLoaded || 0)}/${def.maxFuelUnits}</span></div>
        <div class="row" style="justify-content:flex-start;">
          <button class="btn sm primary" data-action="st-fuel" data-world="${worldId}" data-id="${esc(r.id)}" data-amt="${def.maxFuelUnits}">Fill</button>
          <button class="btn sm" data-action="st-fuel" data-world="${worldId}" data-id="${esc(r.id)}" data-amt="50">+50</button>
          <button class="btn sm" data-action="st-fuel" data-world="${worldId}" data-id="${esc(r.id)}" data-amt="-9999">Offload All</button>
          <button class="btn sm good" data-action="plan-from-rocket" data-id="${esc(r.id)}">Plan Departure</button>
        </div>
      </div>`;
    }).join('')}
  </div>`);

  parts.push(`<div class="card">
    <div class="card-header"><span class="card-title">Station Modules</span></div>
    ${STATION_MODULE_ORDER.map((modId) => {
      const m = STATION_MODULES[modId];
      const cur = st.modules[modId] || 0;
      const max = cur >= m.maxLevel;
      const hasKit = (st.inventory.module_kit || 0) >= 1;
      const baseCost = m.creditCost[Math.min(cur, m.creditCost.length - 1)] || 25000;
      const cost = Math.round(baseCost * ((worldId === 'earth' || hasKit) ? 1.0 : 1.35));
      return `<div class="item-line">
        <div style="min-width:0;">
          <div><strong>${m.icon} ${m.name}</strong> <span class="tag">Lv.${cur}/${m.maxLevel}</span></div>
          <div class="sub">${m.desc}</div>
        </div>
        ${max ? '<span class="tag good">MAX</span>' : `<button class="btn sm ${state.credits >= cost ? 'primary' : ''}" data-action="upgrade-station" data-world="${worldId}" data-id="${modId}" ${state.credits >= cost ? '' : 'disabled'}>Up ${fmtMoney(cost)}</button>`}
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
      return `<div class="item-line" style="flex-direction:column;align-items:stretch;gap:4px;">
        <div class="row">
          <span><strong>${esc(a.name)}</strong> <span class="tag">${role.icon} ${role.name}</span> <span class="tag good">${stars} Lv.${lv}</span></span>
          <span class="sub">${WORLDS[worldIdFromLoc(a.location)].icon} ${locLabel(a.location)} · ${a.status.toUpperCase()}</span>
        </div>
        <div class="sub">${tr.icon} <strong>${tr.name}</strong> · ${role.unlocks ? role.unlocks[lv - 1] : role.bonus} · XP ${xp}${lv < 5 ? `/${nextXp}` : ' (MAX)'}</div>
        <div class="row" style="gap:6px;align-items:center;">
          <span class="sub" style="white-space:nowrap;">Fatigue ${fat}% ${fatTag}</span>
          <div class="bar" style="flex:1;min-width:60px;"><span style="width:${fat}%;background:${fatColor};"></span></div>
          ${a.location === 'earth' && a.status === 'idle' && fat > 0 ? '<span class="sub good">R&R</span>' : ''}
        </div>
        <div class="row" style="justify-content:space-between;gap:6px;">
          ${a.location !== 'earth' && !isStationLoc(a.location) && a.status === 'idle' ? `
            <div style="display:flex;gap:4px;flex-wrap:wrap;">
              ${Object.values(ASTRONAUT_JOBS).map((j) => `
                <button class="btn sm ${a.job === j.id ? 'primary' : ''}" data-action="set-job" data-id="${a.id}" data-job="${j.id}">${j.icon} ${j.name}</button>
              `).join('')}
            </div>
          ` : '<span class="sub"></span>'}
          ${lv < 5 ? `<button class="btn sm ${canTrain ? 'primary' : ''}" data-action="train-astro" data-id="${a.id}" ${canTrain ? '' : 'disabled'}>${acadOk ? `🎓 Train Lv.${lv + 1} (${fmtMoney(trainCost)})` : 'Req Academy Lv.2'}</button>` : '<span class="tag good">MAX RANK</span>'}
        </div>
      </div>`;
    }).join('')}
  </div>`);

  if (viewWorld !== 'earth' && state.outposts[viewWorld]) {
    const world = WORLDS[viewWorld];
    const discovered = state.discoveredSites[viewWorld] || [];
    const sampled = (state.sampledSites && state.sampledSites[viewWorld]) || [];
    const activeExps = state.expeditions.filter((e) => e.worldId === viewWorld);
    const idleCrew = state.astronauts.filter((a) => a.location === viewWorld && a.status === 'idle');
    const rovers = Math.floor(state.outposts[viewWorld].inventory.rover_unit || 0);

    parts.push(`<div class="card">
      <div class="card-header">
        <span class="card-title">🧭 Surface Expeditions</span>
        <span class="tag">🛞 ${rovers} Rover(s)</span>
      </div>
      ${activeExps.map((exp) => `
        <div class="item-line" style="flex-direction:column;align-items:stretch;">
          <div class="row"><strong>${esc(exp.siteName)}</strong><span class="sub">${Math.round(exp.progress * 100)}%</span></div>
          <div class="bar amber"><span style="width:${Math.round(exp.progress * 100)}%"></span></div>
        </div>
      `).join('')}
      ${discovered.length === 0 ? `<div class="sub">No sites discovered yet. Deploy a Recon Sat & scan ${world.shortName} from the Missions tab!</div>` : discovered.map((siteId) => {
        const site = world.scanSites.find((s) => s.id === siteId);
        if (!site) return '';
        const isActive = activeExps.some((e) => e.siteId === siteId);
        const isSampled = sampled.includes(siteId);
        const canFoot = !isActive && !site.roverRequired && idleCrew.length > 0;
        const canRover = !isActive && rovers > 0 && idleCrew.length > 0;
        return `<div class="item-line">
          <div style="min-width:0;">
            <div><strong>${site.name}</strong> ${site.roverRequired ? '<span class="tag warn">ROVER REQ</span>' : ''} ${isSampled ? '<span class="tag">SAMPLED</span>' : ''}</div>
            <div class="sub">${isSampled ? 'Repeat survey: 50% ore + 4⚗️' : `First run: ${site.samples} 🧪 + ore`} · ${site.durationDays}d</div>
          </div>
          <div style="display:flex;gap:4px;">
            ${!site.roverRequired ? `<button class="btn sm ${canFoot ? 'primary' : ''}" data-action="expedition" data-world="${viewWorld}" data-site="${site.id}" data-rover="0" ${canFoot ? '' : 'disabled'}>Foot</button>` : ''}
            <button class="btn sm ${canRover ? 'good' : ''}" data-action="expedition" data-world="${viewWorld}" data-site="${site.id}" data-rover="1" ${canRover ? '' : 'disabled'}>🛞 Rover</button>
          </div>
        </div>`;
      }).join('')}
    </div>`);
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

  parts.push(`<div class="card">
    <div class="card-header"><span class="card-title">📜 Active Contracts</span></div>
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
    <div class="card-header"><span class="card-title">📡 Orbital Satellites & Surface Scans</span></div>
    ${WORLD_ORDER.filter((id) => id !== 'earth' && isWorldUnlocked(id, techSet)).map((wId) => {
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
  const guideHtml = renderTutorialBanner(state, ui);
  if (guideHtml) parts.push(guideHtml);

  for (const branch of TECH_BRANCHES) {
    const nodes = TECH_ORDER.filter((id) => TECHS[id].branch === branch.id);
    parts.push(`<div class="card">
      <div class="card-header"><span class="card-title">${branch.icon} ${branch.name}</span></div>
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
          ${done ? '' : `<button class="btn sm ${canBuy ? 'primary' : ''}" data-action="unlock-tech" data-id="${id}" ${canBuy ? '' : 'disabled'}>${t.cost} ⚗️</button>`}
        </div>`;
      }).join('')}
    </div>`);
  }

  const aliveSats = state.satellites.filter((s) => s.lifeRemaining > 0).length;
  const earthLaunchable = state.rockets.some((r) => r.location === 'earth' && r.status === 'ready' && (r.stack || !(ROCKETS[r.typeId]?.isCapsule || ROCKETS[r.typeId]?.isVacuumLander)));
  const grantEligible = state.credits < 15000 && aliveSats === 0 && !earthLaunchable;
  const guideDoneOrSkipped = Boolean(state.tutorial && (state.tutorial.dismissed || state.tutorial.completed));
  parts.push(`<div class="card">
    <div class="card-header"><span class="card-title">⚙️ Agency Save & Settings</span></div>
    <div class="sub">Auto-saves locally in your browser. Export JSON anytime to back up or move across devices.</div>
    <div class="grid-2">
      <button class="btn sm" data-action="save-now">💾 Save Now</button>
      <button class="btn sm" data-action="export-save">📤 Export JSON</button>
      <button class="btn sm" data-action="import-save">📥 Import JSON</button>
      <button class="btn sm danger" data-action="reset-game">🗑️ New Game</button>
    </div>
    ${guideDoneOrSkipped
      ? `<button class="btn sm primary" data-action="tutorial-restart">📖 Replay Guided Tutorial</button>`
      : `<button class="btn sm" data-action="tutorial-skip">⏭️ Skip Guided Tutorial</button>`}
    <label class="sub" style="display:flex;align-items:center;gap:6px;">
      <input type="checkbox" data-action="toggle-unlock-presets" ${state.tutorial && state.tutorial.unlockAllPresets ? 'checked' : ''}> Sandbox: unlock all VAB presets without missions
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
    ${grantEligible ? `<button class="btn good block" data-action="emergency-grant">🆘 Claim Emergency Agency Grant (+$45,000)</button>` : ''}
  </div>`);

  return parts.join('');
}
