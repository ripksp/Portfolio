// High-Craft OLED Rim-Lit 3/4 Isometric Pixel-Art Sprite Generator (Artemis Edition)

const spriteCache = new Map();

const ROLE_TRIM = {
  pilot: '#38bdf8',
  engineer: '#fb7185',
  scientist: '#34d399',
  commander: '#fbbf24',
  medic: '#fbbf24',
};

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

function ell(ctx, cx, cy, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

function poly(ctx, pts, fill, stroke = null, lw = 1) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lw;
    ctx.stroke();
  }
}

function drawShadedCylinder(ctx, x, y, w, h, palette = {}) {
  const out = palette.out || '#0b1120';
  const hi = palette.hi || '#ffffff';
  const light = palette.light || '#eef4fb';
  const mid = palette.mid || '#cbd5e1';
  const dark = palette.dark || '#64748b';
  const deep = palette.deep || '#334155';

  px(ctx, x - 1, y, w + 2, h, out);
  px(ctx, x, y, w, h, mid);
  const wHi = Math.max(1, Math.round(w * 0.2));
  const wLt = Math.max(1, Math.round(w * 0.26));
  const wDk = Math.max(1, Math.round(w * 0.22));
  const wDp = Math.max(1, Math.round(w * 0.14));
  px(ctx, x, y, wHi, h, hi);
  px(ctx, x + wHi, y, wLt, h, light);
  px(ctx, x + w - wDk - wDp, y, wDk, h, dark);
  px(ctx, x + w - wDp, y, wDp, h, deep);
}

function drawArtemisHlsHiRes(ctx) {
  const out = '#0b1120';

  // Back landing legs (recessed behind hull)
  poly(ctx, [[15, 45], [8, 56], [10, 57], [17, 47]], '#334155', out, 1);
  poly(ctx, [[33, 45], [40, 56], [38, 57], [31, 47]], '#1e293b', out, 1);
  ell(ctx, 9, 57, 3.5, 1.5, '#475569');
  ell(ctx, 39, 57, 3.5, 1.5, '#334155');

  // Upper circular docking collar & RCS ring
  px(ctx, 18, 4, 12, 5, out);
  drawShadedCylinder(ctx, 19, 5, 10, 3, { hi: '#ffffff', light: '#e2e8f0', mid: '#94a3b8', dark: '#475569', deep: '#1e293b' });
  ell(ctx, 24, 5, 5, 1.8, '#e2e8f0');
  ell(ctx, 24, 5, 3, 1, '#0f172a');

  // Tapered ceramic-white nose cap
  poly(ctx, [[18, 9], [30, 9], [34, 18], [14, 18]], '#e2e8f0', out, 1.5);
  poly(ctx, [[18, 9], [22, 9], [19, 18], [15, 18]], '#ffffff');
  poly(ctx, [[27, 9], [30, 9], [33, 18], [29, 18]], '#64748b');
  px(ctx, 21, 10, 2, 2, '#94a3b8');

  // Recessed wrap-around cockpit visor with cyan specular reflection
  poly(ctx, [[15, 18], [33, 18], [34, 24], [14, 24]], '#0f172a', out, 1.5);
  px(ctx, 17, 19, 14, 4, '#0c4a6e');
  px(ctx, 18, 19, 8, 2, '#0284c7');
  px(ctx, 19, 19, 5, 1, '#22d3ee');
  px(ctx, 27, 21, 3, 1, '#38bdf8');
  // Window mullions
  px(ctx, 22, 18, 1, 6, '#1e293b');
  px(ctx, 28, 18, 1, 6, '#1e293b');

  // Main ceramic titanium-white cylindrical fuselage (4-tone)
  drawShadedCylinder(ctx, 14, 24, 20, 27);
  // Horizontal seam bands & avionics rings
  px(ctx, 14, 30, 20, 1, '#64748b');
  px(ctx, 14, 43, 20, 2, '#334155');
  px(ctx, 15, 43, 4, 2, '#94a3b8');
  // Vertical RCS thruster quads
  px(ctx, 12, 28, 2, 4, '#334155');
  px(ctx, 34, 28, 2, 4, '#1e293b');
  px(ctx, 13, 29, 1, 2, '#22d3ee');
  px(ctx, 34, 29, 1, 2, '#fb7185');

  // Crisp cobalt/coral Artemis A-chevron insignia
  px(ctx, 22, 32, 3, 2, '#2563eb');
  px(ctx, 21, 34, 2, 3, '#2563eb');
  px(ctx, 24, 34, 2, 3, '#1d4ed8');
  px(ctx, 20, 37, 2, 3, '#3b82f6');
  px(ctx, 25, 37, 2, 3, '#fb7185');
  px(ctx, 21, 38, 6, 1, '#fb7185');
  px(ctx, 22, 36, 4, 1, '#f8fafc');

  // Lower dark steel thrust skirt & bell
  drawShadedCylinder(ctx, 15, 49, 18, 4, { hi: '#94a3b8', light: '#64748b', mid: '#475569', dark: '#334155', deep: '#0f172a' });
  poly(ctx, [[19, 53], [29, 53], [31, 59], [17, 59]], '#334155', out, 1.2);
  px(ctx, 19, 54, 3, 4, '#64748b');

  // Front-left & front-right splayed landing legs + diagonal struts + circular footpads
  poly(ctx, [[15, 44], [6, 61], [9, 62], [18, 47]], '#cbd5e1', out, 1.2);
  poly(ctx, [[15, 51], [10, 58], [12, 59], [17, 52]], '#94a3b8', out, 0.8);
  ell(ctx, 7, 62, 5, 2.2, '#475569');
  ell(ctx, 7, 61.5, 4, 1.5, '#cbd5e1');

  poly(ctx, [[33, 44], [42, 61], [39, 62], [30, 47]], '#64748b', out, 1.2);
  poly(ctx, [[33, 51], [38, 58], [36, 59], [31, 52]], '#475569', out, 0.8);
  ell(ctx, 41, 62, 5, 2.2, '#334155');
  ell(ctx, 41, 61.5, 4, 1.5, '#94a3b8');

  // Lowered crew boarding ladder / ramp with rungs
  poly(ctx, [[22, 46], [26, 46], [24, 65], [17, 65]], '#1e293b', out, 1);
  for (let i = 0; i < 6; i++) {
    const t = i / 5;
    const lx = 22 - t * 4.5;
    const ly = 48 + t * 15;
    px(ctx, lx, ly, 5, 1.5, i % 2 === 0 ? '#e2e8f0' : '#94a3b8');
  }
  // Airlock door highlight at top of ramp
  px(ctx, 21, 41, 6, 5, '#0f172a');
  px(ctx, 22, 42, 4, 3, '#334155');
  px(ctx, 23, 42, 2, 1, '#22d3ee');
}

export function getRocketSprite(typeId) {
  const key = `rocket_hi_${typeId}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const sprite = makeCanvas(48, 72, (ctx) => {
    const out = '#0b1120';
    if (typeId === 'hls_lander' || typeId === 'selene_lander' || typeId === 'valkyrie_lander') {
      drawArtemisHlsHiRes(ctx);
      return;
    }

    if (typeId === 'scout_1') {
      // Crisp coral-tipped payload fairing with specular highlight & separation seam
      poly(ctx, [[24, 3], [29, 12], [19, 12]], '#fb7185', out, 1.3);
      poly(ctx, [[24, 4], [20, 12], [24, 12]], '#fda4af');
      drawShadedCylinder(ctx, 18, 12, 12, 10);
      px(ctx, 18, 21, 12, 2, '#1e293b'); // fairing separation ring
      // Main booster stage with NASA black/white roll-telemetry pattern & cobalt/coral bands
      drawShadedCylinder(ctx, 18, 23, 12, 36);
      px(ctx, 18, 27, 12, 4, '#fb7185');
      px(ctx, 19, 27, 3, 4, '#fda4af');
      px(ctx, 18, 33, 6, 3, '#0f172a'); // NASA roll-pattern checker
      px(ctx, 24, 36, 6, 3, '#0f172a');
      px(ctx, 18, 41, 12, 2, '#2563eb');
      px(ctx, 26, 23, 1, 35, '#475569'); // LOX feedline raceway
      // Swept delta stabilizer fins
      poly(ctx, [[18, 47], [9, 62], [18, 59]], '#fb7185', out, 1.2);
      poly(ctx, [[18, 48], [12, 60], [18, 58]], '#fda4af');
      poly(ctx, [[30, 47], [39, 62], [30, 59]], '#be123c', out, 1.2);
      // Shaded gimbaled engine bell
      drawShadedCylinder(ctx, 19, 58, 10, 3, { hi: '#94a3b8', light: '#64748b', mid: '#475569', dark: '#334155', deep: '#0f172a' });
      poly(ctx, [[20, 61], [28, 61], [30, 65], [18, 65]], '#334155', out, 1.2);
      px(ctx, 20, 62, 3, 2, '#94a3b8');
      return;
    }

    if (typeId === 'falcon_r') {
      poly(ctx, [[24, 2], [30, 11], [18, 11]], '#f8fafc', out, 1.2);
      drawShadedCylinder(ctx, 18, 11, 12, 48);
      px(ctx, 18, 23, 12, 5, '#0f172a'); // interstage
      px(ctx, 19, 14, 3, 8, '#22d3ee');
      px(ctx, 14, 24, 4, 3, '#475569'); // grid fins
      px(ctx, 30, 24, 4, 3, '#475569');
      px(ctx, 19, 44, 10, 13, '#cbd5e1'); // reentry soot
      // Folded landing legs
      poly(ctx, [[18, 48], [12, 65], [15, 65], [19, 55]], '#334155', out, 1);
      poly(ctx, [[30, 48], [36, 65], [33, 65], [29, 55]], '#1e293b', out, 1);
      px(ctx, 19, 59, 10, 4, '#334155');
      return;
    }

    if (typeId === 'ares_heavy') {
      poly(ctx, [[24, 3], [32, 16], [16, 16]], '#cbd5e1', out, 1.4);
      poly(ctx, [[24, 4], [19, 16], [23, 16]], '#ffffff');
      drawShadedCylinder(ctx, 16, 16, 16, 44, { hi: '#ffffff', light: '#e2e8f0', mid: '#94a3b8', dark: '#475569', deep: '#1e293b' });
      // Dark ceramic heatshield edge on right flank
      px(ctx, 29, 16, 3, 44, '#1e293b');
      // Cabin window + Artemis chevron
      px(ctx, 19, 19, 8, 5, '#0f172a');
      px(ctx, 20, 20, 6, 3, '#0284c7');
      px(ctx, 20, 20, 3, 1, '#22d3ee');
      px(ctx, 20, 28, 6, 2, '#3b82f6');
      px(ctx, 20, 31, 6, 2, '#fb7185');
      // Forward & aft aero flaps
      poly(ctx, [[16, 14], [9, 20], [16, 24]], '#1e293b', out, 1);
      poly(ctx, [[32, 14], [39, 20], [32, 24]], '#0f172a', out, 1);
      poly(ctx, [[16, 44], [6, 56], [16, 60]], '#1e293b', out, 1);
      poly(ctx, [[32, 44], [42, 56], [32, 60]], '#0f172a', out, 1);
      px(ctx, 17, 60, 14, 4, '#334155');
      return;
    }

    if (typeId === 'gemini_pod' || typeId === 'orion_pod') {
      // Orion crew capsule + European Service Module with glossy cobalt solar wings
      px(ctx, 22, 6, 4, 6, '#cbd5e1');
      poly(ctx, [[21, 12], [27, 12], [33, 27], [15, 27]], '#eef4fb', out, 1.4);
      poly(ctx, [[21, 12], [23, 12], [19, 27], [16, 27]], '#ffffff');
      poly(ctx, [[26, 12], [27, 12], [32, 27], [28, 27]], '#64748b');
      px(ctx, 14, 27, 20, 4, '#1e293b'); // heatshield rim
      px(ctx, 21, 17, 6, 4, '#0f172a');
      px(ctx, 22, 18, 4, 2, '#22d3ee');
      // Service Module + X-wings
      drawShadedCylinder(ctx, 17, 31, 14, 17);
      px(ctx, 17, 36, 14, 3, '#fb7185');
      poly(ctx, [[2, 33], [16, 33], [16, 44], [2, 44]], '#1d4ed8', out, 1.2);
      poly(ctx, [[32, 33], [46, 33], [46, 44], [32, 44]], '#1d4ed8', out, 1.2);
      for (let sx = 5; sx <= 13; sx += 4) px(ctx, sx, 33, 1, 11, '#22d3ee');
      for (let sx = 35; sx <= 43; sx += 4) px(ctx, sx, 33, 1, 11, '#22d3ee');
      poly(ctx, [[20, 48], [28, 48], [30, 56], [18, 56]], '#334155', out, 1.2);
      return;
    }

    if (typeId === 'hermes_cruiser') {
      drawShadedCylinder(ctx, 19, 6, 10, 9);
      px(ctx, 10, 14, 28, 6, out);
      px(ctx, 11, 15, 26, 4, '#cbd5e1');
      px(ctx, 12, 16, 24, 2, '#22d3ee');
      px(ctx, 22, 20, 4, 26, '#94a3b8');
      drawShadedCylinder(ctx, 12, 25, 8, 12);
      drawShadedCylinder(ctx, 28, 25, 8, 12);
      poly(ctx, [[3, 35], [13, 35], [13, 45], [3, 45]], '#1d4ed8', out, 1);
      poly(ctx, [[35, 35], [45, 35], [45, 45], [35, 45]], '#1d4ed8', out, 1);
      drawShadedCylinder(ctx, 18, 46, 12, 7, { hi: '#fde047', light: '#fbbf24', mid: '#d97706', dark: '#92400e', deep: '#451a03' });
      poly(ctx, [[20, 53], [28, 53], [31, 64], [17, 64]], '#334155', out, 1.2);
      px(ctx, 20, 62, 8, 3, '#22d3ee');
      return;
    }

    if (typeId === 'clydesdale_freighter') {
      drawShadedCylinder(ctx, 18, 6, 12, 8);
      drawShadedCylinder(ctx, 8, 16, 13, 15, { hi: '#fde047', light: '#fbbf24', mid: '#f59e0b', dark: '#b45309', deep: '#78350f' });
      drawShadedCylinder(ctx, 27, 16, 13, 15, { hi: '#a5f3fc', light: '#22d3ee', mid: '#0284c7', dark: '#0369a1', deep: '#0c4a6e' });
      drawShadedCylinder(ctx, 8, 34, 13, 15, { hi: '#a5f3fc', light: '#22d3ee', mid: '#0284c7', dark: '#0369a1', deep: '#0c4a6e' });
      drawShadedCylinder(ctx, 27, 34, 13, 15, { hi: '#fde047', light: '#fbbf24', mid: '#f59e0b', dark: '#b45309', deep: '#78350f' });
      px(ctx, 22, 13, 4, 42, '#f8fafc');
      px(ctx, 17, 52, 14, 7, '#334155');
      px(ctx, 19, 59, 10, 3, '#22d3ee');
      return;
    }

    // Titan Bulk Freighter
    drawShadedCylinder(ctx, 16, 8, 16, 10);
    drawShadedCylinder(ctx, 11, 18, 26, 38);
    px(ctx, 11, 25, 26, 5, '#22d3ee');
    px(ctx, 11, 39, 26, 5, '#fb7185');
    poly(ctx, [[11, 44], [5, 58], [11, 56]], '#334155', out, 1.2);
    poly(ctx, [[37, 44], [43, 58], [37, 56]], '#1e293b', out, 1.2);
    px(ctx, 14, 56, 20, 6, '#334155');
  });

  spriteCache.set(key, sprite);
  return sprite;
}

// High-detail 64x54 3/4 Isometric Pixel-Art Colony & Earth HQ Buildings (Grounded Plinths + Right-Cast Shadows)
export function getIsoBuildingSprite(id, frame = 0, level = 1) {
  const lvl = Math.max(1, Math.min(5, Math.floor(Number(level) || 1)));
  const key = `isobldg_g3_${id}_${frame}_${lvl}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const sprite = makeCanvas(64, 54, (ctx) => {
    const out = '#0b1120';
    const shCol = 'rgba(9, 14, 23, 0.34)';

    // Helper: grounded isometric diamond concrete/metallic foundation pad with right-only cast shadow
    const drawIsoPad = (cx, cy, rx, ry, thickness = 3) => {
      poly(ctx, [
        [cx, cy - ry],
        [cx + rx + 7, cy - 1],
        [cx + 7, cy + ry + thickness],
        [cx, cy + ry + thickness],
      ], shCol);
      poly(ctx, [
        [cx - rx, cy],
        [cx, cy + ry],
        [cx, cy + ry + thickness],
        [cx - rx, cy + thickness],
      ], '#475569', out, 1.1);
      poly(ctx, [
        [cx, cy + ry],
        [cx + rx, cy],
        [cx + rx, cy + thickness],
        [cx, cy + ry + thickness],
      ], '#1e293b', out, 1.1);
      poly(ctx, [
        [cx, cy - ry],
        [cx + rx, cy],
        [cx, cy + ry],
        [cx - rx, cy],
      ], '#64748b', out, 1.1);
    };

    switch (id) {
      case 'greenhouse': {
        // Smooth 35-deg lower-right directional shadow hugging shaded right collar (never below front rim)
        ell(ctx, 42, 39.5, 17, 6, shCol);

        // Smooth beveled metallic foundation plinth ring seated flush on ground
        ctx.save();
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(31, 39.5, 22, 8.2, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#cbd5e1';
        ctx.beginPath(); ctx.ellipse(31, 37.8, 21, 7.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();

        // Translucent emerald glass dome seated inside collar
        ctx.save();
        ctx.beginPath();
        ctx.arc(31, 37, 19.5, Math.PI, 0);
        ctx.quadraticCurveTo(50.5, 44, 31, 44);
        ctx.quadraticCurveTo(11.5, 44, 11.5, 37);
        ctx.closePath();
        const g = ctx.createRadialGradient(24, 24, 2, 31, 34, 22);
        g.addColorStop(0, '#6ee7b7');
        g.addColorStop(0.5, '#10b981');
        g.addColorStop(1, '#065f46');
        ctx.fillStyle = g;
        ctx.fill();

        // Lush interior hydroponics beds & miniature pixel trees
        ctx.clip();
        ell(ctx, 23, 38, 8, 4, '#15803d');
        ell(ctx, 39, 38, 8, 4, '#166534');
        px(ctx, 20, 29, 2, 8, '#78350f');
        ell(ctx, 21, 28, 5, 4.5, '#22c55e');
        ell(ctx, 20, 26, 3, 2.5, '#86efac');
        px(ctx, 30, 26, 2, 10, '#78350f');
        ell(ctx, 31, 24, 6, 5.5, '#4ade80');
        ell(ctx, 29, 22, 3.5, 3, '#bbf7d0');
        if (lvl >= 2) {
          px(ctx, 40, 30, 2, 7, '#78350f');
          ell(ctx, 41, 29, 5, 4, '#34d399');
        }
        // Geodesic dome ribs
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.72)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(31, 37, 10, 19.5, 0, Math.PI, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(31, 17.5); ctx.lineTo(31, 44); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(13, 32); ctx.quadraticCurveTo(31, 37, 49, 32); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(17, 25); ctx.quadraticCurveTo(31, 29, 45, 25); ctx.stroke();
        ctx.strokeStyle = 'rgba(236, 253, 245, 0.85)';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(31, 37, 15.5, Math.PI * 1.12, Math.PI * 1.42); ctx.stroke();
        // Smooth titanium collar band along bottom rim
        ctx.fillStyle = '#94a3b8';
        ctx.fillRect(10, 41.8, 42, 3);
        ctx.restore();

        // Crisp upper dome silhouette + softer slate ground collar seam
        ctx.strokeStyle = out;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(31, 37, 19.5, Math.PI, 0); ctx.stroke();
        ctx.strokeStyle = '#1e293b';
        ctx.beginPath();
        ctx.moveTo(11.5, 37);
        ctx.quadraticCurveTo(11.5, 44.2, 31, 44.2);
        ctx.quadraticCurveTo(50.5, 44.2, 50.5, 37);
        ctx.stroke();

        // Grounded cyan airlock collar + threshold step
        poly(ctx, [[42, 35], [51, 32], [51, 42], [42, 44]], '#e2e8f0', out, 1.2);
        poly(ctx, [[43, 44], [51, 42], [54, 43], [46, 45]], '#475569', out, 1);
        px(ctx, 45, 37, 3, 4, '#22d3ee');
        break;
      }
      case 'habitat': {
        // Directional shadow cast right/lower-right behind habitat & airlock (zero overhang below y=45.5)
        ell(ctx, 41, 40, 19, 6, shCol);

        // Smooth grounded metallic foundation collar
        ctx.save();
        ctx.fillStyle = '#334155';
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.ellipse(27, 40.5, 21, 7.6, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.restore();

        // Right airlock attachment box + grounded entry ramp
        poly(ctx, [[38, 28], [55, 32], [55, 42], [38, 41]], '#cbd5e1', out, 1.4);
        poly(ctx, [[38, 28], [49, 24], [55, 32]], '#f8fafc', out, 1.2);
        poly(ctx, [[42, 41], [55, 42], [58, 44], [45, 44]], '#475569', out, 1);
        px(ctx, 44, 33, 6, 5, '#0f172a');
        px(ctx, 45, 34, 4, 3, '#22d3ee');

        // Ceramic-white geodesic pressurized dome
        ctx.save();
        ctx.beginPath();
        ctx.arc(27, 38, 19.5, Math.PI, 0);
        ctx.quadraticCurveTo(46.5, 45, 27, 45);
        ctx.quadraticCurveTo(7.5, 45, 7.5, 38);
        ctx.closePath();
        const hg = ctx.createRadialGradient(19, 23, 2, 27, 34, 24);
        hg.addColorStop(0, '#ffffff');
        hg.addColorStop(0.55, '#e2e8f0');
        hg.addColorStop(1, '#64748b');
        ctx.fillStyle = hg;
        ctx.fill();
        ctx.clip();
        ctx.strokeStyle = 'rgba(100, 116, 139, 0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.ellipse(27, 38, 9, 19.5, 0, Math.PI, 0); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(27, 18.5); ctx.lineTo(27, 45); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(8, 31); ctx.quadraticCurveTo(27, 36, 46, 31); ctx.stroke();
        // Smooth beveled slate foundation skirt band
        ctx.fillStyle = '#64748b';
        ctx.fillRect(7, 41.8, 40, 2);
        ctx.fillStyle = '#334155';
        ctx.fillRect(7, 43.2, 40, 2.5);
        ctx.restore();

        ctx.strokeStyle = out;
        ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.arc(27, 38, 19.5, Math.PI, 0); ctx.stroke();
        ctx.strokeStyle = '#1e293b';
        ctx.beginPath();
        ctx.moveTo(7.5, 38);
        ctx.quadraticCurveTo(7.5, 45, 27, 45);
        ctx.quadraticCurveTo(46.5, 45, 46.5, 38);
        ctx.stroke();

        // Warm lit recessed habitat portholes
        for (const [wx, wy, col] of [[15, 34, '#fbbf24'], [25, 35, '#fbbf24'], [34, 34, lvl >= 2 ? '#22d3ee' : '#fbbf24']]) {
          px(ctx, wx - 1, wy - 1, 6, 5, out);
          px(ctx, wx, wy, 4, 3, col);
        }
        // Roof comms mast & blinking coral beacon
        px(ctx, 26, 9, 2, 10, '#64748b');
        px(ctx, 23, 12, 8, 1.5, '#cbd5e1');
        ell(ctx, 27, 8, 2.2, 2.2, frame === 0 ? '#fb7185' : '#22d3ee');
        break;
      }
      case 'solar_array': {
        // Unified low-profile metallic mounting rail bed + individual panel footings & right-cast shadows
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(11, 37); ctx.lineTo(48, 24);
        ctx.moveTo(19, 47); ctx.lineTo(44, 38);
        ctx.moveTo(15, 35); ctx.lineTo(25, 46);
        ctx.stroke();

        const panels = lvl >= 2
          ? [[4, 23], [22, 17], [40, 11], [12, 33], [30, 27]]
          : [[8, 23], [28, 16], [18, 33]];
        for (const [px0, py0] of panels) {
          poly(ctx, [
            [px0 + 7, py0 + 13],
            [px0 + 24, py0 + 8],
            [px0 + 28, py0 + 12],
            [px0 + 12, py0 + 16.5],
          ], shCol);
          poly(ctx, [
            [px0 + 5, py0 + 13],
            [px0 + 15, py0 + 10],
            [px0 + 18, py0 + 13],
            [px0 + 8, py0 + 16],
          ], '#64748b', out, 1);
          px(ctx, px0 + 8, py0 + 7, 2, 8, '#94a3b8');
          px(ctx, px0 + 13, py0 + 5, 2, 8, '#334155');
          poly(ctx, [[px0, py0 + 4], [px0 + 16, py0 - 3], [px0 + 22, py0 + 4], [px0 + 6, py0 + 11]], '#172554', out, 1.2);
          poly(ctx, [[px0 + 2, py0 + 4], [px0 + 15, py0 - 1.5], [px0 + 20, py0 + 4], [px0 + 7, py0 + 9.5]], '#1d4ed8');
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(px0 + 9, py0 + 1); ctx.lineTo(px0 + 13, py0 + 7);
          ctx.moveTo(px0 + 4, py0 + 6.5); ctx.lineTo(px0 + 17, py0 + 1.2);
          ctx.stroke();
          px(ctx, px0 + 10, py0 + 1, 3, 1.5, '#e0f2fe');
        }
        // Grounded power inverter junction box at front-left rail
        poly(ctx, [[6, 42], [13, 40], [16, 43], [9, 45]], '#e2e8f0', out, 1);
        px(ctx, 9, 42, 3, 1.5, frame === 0 ? '#34d399' : '#22d3ee');
        break;
      }
      case 'mine_rig': {
        // Right-cast directional shadow strictly behind/right of excavator tracks (zero shadow below y=46)
        poly(ctx, [[32, 39], [56, 34], [61, 38], [38, 44]], shCol);

        // Articulated boom & dipper arm reaching into crater pit on left
        const dipY = frame === 0 ? 40 : 43;
        poly(ctx, [[32, 23], [19, 14], [16, 17], [29, 26]], '#cbd5e1', out, 1.3);
        poly(ctx, [[19, 14], [11, 31], [14, 33], [22, 16]], '#94a3b8', out, 1.3);
        px(ctx, 18, 22, 2, 7, '#fbbf24');
        // Excavation bucket resting in regolith mound
        ell(ctx, 11, 43, 7, 2.5, 'rgba(71, 55, 41, 0.75)');
        poly(ctx, [[7, dipY - 6], [15, dipY - 5], [14, dipY], [5, dipY - 1]], '#475569', out, 1.2);
        px(ctx, 7, dipY - 3, 6, 2, '#fbbf24');

        // Caterpillar tracks planted flush on terrain
        poly(ctx, [[24, 39], [48, 35], [52, 41], [28, 46]], '#0f172a', out, 1.4);
        for (let tx = 28; tx <= 46; tx += 5) {
          ell(ctx, tx, 41, 2.2, 2.2, '#475569');
        }
        // Ceramic-white & slate excavator cab
        poly(ctx, [[27, 25], [47, 22], [50, 35], [29, 39]], '#e2e8f0', out, 1.4);
        poly(ctx, [[27, 25], [38, 20], [51, 22], [47, 25]], '#ffffff', out, 1.1);
        poly(ctx, [[47, 22], [51, 22], [54, 34], [50, 35]], '#64748b', out, 1.2);
        poly(ctx, [[30, 27], [39, 26], [40, 32], [31, 33]], '#0284c7', out, 1);
        px(ctx, 32, 27, 4, 2, '#22d3ee');
        px(ctx, 31, 35, 16, 2, '#fbbf24');
        ell(ctx, 43, 19, 1.8, 1.8, frame === 0 ? '#fbbf24' : '#fb7185');
        break;
      }
      case 'storage_depot': {
        // Grounded concrete foundation slab (tank + crates sit directly ON this slab!)
        drawIsoPad(31, 39, 26, 9, 3);
        // Tight shadow cast right on top of the slab
        ell(ctx, 25, 39, 9, 3, 'rgba(9,14,23,0.32)');
        // Ribbed white pressurized tank bolted onto left half of slab
        drawShadedCylinder(ctx, 12, 19, 16, 20);
        ell(ctx, 20, 39, 9, 3, '#334155');
        drawShadedCylinder(ctx, 12, 19, 16, 20);
        ell(ctx, 20, 19, 8, 3.5, '#f8fafc');
        px(ctx, 12, 28, 16, 3, '#22d3ee');
        // Stacked beveled amber/tan supply crates seated on right half of slab
        poly(ctx, [[29, 31], [44, 27], [51, 33], [36, 37]], '#fbbf24', out, 1.2);
        poly(ctx, [[29, 31], [36, 37], [36, 43], [29, 38]], '#d97706', out, 1.2);
        poly(ctx, [[36, 37], [51, 33], [51, 39], [36, 43]], '#b45309', out, 1.2);
        poly(ctx, [[33, 24], [43, 21], [48, 25], [38, 28]], '#f8fafc', out, 1.1);
        poly(ctx, [[33, 24], [38, 28], [38, 33], [33, 29]], '#cbd5e1', out, 1.1);
        poly(ctx, [[38, 28], [48, 25], [48, 30], [38, 33]], '#64748b', out, 1.1);
        px(ctx, 39, 28, 4, 2, '#22d3ee');
        break;
      }
      case 'fission_reactor': {
        // Grounded concrete radiation-shield pad + right-cast radiator shadow
        drawIsoPad(32, 40, 21, 7.5, 3);
        ell(ctx, 43, 39, 13, 5, shCol);
        // Shielded core cylinder + bolted base collar + diagonal anchor buttresses
        ell(ctx, 32, 41, 12.5, 4.5, '#1e293b');
        drawShadedCylinder(ctx, 21, 23, 22, 18, { hi: '#e2e8f0', light: '#cbd5e1', mid: '#64748b', dark: '#334155', deep: '#1e293b' });
        poly(ctx, [[19, 41], [22, 34], [24, 35], [22, 42]], '#475569', out, 1);
        poly(ctx, [[45, 41], [42, 34], [40, 35], [42, 42]], '#334155', out, 1);
        px(ctx, 27, 28, 10, 8, '#064e3b');
        px(ctx, 28, 29, 8, 6, frame === 0 ? '#34d399' : '#6ee7b7');
        // Kilopower white umbrella radiator canopy
        poly(ctx, [[32, 7], [55, 17], [32, 24], [9, 17]], '#f8fafc', out, 1.4);
        poly(ctx, [[32, 7], [55, 17], [32, 24]], '#cbd5e1');
        px(ctx, 31, 7, 2, 17, '#64748b');
        break;
      }
      case 'refinery':
      case 'sabatier_plant': {
        // Grounded steel/concrete process skid deck (columns sit directly ON skid!)
        drawIsoPad(28, 40, 23, 8, 3);
        drawShadedCylinder(ctx, 13, 18, 14, 22);
        ell(ctx, 20, 40, 7.5, 2.6, '#334155');
        px(ctx, 13, 24, 14, 3, id === 'refinery' ? '#f97316' : '#22d3ee');
        drawShadedCylinder(ctx, 31, 12, 11, 28, { hi: '#cbd5e1', light: '#94a3b8', mid: '#64748b', dark: '#475569', deep: '#1e293b' });
        ell(ctx, 36.5, 40, 6, 2.2, '#1e293b');
        px(ctx, 27, 28, 4, 4, '#475569');
        px(ctx, 24, 37, 8, 3, '#334155'); // base manifold pipe on skid
        px(ctx, 17, 33, 6, 5, frame === 0 ? '#fbbf24' : '#f97316');
        ell(ctx, 36.5, 12, 5.5, 2, '#cbd5e1');
        break;
      }
      case 'hangar': {
        // Directional polygon shadow cast strictly right from right wall (ZERO shadow below front-left wall 10,38 -> 28,46!)
        poly(ctx, [[28, 46], [54, 40], [63, 36], [42, 43]], shCol);
        // Grounded concrete apron slab extending from high-bay door
        poly(ctx, [[32, 45], [49, 41], [57, 44], [40, 48]], '#64748b', out, 1);

        poly(ctx, [[10, 14], [36, 8], [54, 14], [28, 21]], '#f8fafc', out, 1.4); // roof
        poly(ctx, [[10, 14], [28, 21], [28, 46], [10, 38]], '#e2e8f0', out, 1.4); // left wall
        poly(ctx, [[28, 21], [54, 14], [54, 40], [28, 46]], '#94a3b8', out, 1.4); // right shaded wall
        // Concrete foundation plinth trim along wall base
        poly(ctx, [[10, 36], [28, 44], [28, 46], [10, 38]], '#94a3b8', out, 1);
        poly(ctx, [[28, 44], [54, 38], [54, 40], [28, 46]], '#475569', out, 1);
        // Vertical dark-slate high-bay door
        poly(ctx, [[34, 22], [47, 19], [47, 41], [34, 44]], '#0f172a', out, 1.2);
        px(ctx, 36, 24, 9, 16, '#1e293b');
        px(ctx, 36, 24, 9, 2, '#334155');
        // Cobalt/coral stripe on left wall
        poly(ctx, [[14, 19], [24, 23], [24, 26], [14, 22]], '#2563eb');
        poly(ctx, [[14, 24], [24, 28], [24, 30], [14, 26]], '#fb7185');
        px(ctx, 13, 33, 3, 3, '#fbbf24');
        ell(ctx, 34, 9, 2, 2, '#fb7185');
        break;
      }
      case 'research_lab': {
        // Right-cast directional shadow ONLY (zero shadow below front-left wall 10,38 -> 30,44)
        poly(ctx, [[30, 44], [54, 38], [62, 35], [40, 42]], shCol);

        poly(ctx, [[10, 26], [34, 20], [54, 26], [30, 33]], '#f8fafc', out, 1.3);
        poly(ctx, [[10, 26], [30, 33], [30, 44], [10, 38]], '#e2e8f0', out, 1.3);
        poly(ctx, [[30, 33], [54, 26], [54, 38], [30, 44]], '#64748b', out, 1.3);
        // Grounded foundation curb
        poly(ctx, [[10, 36], [30, 42], [30, 44], [10, 38]], '#94a3b8', out, 1);
        poly(ctx, [[30, 42], [54, 36], [54, 38], [30, 44]], '#334155', out, 1);
        // White observatory dome on top
        ctx.beginPath(); ctx.arc(28, 22, 12, Math.PI, 0); ctx.closePath();
        ctx.fillStyle = '#f8fafc'; ctx.fill(); ctx.strokeStyle = out; ctx.lineWidth = 1.4; ctx.stroke();
        px(ctx, 27, 13, 4, 9, '#0f172a');
        px(ctx, 28, 14, 2, 5, '#22d3ee');
        px(ctx, 36, 33, 12, 4, frame === 0 ? '#34d399' : '#22d3ee');
        px(ctx, 15, 31, 8, 4, '#22d3ee');
        break;
      }
      case 'astronaut_center': {
        // Right-cast directional shadow ONLY (zero shadow below front-left wall 12,37 -> 28,44)
        poly(ctx, [[28, 44], [52, 38], [60, 35], [38, 42]], shCol);

        poly(ctx, [[12, 22], [36, 16], [52, 22], [28, 29]], '#e2e8f0', out, 1.3);
        poly(ctx, [[12, 22], [28, 29], [28, 44], [12, 37]], '#f8fafc', out, 1.3);
        poly(ctx, [[28, 29], [52, 22], [52, 38], [28, 44]], '#475569', out, 1.3);
        // Grounded foundation curb
        poly(ctx, [[12, 35], [28, 42], [28, 44], [12, 37]], '#94a3b8', out, 1);
        poly(ctx, [[28, 42], [52, 36], [52, 38], [28, 44]], '#334155', out, 1);
        // Sleek cyan glass ribbon windows
        poly(ctx, [[15, 27], [25, 31], [25, 36], [15, 32]], '#0284c7');
        poly(ctx, [[31, 31], [49, 26], [49, 32], [31, 37]], '#0284c7');
        poly(ctx, [[31, 31], [49, 26], [49, 28], [31, 33]], '#22d3ee');
        break;
      }
      case 'fuel_depot': {
        // Grounded concrete containment pad / bund slab (spheres bolt directly onto this pad!)
        drawIsoPad(31, 40, 26, 8.5, 3);
        px(ctx, 16, 36, 30, 3, '#334155'); // ground transfer pipe manifold
        for (const [scx, sy, band] of [[20, 27, '#fb7185'], [42, 25, '#22d3ee']]) {
          // Sphere shadow cast right onto the concrete containment pad
          ell(ctx, scx + 4, sy + 13, 9, 3, 'rgba(9,14,23,0.34)');
          // Diagonal A-frame steel legs bolted directly into concrete pad
          poly(ctx, [[scx - 6, sy + 6], [scx - 10, sy + 14], [scx - 7, sy + 14], [scx - 4, sy + 7]], '#64748b', out, 0.9);
          poly(ctx, [[scx + 6, sy + 6], [scx + 10, sy + 14], [scx + 7, sy + 14], [scx + 4, sy + 7]], '#1e293b', out, 0.9);
          px(ctx, scx - 1, sy + 8, 2, 6, '#334155');
          const sg = ctx.createRadialGradient(scx - 5, sy - 6, 2, scx, sy, 14);
          sg.addColorStop(0, '#ffffff');
          sg.addColorStop(0.55, '#e2e8f0');
          sg.addColorStop(1, '#475569');
          ctx.beginPath(); ctx.arc(scx, sy, 12, 0, Math.PI * 2);
          ctx.fillStyle = sg; ctx.fill(); ctx.strokeStyle = out; ctx.lineWidth = 1.4; ctx.stroke();
          px(ctx, scx - 11, sy - 1, 22, 2.5, band);
        }
        break;
      }
      case 'med_dome': {
        // Grounded foundation collar + right-cast directional shadow
        drawIsoPad(31, 40, 23, 8, 3);
        ell(ctx, 43, 39, 13, 4.5, shCol);
        // Secondary wellness dome on right
        ell(ctx, 41, 39, 10, 3.8, '#334155');
        ctx.beginPath(); ctx.arc(41, 39, 9.5, Math.PI, 0); ctx.closePath();
        ctx.fillStyle = '#cbd5e1'; ctx.fill(); ctx.strokeStyle = out; ctx.lineWidth = 1.2; ctx.stroke();
        px(ctx, 37, 33, 8, 3, '#22d3ee');
        // Primary ceramic-white medical dome on left
        ell(ctx, 24, 40, 13.5, 4.8, '#334155');
        const mg = ctx.createRadialGradient(20, 26, 2, 24, 34, 15);
        mg.addColorStop(0, '#ffffff');
        mg.addColorStop(0.65, '#e2e8f0');
        mg.addColorStop(1, '#64748b');
        ctx.beginPath(); ctx.arc(24, 40, 13, Math.PI, 0); ctx.closePath();
        ctx.fillStyle = mg; ctx.fill(); ctx.strokeStyle = out; ctx.lineWidth = 1.4; ctx.stroke();
        // Glowing cyan atrium band + crisp coral-red aerospace medical cross
        px(ctx, 15, 36, 18, 2.5, frame === 0 ? '#22d3ee' : '#67e8f9');
        px(ctx, 22.5, 29, 3, 7, '#fb7185');
        px(ctx, 20.5, 31, 7, 3, '#fb7185');
        break;
      }
      case 'surface_lab': {
        // Grounded foundation curb + strictly right-cast shadow
        poly(ctx, [[31, 44], [53, 38], [60, 35], [40, 42]], shCol);
        poly(ctx, [[11, 25], [33, 19], [53, 25], [31, 32]], '#f8fafc', out, 1.3);
        poly(ctx, [[11, 25], [31, 32], [31, 44], [11, 37]], '#e2e8f0', out, 1.3);
        poly(ctx, [[31, 32], [53, 25], [53, 38], [31, 44]], '#64748b', out, 1.3);
        poly(ctx, [[11, 35], [31, 42], [31, 44], [11, 37]], '#94a3b8', out, 1);
        poly(ctx, [[31, 42], [53, 36], [53, 38], [31, 44]], '#334155', out, 1);
        // Teal/cyan spectroscopy viewport + sample airlock drum
        poly(ctx, [[14, 29], [27, 33.5], [27, 38], [14, 33.5]], '#0d9488');
        poly(ctx, [[14, 29], [27, 33.5], [27, 35], [14, 30.5]], frame === 0 ? '#5eead4' : '#22d3ee');
        drawShadedCylinder(ctx, 36, 29, 10, 10);
        // Rooftop lidar sensor mast & spectrograph dish
        px(ctx, 31, 10, 2, 13, '#64748b');
        ell(ctx, 32, 10, 5, 2.2, '#f8fafc');
        ell(ctx, 32, 10, 2, 1, frame === 0 ? '#22d3ee' : '#34d399');
        break;
      }
      case 'mass_driver': {
        // Heavy anchored concrete recoil foundation pad + right-cast rail shadow
        drawIsoPad(28, 41, 24, 8, 3.5);
        poly(ctx, [[26, 41], [58, 32], [62, 35], [32, 44]], shCol);
        // Armored breech capacitor bank planted on left of pad
        poly(ctx, [[10, 29], [24, 25], [30, 29], [16, 33]], '#f8fafc', out, 1.3);
        poly(ctx, [[10, 29], [16, 33], [16, 42], [10, 38]], '#cbd5e1', out, 1.3);
        poly(ctx, [[16, 33], [30, 29], [30, 38], [16, 42]], '#475569', out, 1.3);
        // Support A-frame pylons bolted to pad
        poly(ctx, [[33, 39], [36, 24], [39, 24], [36, 39]], '#64748b', out, 1);
        poly(ctx, [[45, 36], [49, 16], [52, 16], [48, 36]], '#334155', out, 1);
        // Ascending electromagnetic twin-rail accelerator track (bottom-left -> upper-right)
        poly(ctx, [[18, 31], [56, 10], [59, 13], [21, 34]], '#1e293b', out, 1.3);
        poly(ctx, [[19, 30], [57, 9], [58, 11], [20, 32]], '#e2e8f0');
        // Glowing cyan electromagnetic accelerator coils along the rail
        for (let k = 0; k < 4; k++) {
          const cx0 = 25 + k * 9;
          const cy0 = 27 - k * 5;
          const activeCoil = (frame + k) % 2 === 0;
          poly(ctx, [[cx0 - 2, cy0 - 3], [cx0 + 2, cy0 - 5], [cx0 + 4, cy0 + 1], [cx0, cy0 + 3]], activeCoil ? '#22d3ee' : '#0284c7', out, 0.9);
        }
        ell(ctx, 58, 10, 2.5, 2.5, frame === 0 ? '#67e8f9' : '#fbbf24');
        break;
      }
      case 'cloud_scoop': {
        // Anchored aerostat intake skid deck + right-cast shadow
        drawIsoPad(31, 40, 24, 8, 3);
        ell(ctx, 43, 39, 12, 4, shCol);
        // Cryogenic condenser tank behind turbines
        drawShadedCylinder(ctx, 32, 17, 15, 22);
        px(ctx, 32, 25, 15, 3, '#22d3ee');
        // Dual Venturi atmospheric scoop cowlings facing left/front into wind stream
        for (const [sx, sy] of [[18, 29], [28, 33]]) {
          poly(ctx, [[sx - 6, sy - 6], [sx + 8, sy - 8], [sx + 8, sy + 4], [sx - 6, sy + 6]], '#cbd5e1', out, 1.3);
          ell(ctx, sx - 6, sy, 4.2, 6.2, '#0f172a');
          ell(ctx, sx - 6, sy, 3.0, 4.6, frame === 0 ? '#38bdf8' : '#22d3ee');
          px(ctx, sx - 7, sy - 1, 2.5, 2, '#f8fafc'); // turbine spinner hub
          px(ctx, sx - 2, sy + 5, 5, 4, '#475569'); // bolted deck strut
        }
        // Subtle intake vapor wisps
        px(ctx, 6 + frame * 2, 27, 4, 1.5, 'rgba(254, 240, 138, 0.75)');
        px(ctx, 13 + frame * 2, 33, 5, 1.5, 'rgba(165, 243, 252, 0.75)');
        break;
      }
      default:
        drawIsoPad(32, 40, 18, 6.5, 3);
        drawShadedCylinder(ctx, 18, 22, 28, 19);
        break;
    }
  });

  spriteCache.set(key, sprite);
  return sprite;
}

export function getPlanetSprite(kind = 'earth') {
  const key = `planet_${kind}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const sprite = makeCanvas(64, 64, (ctx) => {
    const cx = 32, cy = 32, r = 24;
    if (kind === 'earth') {
      // Atmospheric cyan halo
      const halo = ctx.createRadialGradient(cx, cy, r - 2, cx, cy, r + 8);
      halo.addColorStop(0, 'rgba(56, 189, 248, 0.55)');
      halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(cx, cy, r + 8, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
      const og = ctx.createRadialGradient(cx - 8, cy - 8, 2, cx, cy, r + 4);
      og.addColorStop(0, '#38bdf8');
      og.addColorStop(0.55, '#1d4ed8');
      og.addColorStop(1, '#1e3a8a');
      ctx.fillStyle = og; ctx.fillRect(0, 0, 64, 64);

      // Organic pixel continents
      const land = [
        [18, 16, 12, 8], [22, 24, 9, 10], [24, 34, 6, 9],
        [36, 18, 13, 7], [38, 25, 11, 12], [41, 37, 8, 6],
        [12, 28, 6, 6],
      ];
      for (const [lx, ly, lw, lh] of land) {
        px(ctx, lx, ly, lw, lh, '#15803d');
        px(ctx, lx + 1, ly + 1, Math.max(1, lw - 3), Math.max(1, lh - 3), '#22c55e');
        px(ctx, lx + 2, ly + 1, Math.max(1, lw - 6), 2, '#86efac');
      }
      // Swirling white pixel cloud bands
      ctx.fillStyle = 'rgba(248, 250, 252, 0.72)';
      px(ctx, 14, 20, 14, 2, 'rgba(255,255,255,0.75)');
      px(ctx, 30, 14, 16, 2, 'rgba(255,255,255,0.65)');
      px(ctx, 18, 32, 18, 2.5, 'rgba(255,255,255,0.68)');
      px(ctx, 34, 42, 12, 2, 'rgba(255,255,255,0.6)');
      // Crescent terminator shadow
      const sh = ctx.createRadialGradient(cx - 10, cy - 10, r * 0.5, cx + 10, cy + 10, r * 1.15);
      sh.addColorStop(0, 'rgba(0,0,0,0)');
      sh.addColorStop(0.65, 'rgba(9,14,23,0.12)');
      sh.addColorStop(1, 'rgba(4,7,18,0.54)');
      ctx.fillStyle = sh; ctx.fillRect(0, 0, 64, 64);
      ctx.restore();
    } else {
      // Mars rusty pixel orb
      const halo = ctx.createRadialGradient(cx, cy, r - 2, cx, cy, r + 7);
      halo.addColorStop(0, 'rgba(251, 146, 60, 0.4)');
      halo.addColorStop(1, 'rgba(251, 146, 60, 0)');
      ctx.fillStyle = halo;
      ctx.beginPath(); ctx.arc(cx, cy, r + 7, 0, Math.PI * 2); ctx.fill();

      ctx.save();
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
      const mg = ctx.createRadialGradient(cx - 8, cy - 8, 2, cx, cy, r + 4);
      mg.addColorStop(0, '#fb923c');
      mg.addColorStop(0.55, '#c2410c');
      mg.addColorStop(1, '#7c2d12');
      ctx.fillStyle = mg; ctx.fillRect(0, 0, 64, 64);
      px(ctx, 18, 26, 16, 6, '#7c2d12');
      px(ctx, 30, 32, 14, 7, '#9a3412');
      px(ctx, 20, 18, 12, 4, '#fdba74');
      px(ctx, 26, 9, 12, 4, '#f8fafc'); // polar ice cap
      const sh = ctx.createRadialGradient(cx - 10, cy - 10, r * 0.5, cx + 10, cy + 10, r * 1.15);
      sh.addColorStop(0, 'rgba(0,0,0,0)');
      sh.addColorStop(1, 'rgba(15,6,4,0.84)');
      ctx.fillStyle = sh; ctx.fillRect(0, 0, 64, 64);
      ctx.restore();
    }
  });

  spriteCache.set(key, sprite);
  return sprite;
}

// Keep legacy getBuildingSprite for any other callers (delegates to isometric art)
export function getBuildingSprite(id, frame = 0, level = 1) {
  return getIsoBuildingSprite(id, frame, level);
}

export function getAstronautSprite(frame = 0, roleOrTint = 'pilot') {
  const trim = (typeof roleOrTint === 'string' && roleOrTint.startsWith('#'))
    ? roleOrTint
    : (ROLE_TRIM[roleOrTint] || '#38bdf8');
  const key = `astro_hi2_${frame}_${trim}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const sprite = makeCanvas(14, 20, (ctx) => {
    const out = '#0b1120';
    // Directional right-cast boot shadow (zero downward overhang)
    ell(ctx, 9.5, 17.6, 3.8, 1.1, 'rgba(9,14,23,0.38)');
    // PLSS backpack
    px(ctx, 2, 7, 3, 6, out);
    px(ctx, 2, 8, 2, 4, '#94a3b8');
    // xEMU helmet & curved cyan visor
    px(ctx, 4, 1, 7, 6, out);
    px(ctx, 5, 2, 5, 4, '#f8fafc');
    px(ctx, 7, 3, 3, 2, '#0284c7');
    px(ctx, 7, 3, 2, 1, '#22d3ee');
    // Torso & role-coded chevron
    px(ctx, 4, 7, 7, 6, out);
    px(ctx, 5, 7, 5, 5, '#eef4fb');
    px(ctx, 5, 8, 5, 1.5, trim);
    // Stride arms & boots
    if (frame === 0) {
      px(ctx, 5, 13, 2, 5, '#f8fafc');
      px(ctx, 5, 17, 2.5, 1.5, '#334155');
      px(ctx, 8, 13, 2, 4, '#cbd5e1');
      px(ctx, 8, 16.5, 2.2, 1.5, '#1e293b');
    } else {
      px(ctx, 4, 13, 2, 4, '#cbd5e1');
      px(ctx, 4, 16.5, 2.2, 1.5, '#1e293b');
      px(ctx, 8, 13, 2, 5, '#f8fafc');
      px(ctx, 8, 17, 2.5, 1.5, '#334155');
    }
  });
  spriteCache.set(key, sprite);
  return sprite;
}

export function getRoverSprite(frame = 0, tier = 1) {
  const lv = Math.max(1, Math.min(3, Math.floor(Number(tier) || 1)));
  const key = `rover_hi3_${frame}_mk${lv}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const sprite = makeCanvas(34, 22, (ctx) => {
    const out = '#0b1120';
    // Right-cast chassis & wheel contact shadow (strictly tucked right/under tires)
    poly(ctx, [[8, 16], [28, 14], [32, 15.5], [14, 17.5]], 'rgba(9,14,23,0.36)');

    // Chassis bed
    const hullTop = lv === 3 ? '#f8fafc' : '#e2e8f0';
    const hullSide = lv === 3 ? '#3b82f6' : lv === 2 ? '#eab308' : '#94a3b8';
    poly(ctx, [[5, 10], [23, 7], [28, 12], [10, 15]], hullTop, out, 1.2);
    poly(ctx, [[10, 15], [28, 12], [28, 15], [10, 17]], hullSide, out, 1);

    if (lv === 1) {
      // Mk.I: Open-frame Artemis LTV
      px(ctx, 11, 11, 8, 2, '#22d3ee');
      px(ctx, 10, 6, 1.5, 6, '#64748b');
      px(ctx, 18, 5, 1.5, 6, '#64748b');
      px(ctx, 10, 5, 9.5, 1.5, '#cbd5e1');
    } else if (lv === 2) {
      // Mk.II: Pressurized cabin canopy + dorsal solar wing
      poly(ctx, [[10, 6], [20, 4.5], [23, 9], [12, 11]], '#f8fafc', out, 1.1);
      poly(ctx, [[15, 6.2], [21, 5.5], [22.5, 8.8], [16, 9.8]], '#0284c7');
      px(ctx, 16, 6.4, 4, 1.5, '#67e8f9');
      poly(ctx, [[6, 5], [13, 4], [14, 6.5], [7, 7.5]], '#1d4ed8', out, 0.9); // solar deck
    } else {
      // Mk.III: Armored Deep-Core Lab LTV + RTG fin + laser mast + front core-drill arm
      poly(ctx, [[9, 5], [21, 3.5], [24.5, 9], [12, 11.5]], '#ffffff', out, 1.2);
      poly(ctx, [[15, 5.2], [22, 4.5], [23.5, 8.5], [16, 9.5]], '#0284c7');
      px(ctx, 16.5, 5.5, 4.5, 1.5, '#22d3ee');
      poly(ctx, [[5, 5], [9, 4], [9, 9], [5, 10]], '#fb7185', out, 0.9); // RTG radiator fin
      px(ctx, 27, 10, 4, 1.8, '#fbbf24'); // front core-drill boom
      px(ctx, 15, 1, 1.5, 4, '#cbd5e1');
      ell(ctx, 15.8, 1.2, 1.8, 1.2, frame === 0 ? '#34d399' : '#22d3ee');
    }

    // Comms dish & headlights
    px(ctx, 22, 2.5, 1.5, 5.5, '#94a3b8');
    ell(ctx, 23, 2.5, 3, 1.5, '#f8fafc');
    px(ctx, 27, 12, 2, 1.5, '#fef08a');

    // Wheels (4 wheels on Mk.I, 6 bogie wheels on Mk.II & Mk.III)
    const wCol = frame === 0 ? '#0f172a' : '#1e293b';
    const wheels = lv >= 2
      ? [[7, 15], [12.5, 16], [18, 15.2], [22, 14], [26.5, 14.8]]
      : [[7, 15], [14, 16], [22, 14], [26.5, 15]];
    for (const [wx, wy] of wheels) {
      ell(ctx, wx, wy, 2.5, 2.5, out);
      ell(ctx, wx, wy, 1.7, 1.7, wCol);
      px(ctx, wx - 0.5, wy - 0.5, 1, 1, lv === 3 ? '#38bdf8' : '#94a3b8');
    }
  });
  spriteCache.set(key, sprite);
  return sprite;
}

export function getSatelliteSprite(typeId) {
  const key = `sat_${typeId}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const sprite = makeCanvas(20, 10, (ctx) => {
    const bodyColor = typeId === 'orbital_telescope' ? '#f8fafc' : '#fbbf24';
    const wingColor = typeId === 'deepspace_relay' ? '#22d3ee' : '#1d4ed8';
    px(ctx, 0, 3, 6, 4, wingColor);
    px(ctx, 14, 3, 6, 4, wingColor);
    px(ctx, 6, 4, 8, 2, '#cbd5e1');
    px(ctx, 8, 2, 4, 6, bodyColor);
    px(ctx, 9, 4, 2, 2, '#fb7185');
  });
  spriteCache.set(key, sprite);
  return sprite;
}

export function getStationSprite(modules = {}) {
  const cryo = modules.cryo_tank || 1;
  const dock = modules.docking_hub || 1;
  const lab = modules.zero_g_lab || 0;
  const hab = modules.hab_ring || 0;
  const cent = modules.centrifuge || 0;
  const ppe = modules.ppe_solar || 0;
  const drydock = modules.drydock || 0;
  const hotel = modules.space_hotel || 0;
  const key = `station_${cryo}_${dock}_${lab}_${hab}_${cent}_${ppe}_${drydock}_${hotel}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const sprite = makeCanvas(64, 34, (ctx) => {
    const wingW = ppe >= 1 ? 18 : 14;
    px(ctx, 1, 10, wingW, 13, '#1d4ed8');
    px(ctx, 63 - wingW, 10, wingW, 13, '#1d4ed8');
    px(ctx, 1, 15, wingW, 2, ppe >= 1 ? '#fbbf24' : '#22d3ee');
    px(ctx, 63 - wingW, 15, wingW, 2, ppe >= 1 ? '#fbbf24' : '#22d3ee');
    for (let x = 5; x < wingW; x += 4) px(ctx, x, 10, 1, 13, '#38bdf8');
    for (let x = 65 - wingW; x < 63; x += 4) px(ctx, x, 10, 1, 13, '#38bdf8');

    px(ctx, 15, 16, 34, 2, '#94a3b8');
    px(ctx, 15, 15, 34, 1, '#f8fafc');

    px(ctx, 27, 11, 10, 12, '#0b1120');
    px(ctx, 28, 12, 8, 10, '#f8fafc');
    px(ctx, 30, 14, 4, 3, '#22d3ee');
    if (dock >= 2) {
      px(ctx, 25, 22, 4, 4, '#cbd5e1');
      px(ctx, 35, 22, 4, 4, '#cbd5e1');
    } else {
      px(ctx, 30, 22, 4, 3, '#cbd5e1');
    }

    px(ctx, 20, 10, 6, 6, '#f8fafc');
    px(ctx, 20, 12, 6, 2, '#fb7185');
    if (cryo >= 2) {
      px(ctx, 20, 18, 6, 6, '#f8fafc');
      px(ctx, 20, 20, 6, 2, '#22d3ee');
    }
    if (cryo >= 3) {
      px(ctx, 38, 18, 6, 6, '#f8fafc');
      px(ctx, 38, 20, 6, 2, '#fb7185');
    }

    if (lab >= 1) {
      px(ctx, 38, 10, 6, 6, '#e2e8f0');
      px(ctx, 40, 12, 2, 2, '#34d399');
    }

    if (hotel >= 1) {
      // Orbital Space Hotel panoramic luxury wing + warm golden observation cupola
      px(ctx, 38, 3, 9, 6, '#f8fafc');
      px(ctx, 39, 5, 7, 2, '#fbbf24');
      px(ctx, 41, 1, 3, 2, '#67e8f9');
    }

    if (hab >= 1 || cent >= 1) {
      px(ctx, 27, 2, 10, 2, '#f8fafc');
      px(ctx, 25, 4, 2, 6, '#cbd5e1');
      px(ctx, 37, 4, 2, 6, '#cbd5e1');
      px(ctx, 27, 10, 10, 2, '#e2e8f0');
      px(ctx, 31, 4, 2, 8, '#94a3b8');
      px(ctx, 28, 3, 2, 1, cent >= 1 ? '#34d399' : '#fbbf24');
      px(ctx, 34, 3, 2, 1, cent >= 1 ? '#22d3ee' : '#fbbf24');
    }

    if (drydock >= 1) {
      px(ctx, 18, 25, 28, 2, '#fb7185');
      px(ctx, 18, 27, 2, 6, '#fb7185');
      px(ctx, 44, 27, 2, 6, '#fb7185');
      px(ctx, 18, 32, 28, 1, '#94a3b8');
      px(ctx, 20, 26, 2, 1, '#fbbf24');
      px(ctx, 42, 26, 2, 1, '#fbbf24');
    }
  });

  spriteCache.set(key, sprite);
  return sprite;
}

export function getTugSprite(frame = 0) {
  const key = `tug_${frame}`;
  if (spriteCache.has(key)) return spriteCache.get(key);
  const sprite = makeCanvas(16, 12, (ctx) => {
    px(ctx, 4, 3, 8, 6, '#fbbf24');
    px(ctx, 6, 4, 4, 2, '#22d3ee');
    px(ctx, 1, 5, 3, 2, '#cbd5e1');
    px(ctx, 12, 5, 3, 2, '#cbd5e1');
    px(ctx, 6, 9, 4, 2, '#475569');
    px(ctx, 7, 1, 2, 2, frame === 0 ? '#fb7185' : '#22d3ee');
  });
  spriteCache.set(key, sprite);
  return sprite;
}

export function getModularStackSprite(stack, opts = {}) {
  const showSrb = opts.showSrb !== false;
  const showStage1 = opts.showStage1 !== false;
  const showFairing = opts.showFairing !== false;
  const key = `mstack_${stack.topId}_${stack.upperId}_${stack.coreId}_${stack.sideId}_${showSrb}_${showStage1}_${showFairing}`;
  if (spriteCache.has(key)) return spriteCache.get(key);

  const sprite = makeCanvas(36, 72, (ctx) => {
    const out = '#0b1120';
    const cx = 18;
    let y = 66;

    if (showStage1) {
      const cH = stack.coreId === 'core_superheavy' ? 28 : stack.coreId === 'core_artemis' ? 26 : stack.coreId === 'core_kestrel' ? 24 : 20;
      const cW = stack.coreId === 'core_superheavy' ? 10 : stack.coreId === 'core_artemis' ? 8 : 6;
      const cColor = stack.coreId === 'core_artemis' ? '#ea580c' : stack.coreId === 'core_superheavy' ? '#94a3b8' : '#e2e8f0';
      const cHi = stack.coreId === 'core_artemis' ? '#fb923c' : '#ffffff';
      px(ctx, cx - cW / 2 - 1, y - cH, cW + 2, cH + 1, out);
      px(ctx, cx - cW / 2, y - cH, cW, cH, cColor);
      px(ctx, cx - cW / 2 + 1, y - cH, Math.max(1, Math.floor(cW / 3)), cH, cHi);
      px(ctx, cx + cW / 2 - 1, y - cH, 1, cH, '#475569');
      px(ctx, cx - cW / 2, y, cW, 3, '#334155');
      if (stack.coreId === 'core_kestrel' || stack.coreId === 'core_superheavy') {
        px(ctx, cx - cW / 2 - 2, y - 5, 2, 6, '#1e293b');
        px(ctx, cx + cW / 2, y - 5, 2, 6, '#1e293b');
      }

      if (showSrb && stack.sideId && stack.sideId !== 'side_none') {
        const sH = stack.sideId === 'side_liquid' ? 22 : 20;
        const sColor = stack.sideId === 'side_liquid' ? '#e2e8f0' : '#f8fafc';
        const stripe = stack.sideId === 'side_liquid' ? '#22d3ee' : '#fb7185';
        for (const dir of [-1, 1]) {
          const sx = cx + dir * (cW / 2 + 3) - 2;
          px(ctx, sx - 1, y - sH, 6, sH, out);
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

    if (stack.upperId && stack.upperId !== 'upper_none') {
      const uH = stack.upperId === 'upper_nerva' ? 14 : stack.upperId === 'upper_eus' ? 13 : 11;
      const uW = stack.upperId === 'upper_centaur' ? 6 : 8;
      const uColor = stack.upperId === 'upper_eus' ? '#f8fafc' : stack.upperId === 'upper_nerva' ? '#fbbf24' : '#cbd5e1';
      px(ctx, cx - uW / 2 - 1, y - 2, uW + 2, 2, out);
      y -= 2;
      px(ctx, cx - uW / 2 - 1, y - uH, uW + 2, uH, out);
      px(ctx, cx - uW / 2, y - uH, uW, uH, uColor);
      if (stack.upperId === 'upper_eus') px(ctx, cx - uW / 2, y - uH + 3, uW, 3, '#ea580c');
      if (stack.upperId === 'upper_nerva') px(ctx, cx - uW / 2, y - 4, uW, 2, '#1e293b');
      y -= uH;
    }

    if (stack.topId && stack.topId.startsWith('fairing_')) {
      if (showFairing) {
        const fW = stack.topId === 'fairing_l' ? 12 : stack.topId === 'fairing_m' ? 10 : 7;
        const fH = stack.topId === 'fairing_l' ? 16 : stack.topId === 'fairing_m' ? 13 : 10;
        px(ctx, cx - fW / 2 - 1, y - fH, fW + 2, fH, out);
        px(ctx, cx - fW / 2, y - fH, fW, fH, '#e2e8f0');
        px(ctx, cx - fW / 2 + 1, y - fH + 1, 2, fH - 2, '#ffffff');
        px(ctx, cx - fW / 2 + 2, y - fH - 3, fW - 4, 3, '#f8fafc');
        px(ctx, cx - 1, y - fH - 5, 2, 2, '#fb7185');
      } else {
        px(ctx, cx - 3, y - 9, 6, 7, '#fbbf24');
        px(ctx, cx - 8, y - 7, 5, 3, '#1d4ed8');
        px(ctx, cx + 3, y - 7, 5, 3, '#1d4ed8');
      }
    } else if (stack.topId === 'pod_orion' || stack.topId === 'pod_gemini') {
      px(ctx, cx - 4, y - 5, 8, 5, out);
      px(ctx, cx - 3, y - 5, 6, 5, '#e2e8f0');
      px(ctx, cx - 5, y - 10, 10, 5, out);
      px(ctx, cx - 4, y - 10, 8, 5, '#f8fafc');
      px(ctx, cx - 2, y - 8, 4, 2, '#22d3ee');
      if (showFairing) px(ctx, cx - 1, y - 16, 2, 6, '#f8fafc');
    } else if (stack.topId === 'pod_hls') {
      px(ctx, cx - 6, y - 14, 12, 14, out);
      px(ctx, cx - 5, y - 9, 10, 9, '#e2e8f0');
      px(ctx, cx - 5, y - 9, 3, 9, '#ffffff');
      px(ctx, cx + 3, y - 9, 2, 9, '#64748b');
      px(ctx, cx - 2, y - 7, 2, 2, '#2563eb');
      px(ctx, cx, y - 7, 2, 2, '#fb7185');
      px(ctx, cx - 4, y - 13, 8, 4, '#f8fafc');
      px(ctx, cx - 3, y - 12, 6, 2, '#0f172a');
      px(ctx, cx - 2, y - 12, 3, 1, '#22d3ee');
      px(ctx, cx - 2, y - 16, 4, 2, '#94a3b8');
    }
  });

  spriteCache.set(key, sprite);
  return sprite;
}
