// Crisp procedural pixel-art sprite generator (offscreen canvases, zero broken external images)

const spriteCache = new Map();

function makeCanvas(w, h, drawFn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, w, h);
  return c;
}

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

export function getRocketSprite(typeId) {
  const key = `rocket_${typeId}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const sprite = makeCanvas(24, 42, (ctx) => {
    if (typeId === 'scout_1') {
      // Slender white/orange expendable probe rocket
      px(ctx, 11, 4, 2, 4, '#ef4444');
      px(ctx, 10, 8, 4, 6, '#f8fafc');
      px(ctx, 9, 14, 6, 18, '#e2e8f0');
      px(ctx, 9, 18, 6, 3, '#f97316');
      px(ctx, 10, 14, 2, 16, '#ffffff');
      px(ctx, 13, 14, 2, 18, '#94a3b8');
      px(ctx, 6, 26, 3, 7, '#ef4444');
      px(ctx, 15, 26, 3, 7, '#ef4444');
      px(ctx, 10, 32, 4, 3, '#475569');
      px(ctx, 9, 35, 6, 2, '#334155');
    } else if (typeId === 'falcon_r') {
      // Tall white/black reusable booster with grid fins & landing legs
      px(ctx, 11, 2, 2, 3, '#f8fafc');
      px(ctx, 10, 5, 4, 4, '#e2e8f0');
      px(ctx, 9, 9, 6, 23, '#f1f5f9');
      px(ctx, 9, 15, 6, 2, '#0f172a'); // interstage
      px(ctx, 10, 20, 4, 11, '#cbd5e1'); // soot tint
      px(ctx, 7, 15, 2, 2, '#475569'); // grid fins
      px(ctx, 15, 15, 2, 2, '#475569');
      px(ctx, 10, 9, 2, 6, '#38bdf8'); // agency stripe
      px(ctx, 6, 28, 3, 8, '#1e293b'); // landing legs
      px(ctx, 15, 28, 3, 8, '#1e293b');
      px(ctx, 9, 32, 6, 3, '#334155');
      px(ctx, 10, 35, 4, 2, '#64748b');
    } else if (typeId === 'selene_lander') {
      // Gold foil crew lander with cockpit & wide legs
      px(ctx, 8, 6, 8, 10, '#f8fafc');
      px(ctx, 9, 4, 6, 3, '#cbd5e1');
      px(ctx, 10, 8, 4, 3, '#0ea5e9'); // cockpit window
      px(ctx, 7, 16, 10, 8, '#eab308'); // gold kapton foil
      px(ctx, 9, 17, 6, 6, '#facc15');
      px(ctx, 5, 24, 3, 10, '#94a3b8'); // left leg
      px(ctx, 3, 33, 5, 2, '#64748b');
      px(ctx, 16, 24, 3, 10, '#94a3b8'); // right leg
      px(ctx, 16, 33, 5, 2, '#64748b');
      px(ctx, 10, 24, 4, 6, '#475569'); // descent nozzle
      px(ctx, 9, 29, 6, 2, '#1e293b');
    } else if (typeId === 'ares_heavy') {
      // Stainless steel Starship with forward & aft flaps
      px(ctx, 11, 2, 2, 2, '#e2e8f0');
      px(ctx, 9, 4, 6, 5, '#cbd5e1');
      px(ctx, 7, 9, 10, 24, '#94a3b8');
      px(ctx, 8, 6, 3, 27, '#f1f5f9'); // steel highlight
      px(ctx, 14, 9, 3, 24, '#475569'); // heatshield edge
      px(ctx, 10, 10, 3, 3, '#38bdf8'); // cabin window
      px(ctx, 4, 8, 3, 5, '#1e293b'); // fwd flaps
      px(ctx, 17, 8, 3, 5, '#1e293b');
      px(ctx, 3, 25, 4, 8, '#1e293b'); // aft flaps
      px(ctx, 17, 25, 4, 8, '#1e293b');
      px(ctx, 8, 33, 8, 3, '#334155');
    } else if (typeId === 'gemini_pod' || typeId === 'orion_pod') {
      // Conical Crew Capsule + European Service Module solar X-wings
      px(ctx, 11, 5, 2, 3, '#cbd5e1');
      px(ctx, 8, 8, 8, 6, '#f8fafc');
      px(ctx, 7, 14, 10, 3, '#1e293b'); // heatshield rim
      px(ctx, 10, 10, 4, 2, '#0ea5e9'); // cockpit window
      px(ctx, 9, 17, 6, 8, '#e2e8f0'); // service module
      px(ctx, 2, 18, 7, 4, '#2563eb'); // solar wings
      px(ctx, 15, 18, 7, 4, '#2563eb');
      px(ctx, 10, 25, 4, 4, '#475569');
    } else if (typeId === 'hls_lander' || typeId === 'valkyrie_lander') {
      // Wide 4-legged vacuum surface shuttle
      px(ctx, 9, 4, 6, 3, '#94a3b8'); // docking collar
      px(ctx, 7, 7, 10, 10, '#f8fafc');
      px(ctx, 9, 9, 6, 3, '#38bdf8');
      px(ctx, 6, 17, 12, 8, typeId === 'valkyrie_lander' ? '#cbd5e1' : '#eab308');
      px(ctx, 4, 24, 3, 10, '#94a3b8');
      px(ctx, 2, 33, 5, 2, '#64748b');
      px(ctx, 17, 24, 3, 10, '#94a3b8');
      px(ctx, 17, 33, 5, 2, '#64748b');
      px(ctx, 9, 25, 6, 5, '#334155');
    } else if (typeId === 'hermes_cruiser') {
      // Long open-truss nuclear interplanetary cruiser
      px(ctx, 10, 2, 4, 5, '#f8fafc'); // forward dock + hab
      px(ctx, 6, 7, 12, 3, '#cbd5e1'); // mini centrifuge ring
      px(ctx, 7, 8, 10, 1, '#facc15');
      px(ctx, 11, 10, 2, 16, '#94a3b8'); // open spine truss
      px(ctx, 6, 13, 4, 6, '#e2e8f0'); // cryo sphere L
      px(ctx, 14, 13, 4, 6, '#e2e8f0'); // cryo sphere R
      px(ctx, 3, 19, 5, 5, '#1d4ed8'); // radiators
      px(ctx, 16, 19, 5, 5, '#1d4ed8');
      px(ctx, 9, 26, 6, 4, '#f59e0b'); // NERVA radiation shield
      px(ctx, 10, 30, 4, 6, '#38bdf8'); // nuclear bell glow
    } else if (typeId === 'clydesdale_freighter') {
      // Heavy skeletal 4-tank orbital bulk hauler
      px(ctx, 9, 3, 6, 4, '#cbd5e1');
      px(ctx, 4, 8, 7, 8, '#f59e0b');
      px(ctx, 13, 8, 7, 8, '#38bdf8');
      px(ctx, 4, 18, 7, 8, '#38bdf8');
      px(ctx, 13, 18, 7, 8, '#f59e0b');
      px(ctx, 11, 7, 2, 22, '#e2e8f0');
      px(ctx, 8, 28, 8, 5, '#334155');
      px(ctx, 9, 33, 6, 2, '#38bdf8');
    } else {
      // Titan Bulk Freighter
      px(ctx, 7, 5, 10, 5, '#e2e8f0');
      px(ctx, 5, 10, 14, 22, '#f8fafc');
      px(ctx, 6, 12, 3, 18, '#ffffff');
      px(ctx, 15, 12, 4, 20, '#94a3b8');
      px(ctx, 5, 14, 14, 3, '#38bdf8');
      px(ctx, 5, 22, 14, 3, '#f59e0b');
      px(ctx, 2, 24, 3, 9, '#334155');
      px(ctx, 19, 24, 3, 9, '#334155');
      px(ctx, 7, 32, 10, 4, '#1e293b');
    }
  });

  spriteCache.set(key, sprite);
  return sprite;
}

export function getBuildingSprite(id, frame = 0) {
  const key = `bldg_${id}_${frame}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const sprite = makeCanvas(32, 26, (ctx) => {
    switch (id) {
      case 'launch_pad':
      case 'landing_pad':
        px(ctx, 2, 22, 28, 4, '#475569');
        px(ctx, 4, 21, 24, 2, '#94a3b8');
        px(ctx, 6, 22, 4, 2, '#facc15');
        px(ctx, 14, 22, 4, 2, '#facc15');
        px(ctx, 22, 22, 4, 2, '#facc15');
        // lattice tower
        px(ctx, 24, 4, 2, 17, '#ef4444');
        px(ctx, 28, 4, 2, 17, '#ef4444');
        px(ctx, 24, 7, 6, 1, '#f8fafc');
        px(ctx, 24, 12, 6, 1, '#f8fafc');
        px(ctx, 24, 17, 6, 1, '#f8fafc');
        px(ctx, 19, 8, 5, 1, '#cbd5e1');
        break;
      case 'hangar':
        px(ctx, 3, 9, 26, 17, '#cbd5e1');
        px(ctx, 5, 7, 22, 3, '#94a3b8');
        px(ctx, 3, 12, 26, 2, '#38bdf8');
        px(ctx, 9, 15, 14, 11, '#1e293b');
        px(ctx, 10, 16, 12, 2, '#334155');
        px(ctx, 4, 16, 3, 3, '#facc15');
        px(ctx, 25, 16, 3, 3, '#facc15');
        break;
      case 'astronaut_center':
        px(ctx, 4, 10, 24, 16, '#e2e8f0');
        px(ctx, 6, 7, 20, 4, '#38bdf8');
        px(ctx, 7, 13, 4, 4, '#0ea5e9');
        px(ctx, 14, 13, 4, 4, '#0ea5e9');
        px(ctx, 21, 13, 4, 4, '#0ea5e9');
        px(ctx, 13, 20, 6, 6, '#334155');
        break;
      case 'research_lab':
        px(ctx, 4, 12, 24, 14, '#e2e8f0');
        px(ctx, 10, 5, 12, 8, '#f8fafc'); // observatory dome
        px(ctx, 11, 3, 10, 3, '#cbd5e1');
        px(ctx, 14, 6, 4, 4, '#38bdf8');
        px(ctx, 6, 16, 5, 4, frame === 0 ? '#34d399' : '#38bdf8');
        px(ctx, 21, 16, 5, 4, '#38bdf8');
        px(ctx, 14, 19, 4, 7, '#475569');
        break;
      case 'fuel_depot':
      case 'sabatier_plant':
        px(ctx, 4, 10, 9, 14, '#f8fafc');
        px(ctx, 5, 8, 7, 3, '#cbd5e1');
        px(ctx, 4, 15, 9, 2, '#f97316');
        px(ctx, 15, 10, 9, 14, '#f8fafc');
        px(ctx, 16, 8, 7, 3, '#cbd5e1');
        px(ctx, 15, 15, 9, 2, '#38bdf8');
        px(ctx, 25, 14, 4, 10, '#64748b');
        px(ctx, 2, 24, 28, 2, '#334155');
        if (frame === 1) px(ctx, 26, 10, 2, 3, '#cbd5e1');
        break;
      case 'habitat':
        px(ctx, 4, 14, 24, 10, '#e2e8f0');
        px(ctx, 7, 9, 18, 6, '#f8fafc');
        px(ctx, 10, 6, 12, 4, '#cbd5e1');
        px(ctx, 8, 16, 4, 3, '#facc15');
        px(ctx, 14, 16, 4, 3, '#facc15');
        px(ctx, 20, 16, 4, 3, '#facc15');
        px(ctx, 2, 24, 28, 2, '#475569');
        px(ctx, 15, 2, 2, 4, '#94a3b8'); // antenna
        px(ctx, 15, 1, 2, 2, frame === 0 ? '#ef4444' : '#38bdf8');
        break;
      case 'solar_array':
        px(ctx, 14, 16, 4, 8, '#64748b');
        px(ctx, 2, 10, 28, 8, '#0284c7');
        px(ctx, 3, 11, 26, 6, '#1d4ed8');
        for (let x = 6; x < 28; x += 5) {
          px(ctx, x, 11, 1, 6, '#38bdf8');
        }
        px(ctx, 3, 14, 26, 1, '#38bdf8');
        px(ctx, 10, 24, 12, 2, '#334155');
        break;
      case 'fission_reactor':
        px(ctx, 6, 9, 12, 15, '#94a3b8');
        px(ctx, 8, 6, 8, 4, '#cbd5e1');
        px(ctx, 9, 13, 6, 6, frame === 0 ? '#34d399' : '#6ee7b7');
        px(ctx, 20, 11, 8, 13, '#64748b');
        px(ctx, 19, 9, 10, 3, '#475569');
        px(ctx, 2, 24, 28, 2, '#334155');
        break;
      case 'mine_rig':
        px(ctx, 8, 6, 16, 4, '#f59e0b');
        px(ctx, 10, 10, 3, 14, '#64748b');
        px(ctx, 19, 10, 3, 14, '#64748b');
        px(ctx, 14, frame === 0 ? 10 : 14, 4, 10, '#cbd5e1'); // animated drill
        px(ctx, 15, frame === 0 ? 20 : 23, 2, 3, '#facc15');
        px(ctx, 3, 23, 26, 3, '#334155');
        break;
      case 'refinery':
        px(ctx, 4, 12, 18, 12, '#64748b');
        px(ctx, 20, 4, 5, 20, '#475569');
        px(ctx, 6, 15, 6, 5, frame === 0 ? '#f97316' : '#facc15'); // furnace glow
        px(ctx, 14, 15, 4, 3, '#fbbf24');
        px(ctx, 2, 24, 28, 2, '#334155');
        if (frame === 1) {
          px(ctx, 21, 1, 3, 2, '#cbd5e1');
        }
        break;
      case 'greenhouse':
        px(ctx, 4, 12, 24, 12, '#a7f3d0');
        px(ctx, 7, 8, 18, 5, '#6ee7b7');
        px(ctx, 6, 16, 5, 6, '#16a34a');
        px(ctx, 13, 14, 6, 8, '#22c55e');
        px(ctx, 21, 16, 5, 6, '#15803d');
        px(ctx, 4, 12, 24, 1, '#e2e8f0');
        px(ctx, 15, 8, 2, 16, '#e2e8f0');
        px(ctx, 2, 24, 28, 2, '#475569');
        break;
      case 'storage_depot':
      default:
        px(ctx, 3, 14, 12, 10, '#f59e0b');
        px(ctx, 4, 15, 10, 2, '#fbbf24');
        px(ctx, 17, 12, 12, 12, '#38bdf8');
        px(ctx, 18, 13, 10, 2, '#7dd3fc');
        px(ctx, 2, 24, 28, 2, '#334155');
        break;
    }
  });

  spriteCache.set(key, sprite);
  return sprite;
}

export function getAstronautSprite(frame = 0, tint = '#f8fafc') {
  const key = `astro_${frame}_${tint}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const sprite = makeCanvas(10, 14, (ctx) => {
    px(ctx, 3, 1, 4, 4, tint); // helmet
    px(ctx, 5, 2, 2, 2, '#0ea5e9'); // visor
    px(ctx, 2, 5, 6, 5, tint); // torso
    px(ctx, 1, 5, 1, 4, '#cbd5e1'); // backpack
    px(ctx, 3, 6, 4, 1, '#f97316'); // mission stripe
    if (frame === 0) {
      px(ctx, 3, 10, 2, 4, tint);
      px(ctx, 6, 10, 2, 3, '#cbd5e1');
    } else {
      px(ctx, 2, 10, 2, 3, '#cbd5e1');
      px(ctx, 6, 10, 2, 4, tint);
    }
  });
  spriteCache.set(key, sprite);
  return sprite;
}

export function getRoverSprite(frame = 0) {
  const key = `rover_${frame}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const sprite = makeCanvas(20, 12, (ctx) => {
    px(ctx, 4, 4, 12, 4, '#f1f5f9');
    px(ctx, 6, 5, 8, 2, '#38bdf8');
    px(ctx, 13, 1, 2, 3, '#94a3b8'); // mast cam
    px(ctx, 14, 1, 2, 1, '#facc15');
    const wColor = frame === 0 ? '#1e293b' : '#334155';
    px(ctx, 3, 8, 3, 3, wColor);
    px(ctx, 8, 8, 3, 3, wColor);
    px(ctx, 14, 8, 3, 3, wColor);
  });
  spriteCache.set(key, sprite);
  return sprite;
}

export function getSatelliteSprite(typeId) {
  const key = `sat_${typeId}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const sprite = makeCanvas(20, 10, (ctx) => {
    const bodyColor = typeId === 'orbital_telescope' ? '#e2e8f0' : '#facc15';
    const wingColor = typeId === 'deepspace_relay' ? '#38bdf8' : '#2563eb';
    px(ctx, 0, 3, 6, 4, wingColor);
    px(ctx, 14, 3, 6, 4, wingColor);
    px(ctx, 6, 4, 8, 2, '#94a3b8');
    px(ctx, 8, 2, 4, 6, bodyColor);
    px(ctx, 9, 4, 2, 2, '#ef4444');
  });
  spriteCache.set(key, sprite);
  return sprite;
}

export function getStationSprite(modules = {}) {
  const cryo = modules.cryo_tank || 1;
  const dock = modules.docking_hub || 1;
  const lab = modules.zero_g_lab || 0;
  const hab = modules.hab_ring || 0;
  const ppe = modules.ppe_solar || 0;
  const drydock = modules.drydock || 0;
  const key = `station_${cryo}_${dock}_${lab}_${hab}_${ppe}_${drydock}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const sprite = makeCanvas(64, 34, (ctx) => {
    // Solar wing arrays (enhanced when PPE Solar & Ion Truss berthed!)
    const wingW = ppe >= 1 ? 18 : 14;
    px(ctx, 1, 10, wingW, 13, '#1d4ed8');
    px(ctx, 63 - wingW, 10, wingW, 13, '#1d4ed8');
    px(ctx, 1, 15, wingW, 2, ppe >= 1 ? '#facc15' : '#38bdf8');
    px(ctx, 63 - wingW, 15, wingW, 2, ppe >= 1 ? '#facc15' : '#38bdf8');
    for (let x = 5; x < wingW; x += 4) px(ctx, x, 10, 1, 13, '#60a5fa');
    for (let x = 65 - wingW; x < 63; x += 4) px(ctx, x, 10, 1, 13, '#60a5fa');

    // Main horizontal truss spine
    px(ctx, 15, 16, 34, 2, '#94a3b8');
    px(ctx, 15, 15, 34, 1, '#e2e8f0');

    // Central Docking Hub node
    px(ctx, 28, 12, 8, 10, '#f8fafc');
    px(ctx, 30, 14, 4, 3, '#0ea5e9');
    if (dock >= 2) {
      px(ctx, 25, 22, 4, 4, '#cbd5e1');
      px(ctx, 35, 22, 4, 4, '#cbd5e1');
    } else {
      px(ctx, 30, 22, 4, 3, '#cbd5e1');
    }

    // Cryo Fuel Depot tanks
    px(ctx, 20, 10, 6, 6, '#f8fafc');
    px(ctx, 20, 12, 6, 2, '#f97316');
    if (cryo >= 2) {
      px(ctx, 20, 18, 6, 6, '#f8fafc');
      px(ctx, 20, 20, 6, 2, '#38bdf8');
    }
    if (cryo >= 3) {
      px(ctx, 38, 18, 6, 6, '#f8fafc');
      px(ctx, 38, 20, 6, 2, '#f97316');
    }

    // Zero-G Lab cylinder
    if (lab >= 1) {
      px(ctx, 38, 10, 6, 6, '#e2e8f0');
      px(ctx, 40, 12, 2, 2, '#34d399');
    }

    // Centrifuge Hab Ring wheel (top)
    if (hab >= 1) {
      px(ctx, 27, 2, 10, 2, '#f8fafc');
      px(ctx, 25, 4, 2, 6, '#cbd5e1');
      px(ctx, 37, 4, 2, 6, '#cbd5e1');
      px(ctx, 27, 10, 10, 2, '#e2e8f0');
      px(ctx, 31, 4, 2, 8, '#94a3b8');
      px(ctx, 28, 3, 2, 1, '#facc15');
      px(ctx, 34, 3, 2, 1, '#facc15');
    }

    // Overhead Orbital Spacedock Gantry Truss (unlocks Vacuum Shipyard!)
    if (drydock >= 1) {
      px(ctx, 18, 25, 28, 2, '#ef4444');
      px(ctx, 18, 27, 2, 6, '#ef4444');
      px(ctx, 44, 27, 2, 6, '#ef4444');
      px(ctx, 18, 32, 28, 1, '#94a3b8');
      px(ctx, 20, 26, 2, 1, '#facc15');
      px(ctx, 42, 26, 2, 1, '#facc15');
    }
  });

  spriteCache.set(key, sprite);
  return sprite;
}

export function getTugSprite(frame = 0) {
  const key = `tug_${frame}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const sprite = makeCanvas(16, 12, (ctx) => {
    px(ctx, 4, 3, 8, 6, '#facc15'); // yellow industrial hull
    px(ctx, 6, 4, 4, 2, '#0ea5e9'); // sensor eye
    px(ctx, 1, 5, 3, 2, '#cbd5e1'); // grapple arm L
    px(ctx, 12, 5, 3, 2, '#cbd5e1'); // grapple arm R
    px(ctx, 6, 9, 4, 2, '#475569'); // thruster pod
    px(ctx, 7, 1, 2, 2, frame === 0 ? '#ef4444' : '#38bdf8'); // strobe LED
  });
  spriteCache.set(key, sprite);
  return sprite;
}

// Composite pixel-art preview for any modular VAB stack (supports staging flags!)
export function getModularStackSprite(stack, opts = {}) {
  const showSrb = opts.showSrb !== false;
  const showStage1 = opts.showStage1 !== false;
  const showFairing = opts.showFairing !== false;
  const key = `mstack_${stack.topId}_${stack.upperId}_${stack.coreId}_${stack.sideId}_${showSrb}_${showStage1}_${showFairing}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const sprite = makeCanvas(36, 72, (ctx) => {
    const cx = 18;
    let y = 66;

    // Stage 1 Core
    if (showStage1) {
      const cH = stack.coreId === 'core_superheavy' ? 28 : stack.coreId === 'core_artemis' ? 26 : stack.coreId === 'core_kestrel' ? 24 : 20;
      const cW = stack.coreId === 'core_superheavy' ? 10 : stack.coreId === 'core_artemis' ? 8 : 6;
      const cColor = stack.coreId === 'core_artemis' ? '#ea580c' : stack.coreId === 'core_superheavy' ? '#94a3b8' : '#f1f5f9';
      const cHi = stack.coreId === 'core_artemis' ? '#fb923c' : '#ffffff';
      px(ctx, cx - cW / 2, y - cH, cW, cH, cColor);
      px(ctx, cx - cW / 2 + 1, y - cH, Math.max(1, Math.floor(cW / 3)), cH, cHi);
      px(ctx, cx - cW / 2, y, cW, 3, '#334155'); // engine bell
      if (stack.coreId === 'core_kestrel' || stack.coreId === 'core_superheavy') {
        px(ctx, cx - cW / 2 - 2, y - 5, 2, 6, '#1e293b'); // landing legs
        px(ctx, cx + cW / 2, y - 5, 2, 6, '#1e293b');
      }

      // Strap-on Side Boosters
      if (showSrb && stack.sideId && stack.sideId !== 'side_none') {
        const sH = stack.sideId === 'side_liquid' ? 22 : 20;
        const sColor = stack.sideId === 'side_liquid' ? '#e2e8f0' : '#f8fafc';
        const stripe = stack.sideId === 'side_liquid' ? '#38bdf8' : '#ef4444';
        for (const dir of [-1, 1]) {
          const sx = cx + dir * (cW / 2 + 3) - 2;
          px(ctx, sx, y - sH, 4, sH, sColor);
          px(ctx, sx + 1, y - sH - 2, 2, 2, stripe);
          px(ctx, sx, y - 8, 4, 2, stripe);
          px(ctx, sx, y, 4, 2, '#334155');
        }
      }
      y -= cH;
    } else {
      y -= 14;
    }

    // Interstage + Upper Stage
    if (stack.upperId && stack.upperId !== 'upper_none') {
      const uH = stack.upperId === 'upper_nerva' ? 14 : stack.upperId === 'upper_eus' ? 13 : 11;
      const uW = stack.upperId === 'upper_centaur' ? 6 : 8;
      const uColor = stack.upperId === 'upper_eus' ? '#f8fafc' : stack.upperId === 'upper_nerva' ? '#f59e0b' : '#cbd5e1';
      px(ctx, cx - uW / 2, y - 2, uW, 2, '#0f172a'); // interstage ring
      y -= 2;
      px(ctx, cx - uW / 2, y - uH, uW, uH, uColor);
      if (stack.upperId === 'upper_eus') px(ctx, cx - uW / 2, y - uH + 3, uW, 3, '#ea580c');
      if (stack.upperId === 'upper_nerva') px(ctx, cx - uW / 2, y - 4, uW, 2, '#1e293b');
      y -= uH;
    }

    // Top / Nose (Fairing S/M/L or Orion / Gemini / HLS)
    if (stack.topId && stack.topId.startsWith('fairing_')) {
      if (showFairing) {
        const fW = stack.topId === 'fairing_l' ? 12 : stack.topId === 'fairing_m' ? 10 : 7;
        const fH = stack.topId === 'fairing_l' ? 16 : stack.topId === 'fairing_m' ? 13 : 10;
        px(ctx, cx - fW / 2, y - fH, fW, fH, '#f8fafc');
        px(ctx, cx - fW / 2 + 1, y - fH + 1, 2, fH - 2, '#ffffff');
        px(ctx, cx - fW / 2 + 2, y - fH - 3, fW - 4, 3, '#e2e8f0');
        px(ctx, cx - 1, y - fH - 5, 2, 2, '#ef4444');
      } else {
        // Revealed satellite / station module payload after fairing jettison!
        px(ctx, cx - 3, y - 9, 6, 7, '#facc15');
        px(ctx, cx - 8, y - 7, 5, 3, '#2563eb');
        px(ctx, cx + 3, y - 7, 5, 3, '#2563eb');
      }
    } else if (stack.topId === 'pod_orion' || stack.topId === 'pod_gemini') {
      px(ctx, cx - 3, y - 5, 6, 5, '#e2e8f0'); // service module
      px(ctx, cx - 4, y - 10, 8, 5, '#f8fafc'); // capsule
      px(ctx, cx - 2, y - 8, 4, 2, '#0ea5e9');
      if (showFairing) {
        px(ctx, cx - 1, y - 16, 2, 6, '#f8fafc'); // launch abort tower
      }
    } else if (stack.topId === 'pod_hls') {
      px(ctx, cx - 5, y - 8, 10, 8, '#eab308');
      px(ctx, cx - 4, y - 13, 8, 5, '#f8fafc');
      px(ctx, cx - 2, y - 11, 4, 2, '#38bdf8');
    }
  });

  spriteCache.set(key, sprite);
  return sprite;
}
