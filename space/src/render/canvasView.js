// High-Craft 2D OLED Pixel-Art Canvas Renderer: Cached 3/4 Isometric Dioramas, Orbital Station, Live Flight & Solar Map
import { HQ_FACILITIES, OUTPOST_MODULES } from '../data/catalog.js';
import { WORLDS, WORLD_ORDER, isStationLoc, worldIdFromLoc } from '../data/worlds.js';
import { computeFlightTelemetry, formatDuration } from '../engine/physics.js';
import { isWorldVisible } from '../engine/progression.js';
import { getStationSciencePerDay } from '../engine/simulation.js';
import {
  getOutpostStorageCap,
  getOutpostStorageUsed,
  getParkedRocketForAstronaut,
  getStationBerths,
  getStationFuelCap,
} from '../engine/state.js';
import {
  getAstronautSprite,
  getIsoBuildingSprite,
  getModularStackSprite,
  getPlanetSprite,
  getRocketSprite,
  getRoverSprite,
  getSatelliteSprite,
  getStationSprite,
  getTugSprite,
} from './sprites.js';

const OFFWORLD_LAYOUT = [
  { id: 'greenhouse',      dx: -76,  dy: -40 },
  { id: 'habitat',         dx: -102, dy: 8   },
  { id: 'storage_depot',   dx: -62,  dy: 42  },
  { id: 'solar_array',     dx: 62,   dy: -46 },
  { id: 'fission_reactor', dx: 112,  dy: -26 },
  { id: 'mine_rig',        dx: 94,   dy: 12  },
  { id: 'refinery',        dx: 52,   dy: 44  },
  { id: 'sabatier_plant',  dx: -10,  dy: 50  },
];

const EARTH_LAYOUT = [
  { id: 'research_lab',     dx: -92, dy: -26 },
  { id: 'astronaut_center', dx: -92, dy: 24  },
  { id: 'launch_pad',       dx: 0,   dy: -2  },
  { id: 'hangar',           dx: 88,  dy: -18 },
  { id: 'fuel_depot',       dx: 78,  dy: 32  },
];

// Deterministic PRNG for cached pixel-art terrain textures
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hashStr(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export class CanvasView {
  constructor(canvas, onEntityTap) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onEntityTap = onEntityTap || (() => {});
    this.viewMode = 'earth';
    this.selectedSlot = 3;
    this.selectedBuildingId = null;
    this.selectedRocketId = null;
    this.panX = 0;
    this.panY = 0;
    this.zoom = 1.0;
    this.dragging = false;
    this.dragMoved = false;
    this.lastPtrX = 0;
    this.lastPtrY = 0;
    this.particles = [];
    this.activeAnims = [];
    this.hitBoxes = [];
    this.hoverBox = null;
    this.plateauCache = new Map();
    this.stars = this.createStars(105);
    this.width = 640;
    this.height = 240;

    this.bindInput();
    this.resize();
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(this.canvas);
    } else {
      window.addEventListener('resize', () => this.resize());
    }
  }

  createStars(count) {
    const list = [];
    for (let i = 0; i < count; i++) {
      list.push({
        x: Math.random(),
        y: Math.random(),
        size: Math.random() < 0.16 ? 2 : 1,
        bright: Math.random() < 0.08,
        twinkle: Math.random() * Math.PI * 2,
        tint: Math.random() < 0.15 ? '#a5f3fc' : Math.random() < 0.1 ? '#fecdd3' : '#f8fafc',
      });
    }
    return list;
  }

  setView(viewId) {
    if (this.viewMode !== viewId) {
      this.viewMode = viewId;
      this.panX = 0;
      this.panY = 0;
      this.zoom = 1.0;
    }
  }

  setSelectedSlot(slotIndex) {
    this.selectedSlot = slotIndex;
  }

  setSelectedBuilding(buildingId) {
    this.selectedBuildingId = buildingId || null;
  }

  setSelectedRocket(rocketId) {
    this.selectedRocketId = rocketId || null;
  }

  zoomIn() {
    this.zoom = Math.min(1.55, Math.round((this.zoom + 0.15) * 100) / 100);
  }

  zoomOut() {
    this.zoom = Math.max(0.75, Math.round((this.zoom - 0.15) * 100) / 100);
  }

  recenter() {
    this.panX = 0;
    this.panY = 0;
    this.zoom = 1.0;
  }

  triggerAnim(kind, worldId, rocketTypeId, stack = null, opts = {}) {
    this.activeAnims.push({
      kind,
      worldId,
      rocketTypeId: rocketTypeId || 'scout_1',
      stack: stack ? { ...stack } : null,
      reusableStage1: Boolean(opts && opts.reusableStage1),
      reusableSides: Boolean(opts && opts.reusableSides),
      t: 0,
    });
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = Math.max(200, Math.floor(rect.width));
    const h = Math.max(48, Math.floor(rect.height));
    if (this.canvas.width !== Math.floor(w * dpr) || this.canvas.height !== Math.floor(h * dpr)) {
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
    }
    this.width = w;
    this.height = h;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.ctx.imageSmoothingEnabled = false;
  }

  bindInput() {
    this.canvas.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.dragMoved = false;
      this.lastPtrX = e.clientX;
      this.lastPtrY = e.clientY;
    });
    window.addEventListener('pointermove', (e) => {
      if (!this.dragging) {
        const rect = this.canvas.getBoundingClientRect();
        const mx = e.clientX - rect.left;
        const my = e.clientY - rect.top;
        let hit = null;
        if (mx >= 0 && my >= 0 && mx <= rect.width && my <= rect.height) {
          for (let i = this.hitBoxes.length - 1; i >= 0; i--) {
            const b = this.hitBoxes[i];
            if (mx >= b.x && mx <= b.x + b.w && my >= b.y && my <= b.y + b.h) {
              hit = b;
              break;
            }
          }
        }
        this.hoverBox = hit;
        this.canvas.style.cursor = hit ? 'pointer' : 'grab';
        return;
      }
      const dx = e.clientX - this.lastPtrX;
      const dy = e.clientY - this.lastPtrY;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) this.dragMoved = true;
      this.lastPtrX = e.clientX;
      this.lastPtrY = e.clientY;
      if (this.viewMode !== 'flight' && !isStationLoc(this.viewMode)) {
        this.panX = Math.max(-160, Math.min(160, this.panX + dx));
        this.panY = Math.max(-80, Math.min(80, this.panY + dy));
      }
    });
    window.addEventListener('pointerup', (e) => {
      if (!this.dragging) return;
      this.dragging = false;
      if (!this.dragMoved) {
        const rect = this.canvas.getBoundingClientRect();
        this.handleTap(e.clientX - rect.left, e.clientY - rect.top);
      }
    });
    this.canvas.addEventListener('wheel', (e) => {
      if (this.viewMode === 'flight' || isStationLoc(this.viewMode)) return;
      e.preventDefault();
      if (e.deltaY < 0) this.zoomIn();
      else this.zoomOut();
    }, { passive: false });
  }

  handleTap(x, y) {
    for (let i = this.hitBoxes.length - 1; i >= 0; i--) {
      const b = this.hitBoxes[i];
      if (x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h) {
        this.onEntityTap(b.meta);
        return;
      }
    }
  }

  getIsoScale() {
    const base = Math.min(this.width / 356, this.height / 206);
    return Math.max(0.56, Math.min(1.48, base * 0.98)) * this.zoom;
  }

  getDioramaCenter() {
    return {
      cx: Math.floor(this.width * 0.5 + this.panX),
      cy: Math.floor(this.height * 0.57 + this.panY),
    };
  }

  // Cached 440x260 handcrafted pixel-art floating 3/4 isometric plateau
  getPlateauCanvas(world, isAerostat) {
    const key = `${world.id}_${isAerostat ? 1 : 0}`;
    if (this.plateauCache.has(key)) return this.plateauCache.get(key);

    const c = document.createElement('canvas');
    c.width = 440;
    c.height = 260;
    const ctx = c.getContext('2d');
    const cx = 220;
    const cy = 114;
    const rx = 166;
    const ry = 76;
    const rand = mulberry32(hashStr(key));

    if (isAerostat) {
      // Soft cloud shadow underneath deck
      ctx.fillStyle = 'rgba(71, 49, 22, 0.42)';
      ctx.beginPath(); ctx.ellipse(cx, cy + 52, rx * 0.85, ry * 0.42, 0, 0, Math.PI * 2); ctx.fill();

      // Twin shaded titanium-white/gold dirigible buoyancy envelopes
      for (const dir of [-1, 1]) {
        const bx = cx + dir * 130;
        const by = cy - 22;
        ctx.fillStyle = '#334155';
        ctx.fillRect(bx - 4, by + 6, 8, 22);
        const bg = ctx.createLinearGradient(bx, by - 14, bx, by + 14);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(0.5, '#cbd5e1');
        bg.addColorStop(1, '#475569');
        ctx.fillStyle = bg;
        ctx.strokeStyle = '#0b1120';
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.ellipse(bx, by, 30, 14, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(bx - 22, by - 1, 44, 3);
      }

      // Metallic-slate riveted diamond aerostat deck with truss sides
      const pts = [[cx, cy - ry], [cx + rx, cy - 6], [cx, cy + ry], [cx - rx, cy - 6]];
      // Left truss side
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(pts[3][0], pts[3][1]); ctx.lineTo(pts[2][0], pts[2][1]);
      ctx.lineTo(pts[2][0], pts[2][1] + 22); ctx.lineTo(pts[3][0], pts[3][1] + 18);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#0b1120'; ctx.lineWidth = 2; ctx.stroke();
      // Right truss side
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(pts[2][0], pts[2][1]); ctx.lineTo(pts[1][0], pts[1][1]);
      ctx.lineTo(pts[1][0], pts[1][1] + 18); ctx.lineTo(pts[2][0], pts[2][1] + 22);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // Diagonal truss bars
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
      ctx.lineWidth = 1.2;
      for (let i = 1; i < 8; i++) {
        const t = i / 8;
        ctx.beginPath();
        ctx.moveTo(pts[3][0] + (pts[2][0] - pts[3][0]) * t, pts[3][1] + (pts[2][1] - pts[3][1]) * t);
        ctx.lineTo(pts[3][0] + (pts[2][0] - pts[3][0]) * t, pts[3][1] + (pts[2][1] - pts[3][1]) * t + 18);
        ctx.stroke();
      }
      // Deck surface
      const dg = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
      dg.addColorStop(0, '#94a3b8');
      dg.addColorStop(0.5, '#64748b');
      dg.addColorStop(1, '#334155');
      ctx.fillStyle = dg;
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#0b1120'; ctx.lineWidth = 2; ctx.stroke();

      // Deck safety lines & cyan corner beacons
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry + 14); ctx.lineTo(cx + rx - 24, cy - 6);
      ctx.lineTo(cx, cy + ry - 14); ctx.lineTo(cx - rx + 24, cy - 6);
      ctx.closePath(); ctx.stroke();
      ctx.fillStyle = '#22d3ee';
      for (const p of pts) ctx.fillRect(p[0] - 3, p[1] - 3, 6, 6);

      this.plateauCache.set(key, c);
      return c;
    }

    // Floating octagonal/rocky island silhouette
    const topPoly = [
      [cx - rx * 0.22, cy - ry],
      [cx + rx * 0.44, cy - ry * 0.88],
      [cx + rx * 0.98, cy - ry * 0.14],
      [cx + rx * 0.88, cy + ry * 0.46],
      [cx + rx * 0.1,  cy + ry],
      [cx - rx * 0.72, cy + ry * 0.68],
      [cx - rx,        cy - ry * 0.06],
      [cx - rx * 0.74, cy - ry * 0.68],
    ];

    // Deep ambient halo beneath island
    const halo = ctx.createRadialGradient(cx, cy + 78, 12, cx, cy + 78, 165);
    halo.addColorStop(0, 'rgba(0,0,0,0.52)');
    halo.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.ellipse(cx, cy + 80, 165, 34, 0, 0, Math.PI * 2); ctx.fill();

    // Faceted stratified rocky cliff underside
    const depths = [0, 0, 26, 38, 44, 34, 24, 0];
    const sideColors = world.id === 'earth'
      ? ['#0e7490', '#164e63', '#0f3d52', '#155e75']
      : [world.palette.groundMid, world.palette.groundDeep, '#1c2432', world.palette.groundDeep];
    for (let i = 2; i < 6; i++) {
      const p1 = topPoly[i];
      const p2 = topPoly[i + 1];
      const d1 = depths[i];
      const d2 = depths[i + 1];
      ctx.fillStyle = sideColors[i - 2];
      ctx.beginPath();
      ctx.moveTo(p1[0], p1[1]);
      ctx.lineTo(p2[0], p2[1]);
      ctx.lineTo(p2[0] * 0.94 + cx * 0.06, p2[1] + d2);
      ctx.lineTo(p1[0] * 0.94 + cx * 0.06, p1[1] + d1);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#090e17'; ctx.lineWidth = 1.6; ctx.stroke();

      // Stratified horizontal rock bands along cliff face
      for (let b = 1; b <= 3; b++) {
        const bt = b / 4;
        ctx.strokeStyle = world.id === 'earth' ? 'rgba(56, 189, 248, 0.22)' : 'rgba(9, 14, 23, 0.32)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(p1[0] * (1 - bt * 0.06) + cx * bt * 0.06, p1[1] + d1 * bt);
        ctx.lineTo(p2[0] * (1 - bt * 0.06) + cx * bt * 0.06, p2[1] + d2 * bt);
        ctx.stroke();
      }
    }

    // Clip top face for rich stippled pixel terrain texture
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(topPoly[0][0], topPoly[0][1]);
    for (let i = 1; i < topPoly.length; i++) ctx.lineTo(topPoly[i][0], topPoly[i][1]);
    ctx.closePath();
    const topGrad = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
    if (world.id === 'earth') {
      topGrad.addColorStop(0, '#0ea5e9');
      topGrad.addColorStop(0.5, '#0284c7');
      topGrad.addColorStop(1, '#0369a1');
    } else {
      topGrad.addColorStop(0, '#b5bfca');
      topGrad.addColorStop(0.55, world.palette.groundTop);
      topGrad.addColorStop(1, world.palette.groundMid);
    }
    ctx.fillStyle = topGrad;
    ctx.fill();
    ctx.clip();

    if (world.id === 'earth') {
      // Coastal pixel shoreline foam & textured emerald island turf
      ctx.fillStyle = '#e0f2fe';
      ctx.beginPath(); ctx.ellipse(cx - 8, cy - 2, rx * 0.84, ry * 0.78, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d6c59a'; // warm sand beach lip
      ctx.beginPath(); ctx.ellipse(cx - 8, cy - 1, rx * 0.81, ry * 0.75, 0, 0, Math.PI * 2); ctx.fill();
      const turfGrad = ctx.createLinearGradient(cx - 120, cy - 60, cx + 120, cy + 60);
      turfGrad.addColorStop(0, '#34d399');
      turfGrad.addColorStop(0.5, '#15803d');
      turfGrad.addColorStop(1, '#14532d');
      ctx.fillStyle = turfGrad;
      ctx.beginPath(); ctx.ellipse(cx - 8, cy - 2, rx * 0.78, ry * 0.71, 0, 0, Math.PI * 2); ctx.fill();
      // Subtle grass pixel stippling
      for (let i = 0; i < 160; i++) {
        const gx = cx - 135 + rand() * 260;
        const gy = cy - 60 + rand() * 120;
        ctx.fillStyle = rand() < 0.5 ? 'rgba(134, 239, 172, 0.22)' : 'rgba(6, 78, 59, 0.25)';
        ctx.fillRect(Math.floor(gx), Math.floor(gy), 3, 2);
      }
      // Concrete crawlerway roads & launch apron
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 14;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(cx + 84, cy - 14); ctx.lineTo(cx, cy - 2);
      ctx.moveTo(cx - 84, cy - 22); ctx.lineTo(cx, cy - 2);
      ctx.moveTo(cx - 84, cy + 20); ctx.lineTo(cx, cy - 2);
      ctx.stroke();
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 9;
      ctx.stroke();
      // Apron pad concrete ring
      ctx.fillStyle = '#475569';
      ctx.beginPath(); ctx.ellipse(cx, cy - 2, 62, 28, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 2; ctx.stroke();
    } else {
      // Multi-tone regolith pixel stippling/dithering
      for (let i = 0; i < 360; i++) {
        const px0 = cx - rx + rand() * rx * 2;
        const py0 = cy - ry + rand() * ry * 2;
        ctx.fillStyle = rand() < 0.48 ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.16)';
        const sz = rand() < 0.25 ? 4 : 2;
        ctx.fillRect(Math.floor(px0), Math.floor(py0), sz, 2);
      }

      // Elevated stepped rocky ridge mound (upper-right Solar / Reactor terrace)
      ctx.fillStyle = world.palette.groundMid;
      ctx.beginPath(); ctx.ellipse(cx + 76, cy - 42, 62, 26, -0.18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = world.palette.groundTop;
      ctx.beginPath(); ctx.ellipse(cx + 72, cy - 48, 54, 21, -0.18, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.34)'; ctx.lineWidth = 1.6;
      ctx.beginPath(); ctx.arc(cx + 72, cy - 48, 42, Math.PI * 1.05, Math.PI * 1.75); ctx.stroke();

      // Organic curved dual-rut rover tracks from central pad to excavation pit & lower edge
      ctx.lineCap = 'round';
      for (const off of [-4, 4]) {
        ctx.strokeStyle = 'rgba(65, 58, 50, 0.34)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.moveTo(cx - 24, cy + 20 + off);
        ctx.quadraticCurveTo(cx + 24, cy + 44 + off, cx + 88, cy + 18 + off);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx - 46, cy + 28 + off);
        ctx.quadraticCurveTo(cx - 6, cy + 56 + off, cx + 48, cy + 66 + off);
        ctx.stroke();
      }

      // 8 detailed isometric craters with dark inner shadow + opposing bright top-left rim
      const craters = [
        { x: -120, y: -32, rx: 22, ry: 10 },
        { x: -24,  y: -56, rx: 16, ry: 7 },
        { x: -130, y: 26,  rx: 13, ry: 6 },
        { x: -18,  y: 54,  rx: 14, ry: 6.5 },
        { x: 42,   y: 56,  rx: 12, ry: 5.5 },
        { x: 118,  y: -26, rx: 15, ry: 7 },
        { x: 122,  y: 34,  rx: 11, ry: 5 },
        { x: -72,  y: -60, rx: 10, ry: 4.5 },
      ];
      for (const cr of craters) {
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.beginPath(); ctx.ellipse(cx + cr.x - 1, cy + cr.y - 1.2, cr.rx, cr.ry, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = world.palette.groundMid;
        ctx.beginPath(); ctx.ellipse(cx + cr.x, cy + cr.y, cr.rx - 1.5, cr.ry - 1, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(9, 14, 23, 0.42)';
        ctx.beginPath(); ctx.ellipse(cx + cr.x + 2, cy + cr.y + 1.5, cr.rx * 0.72, cr.ry * 0.65, 0, 0, Math.PI * 2); ctx.fill();
      }

      // Warm recessed ISRU excavation crater pit (right side for Mining Rig)
      const pitX = cx + 82;
      const pitY = cy + 16;
      ctx.fillStyle = '#4a3d31';
      ctx.beginPath(); ctx.ellipse(pitX, pitY, 26, 12, 0.1, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#292018';
      ctx.beginPath(); ctx.ellipse(pitX, pitY + 2, 18, 8.5, 0.1, 0, Math.PI * 2); ctx.fill();

      // Scattered pixel boulders/pebbles
      for (let i = 0; i < 24; i++) {
        const bx = cx - 140 + rand() * 280;
        const by = cy - 64 + rand() * 128;
        ctx.fillStyle = rand() < 0.5 ? '#e2e8f0' : '#475569';
        ctx.fillRect(Math.floor(bx), Math.floor(by), 3, 2);
        ctx.fillStyle = 'rgba(0,0,0,0.35)';
        ctx.fillRect(Math.floor(bx + 1), Math.floor(by + 2), 3, 1);
      }
    }
    ctx.restore();

    // Crisp outer dark contour & bright top-left specular bevel rim
    ctx.strokeStyle = '#0b1120';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(topPoly[0][0], topPoly[0][1]);
    for (let i = 1; i < topPoly.length; i++) ctx.lineTo(topPoly[i][0], topPoly[i][1]);
    ctx.closePath(); ctx.stroke();

    ctx.strokeStyle = world.id === 'earth' ? 'rgba(186, 230, 253, 0.7)' : 'rgba(248, 250, 252, 0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(topPoly[6][0], topPoly[6][1]);
    ctx.lineTo(topPoly[7][0], topPoly[7][1]);
    ctx.lineTo(topPoly[0][0], topPoly[0][1]);
    ctx.lineTo(topPoly[1][0], topPoly[1][1]);
    ctx.stroke();

    this.plateauCache.set(key, c);
    return c;
  }

  render(state, realDtSec, timeSec) {
    this.hitBoxes = [];

    for (const anim of this.activeAnims) {
      anim.t += realDtSec * 0.42;
      if (anim.worldId === this.viewMode && anim.t < 0.95) {
        this.spawnExhaust(anim);
      }
    }
    this.activeAnims = this.activeAnims.filter((a) => a.t < 1.0);

    // Emit live amber/gold mining sparks on settled off-world dioramas with active Mining Rig
    if (
      this.viewMode !== 'map' &&
      this.viewMode !== 'flight' &&
      !isStationLoc(this.viewMode) &&
      this.viewMode !== 'earth'
    ) {
      const op = state.outposts && state.outposts[this.viewMode];
      const mineLvl = op ? (op.buildings?.mine_rig ?? op.modules?.mine_rig ?? 0) : 0;
      if (mineLvl >= 1 && !op.hibernating && Math.random() < Math.min(0.88, realDtSec * 26)) {
        const s = this.getIsoScale();
        const { cx, cy } = this.getDioramaCenter();
        this.particles.push({
          x: cx + 80 * s + (Math.random() - 0.5) * 14 * s,
          y: cy + 16 * s,
          vx: (Math.random() - 0.5) * 38 * s,
          vy: -(22 + Math.random() * 36) * s,
          size: Math.max(2, 2.5 * s),
          color: Math.random() < 0.45 ? '#fef08a' : Math.random() < 0.8 ? '#fbbf24' : '#f97316',
          life: 0.24 + Math.random() * 0.3,
        });
      }
    }

    for (const p of this.particles) {
      p.x += p.vx * realDtSec;
      p.y += p.vy * realDtSec;
      p.life -= realDtSec;
    }
    this.particles = this.particles.filter((p) => p.life > 0);

    if (this.viewMode === 'map') {
      this.renderOrbitalMap(state, timeSec);
    } else if (this.viewMode === 'flight') {
      this.renderLiveFlight(state, timeSec);
    } else if (isStationLoc(this.viewMode)) {
      this.renderStationView(state, worldIdFromLoc(this.viewMode), timeSec);
    } else {
      this.renderWorldSurface(state, timeSec);
    }
  }

  spawnExhaust(anim) {
    const s = this.getIsoScale();
    const { cx, cy } = this.getDioramaCenter();
    const padY = cy + (this.viewMode === 'earth' ? -2 : 0) * s;
    const rocketY = anim.kind === 'launch'
      ? padY - Math.pow(anim.t, 2.2) * (this.height + 90)
      : padY - (1 - Math.pow(anim.t, 0.7)) * (this.height * 0.85);
    for (let i = 0; i < 3; i++) {
      this.particles.push({
        x: cx + (Math.random() - 0.5) * 16 * s,
        y: rocketY + 2 * s,
        vx: (Math.random() - 0.5) * 46,
        vy: 26 + Math.random() * 54,
        size: 3 + Math.random() * 4,
        color: Math.random() < 0.4 ? '#fef08a' : Math.random() < 0.72 ? '#f97316' : '#cbd5e1',
        life: 0.32 + Math.random() * 0.38,
      });
    }
    if (anim.kind === 'launch' && anim.t < 0.42) {
      for (let i = 0; i < 2; i++) {
        this.particles.push({
          x: cx + (Math.random() - 0.5) * 28 * s,
          y: padY + (Math.random() - 0.5) * 6 * s,
          vx: (Math.random() - 0.5) * 68,
          vy: (Math.random() - 0.5) * 16,
          size: 5 + Math.random() * 5,
          color: Math.random() < 0.5 ? '#e2e8f0' : '#94a3b8',
          life: 0.4 + Math.random() * 0.35,
        });
      }
    }
  }

  drawNebulaAndStars(ctx, w, h, timeSec, alphaMult = 1.0) {
    // Subtle layered indigo-violet nebula glow (#9)
    const n1 = ctx.createRadialGradient(w * 0.24, h * 0.22, 10, w * 0.24, h * 0.22, Math.max(w, h) * 0.45);
    n1.addColorStop(0, `rgba(79, 70, 229, ${(0.12 * alphaMult).toFixed(3)})`);
    n1.addColorStop(1, 'rgba(79, 70, 229, 0)');
    ctx.fillStyle = n1; ctx.fillRect(0, 0, w, h);

    const n2 = ctx.createRadialGradient(w * 0.82, h * 0.28, 8, w * 0.82, h * 0.28, Math.max(w, h) * 0.4);
    n2.addColorStop(0, `rgba(34, 211, 238, ${(0.07 * alphaMult).toFixed(3)})`);
    n2.addColorStop(1, 'rgba(34, 211, 238, 0)');
    ctx.fillStyle = n2; ctx.fillRect(0, 0, w, h);

    for (const st of this.stars) {
      const a = (0.35 + 0.65 * Math.sin(timeSec * 1.6 + st.twinkle)) * alphaMult;
      const sx = Math.floor(st.x * w);
      const sy = Math.floor(st.y * h);
      ctx.fillStyle = st.tint;
      ctx.globalAlpha = a;
      ctx.fillRect(sx, sy, st.size, st.size);
      // Subtle 4-point glint on brightest stars
      if (st.bright && a > 0.72) {
        ctx.globalAlpha = a * 0.45;
        ctx.fillRect(sx - 2, sy, 5, 1);
        ctx.fillRect(sx, sy - 2, 1, 5);
      }
    }
    ctx.globalAlpha = 1;
  }

  drawInstrumentationFrame(ctx, w, h, timeSec, satCount = 0, hasStation = false) {
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.045)';
    ctx.lineWidth = 1;
    for (let x = 24; x < w; x += 32) {
      ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, h); ctx.stroke();
    }
    for (let y = 20; y < h; y += 32) {
      ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); ctx.stroke();
    }

    const m = 6;
    const len = Math.min(18, Math.floor(Math.min(w, h) * 0.09));
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.52)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(m, m + len); ctx.lineTo(m, m); ctx.lineTo(m + len, m); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w - m - len, m); ctx.lineTo(w - m, m); ctx.lineTo(w - m, m + len); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(m, h - m - len); ctx.lineTo(m, h - m); ctx.lineTo(m + len, h - m); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(w - m - len, h - m); ctx.lineTo(w - m, h - m); ctx.lineTo(w - m, h - m - len); ctx.stroke();
    ctx.lineWidth = 1;

    ctx.fillStyle = 'rgba(147, 173, 201, 0.24)';
    const midX = Math.floor(w / 2);
    for (let x = midX - 80; x <= midX + 80; x += 10) {
      if (x <= m + len || x >= w - m - len) continue;
      ctx.fillRect(x, m, 1, (x - midX) % 40 === 0 ? 5 : 3);
    }

    if (h >= 120) {
      const rRad = w < 440 ? 22 : 28;
      const rcx = w - rRad - 14;
      const rcy = rRad + 14;
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.22)';
      ctx.beginPath(); ctx.arc(rcx, rcy, rRad, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(rcx, rcy, rRad * 0.62, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(rcx, rcy, rRad * 0.28, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(rcx - rRad, rcy); ctx.lineTo(rcx + rRad, rcy);
      ctx.moveTo(rcx, rcy - rRad); ctx.lineTo(rcx, rcy + rRad);
      ctx.stroke();
      const sweep = (timeSec * 1.05) % (Math.PI * 2);
      ctx.fillStyle = 'rgba(34, 211, 238, 0.13)';
      ctx.beginPath(); ctx.moveTo(rcx, rcy); ctx.arc(rcx, rcy, rRad, sweep - 0.52, sweep); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
      ctx.beginPath(); ctx.moveTo(rcx, rcy); ctx.lineTo(rcx + Math.cos(sweep) * rRad, rcy + Math.sin(sweep) * rRad); ctx.stroke();
      for (let i = 0; i < Math.min(4, satCount); i++) {
        const ang = i * 1.7 + timeSec * (0.4 + i * 0.1);
        const br = rRad * (0.45 + (i % 2) * 0.3);
        ctx.fillStyle = '#34d399';
        ctx.fillRect(Math.floor(rcx + Math.cos(ang) * br - 1.5), Math.floor(rcy + Math.sin(ang) * br - 1.5), 3, 3);
      }
      if (hasStation) {
        const sa = timeSec * 0.25;
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(Math.floor(rcx + Math.cos(sa) * rRad * 0.8 - 2), Math.floor(rcy + Math.sin(sa) * rRad * 0.8 - 2), 4, 4);
      }
      ctx.restore();
    }
  }

  drawLandingPad(ctx, cx, cy, s, timeSec) {
    ctx.save();
    // Soft ambient base shadow
    ctx.fillStyle = 'rgba(9, 14, 23, 0.45)';
    ctx.beginPath(); ctx.ellipse(cx, cy + 7 * s, 49 * s, 23 * s, 0, 0, Math.PI * 2); ctx.fill();
    // Thick metallic bevel tier
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#0b1120';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.ellipse(cx, cy + 4 * s, 45 * s, 21 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // 4 notched perimeter stair ramps
    for (const [rx, ry, rw, rh] of [[-46, 0, 8, 6], [38, 0, 8, 6], [-5, 19, 10, 6], [-5, -21, 10, 5]]) {
      ctx.fillStyle = '#475569';
      ctx.fillRect(cx + rx * s, cy + ry * s, rw * s, rh * s);
      ctx.strokeStyle = '#0b1120'; ctx.lineWidth = 1;
      ctx.strokeRect(cx + rx * s, cy + ry * s, rw * s, rh * s);
    }
    // Main metallic slate deck
    const pg = ctx.createRadialGradient(cx - 10 * s, cy - 6 * s, 4, cx, cy, 44 * s);
    pg.addColorStop(0, '#64748b');
    pg.addColorStop(0.65, '#475569');
    pg.addColorStop(1, '#334155');
    ctx.fillStyle = pg;
    ctx.beginPath(); ctx.ellipse(cx, cy, 43 * s, 19.5 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0b1120'; ctx.lineWidth = 1.5; ctx.stroke();
    // Recessed blast deck & concentric ring
    ctx.fillStyle = '#293548';
    ctx.beginPath(); ctx.ellipse(cx, cy, 31 * s, 14 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(cx, cy, 32 * s, 14.5 * s, 0, 0, Math.PI * 2); ctx.stroke();
    // Crisp amber dashed perimeter markings
    ctx.strokeStyle = '#fbbf24';
    ctx.setLineDash([4.5 * s, 3.2 * s]);
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(cx, cy, 24 * s, 11 * s, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    // Blinking rim beacons
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bx = cx + Math.cos(a) * 39 * s;
      const by = cy + Math.sin(a) * 17.5 * s;
      ctx.fillStyle = (Math.floor(timeSec * 2 + i) % 2 === 0) ? '#fbbf24' : '#22d3ee';
      ctx.fillRect(bx - 1.8, by - 1.5, 3.6, 2.8);
    }
    ctx.restore();
  }

  // 3D shaded ribbed ceramic-white pressurized Artemis connector tunnel
  drawPressurizedTunnel(ctx, x1, y1, x2, y2, s) {
    ctx.save();
    ctx.lineCap = 'round';
    // Grounded drop shadow
    ctx.strokeStyle = 'rgba(9, 14, 23, 0.36)';
    ctx.lineWidth = Math.max(5, 9 * s);
    ctx.beginPath(); ctx.moveTo(x1, y1 + 3.5 * s); ctx.lineTo(x2, y2 + 3.5 * s); ctx.stroke();
    // Dark outline
    ctx.strokeStyle = '#0b1120';
    ctx.lineWidth = Math.max(6, 9.5 * s);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    // Bottom curvature shade
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = Math.max(4, 6.8 * s);
    ctx.beginPath(); ctx.moveTo(x1, y1 + 0.8 * s); ctx.lineTo(x2, y2 + 0.8 * s); ctx.stroke();
    // Main ceramic-white body
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(3, 5.2 * s);
    ctx.beginPath(); ctx.moveTo(x1, y1 - 0.5 * s); ctx.lineTo(x2, y2 - 0.5 * s); ctx.stroke();
    // Top specular highlight streak
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.2, 1.8 * s);
    ctx.beginPath(); ctx.moveTo(x1, y1 - 1.8 * s); ctx.lineTo(x2, y2 - 1.8 * s); ctx.stroke();

    // Ribbed dark-slate expansion rings every ~9px
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const nx = -dy / (len || 1), ny = dx / (len || 1);
    const steps = Math.max(2, Math.floor(len / (9 * s)));
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1, 1.3 * s);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const rx = x1 + dx * t, ry = y1 + dy * t;
      ctx.beginPath();
      ctx.moveTo(rx - nx * 3.2 * s, ry - ny * 3.2 * s);
      ctx.lineTo(rx + nx * 3.2 * s, ry + ny * 3.2 * s);
      ctx.stroke();
    }
    // Beveled central airlock hub joint with cyan indicator strip
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(mx - 4.5 * s, my - 4 * s, 9 * s, 8 * s);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(mx - 3.5 * s, my - 3 * s, 7 * s, 6 * s);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(mx - 2 * s, my - 1 * s, 4 * s, 2 * s);
    ctx.restore();
  }

  renderWorldSurface(state, timeSec) {
    const ctx = this.ctx;
    const world = WORLDS[this.viewMode] || WORLDS.earth;
    const w = this.width;
    const h = this.height;
    const animFrame = Math.floor(timeSec * 2) % 2;
    const isAerostat = Boolean(world.cloudStationOnly);
    const s = this.getIsoScale();
    const activeAnim = this.activeAnims.find((a) => a.worldId === world.id);
    const shake = (activeAnim && activeAnim.kind === 'launch' && activeAnim.t < 0.35)
      ? (1 - activeAnim.t / 0.35) * 3.5
      : 0;
    const { cx: rawCx, cy: rawCy } = this.getDioramaCenter();
    const cx = Math.floor(rawCx + (shake ? (Math.random() - 0.5) * shake : 0));
    const cy = Math.floor(rawCy + (shake ? (Math.random() - 0.5) * shake : 0));

    // Sky backdrop
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    if (isAerostat) {
      grad.addColorStop(0, '#2a1d0b');
      grad.addColorStop(0.5, '#6e4c19');
      grad.addColorStop(1, '#c99733');
    } else if (world.id === 'earth') {
      const solHour = ((state.gameDay || 0) % 1) * 24;
      const rawDay = Math.max(0, Math.min(1, Math.sin(((solHour - 6) / 24) * Math.PI * 2) * 0.5 + 0.5));
      const dayFactor = (state.timeWarp >= 86400) ? 0.85 : rawDay;
      grad.addColorStop(0, dayFactor < 0.35 ? '#060814' : '#080e1c');
      grad.addColorStop(0.62, dayFactor < 0.35 ? '#0b1428' : '#0e2240');
      grad.addColorStop(1, '#081020');
    } else {
      grad.addColorStop(0, '#090814');
      grad.addColorStop(0.58, '#0c1022');
      grad.addColorStop(1, '#080d17');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    if (isAerostat) {
      // Volumetric golden sulfuric cloud puffs drifting beneath deck
      for (let i = 0; i < 9; i++) {
        const yBand = h * 0.44 + (i % 5) * (h * 0.11);
        const shift = ((timeSec * (8 + (i % 4) * 4) + i * 73) % (w + 220)) - 110;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(217, 168, 66, 0.3)' : 'rgba(250, 204, 21, 0.18)';
        ctx.beginPath(); ctx.ellipse(shift, yBand, 70 + (i % 3) * 18, 16, 0, 0, Math.PI * 2); ctx.fill();
      }
    } else {
      this.drawNebulaAndStars(ctx, w, h, timeSec, world.id === 'earth' ? 0.65 : 0.96);
    }

    // High-detail pixel-art backdrop planet in upper-left sky
    if (world.id === 'moon' || world.id === 'phobos') {
      const pSize = Math.max(38, Math.floor(54 * Math.min(1.2, s)));
      const pSp = getPlanetSprite(world.id === 'moon' ? 'earth' : 'mars');
      ctx.drawImage(pSp, Math.floor(w * 0.18), Math.floor(h * 0.12), pSize, pSize);
    }

    const station = state.stations && state.stations[world.id];
    const sats = state.satellites.filter((sat) => sat.worldId === world.id && sat.lifeRemaining > 0);
    this.drawInstrumentationFrame(ctx, w, h, timeSec, sats.length, Boolean(station));

    // Overhead tappable Orbital Station
    if (station) {
      const stSp = getStationSprite(station.modules);
      const sx = Math.floor(((timeSec * 8) % (w + 96)) - 48);
      const sy = 16;
      ctx.drawImage(stSp, sx, sy, 46, 24);
      this.hitBoxes.push({ x: sx - 4, y: sy, w: 54, h: 30, meta: { stationWorldId: world.id, tab: 'base', label: station.name } });
    }

    // Orbiting satellites (+ scan beam when active)
    const activeScan = state.activeScans && state.activeScans[world.id];
    sats.forEach((sat, idx) => {
      const sp = getSatelliteSprite(sat.typeId);
      const sx = ((sat.orbitAngle * 90 + timeSec * (13 + idx * 3)) % (w + 56)) - 28;
      const sy = 34 + (idx % 2) * 16;
      if (activeScan && (sat.typeId === 'recon_sat' || sat.typeId === 'deepspace_relay')) {
        const pulse = 0.14 + 0.09 * Math.sin(timeSec * 5);
        ctx.fillStyle = `rgba(34, 211, 238, ${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(sx + 13, sy + 11);
        ctx.lineTo(sx - 20, cy + 20 * s);
        ctx.lineTo(sx + 46, cy + 20 * s);
        ctx.closePath(); ctx.fill();
        this.drawTinyBadge(ctx, sx + 13, sy - 4, `SCAN ${Math.round((activeScan.progress || 0) * 100)}%`, '#082f49', '#22d3ee');
      }
      ctx.drawImage(sp, Math.floor(sx), sy, 26, 13);
      this.hitBoxes.push({ x: sx, y: sy, w: 26, h: 13, meta: { tab: 'missions', label: sat.name || 'Satellite' } });
    });

    // Cached textured 3/4 isometric terrain plateau
    const pCanvas = this.getPlateauCanvas(world, isAerostat);
    const pw = Math.round(440 * s);
    const ph = Math.round(260 * s);
    ctx.drawImage(pCanvas, Math.round(cx - 220 * s), Math.round(cy - 114 * s), pw, ph);

    let outpost = null;
    if (world.id === 'earth') {
      this.drawLandingPad(ctx, cx, cy - 2 * s, s, timeSec);
      const bW = Math.round(58 * s);
      const bH = Math.round(49 * s);
      for (const item of EARTH_LAYOUT) {
        if (item.id === 'launch_pad') {
          const lvl = state.hq.launch_pad || 1;
          this.hitBoxes.push({ x: cx - 38 * s, y: cy - 20 * s, w: 76 * s, h: 36 * s, meta: { tab: 'base', focusFacility: 'launch_pad', label: `Launch Pad Lv.${lvl}` } });
          continue;
        }
        const lvl = state.hq[item.id] || 1;
        const bx = Math.round(cx + item.dx * s - bW / 2);
        const by = Math.round(cy + item.dy * s - bH + 14 * s);
        const sp = getIsoBuildingSprite(item.id, animFrame, lvl);
        ctx.drawImage(sp, bx, by, bW, bH);
        if (item.id === 'fuel_depot') {
          const fuelCap = HQ_FACILITIES.fuel_depot.fuelCap[lvl - 1] || 120;
          if ((state.earthInventory.fuel || 0) >= fuelCap) {
            const pCol = Math.floor(timeSec * 3) % 2 === 0 ? '#fbbf24' : '#fb7185';
            this.drawTinyBadge(ctx, cx + item.dx * s, by - 2, 'FULL!', '#451a03', pCol);
          }
        }
        const facName = HQ_FACILITIES[item.id]?.name || item.id;
        this.hitBoxes.push({ x: bx, y: by - 2, w: bW, h: bH + 2, meta: { tab: 'base', focusFacility: item.id, label: `${facName} Lv.${lvl}` } });
      }
    } else {
      outpost = state.outposts && state.outposts[world.id];
      if (!outpost) {
        this.drawLandingPad(ctx, cx, cy, s * 0.85, timeSec);
        ctx.fillStyle = 'rgba(9, 14, 23, 0.86)';
        const bw = Math.min(w - 32, 236);
        ctx.fillRect(cx - bw / 2, cy - 16, bw, 28);
        ctx.strokeStyle = world.palette.accent;
        ctx.strokeRect(cx - bw / 2, cy - 16, bw, 28);
        ctx.fillStyle = '#e6f0fa';
        ctx.font = 'bold 10.5px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('UNSETTLED — LAND TO ESTABLISH BASE', cx, cy + 2);
      } else {
        const bldgMap = outpost.buildings || outpost.modules || {};
        const getLvl = (id) => Math.max(0, Math.floor(Number(bldgMap[id] ?? outpost.modules?.[id] ?? 0) || 0));

        // 3D shaded ribbed pressurized Artemis connector tunnels
        if (getLvl('habitat') >= 1) {
          this.drawPressurizedTunnel(ctx, cx - 32 * s, cy - 1 * s, cx - 102 * s, cy + 8 * s, s);
        }
        if (getLvl('greenhouse') >= 1) {
          const anchorX = getLvl('habitat') >= 1 ? cx - 64 * s : cx - 24 * s;
          const anchorY = getLvl('habitat') >= 1 ? cy + 3 * s : cy - 8 * s;
          this.drawPressurizedTunnel(ctx, anchorX, anchorY, cx - 76 * s, cy - 36 * s, s);
        }
        if (getLvl('storage_depot') >= 1 && getLvl('habitat') >= 1) {
          this.drawPressurizedTunnel(ctx, cx - 98 * s, cy + 12 * s, cx - 62 * s, cy + 40 * s, s);
        }

        // Warm flickering golden excavation glow inside miner crater pit
        if (getLvl('mine_rig') >= 1 && !outpost.hibernating) {
          const flicker = 0.28 + Math.sin(timeSec * 14) * 0.08 + Math.cos(timeSec * 23) * 0.05;
          const gx = cx + 80 * s;
          const gy = cy + 16 * s;
          const eg = ctx.createRadialGradient(gx, gy, 2, gx, gy, 28 * s);
          eg.addColorStop(0, `rgba(254, 240, 138, ${(flicker * 1.4).toFixed(2)})`);
          eg.addColorStop(0.5, `rgba(245, 158, 11, ${flicker.toFixed(2)})`);
          eg.addColorStop(1, 'rgba(245, 158, 11, 0)');
          ctx.fillStyle = eg;
          ctx.beginPath(); ctx.ellipse(gx, gy, 28 * s, 14 * s, 0, 0, Math.PI * 2); ctx.fill();
        }

        // Central circular landing pad
        const padLvl = Math.max(1, getLvl('landing_pad'));
        this.drawLandingPad(ctx, cx, cy, s, timeSec);
        if (this.selectedBuildingId === 'landing_pad') {
          ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.ellipse(cx, cy, 48 * s, 23 * s, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.lineWidth = 1;
        }
        this.hitBoxes.push({ x: cx - 38 * s, y: cy - 18 * s, w: 76 * s, h: 36 * s, meta: { buildingId: 'landing_pad', tab: 'base', label: `Landing Pad Lv.${padLvl}` } });

        // Draw curated 3/4 isometric buildings in Y-order (pure art, NO cluttered floating level badges!)
        const bW = Math.round(58 * s);
        const bH = Math.round(49 * s);
        const sorted = [...OFFWORLD_LAYOUT].sort((a, b) => a.dy - b.dy);
        for (const item of sorted) {
          const lvl = getLvl(item.id);
          const ix = cx + item.dx * s;
          const iy = cy + item.dy * s;
          const bx = Math.round(ix - bW / 2);
          const by = Math.round(iy - bH + 14 * s);
          if (lvl >= 1) {
            if (item.id === 'greenhouse') {
              const gg = ctx.createRadialGradient(ix, iy - 4 * s, 2, ix, iy, 30 * s);
              gg.addColorStop(0, 'rgba(52, 211, 153, 0.25)');
              gg.addColorStop(1, 'rgba(52, 211, 153, 0)');
              ctx.fillStyle = gg;
              ctx.beginPath(); ctx.ellipse(ix, iy, 30 * s, 16 * s, 0, 0, Math.PI * 2); ctx.fill();
            }
            const sp = getIsoBuildingSprite(item.id, animFrame, lvl);
            ctx.drawImage(sp, bx, by, bW, bH);
          } else {
            // Very faint blueprint pad outline only
            ctx.save();
            ctx.strokeStyle = 'rgba(147, 173, 201, 0.2)';
            ctx.setLineDash([2.5, 3]);
            ctx.beginPath(); ctx.ellipse(ix, iy + 2 * s, 14 * s, 7 * s, 0, 0, Math.PI * 2); ctx.stroke();
            ctx.setLineDash([]); ctx.restore();
          }
          if (this.selectedBuildingId === item.id) {
            ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 1.6;
            ctx.strokeRect(bx - 1, by - 1, bW + 2, bH + 2);
            ctx.lineWidth = 1;
            const modName = OUTPOST_MODULES[item.id]?.name || item.id;
            this.drawTinyBadge(ctx, ix, by - 3, `${modName} Lv.${lvl}`, '#090e17', '#22d3ee');
          }
          const modName = OUTPOST_MODULES[item.id]?.name || item.id;
          this.hitBoxes.push({ x: bx, y: by, w: bW, h: bH, meta: { buildingId: item.id, tab: 'base', label: lvl > 0 ? `${modName} Lv.${lvl}` : `Build ${modName}` } });
        }

        const used = getOutpostStorageUsed(outpost);
        const cap = getOutpostStorageCap(outpost);
        if (used >= cap - 0.5) {
          const pCol = Math.floor(timeSec * 3) % 2 === 0 ? '#fbbf24' : '#fb7185';
          this.drawTinyBadge(ctx, cx, cy - 86 * s, 'STORAGE FULL', '#451a03', pCol);
        }
      }
    }

    // Hero rocket / Artemis HLS lander on pad (or stack-accurate launch/land animation)
    const padY = cy + (world.id === 'earth' ? -2 : 0) * s;
    if (activeAnim) {
      const yOffset = activeAnim.kind === 'launch'
        ? -Math.pow(activeAnim.t, 2.2) * (h + 110)
        : -(1 - Math.pow(activeAnim.t, 0.7)) * (h * 0.85);
      const jitter = activeAnim.t < 0.35 ? (Math.random() - 0.5) * 3 : 0;
      if (activeAnim.stack) {
        const sp = getModularStackSprite(activeAnim.stack);
        const sW = Math.round(48 * s);
        const sH = Math.round(96 * s);
        ctx.drawImage(sp, Math.round(cx - sW / 2 + jitter), Math.round(padY - sH + yOffset + 6 * s), sW, sH);
      } else {
        const sp = getRocketSprite(activeAnim.rocketTypeId);
        const rW = Math.round(52 * s);
        const rH = Math.round(78 * s);
        ctx.drawImage(sp, Math.round(cx - rW / 2 + jitter), Math.round(padY - rH + yOffset + 8 * s), rW, rH);
      }
      if (activeAnim.kind === 'launch' && world.id === 'earth' && activeAnim.reusableStage1 && activeAnim.t > 0.65) {
        const rt = (activeAnim.t - 0.65) / 0.35;
        const bx = cx + 46 * s;
        const by = padY - (1 - rt) * (h * 0.7);
        ctx.fillStyle = '#e2e8f0';
        ctx.fillRect(bx - 4 * s, by - 22 * s, 8 * s, 22 * s);
        ctx.fillStyle = '#fb923c';
        ctx.fillRect(bx - 3 * s, by, 6 * s, (8 + Math.sin(timeSec * 36) * 3) * s);
        this.drawTinyBadge(ctx, bx, by - 26 * s, 'S1 LANDING', '#090e17', '#34d399');
      }
    } else {
      const parked = state.rockets.filter((r) => r.location === world.id && r.status !== 'flying');
      parked.sort((a, b) => {
        const aSel = a.id === this.selectedRocketId ? 1 : 0;
        const bSel = b.id === this.selectedRocketId ? 1 : 0;
        if (world.id === 'earth' && aSel !== bSel) return bSel - aSel;
        return (b.status === 'ready' ? 1 : 0) - (a.status === 'ready' ? 1 : 0);
      });
      const padOffsets = [{ dx: 0, dy: 0 }, { dx: -44, dy: 12 }, { dx: 44, dy: 12 }];
      parked.slice(0, 3).forEach((r, idx) => {
        const shipCx = cx + padOffsets[idx].dx * s;
        const shipCy = padY + padOffsets[idx].dy * s;
        const isSelected = r.id === this.selectedRocketId;
        const scaleShip = idx === 0 ? s : s * 0.78;
        if (r.stack) {
          const sp = getModularStackSprite(r.stack);
          const sW = Math.round(46 * scaleShip);
          const sH = Math.round(92 * scaleShip);
          const rx = Math.round(shipCx - sW / 2);
          const ry = Math.round(shipCy - sH + 8 * scaleShip);
          ctx.drawImage(sp, rx, ry, sW, sH);
          if (isSelected && parked.length > 1) {
            ctx.strokeStyle = '#22d3ee'; ctx.strokeRect(rx - 2, ry - 2, sW + 4, sH + 2);
          }
          if (r.status === 'refurb') this.drawTinyBadge(ctx, shipCx, ry - 4, 'REFURB', '#090e17', '#fbbf24');
          this.hitBoxes.push({ x: rx, y: ry, w: sW, h: sH, meta: { selectRocketId: r.id, openShipBay: true, label: r.name } });
        } else {
          const sp = getRocketSprite(r.typeId);
          const rW = Math.round(52 * scaleShip);
          const rH = Math.round(78 * scaleShip);
          const rx = Math.round(shipCx - rW / 2);
          const ry = Math.round(shipCy - rH + 9 * scaleShip);
          ctx.drawImage(sp, rx, ry, rW, rH);
          if (isSelected && parked.length > 1) {
            ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 1.5; ctx.strokeRect(rx - 2, ry - 2, rW + 4, rH + 2); ctx.lineWidth = 1;
          }
          if (r.status === 'refurb') this.drawTinyBadge(ctx, shipCx, ry - 4, 'REFURB', '#090e17', '#fbbf24');
          this.hitBoxes.push({ x: rx - 2, y: ry, w: rW + 4, h: rH, meta: { selectRocketId: r.id, openShipBay: true, label: r.name } });
        }
        // Gentle cryo-vent wisps when fueled & ready
        if (idx === 0 && r.status === 'ready' && (r.fuelLoaded || 0) > 0) {
          const ventY = shipCy - (r.stack ? 54 : 44) * scaleShip;
          for (let i = 0; i < 4; i++) {
            const ph = (timeSec * 0.9 + i * 0.25) % 1;
            ctx.fillStyle = `rgba(224, 242, 254, ${((1 - ph) * 0.36).toFixed(2)})`;
            const sz = Math.max(2, (3 + ph * 4) * s);
            ctx.fillRect(Math.floor(shipCx + 8 * s + ph * 18 * s), Math.floor(ventY - ph * 10 * s), sz, Math.max(2, sz - 1));
          }
        }
      });
    }

    // xEMU role-coded astronauts strolling along paths
    const crew = state.astronauts.filter(
      (a) => a.location === world.id && a.status === 'idle' && !getParkedRocketForAstronaut(state, a.id)
    );
    crew.slice(0, 6).forEach((astro, i) => {
      const aX = cx + Math.sin(timeSec * (0.42 + i * 0.08) + i * 2.1) * (44 + (i % 3) * 20) * s;
      const aY = cy + (20 + (i % 2) * 14) * s;
      const aFrame = Math.floor(timeSec * 4 + i) % 2;
      const sp = getAstronautSprite(aFrame, astro.role);
      const aw = Math.round(16 * s);
      const ah = Math.round(22 * s);
      ctx.drawImage(sp, Math.round(aX - aw / 2), Math.round(aY - ah), aw, ah);
      this.hitBoxes.push({ x: aX - aw / 2, y: aY - ah, w: aw, h: ah, meta: { tab: 'crew', label: astro.name } });
    });

    // Artemis LTV Rover
    const activeExps = state.expeditions.filter((e) => e.worldId === world.id);
    if (activeExps.length > 0) {
      activeExps.forEach((exp, i) => {
        const out = exp.progress < 0.5 ? exp.progress * 2 : (1 - exp.progress) * 2;
        const rx = cx + (12 + out * 70) * s;
        const ry = cy + (28 - out * 8 + i * 4) * s;
        const rv = getRoverSprite(animFrame);
        ctx.drawImage(rv, Math.round(rx), Math.round(ry - 18 * s), Math.round(36 * s), Math.round(22 * s));
        this.drawTinyBadge(ctx, rx + 18 * s, ry - 21 * s, `${Math.round(exp.progress * 100)}%`, '#090e17', '#fbbf24');
      });
    } else if (world.id !== 'earth' && (outpost?.inventory?.rover_unit || 0) >= 1) {
      const rv = getRoverSprite(0);
      ctx.drawImage(rv, Math.round(cx + 36 * s), Math.round(cy + 34 * s), Math.round(36 * s), Math.round(22 * s));
    }

    // Mars dust storm haze
    if (world.id === 'mars' && (state.gameDay || 0) < (state.marsDustStormUntil || 0)) {
      ctx.fillStyle = 'rgba(217, 119, 6, 0.22)';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
      for (let i = 0; i < 14; i++) {
        const dx = ((i * 87 + timeSec * (65 + (i % 4) * 18)) % (w + 40)) - 20;
        const dy = Math.floor(((i * 31 + timeSec * 12) % Math.max(40, h - 12)));
        ctx.fillRect(Math.floor(dx), dy, 8 + (i % 3) * 4, 2);
      }
      this.drawTinyBadge(ctx, w / 2, 26, 'DUST STORM · SOLAR -60%', '#451a03', '#fbbf24');
    }

    // Clean contextual hover frame & callout label (ONLY on hover!)
    if (this.hoverBox && this.hitBoxes.some((b) => b.x === this.hoverBox.x && b.y === this.hoverBox.y)) {
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(this.hoverBox.x - 1, this.hoverBox.y - 1, this.hoverBox.w + 2, this.hoverBox.h + 2);
      ctx.lineWidth = 1;
      if (this.hoverBox.meta && this.hoverBox.meta.label) {
        this.drawTinyBadge(ctx, this.hoverBox.x + this.hoverBox.w / 2, Math.max(18, this.hoverBox.y - 4), this.hoverBox.meta.label, 'rgba(9,14,23,0.92)', '#22d3ee');
      }
    }

    // Particles (exhaust, smoke, mining sparks)
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2.2));
      ctx.fillRect(Math.floor(p.x), Math.floor(p.y), Math.floor(p.size), Math.floor(p.size));
    }
    ctx.globalAlpha = 1;

    // Tight auto-fitted world label pill
    const pillTxt = outpost
      ? `${world.shortName.toUpperCase()} · ${outpost.name.toUpperCase()}`
      : `${world.shortName.toUpperCase()}${sats.length > 0 ? ` · ${sats.length} SAT` : ''}`;
    ctx.font = 'bold 10px monospace';
    const pillW = Math.min(w - 76, Math.ceil(ctx.measureText(pillTxt).width) + 16);
    ctx.fillStyle = 'rgba(9, 14, 23, 0.82)';
    ctx.fillRect(10, 10, pillW, 20);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)';
    ctx.strokeRect(10, 10, pillW, 20);
    ctx.fillStyle = '#e6f0fa';
    ctx.textAlign = 'left';
    ctx.fillText(pillTxt, 17, 23.5);
  }

  renderStationView(state, worldId, timeSec) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const world = WORLDS[worldId] || WORLDS.earth;
    const station = state.stations && state.stations[worldId];

    ctx.fillStyle = '#060812';
    ctx.fillRect(0, 0, w, h);
    this.drawNebulaAndStars(ctx, w, h, timeSec, 0.92);

    // Layered glowing atmospheric horizon limb below
    const pr = Math.max(w * 0.9, 520);
    const pcy = h + pr - Math.floor(h * 0.28);
    if (world.palette.atmosphere) {
      for (const [radAdd, alpha] of [[28, 0.08], [16, 0.14], [7, 0.25]]) {
        ctx.fillStyle = `rgba(34, 211, 238, ${alpha})`;
        ctx.beginPath(); ctx.arc(w / 2, pcy, pr + radAdd, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.fillStyle = world.palette.planetColor;
    ctx.beginPath(); ctx.arc(w / 2, pcy, pr, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = world.palette.planetShade;
    ctx.beginPath(); ctx.arc(w / 2 + 40, pcy + 20, pr - 16, 0, Math.PI * 2); ctx.fill();

    this.drawInstrumentationFrame(ctx, w, h, timeSec, 0, Boolean(station));

    const bob = Math.sin(timeSec * 1.1) * 3;
    const cx = Math.floor(w / 2);
    const cy = Math.floor(Math.max(58, Math.min(h * 0.4, h - 108)) + bob);
    if (!station) {
      ctx.fillStyle = '#e6f0fa';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`No Orbital Station at ${world.shortName}`, cx, cy);
      ctx.fillStyle = '#93adc9';
      ctx.font = '10.5px monospace';
      ctx.fillText('Deploy a Station Core from Launch tab', cx, cy + 18);
      return;
    }

    const stSp = getStationSprite(station.modules);
    ctx.drawImage(stSp, cx - 96, cy - 51, 192, 102);

    const armBaseX = cx + 28, armBaseY = cy + 6;
    const ang1 = 0.65 + Math.sin(timeSec * 0.6) * 0.25;
    const elbowX = armBaseX + Math.cos(ang1) * 24, elbowY = armBaseY + Math.sin(ang1) * 24;
    const ang2 = ang1 + 0.95 + Math.cos(timeSec * 0.8) * 0.25;
    const wristX = elbowX + Math.cos(ang2) * 22, wristY = elbowY + Math.sin(ang2) * 22;
    ctx.strokeStyle = '#f8fafc'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(armBaseX, armBaseY); ctx.lineTo(elbowX, elbowY); ctx.lineTo(wristX, wristY); ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = '#fbbf24'; ctx.fillRect(Math.floor(armBaseX - 3), Math.floor(armBaseY - 3), 6, 6);
    ctx.fillRect(Math.floor(elbowX - 2), Math.floor(elbowY - 2), 4, 4);
    ctx.fillStyle = '#22d3ee'; ctx.fillRect(Math.floor(wristX - 3), Math.floor(wristY - 3), 6, 6);

    const assembling = (station.modules.drydock >= 1) || (Date.now() < (station.assemblyUntil || 0));
    if (assembling) {
      const tugSp = getTugSprite(Math.floor(timeSec * 3) % 2);
      const tCount = station.modules.drydock >= 1 ? 2 : 1;
      for (let i = 0; i < tCount; i++) {
        const phase = timeSec * (0.7 + i * 0.25) + i * Math.PI;
        const tx = Math.floor(cx + Math.cos(phase) * 44);
        const ty = Math.floor(cy + 34 + Math.sin(phase * 1.4) * 10);
        const movingLeft = Math.sin(phase) > 0;
        ctx.save(); ctx.translate(tx, ty); if (movingLeft) ctx.scale(-1, 1); ctx.drawImage(tugSp, -12, -9, 24, 18); ctx.restore();
      }
    }

    const docked = state.rockets.filter((r) => r.location === `station:${worldId}` && r.status !== 'flying');
    docked.forEach((r, idx) => {
      const sp = getRocketSprite(r.typeId);
      const side = idx % 2 === 0 ? -1 : 1;
      const tier = Math.floor(idx / 2);
      const rx = cx + side * (36 + tier * 52);
      const ry = cy + (tier % 2 === 0 ? 18 : 28);
      ctx.drawImage(sp, rx - 15, ry, 30, 45);
      if (this.selectedRocketId === r.id) {
        ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 1.5; ctx.strokeRect(rx - 17, ry - 2, 34, 49); ctx.lineWidth = 1;
      }
      this.hitBoxes.push({ x: rx - 16, y: ry - 2, w: 32, h: 48, meta: { selectRocketId: r.id, openShipBay: true, label: r.name } });
    });

    const fuelCap = getStationFuelCap(station);
    const berths = getStationBerths(station);
    const sciRate = getStationSciencePerDay(state, worldId);
    const stTitle = station.name.toUpperCase();
    ctx.font = 'bold 10px monospace';
    const tw = Math.ceil(ctx.measureText(stTitle).width) + 16;
    ctx.fillStyle = 'rgba(9, 14, 23, 0.84)';
    ctx.fillRect(10, 10, tw, 20);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
    ctx.strokeRect(10, 10, tw, 20);
    ctx.fillStyle = '#e6f0fa'; ctx.textAlign = 'left';
    ctx.fillText(stTitle, 18, 23.5);

    const botW = Math.min(w - 56, 330);
    ctx.fillStyle = 'rgba(9, 14, 23, 0.84)';
    ctx.fillRect(10, h - 30, botW, 22);
    ctx.fillStyle = '#22d3ee'; ctx.font = 'bold 10px monospace';
    ctx.fillText(`FUEL ${Math.floor(station.fuel || 0)}/${fuelCap} · BERTH ${docked.length}/${berths} · +${sciRate} SCI/d`, 16, h - 15);
  }

  renderLiveFlight(state, timeSec) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    const flight = state.flights.find((f) => f.id === state.trackedFlightId) || state.flights[0];
    if (!flight) {
      ctx.fillStyle = '#060a14';
      ctx.fillRect(0, 0, w, h);
      this.drawNebulaAndStars(ctx, w, h, timeSec, 0.8);
      this.drawInstrumentationFrame(ctx, w, h, timeSec, 0, false);
      ctx.fillStyle = '#e6f0fa';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('LIVE FLIGHT TELEMETRY — STANDBY', w / 2, h / 2 - 8);
      ctx.fillStyle = '#93adc9';
      ctx.font = '10.5px monospace';
      ctx.fillText('Launch a mission to track ascent, cruise & docking', w / 2, h / 2 + 12);
      return;
    }

    const tel = computeFlightTelemetry(flight);
    const sp = getRocketSprite(flight.rocketTypeId);
    const cx = Math.floor(w / 2);
    const cy = Math.floor(h * 0.48);

    if (tel.phase === 'ascent') {
      const altT = Math.min(1, tel.altitudeKm / 180);
      const grad = ctx.createLinearGradient(0, 0, 0, h);
      grad.addColorStop(0, '#040712');
      grad.addColorStop(0.55, altT < 0.5 ? '#1e3a8a' : '#0b1433');
      grad.addColorStop(1, altT < 0.4 ? '#38bdf8' : '#172554');
      ctx.fillStyle = grad; ctx.fillRect(0, 0, w, h);
      this.drawNebulaAndStars(ctx, w, h, timeSec, altT * 0.9);

      const horizY = Math.floor(h * (0.78 + altT * 0.35));
      if (horizY < h + 20) {
        ctx.fillStyle = tel.originWorld.palette.groundTop;
        ctx.fillRect(0, horizY, w, h - horizY + 20);
      }

      ctx.save(); ctx.translate(cx, cy); ctx.rotate(altT * 0.85);
      const flLen = 22 + Math.sin(timeSec * 40) * 8;
      ctx.fillStyle = tel.boosterSeparated ? '#22d3ee' : '#f97316';
      ctx.fillRect(-7, 26, 14, flLen);
      ctx.fillStyle = tel.boosterSeparated ? '#e0f2fe' : '#fde047';
      ctx.fillRect(-4, 26, 8, flLen * 0.65);

      if (flight.stack) {
        const ms = getModularStackSprite(flight.stack, {
          showSrb: !tel.boosterSeparated,
          showStage1: !tel.boosterSeparated,
          showFairing: !tel.fairingJettisoned,
        });
        ctx.drawImage(ms, -27, -64, 54, 108);
      } else {
        ctx.drawImage(sp, -24, -36, 48, 72);
      }
      ctx.restore();
    } else if (tel.phase === 'cruise') {
      ctx.fillStyle = '#060812'; ctx.fillRect(0, 0, w, h);
      this.drawNebulaAndStars(ctx, w, h, timeSec, 0.9);
      const ox = 54, tx = w - 58;
      const sameWorld = tel.originWorld.id === tel.targetWorld.id;
      ctx.fillStyle = tel.originWorld.palette.planetColor;
      ctx.beginPath(); ctx.arc(ox, cy, 18, 0, Math.PI * 2); ctx.fill();
      if (sameWorld) {
        const stSp = getStationSprite((state.stations && state.stations[tel.targetWorld.id]?.modules) || {});
        ctx.drawImage(stSp, tx - 28, cy - 15, 56, 30);
      } else {
        ctx.fillStyle = tel.targetWorld.palette.planetColor;
        ctx.beginPath(); ctx.arc(tx, cy, 26, 0, Math.PI * 2); ctx.fill();
      }
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)'; ctx.setLineDash([5, 5]);
      ctx.beginPath(); ctx.moveTo(ox + 22, cy); ctx.lineTo(tx - 30, cy); ctx.stroke(); ctx.setLineDash([]);
      const shipX = Math.floor(ox + 32 + (tx - ox - 74) * flight.progress);
      ctx.save(); ctx.translate(shipX, cy); ctx.rotate(Math.PI / 2);
      if (flight.stack) {
        ctx.drawImage(getModularStackSprite(flight.stack, { showSrb: false, showStage1: false, showFairing: false }), -18, -32, 36, 68);
      } else {
        ctx.drawImage(sp, -18, -26, 36, 54);
      }
      ctx.restore();
      ctx.fillStyle = '#93adc9'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'center';
      ctx.fillText(tel.originWorld.shortName, ox, cy + 32);
      ctx.fillText(sameWorld ? `${tel.targetWorld.shortName} Orbit` : tel.targetWorld.shortName, tx, cy + 40);
    } else if (tel.phase === 'insertion') {
      ctx.fillStyle = '#050814'; ctx.fillRect(0, 0, w, h);
      this.drawNebulaAndStars(ctx, w, h, timeSec, 0.92);
      const pr = Math.max(w * 0.95, 540);
      const pcy = h + pr - Math.floor(h * 0.24);
      if (tel.targetWorld.palette.atmosphere) {
        for (const [radAdd, alpha] of [[24, 0.08], [12, 0.2]]) {
          ctx.fillStyle = `rgba(34, 211, 238, ${alpha})`;
          ctx.beginPath(); ctx.arc(w / 2, pcy, pr + radAdd, 0, Math.PI * 2); ctx.fill();
        }
      }
      ctx.fillStyle = tel.targetWorld.palette.planetColor;
      ctx.beginPath(); ctx.arc(w / 2, pcy, pr, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = tel.targetWorld.palette.planetShade;
      ctx.beginPath(); ctx.arc(w / 2 + 30, pcy + 16, pr - 16, 0, Math.PI * 2); ctx.fill();

      const isDock = ['dock', 'station_core', 'station_module'].includes(flight.missionType);
      const shipX = Math.floor(cx - 48 + tel.phaseProgress * 32);
      if (isDock) {
        const tgtSt = state.stations && state.stations[tel.targetWorld.id];
        const stSp = getStationSprite(tgtSt ? tgtSt.modules : {});
        const sx = Math.floor(cx + 56);
        ctx.drawImage(stSp, sx - 42, cy - 22, 84, 44);
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)'; ctx.setLineDash([4, 4]);
        ctx.beginPath(); ctx.moveTo(shipX + 24, cy); ctx.lineTo(sx - 44, cy); ctx.stroke(); ctx.setLineDash([]);
      } else {
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.45)'; ctx.setLineDash([5, 4]);
        ctx.beginPath(); ctx.arc(w / 2, pcy, pr + 62, Math.PI * 1.38, Math.PI * 1.62); ctx.stroke(); ctx.setLineDash([]);
        ctx.fillStyle = '#34d399'; ctx.fillRect(cx + 42, cy - 6, 8, 8);
      }

      ctx.save(); ctx.translate(shipX, cy); ctx.rotate(Math.PI / 2);
      const rcs = 10 + Math.sin(timeSec * 36) * 4;
      ctx.fillStyle = '#22d3ee'; ctx.fillRect(-4, 24, 8, rcs);
      if (flight.stack) {
        ctx.drawImage(getModularStackSprite(flight.stack, { showSrb: false, showStage1: false, showFairing: false }), -18, -32, 36, 68);
      } else {
        ctx.drawImage(sp, -20, -28, 40, 60);
      }
      ctx.restore();
    } else {
      ctx.fillStyle = tel.targetWorld.cloudStationOnly ? '#3f2c12' : '#060a18';
      ctx.fillRect(0, 0, w, h);
      this.drawNebulaAndStars(ctx, w, h, timeSec, tel.targetWorld.cloudStationOnly ? 0.2 : 0.7);
      const groundY = Math.floor(h * 0.78);
      ctx.fillStyle = tel.targetWorld.cloudStationOnly ? '#d8ad4c' : tel.targetWorld.palette.groundTop;
      ctx.fillRect(0, groundY, w, h - groundY);

      ctx.save(); ctx.translate(cx, cy);
      if (tel.chutesDeployed) {
        ctx.strokeStyle = '#cbd5e1'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(-6, -16); ctx.lineTo(-22, -48); ctx.moveTo(6, -16); ctx.lineTo(22, -48); ctx.stroke();
        for (const pxOff of [-22, 22]) {
          ctx.fillStyle = '#f97316'; ctx.beginPath(); ctx.arc(pxOff, -48, 16, Math.PI, 0); ctx.fill();
          ctx.fillStyle = '#f8fafc'; ctx.fillRect(pxOff - 4, -62, 8, 14);
        }
      } else if (tel.hasPlasma) {
        ctx.strokeStyle = '#fb923c'; ctx.lineWidth = 4;
        ctx.beginPath(); ctx.arc(0, 12, 28, Math.PI * 0.12, Math.PI * 0.88); ctx.stroke();
        ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(0, 12, 23, Math.PI * 0.2, Math.PI * 0.8); ctx.stroke();
      } else {
        const flLen = 16 + Math.sin(timeSec * 38) * 6;
        ctx.fillStyle = '#22d3ee'; ctx.fillRect(-5, 28, 10, flLen);
        ctx.fillStyle = '#e0f2fe'; ctx.fillRect(-3, 28, 6, flLen * 0.6);
      }
      if (flight.stack) {
        ctx.drawImage(getModularStackSprite(flight.stack, { showSrb: false, showStage1: false, showFairing: false }), -24, -46, 48, 92);
      } else {
        ctx.drawImage(sp, -24, -36, 48, 72);
      }
      ctx.restore();
    }

    const leftW = Math.min(240, Math.floor(w * 0.55));
    const rightW = Math.min(136, Math.floor(w * 0.35));
    ctx.fillStyle = 'rgba(9, 14, 23, 0.84)'; ctx.fillRect(10, 10, leftW, 34);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)'; ctx.strokeRect(10, 10, leftW, 34);
    ctx.fillStyle = '#e6f0fa'; ctx.font = 'bold 10.5px monospace'; ctx.textAlign = 'left';
    ctx.fillText(`${flight.rocketName.slice(0, 14)} (${Math.round(flight.progress * 100)}%)`, 16, 25);
    ctx.fillStyle = '#22d3ee'; ctx.font = '9.5px monospace';
    ctx.fillText(tel.phaseLabel.slice(0, 26), 16, 39);

    ctx.fillStyle = 'rgba(9, 14, 23, 0.84)'; ctx.fillRect(w - rightW - 10, 10, rightW, 34);
    ctx.fillStyle = '#34d399'; ctx.font = 'bold 10px monospace'; ctx.textAlign = 'right';
    ctx.fillText(`MET +${formatDuration(tel.metDays)}`, w - 16, 25);
    ctx.fillStyle = '#fbbf24'; ctx.fillText(`ETA -${formatDuration(tel.etaDays)}`, w - 16, 39);

    ctx.fillStyle = 'rgba(9, 14, 23, 0.86)'; ctx.fillRect(10, h - 30, w - 20, 22);
    ctx.fillStyle = '#e6f0fa'; ctx.font = 'bold 9.5px monospace'; ctx.textAlign = 'center';
    const distStr = tel.distanceRemainingKm >= 1000000
      ? `${(tel.distanceRemainingKm / 1000000).toFixed(1)}M km`
      : `${tel.distanceRemainingKm.toLocaleString()} km`;
    ctx.fillText(`ALT ${tel.altitudeKm.toLocaleString()} km · VEL ${tel.velocityMs.toLocaleString()} m/s · ${tel.gLoad.toFixed(1)}g · DIST ${distStr}`, w / 2, h - 15);
  }

  renderOrbitalMap(state, timeSec) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const cx = w / 2 + this.panX * 0.6;
    const cy = h / 2 + this.panY * 0.6;
    const maxR = Math.min(w, h) * 0.42 * this.zoom;

    ctx.fillStyle = '#060812'; ctx.fillRect(0, 0, w, h);
    this.drawNebulaAndStars(ctx, w, h, timeSec, 0.78);
    this.drawInstrumentationFrame(ctx, w, h, timeSec, 0, false);

    const visibleWorlds = WORLD_ORDER.filter((id) => isWorldVisible(state, id));
    const ringMap = {
      venus: maxR * 0.34,
      earth: maxR * 0.56,
      mars: maxR * 0.78,
      ceres: maxR * 0.96,
    };

    ctx.strokeStyle = 'rgba(147, 173, 201, 0.22)';
    for (const wId of ['venus', 'earth', 'mars', 'ceres']) {
      if (!visibleWorlds.includes(wId)) continue;
      ctx.beginPath(); ctx.arc(cx, cy, ringMap[wId], 0, Math.PI * 2); ctx.stroke();
    }

    const sunGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(24, 34 * this.zoom));
    sunGlow.addColorStop(0, 'rgba(251, 191, 36, 0.55)');
    sunGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = sunGlow; ctx.beginPath(); ctx.arc(cx, cy, Math.max(24, 34 * this.zoom), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(cx, cy, Math.max(10, 16 * this.zoom), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(cx - 2, cy - 2, Math.max(7, 11 * this.zoom), 0, Math.PI * 2); ctx.fill();

    const positions = {};
    for (const worldId of WORLD_ORDER) {
      const world = WORLDS[worldId];
      if (worldId === 'moon' || worldId === 'phobos') continue;
      const r = ringMap[worldId] || maxR * 0.5;
      const angle = world.angleOffset + (state.gameDay / world.orbitPeriod) * Math.PI * 2;
      positions[worldId] = { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
    }
    const moonAngle = state.gameDay * 0.25;
    positions.moon = { x: positions.earth.x + Math.cos(moonAngle) * 24 * this.zoom, y: positions.earth.y + Math.sin(moonAngle) * 24 * this.zoom };
    const phobosAngle = state.gameDay * 0.4;
    positions.phobos = { x: positions.mars.x + Math.cos(phobosAngle) * 19 * this.zoom, y: positions.mars.y + Math.sin(phobosAngle) * 19 * this.zoom };

    for (const flight of state.flights) {
      const p1 = positions[flight.originWorldId] || positions.earth;
      const p2 = positions[flight.targetWorldId] || positions.earth;
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.7)'; ctx.setLineDash([4, 4]);
      ctx.beginPath(); ctx.moveTo(p1.x, p1.y); ctx.lineTo(p2.x, p2.y); ctx.stroke(); ctx.setLineDash([]);
      const fx = p1.x + (p2.x - p1.x) * flight.progress;
      const fy = p1.y + (p2.y - p1.y) * flight.progress;
      ctx.fillStyle = '#f8fafc'; ctx.fillRect(fx - 4, fy - 4, 8, 8);
      ctx.fillStyle = '#22d3ee'; ctx.font = 'bold 9.5px monospace'; ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(flight.progress * 100)}%`, fx, fy - 8);
      this.hitBoxes.push({ x: fx - 14, y: fy - 14, w: 28, h: 28, meta: { flightId: flight.id } });
    }

    for (const worldId of visibleWorlds) {
      const world = WORLDS[worldId];
      const pos = positions[worldId];
      const rad = (worldId === 'moon' || worldId === 'phobos' ? 5 : worldId === 'ceres' ? 6 : 10) * Math.min(1.25, this.zoom);
      ctx.fillStyle = world.palette.planetColor;
      ctx.beginPath(); ctx.arc(pos.x, pos.y, rad, 0, Math.PI * 2); ctx.fill();

      if (state.outposts[worldId] || worldId === 'earth') {
        ctx.strokeStyle = '#34d399'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(pos.x, pos.y, rad + 4, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
      }
      if (state.stations && state.stations[worldId]) {
        ctx.strokeStyle = '#22d3ee';
        ctx.beginPath(); ctx.arc(pos.x, pos.y, rad + 7, 0, Math.PI * 2); ctx.stroke();
      }
      ctx.fillStyle = '#e6f0fa';
      if (worldId === 'moon' || worldId === 'phobos') {
        const parent = worldId === 'moon' ? positions.earth : positions.mars;
        const dx = pos.x - parent.x, dy = pos.y - parent.y;
        const dist = Math.hypot(dx, dy) || 1;
        ctx.font = 'bold 8.5px monospace';
        ctx.textAlign = dx < -4 ? 'right' : dx > 4 ? 'left' : 'center';
        ctx.fillText(world.shortName, pos.x + (dx / dist) * 16, pos.y + (dy / dist) * 16 + 3);
      } else {
        ctx.font = 'bold 10.5px monospace'; ctx.textAlign = 'center';
        ctx.fillText(world.shortName, pos.x, pos.y + rad + 12);
      }
      this.hitBoxes.push({ x: pos.x - 20, y: pos.y - 20, w: 40, h: 40, meta: { worldId } });
    }

    ctx.fillStyle = 'rgba(9, 14, 23, 0.8)'; ctx.fillRect(10, 10, 185, 22);
    ctx.fillStyle = '#22d3ee'; ctx.font = 'bold 10.5px monospace'; ctx.textAlign = 'left';
    ctx.fillText(`SOLAR MAP (${state.flights.length} IN TRANSIT)`, 16, 25);
  }

  drawTinyBadge(ctx, cx, cy, text, bg, fg) {
    ctx.font = 'bold 8.5px monospace';
    const tw = ctx.measureText(text).width + 8;
    ctx.fillStyle = bg;
    ctx.fillRect(Math.floor(cx - tw / 2), Math.floor(cy - 8.5), Math.ceil(tw), 11.5);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.65)';
    ctx.strokeRect(Math.floor(cx - tw / 2) + 0.5, Math.floor(cy - 8.5) + 0.5, Math.ceil(tw) - 1, 10.5);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.fillText(text, Math.floor(cx), Math.floor(cy));
  }
}
