// High-Craft 2D OLED Pixel-Art Canvas Renderer: Cached 3/4 Isometric Dioramas, Orbital Station, Live Flight & Solar Map
import { HQ_FACILITIES, OUTPOST_MODULES } from '../data/catalog.js';
import { WORLDS, WORLD_ORDER, getTransferWindow, isAirlessLowGWorld, isStationLoc, worldIdFromLoc } from '../data/worlds.js';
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
  { id: 'surface_lab',     dx: 26,   dy: -56 },
  { id: 'greenhouse',      dx: -72,  dy: -38 },
  { id: 'med_dome',        dx: -114, dy: -16 },
  { id: 'habitat',         dx: -96,  dy: 12  },
  { id: 'storage_depot',   dx: -62,  dy: 38  },
  { id: 'solar_array',     dx: 74,   dy: -40 },
  { id: 'fission_reactor', dx: 116,  dy: -20 },
  { id: 'cloud_scoop',     dx: 84,   dy: 14  },
  { id: 'mine_rig',        dx: 96,   dy: 12  },
  { id: 'mass_driver',     dx: 136,  dy: 34  },
  { id: 'refinery',        dx: 60,   dy: 42  },
  { id: 'sabatier_plant',  dx: -20,  dy: 48  },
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
      cy: Math.floor(this.height * 0.61 + this.panY),
    };
  }

  getHorizonBaseY(cy, s) {
    return Math.max(46, Math.min(
      Math.round(this.height * 0.31 + this.panY * 0.45),
      Math.round(cy - 68 * s)
    ));
  }

  getHorizonYAt(x, w, baseY, worldId) {
    const norm = (x - w * 0.5) / Math.max(120, w * 0.5);
    const amp = (worldId === 'phobos' || worldId === 'ceres') ? 13
      : worldId === 'earth' ? 3
      : 7;
    return baseY + norm * norm * amp;
  }

  // Cached 1280x840 continuous world-space planetary surface plane (or 520x280 buoyant Venus sky-deck)
  getPlateauCanvas(world, isAerostat) {
    const key = `plane_v3_${world.id}_${isAerostat ? 1 : 0}`;
    if (this.plateauCache.has(key)) return this.plateauCache.get(key);

    const rand = mulberry32(hashStr(key));

    if (isAerostat) {
      const c = document.createElement('canvas');
      c.width = 520;
      c.height = 280;
      const ctx = c.getContext('2d');
      const cx = 260;
      const cy = 132;
      const rx = 184;
      const ry = 80;

      // Submerged golden-ochre cloud reflection & lower buoyancy pontoons
      ctx.fillStyle = 'rgba(120, 74, 18, 0.34)';
      ctx.beginPath(); ctx.ellipse(cx + 8, cy + 20, rx * 0.92, ry * 0.86, 0, 0, Math.PI * 2); ctx.fill();

      // Twin shaded titanium-white/gold HAVOC dirigible buoyancy envelopes flanking deck
      for (const dir of [-1, 1]) {
        const bx = cx + dir * 146;
        const by = cy - 26;
        ctx.fillStyle = '#334155';
        ctx.fillRect(bx - 5, by + 6, 10, 24);
        const bg = ctx.createLinearGradient(bx, by - 16, bx, by + 16);
        bg.addColorStop(0, '#ffffff');
        bg.addColorStop(0.48, '#e2e8f0');
        bg.addColorStop(1, '#475569');
        ctx.fillStyle = bg;
        ctx.strokeStyle = '#0b1120';
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.ellipse(bx, by, 35, 15, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        // Rudder fin + gold thermal band
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(bx - 26, by - 1, 52, 3);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(bx - 8, by - 6, 16, 2);
      }

      // Metallic-slate riveted diamond aerostat super-deck with lower atmospheric louvers
      const pts = [[cx, cy - ry], [cx + rx, cy - 4], [cx, cy + ry], [cx - rx, cy - 4]];
      // Left truss hull
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.moveTo(pts[3][0], pts[3][1]); ctx.lineTo(pts[2][0], pts[2][1]);
      ctx.lineTo(pts[2][0], pts[2][1] + 19); ctx.lineTo(pts[3][0], pts[3][1] + 15);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#0b1120'; ctx.lineWidth = 1.8; ctx.stroke();
      // Right shaded truss hull
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(pts[2][0], pts[2][1]); ctx.lineTo(pts[1][0], pts[1][1]);
      ctx.lineTo(pts[1][0], pts[1][1] + 15); ctx.lineTo(pts[2][0], pts[2][1] + 19);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      // Truss struts & warm brass atmospheric intake vents along hull sides
      for (let i = 1; i < 10; i++) {
        const t = i / 10;
        const lx = pts[3][0] + (pts[2][0] - pts[3][0]) * t;
        const ly = pts[3][1] + (pts[2][1] - pts[3][1]) * t;
        const rx0 = pts[2][0] + (pts[1][0] - pts[2][0]) * t;
        const ry0 = pts[2][1] + (pts[1][1] - pts[2][1]) * t;
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.36)';
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(lx, ly); ctx.lineTo(lx, ly + 16); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(rx0, ry0); ctx.lineTo(rx0, ry0 + 16); ctx.stroke();
        if (i % 3 === 0) {
          ctx.fillStyle = '#f59e0b';
          ctx.fillRect(lx - 2, ly + 6, 5, 3);
          ctx.fillStyle = '#d97706';
          ctx.fillRect(rx0 - 2, ry0 + 6, 5, 3);
        }
      }

      // Deck surface plating
      const dg = ctx.createLinearGradient(cx - rx, cy - ry, cx + rx, cy + ry);
      dg.addColorStop(0, '#94a3b8');
      dg.addColorStop(0.5, '#64748b');
      dg.addColorStop(1, '#334155');
      ctx.fillStyle = dg;
      ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < 4; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#0b1120'; ctx.lineWidth = 1.8; ctx.stroke();

      // Recessed inner deck plates, rivet rows & amber hazard walkways
      ctx.save();
      ctx.clip();
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.28)';
      ctx.lineWidth = 1;
      for (let g = -4; g <= 4; g++) {
        ctx.beginPath();
        ctx.moveTo(cx + g * 32 - 90, cy + g * 14 + 40);
        ctx.lineTo(cx + g * 32 + 90, cy + g * 14 - 40);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(cx + g * 32 - 90, cy - g * 14 - 40);
        ctx.lineTo(cx + g * 32 + 90, cy - g * 14 + 40);
        ctx.stroke();
      }
      // Subtle yellow catwalk conduits connecting pad to wing stations
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(cx - 102, cy + 8); ctx.lineTo(cx, cy);
      ctx.moveTo(cx + 62, cy - 44); ctx.lineTo(cx, cy);
      ctx.stroke();
      ctx.restore();

      // Perimeter safety stripe, guardrail stanchions & cyan corner beacons
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.58)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(cx, cy - ry + 11); ctx.lineTo(cx + rx - 20, cy - 4);
      ctx.lineTo(cx, cy + ry - 11); ctx.lineTo(cx - rx + 20, cy - 4);
      ctx.closePath(); ctx.stroke();

      // Low pixel safety rail posts along front-left and front-right edges
      for (let i = 1; i < 9; i++) {
        const t = i / 9;
        const pL = [pts[3][0] + (pts[2][0] - pts[3][0]) * t, pts[3][1] + (pts[2][1] - pts[3][1]) * t];
        const pR = [pts[2][0] + (pts[1][0] - pts[2][0]) * t, pts[2][1] + (pts[1][1] - pts[2][1]) * t];
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(pL[0] - 1, pL[1] - 5, 2, 5);
        ctx.fillRect(pR[0] - 1, pR[1] - 5, 2, 5);
      }
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.65)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pts[3][0], pts[3][1] - 4); ctx.lineTo(pts[2][0], pts[2][1] - 4); ctx.lineTo(pts[1][0], pts[1][1] - 4);
      ctx.stroke();

      for (const p of pts) {
        ctx.fillStyle = '#0b1120';
        ctx.fillRect(p[0] - 4, p[1] - 4, 8, 8);
        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(p[0] - 2.5, p[1] - 2.5, 5, 5);
      }

      this.plateauCache.set(key, c);
      return c;
    }

    // Full-bleed 1280x840 continuous world-space terrain canvas centered at (640, 310)
    const W = 1280;
    const H = 840;
    const cx = 640;
    const cy = 310;
    const c = document.createElement('canvas');
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d');

    if (world.id === 'earth') {
      // Continuous Cape Canaveral coastal grassland & launch complex plain
      const turfGrad = ctx.createLinearGradient(0, 0, 0, H);
      turfGrad.addColorStop(0, '#32854d');
      turfGrad.addColorStop(0.32, '#237341');
      turfGrad.addColorStop(0.72, '#185b31');
      turfGrad.addColorStop(1, '#0f3d21');
      ctx.fillStyle = turfGrad;
      ctx.fillRect(0, 0, W, H);

      // Sunlit mowed campus lawn zone around HQ complex
      const campusGlow = ctx.createRadialGradient(cx, cy + 4, 24, cx, cy + 4, 195);
      campusGlow.addColorStop(0, 'rgba(74, 222, 128, 0.16)');
      campusGlow.addColorStop(1, 'rgba(74, 222, 128, 0)');
      ctx.fillStyle = campusGlow;
      ctx.beginPath(); ctx.ellipse(cx, cy + 4, 195, 96, 0, 0, Math.PI * 2); ctx.fill();

      // Subtle coastal lagoon / marsh inlets & sandy dune patches outside complex
      for (let i = 0; i < 30; i++) {
        const mx = rand() * W;
        const my = 55 + rand() * (H - 75);
        const mrx = 45 + rand() * 95;
        const mry = 11 + rand() * 24;
        if (i % 7 === 0 && (Math.abs(mx - cx) > 220 || my < cy - 75)) {
          ctx.fillStyle = 'rgba(14, 116, 144, 0.28)';
        } else {
          ctx.fillStyle = i % 4 === 0 ? 'rgba(214, 197, 154, 0.13)' : (i % 2 === 0 ? 'rgba(74, 222, 128, 0.09)' : 'rgba(6, 78, 59, 0.15)');
        }
        ctx.beginPath(); ctx.ellipse(mx, my, mrx, mry, 0, 0, Math.PI * 2); ctx.fill();
      }

      // Rich pixel grass & coastal scrub stippling
      for (let i = 0; i < 2200; i++) {
        const gx = rand() * W;
        const gy = rand() * H;
        ctx.fillStyle = rand() < 0.48 ? 'rgba(134, 239, 172, 0.19)' : rand() < 0.88 ? 'rgba(6, 78, 59, 0.24)' : 'rgba(214, 197, 154, 0.2)';
        ctx.fillRect(Math.floor(gx), Math.floor(gy), rand() < 0.35 ? 4 : 2, 2);
      }

      // Road & crawlerway network with crisp asphalt shoulders + dashed highway centerlines
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      const drawRoad = (pts, outerW, innerW, dashedCenter = false) => {
        ctx.setLineDash([]);
        ctx.strokeStyle = '#1e293b';
        ctx.lineWidth = outerW + 2.4;
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
        ctx.strokeStyle = '#475569';
        ctx.lineWidth = outerW;
        ctx.stroke();
        ctx.strokeStyle = '#64748b';
        ctx.lineWidth = innerW;
        ctx.stroke();
        if (dashedCenter) {
          ctx.strokeStyle = 'rgba(251, 191, 36, 0.65)';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([5, 5]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      };

      // Perimeter Cape highway & branch spurs
      drawRoad([[20, cy + 76], [cx - 150, cy + 56], [cx, cy + 60], [cx + 185, cy + 52], [W - 20, cy + 72]], 8.5, 5.5, true);
      drawRoad([[cx - 92, cy + 26], [cx - 122, cy + 57]], 6.5, 4, false);
      drawRoad([[cx + 78, cy + 34], [cx + 108, cy + 54]], 6.5, 4, false);
      // Heavy NASA double-track crawlerway from VAB Hangar to Launch Pad + facility roads
      drawRoad([[cx + 88, cy - 15], [cx, cy - 2]], 15, 10.5, true);
      drawRoad([[cx - 92, cy - 23], [cx, cy - 2]], 10, 6.5, false);
      drawRoad([[cx - 92, cy + 24], [cx, cy - 2]], 10, 6.5, false);
      drawRoad([[cx + 78, cy + 32], [cx, cy - 2]], 9.5, 6, false);
      drawRoad([[cx, cy - 2], [cx, cy + 60]], 10, 6.5, true);

      // Paved isometric tarmac facility plazas under each HQ building (clean road terminations!)
      const drawTarmacPlaza = (px0, py0, rx, ry) => {
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.moveTo(px0, py0 - ry - 1.5); ctx.lineTo(px0 + rx + 2, py0);
        ctx.lineTo(px0, py0 + ry + 1.5); ctx.lineTo(px0 - rx - 2, py0);
        ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#64748b';
        ctx.beginPath();
        ctx.moveTo(px0, py0 - ry); ctx.lineTo(px0 + rx, py0);
        ctx.lineTo(px0, py0 + ry); ctx.lineTo(px0 - rx, py0);
        ctx.closePath(); ctx.fill();
        ctx.strokeStyle = 'rgba(226, 232, 240, 0.35)';
        ctx.lineWidth = 1;
        ctx.stroke();
      };
      drawTarmacPlaza(cx - 92, cy - 22, 34, 13.5); // Research Lab plaza
      drawTarmacPlaza(cx - 92, cy + 27, 34, 13.5); // Astronaut Center plaza
      drawTarmacPlaza(cx + 88, cy - 14, 37, 15);   // VAB Hangar crawler apron
      drawTarmacPlaza(cx + 78, cy + 35, 34, 13);   // Fuel Depot containment apron

      // Graded concrete launch complex blast apron + flame trench shadow
      ctx.fillStyle = '#475569';
      ctx.beginPath(); ctx.ellipse(cx, cy - 2, 58, 25, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#334155'; ctx.lineWidth = 1.8; ctx.stroke();

      // Lush coastal pine & palm clusters with right-cast shadows outside facility zone
      for (let i = 0; i < 64; i++) {
        const tx = 50 + rand() * (W - 100);
        const ty = 75 + rand() * (H - 115);
        if (Math.abs(tx - cx) < 162 && Math.abs(ty - cy) < 84) continue;
        if (Math.abs(ty - (cy + 60)) < 14) continue;
        ctx.fillStyle = 'rgba(9, 14, 23, 0.3)';
        ctx.fillRect(Math.floor(tx + 2.5), Math.floor(ty + 1), 6, 2.5);
        ctx.fillStyle = '#0f3f22';
        ctx.fillRect(Math.floor(tx), Math.floor(ty - 2), 5, 5);
        ctx.fillStyle = '#16a34a';
        ctx.fillRect(Math.floor(tx), Math.floor(ty - 3), 4, 3);
        ctx.fillStyle = '#4ade80';
        ctx.fillRect(Math.floor(tx), Math.floor(ty - 3), 2, 2);
      }

      this.plateauCache.set(key, c);
      return c;
    }

    // Continuous rocky / icy planetary surface plane (Moon, Phobos, Mars, Ceres)
    const baseGrad = ctx.createLinearGradient(0, 0, 0, H);
    baseGrad.addColorStop(0, world.palette.groundDeep);
    baseGrad.addColorStop(0.22, world.palette.groundMid);
    baseGrad.addColorStop(0.38, world.palette.groundTop);
    baseGrad.addColorStop(0.68, world.palette.groundMid);
    baseGrad.addColorStop(1, world.palette.groundDeep);
    ctx.fillStyle = baseGrad;
    ctx.fillRect(0, 0, W, H);

    // Subtle sunlit basin illumination around the active colony flats (cx, cy)
    const basinLight = ctx.createRadialGradient(cx - 24, cy - 10, 20, cx, cy, 260);
    basinLight.addColorStop(0, 'rgba(255, 255, 255, 0.13)');
    basinLight.addColorStop(0.6, 'rgba(255, 255, 255, 0.04)');
    basinLight.addColorStop(1, 'rgba(9, 14, 23, 0.12)');
    ctx.fillStyle = basinLight;
    ctx.fillRect(0, 0, W, H);

    // Broad undulating regolith / wind-blown dune strata contours across full width
    for (let i = 0; i < 28; i++) {
      const sy = 36 + (i / 28) * (H - 52);
      const sx = (rand() - 0.5) * 340 + cx;
      const srx = 150 + rand() * 280;
      const sry = 12 + rand() * 26;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.055)' : 'rgba(9,14,23,0.085)';
      ctx.beginPath(); ctx.ellipse(sx, sy, srx, sry, (rand() - 0.5) * 0.14, 0, Math.PI * 2); ctx.fill();
    }

    // Ceres bright cryo-salt patches (Occator faculae)
    if (world.id === 'ceres') {
      for (let i = 0; i < 16; i++) {
        const fx = 100 + rand() * (W - 200);
        const fy = 100 + rand() * (H - 160);
        if (Math.abs(fx - cx) < 120 && Math.abs(fy - cy) < 60) continue;
        ctx.fillStyle = 'rgba(224, 242, 254, 0.2)';
        ctx.beginPath(); ctx.ellipse(fx, fy, 16 + rand() * 18, 5 + rand() * 6, 0, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Multi-tone regolith pixel stippling/dithering across entire 1280x840 plane
    for (let i = 0; i < 2400; i++) {
      const px0 = rand() * W;
      const py0 = rand() * H;
      ctx.fillStyle = rand() < 0.46 ? 'rgba(255,255,255,0.12)' : 'rgba(9,14,23,0.16)';
      const sz = rand() < 0.28 ? 4 : 2;
      ctx.fillRect(Math.floor(px0), Math.floor(py0), sz, 2);
    }

    // Elevated sunlit rocky ridge terrace (upper-right Solar Array / Reactor zone)
    ctx.fillStyle = 'rgba(9, 14, 23, 0.22)';
    ctx.beginPath(); ctx.ellipse(cx + 85, cy - 39, 76, 28, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = world.palette.groundMid;
    ctx.beginPath(); ctx.ellipse(cx + 80, cy - 42, 74, 27, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = world.palette.groundTop;
    ctx.beginPath(); ctx.ellipse(cx + 76, cy - 47, 64, 21.5, -0.15, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(cx + 76, cy - 47, 63.5, 21, -0.15, Math.PI * 1.08, Math.PI * 1.68); ctx.stroke();

    // Compacted graded regolith work-aprons around central pad and building sites
    ctx.fillStyle = 'rgba(15, 23, 42, 0.16)';
    ctx.beginPath(); ctx.ellipse(cx, cy, 58, 25, 0, 0, Math.PI * 2); ctx.fill();
    for (const site of OFFWORLD_LAYOUT) {
      ctx.fillStyle = 'rgba(15, 23, 42, 0.1)';
      ctx.beginPath(); ctx.ellipse(cx + site.dx, cy + site.dy + 4, 24, 9.5, 0, 0, Math.PI * 2); ctx.fill();
    }

    // True 3D rim-lit craters (raised sunlit outer-left rampart, dark inner-left wall shadow, sunlit inner-right wall!)
    const drawCrater = (x, y, rx, ry) => {
      // Raised outer ejecta rampart (sunlit top-left, shaded bottom-right)
      ctx.fillStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.beginPath(); ctx.ellipse(x - 1.4, y - 0.8, rx + 3, ry + 1.4, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(9, 14, 23, 0.18)';
      ctx.beginPath(); ctx.ellipse(x + 2, y + 1.2, rx + 2.5, ry + 1.2, 0, 0, Math.PI * 2); ctx.fill();

      // Crater bowl base
      ctx.fillStyle = world.palette.groundDeep;
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();

      // Sunlit right/lower-right inner crater wall catching upper-left sunlight
      ctx.save();
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = world.palette.groundTop;
      ctx.beginPath(); ctx.ellipse(x + rx * 0.28, y + ry * 0.2, rx * 0.85, ry * 0.82, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = world.palette.groundMid;
      ctx.beginPath(); ctx.ellipse(x + rx * 0.08, y + ry * 0.12, rx * 0.72, ry * 0.7, 0, 0, Math.PI * 2); ctx.fill();
      // Deep crescent shadow cast inside left wall by top-left rim
      ctx.fillStyle = 'rgba(9, 14, 23, 0.5)';
      ctx.beginPath(); ctx.ellipse(x - rx * 0.34, y - ry * 0.2, rx * 0.76, ry * 0.76, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();

      // Crisp sunlit bottom-right rim crest arc
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
      ctx.lineWidth = 1.1;
      ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, -0.25, Math.PI * 0.82); ctx.stroke();
    };

    // Curated colony-framing craters
    const nearCraters = [
      { dx: -152, dy: -36, rx: 23, ry: 8.2 },
      { dx: -28,  dy: -62, rx: 15, ry: 5.0 },
      { dx: -158, dy: 34,  rx: 18, ry: 6.8 },
      { dx: -32,  dy: 76,  rx: 17, ry: 6.8 },
      { dx: 54,   dy: 80,  rx: 14, ry: 5.6 },
      { dx: 156,  dy: -24, rx: 18, ry: 6.6 },
      { dx: 148,  dy: 46,  rx: 15, ry: 5.8 },
      { dx: -92,  dy: -68, rx: 12, ry: 4.0 },
    ];
    for (const cr of nearCraters) {
      drawCrater(cx + cr.dx, cy + cr.dy, cr.rx, cr.ry);
    }

    // 38 procedural craters with true 3/4 grazing-angle perspective foreshortening
    for (let i = 0; i < 38; i++) {
      const gx = 60 + rand() * (W - 120);
      const gy = 85 + rand() * (H - 120);
      if (Math.abs(gx - cx) < 176 && Math.abs(gy - cy) < 92) continue;
      const depthT = Math.max(0.42, Math.min(1.5, (gy - 60) / (cy - 40)));
      const rx = (8 + rand() * 21) * depthT;
      const aspect = 0.21 + 0.21 * Math.min(1.15, depthT); // flatter near horizon, rounder in foreground!
      drawCrater(gx, gy, rx, rx * aspect);
    }

    // Organic curved dual-rut rover tracks from central pad to miner pit & out across the frontier plain
    ctx.lineCap = 'round';
    for (const off of [-3.5, 3.5]) {
      ctx.strokeStyle = 'rgba(15, 14, 13, 0.28)';
      ctx.lineWidth = 2.3;
      ctx.beginPath();
      ctx.moveTo(cx - 22, cy + 20 + off);
      ctx.quadraticCurveTo(cx + 26, cy + 44 + off, cx + 86, cy + 18 + off);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 42, cy + 26 + off);
      ctx.quadraticCurveTo(cx + 18, cy + 86 + off, cx + 185, cy + 146 + off);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 52, cy + 22 + off);
      ctx.quadraticCurveTo(cx - 150, cy + 58 + off, cx - 285, cy + 44 + off);
      ctx.stroke();
    }

    // Warm recessed ISRU excavation crater pit + heaped regolith spoil mound beside pit
    const pitX = cx + 82;
    const pitY = cy + 16;
    ctx.fillStyle = '#4a3d31';
    ctx.beginPath(); ctx.ellipse(pitX, pitY, 25, 11.5, 0.1, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#241b14';
    ctx.beginPath(); ctx.ellipse(pitX - 2, pitY + 1, 17, 8, 0.1, 0, Math.PI * 2); ctx.fill();
    // Spoil heap mound on front-left rim of excavation pit
    ctx.fillStyle = 'rgba(9, 14, 23, 0.34)';
    ctx.beginPath(); ctx.ellipse(pitX - 16, pitY + 10, 10, 3.5, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = world.palette.groundMid;
    ctx.beginPath(); ctx.ellipse(pitX - 18, pitY + 9, 9, 4, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = world.palette.groundTop;
    ctx.beginPath(); ctx.ellipse(pitX - 19.5, pitY + 8, 5.5, 2.5, 0, 0, Math.PI * 2); ctx.fill();

    // Scattered pixel boulders + larger foreground framing rock clusters, all with strict RIGHT-cast shadows
    for (let i = 0; i < 110; i++) {
      const bx = 36 + rand() * (W - 72);
      const by = 75 + rand() * (H - 95);
      if (Math.abs(bx - cx) < 64 && Math.abs(by - cy) < 32) continue;
      const isForeground = by > cy + 115 && Math.abs(bx - cx) > 95;
      const bw = isForeground && rand() < 0.35 ? 9 : (rand() < 0.25 ? 5 : 3);
      const bh = bw >= 8 ? 5 : (bw > 3 ? 3 : 2);
      ctx.fillStyle = 'rgba(9, 14, 23, 0.4)';
      ctx.fillRect(Math.floor(bx + bw - 1), Math.floor(by + 1), Math.ceil(bw * 0.95), Math.max(1.5, bh - 0.5));
      ctx.fillStyle = world.palette.groundDeep;
      ctx.fillRect(Math.floor(bx), Math.floor(by), bw, bh);
      ctx.fillStyle = world.palette.groundTop;
      ctx.fillRect(Math.floor(bx), Math.floor(by), Math.max(1, Math.ceil(bw * 0.55)), Math.max(1, bh - 1));
      ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
      ctx.fillRect(Math.floor(bx), Math.floor(by), Math.max(1, Math.floor(bw * 0.35)), 1);
    }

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

  drawInstrumentationFrame(ctx, w, h, timeSec, satCount = 0, hasStation = false, gridMaxY = h) {
    if (gridMaxY > 16) {
      ctx.save();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.045)';
      ctx.lineWidth = 1;
      for (let x = 24; x < w; x += 32) {
        ctx.beginPath(); ctx.moveTo(x + 0.5, 0); ctx.lineTo(x + 0.5, gridMaxY); ctx.stroke();
      }
      for (let y = 20; y < gridMaxY; y += 32) {
        ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); ctx.stroke();
      }
      ctx.restore();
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
    // Flush compacted outer gravel/concrete apron collar (ZERO downward hover shadow!)
    ctx.fillStyle = 'rgba(15, 23, 42, 0.28)';
    ctx.beginPath(); ctx.ellipse(cx + 3.5 * s, cy + 0.8 * s, 46.5 * s, 20.5 * s, 0, 0, Math.PI * 2); ctx.fill();

    // Low embedded metallic curb bevel (2px height, flush in ground)
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#0b1120';
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.ellipse(cx, cy + 2 * s, 44.5 * s, 20 * s, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();

    // 4 flush perimeter access ramps anchored into terrain
    for (const [rx, ry, rw, rh] of [[-46, -1, 8, 5], [38, -1, 8, 5], [-5, 17.5, 10, 4.5], [-5, -20.5, 10, 4.5]]) {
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
    ctx.beginPath(); ctx.ellipse(cx, cy, 43 * s, 19 * s, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#0b1120'; ctx.lineWidth = 1.5; ctx.stroke();

    // Recessed blast deck & subtle radial exhaust scorch patina
    ctx.fillStyle = '#293548';
    ctx.beginPath(); ctx.ellipse(cx, cy, 31 * s, 13.8 * s, 0, 0, Math.PI * 2); ctx.fill();
    const scorch = ctx.createRadialGradient(cx, cy, 1, cx, cy, 20 * s);
    scorch.addColorStop(0, 'rgba(9, 14, 23, 0.52)');
    scorch.addColorStop(0.55, 'rgba(15, 23, 42, 0.22)');
    scorch.addColorStop(1, 'rgba(15, 23, 42, 0)');
    ctx.fillStyle = scorch;
    ctx.beginPath(); ctx.ellipse(cx, cy, 21 * s, 9.5 * s, 0, 0, Math.PI * 2); ctx.fill();

    ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.ellipse(cx, cy, 32 * s, 14.2 * s, 0, 0, Math.PI * 2); ctx.stroke();

    // Crisp amber dashed perimeter markings
    ctx.strokeStyle = '#fbbf24';
    ctx.setLineDash([4.5 * s, 3.2 * s]);
    ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.ellipse(cx, cy, 24 * s, 10.8 * s, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);

    // Blinking rim beacons + subtle deck light halos
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const bx = cx + Math.cos(a) * 39 * s;
      const by = cy + Math.sin(a) * 17 * s;
      const litAmber = (Math.floor(timeSec * 2 + i) % 2 === 0);
      ctx.fillStyle = litAmber ? 'rgba(251, 191, 36, 0.16)' : 'rgba(34, 211, 238, 0.16)';
      ctx.beginPath(); ctx.ellipse(bx, by, 5 * s, 2.5 * s, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = litAmber ? '#fbbf24' : '#22d3ee';
      ctx.fillRect(bx - 1.8, by - 1.5, 3.6, 2.8);
    }
    ctx.restore();
  }

  // Cape Canaveral LC-39 Lattice Launch Umbilical Strongback & Lightning Mast (Earth HQ)
  drawEarthLaunchTower(ctx, cx, padY, s, timeSec, hasRocket, launchT = 0) {
    ctx.save();
    const tx = cx - 22 * s;
    const ty = padY - 5 * s;
    const tW = 7 * s;
    const tH = 54 * s;

    // Right-cast tower shadow across pad deck
    ctx.fillStyle = 'rgba(9, 14, 23, 0.34)';
    ctx.beginPath();
    ctx.moveTo(tx + tW, ty);
    ctx.lineTo(tx + tW + 22 * s, ty - 3 * s);
    ctx.lineTo(tx + tW + 20 * s, ty + 2 * s);
    ctx.lineTo(tx, ty + 2 * s);
    ctx.closePath();
    ctx.fill();

    // Grounded concrete tower pedestal
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#0b1120';
    ctx.lineWidth = 1.2;
    ctx.fillRect(tx - 2 * s, ty - 3 * s, tW + 4 * s, 5 * s);
    ctx.strokeRect(tx - 2 * s, ty - 3 * s, tW + 4 * s, 5 * s);

    // Steel lattice mast columns + X-bracing
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = Math.max(1, 1.1 * s);
    for (let k = 0; k < 6; k++) {
      const y0 = ty - 3 * s - (k / 6) * tH;
      const y1 = ty - 3 * s - ((k + 1) / 6) * tH;
      ctx.beginPath();
      ctx.moveTo(tx, y0); ctx.lineTo(tx + tW, y1);
      ctx.moveTo(tx + tW, y0); ctx.lineTo(tx, y1);
      ctx.moveTo(tx, y1); ctx.lineTo(tx + tW, y1);
      ctx.stroke();
    }
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(tx - 0.5 * s, ty - 3 * s - tH, 1.8 * s, tH);
    ctx.fillStyle = '#64748b';
    ctx.fillRect(tx + tW - 1.2 * s, ty - 3 * s - tH, 1.8 * s, tH);

    // Retractable umbilical swing-arms (connected when rocket parked, swing back on launch!)
    const retract = launchT > 0 ? Math.min(1, launchT * 4.5) : (hasRocket ? 0 : 0.72);
    for (const frac of [0.46, 0.74]) {
      const ay = ty - 3 * s - tH * frac;
      const armLen = (15 - retract * 9) * s;
      const armLift = retract * 7 * s;
      ctx.strokeStyle = '#0b1120';
      ctx.lineWidth = Math.max(2, 2.8 * s);
      ctx.beginPath(); ctx.moveTo(tx + tW, ay); ctx.lineTo(tx + tW + armLen, ay - armLift); ctx.stroke();
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = Math.max(1.2, 1.6 * s);
      ctx.beginPath(); ctx.moveTo(tx + tW, ay); ctx.lineTo(tx + tW + armLen, ay - armLift); ctx.stroke();
    }

    // White fiberglass lightning spire + blinking coral aviation strobe
    const topY = ty - 3 * s - tH;
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(tx + tW * 0.4, topY - 9 * s, Math.max(1.2, 1.4 * s), 9 * s);
    ctx.fillStyle = Math.floor(timeSec * 2.5) % 2 === 0 ? '#fb7185' : '#fef08a';
    ctx.fillRect(tx + tW * 0.4 - 1, topY - 10 * s, 3, 3);
    ctx.restore();
  }

  // Grounded armored surface power / cryogenic conduit between off-world modules and pad
  drawSurfaceConduit(ctx, x1, y1, x2, y2, s, accent = '#fbbf24') {
    ctx.save();
    ctx.lineCap = 'round';
    const mx = (x1 + x2) * 0.5;
    const my = (y1 + y2) * 0.5 + 4 * s;
    ctx.strokeStyle = 'rgba(9, 14, 23, 0.3)';
    ctx.lineWidth = Math.max(2, 3 * s);
    ctx.beginPath(); ctx.moveTo(x1 + 1.5 * s, y1 + 1 * s); ctx.quadraticCurveTo(mx + 1.5 * s, my + 1 * s, x2 + 1.5 * s, y2 + 1 * s); ctx.stroke();
    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1.6, 2.4 * s);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = Math.max(0.9, 1.1 * s);
    ctx.setLineDash([3.5 * s, 4 * s]);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(mx, my, x2, y2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  // 3D shaded ribbed ceramic-white pressurized Artemis connector tunnel anchored on ground stanchions
  drawPressurizedTunnel(ctx, x1, y1, x2, y2, s) {
    ctx.save();
    ctx.lineCap = 'round';
    const dx = x2 - x1, dy = y2 - y1;
    const len = Math.hypot(dx, dy);
    const nx = -dy / (len || 1), ny = dx / (len || 1);
    const steps = Math.max(2, Math.floor(len / (10 * s)));

    // Tight directional right-cast ground contact shadow
    ctx.strokeStyle = 'rgba(9, 14, 23, 0.32)';
    ctx.lineWidth = Math.max(4, 6.5 * s);
    ctx.beginPath();
    ctx.moveTo(x1 + 3.2 * s, y1 + 1.2 * s);
    ctx.lineTo(x2 + 3.2 * s, y2 + 1.2 * s);
    ctx.stroke();

    // Grounded steel support piers / footings bolted into terrain underneath the tube
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const px0 = x1 + dx * t;
      const py0 = y1 + dy * t;
      ctx.fillStyle = '#0b1120';
      ctx.fillRect(px0 - 2.4 * s, py0 + 1.5 * s, 4.8 * s, 3.2 * s);
      ctx.fillStyle = '#475569';
      ctx.fillRect(px0 - 1.6 * s, py0 + 1.5 * s, 3.2 * s, 2.3 * s);
    }

    ctx.strokeStyle = '#0b1120';
    ctx.lineWidth = Math.max(6, 9.2 * s);
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = Math.max(4, 6.6 * s);
    ctx.beginPath(); ctx.moveTo(x1, y1 + 0.8 * s); ctx.lineTo(x2, y2 + 0.8 * s); ctx.stroke();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(3, 5 * s);
    ctx.beginPath(); ctx.moveTo(x1, y1 - 0.5 * s); ctx.lineTo(x2, y2 - 0.5 * s); ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.2, 1.8 * s);
    ctx.beginPath(); ctx.moveTo(x1, y1 - 1.8 * s); ctx.lineTo(x2, y2 - 1.8 * s); ctx.stroke();

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = Math.max(1, 1.3 * s);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      const rx = x1 + dx * t, ry = y1 + dy * t;
      ctx.beginPath();
      ctx.moveTo(rx - nx * 3.1 * s, ry - ny * 3.1 * s);
      ctx.lineTo(rx + nx * 3.1 * s, ry + ny * 3.1 * s);
      ctx.stroke();
    }

    // Grounded beveled central airlock hub joint with cyan indicator strip
    const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
    ctx.fillStyle = 'rgba(9, 14, 23, 0.34)';
    ctx.fillRect(mx + 2 * s, my - 2 * s, 5 * s, 6.5 * s);
    ctx.fillStyle = '#0b1120';
    ctx.fillRect(mx - 4.5 * s, my - 4 * s, 9 * s, 8.8 * s);
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(mx - 3.5 * s, my - 3 * s, 7 * s, 6.8 * s);
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(mx - 2 * s, my - 1 * s, 4 * s, 2 * s);
    ctx.restore();
  }

  // Edge-to-edge 3D faceted horizon mountain massifs, Martian mesas, or Cape Canaveral Atlantic coastline
  drawHorizonPanorama(ctx, world, w, baseY, timeSec = 0) {
    const step = 12;
    const parallax = this.panX * 0.42;

    if (world.id === 'earth') {
      ctx.save();
      const oceanH = Math.max(10, Math.round(this.height * 0.045));
      const topY = baseY - oceanH;

      // Soft sunlit cumulus cloud puffs drifting along the distant Atlantic horizon
      for (let i = 0; i < 6; i++) {
        const cx0 = ((i * 138 + timeSec * 2.2 + parallax * 0.45) % (w + 140)) - 70;
        const cy0 = this.getHorizonYAt(cx0, w, topY - 4 - (i % 2) * 4, 'earth');
        ctx.fillStyle = 'rgba(224, 242, 254, 0.42)';
        ctx.beginPath(); ctx.ellipse(cx0, cy0, 26 + (i % 3) * 8, 5.5, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.65)';
        ctx.beginPath(); ctx.ellipse(cx0 - 5, cy0 - 1.5, 16 + (i % 2) * 6, 4, 0, 0, Math.PI * 2); ctx.fill();
      }

      // Shimmering deep-blue Atlantic Ocean band
      ctx.beginPath();
      for (let x = -step; x <= w + step; x += step) {
        const hy = this.getHorizonYAt(x, w, topY, 'earth');
        if (x === -step) ctx.moveTo(x, hy);
        else ctx.lineTo(x, hy);
      }
      for (let x = w + step; x >= -step; x -= step) {
        const hy = this.getHorizonYAt(x, w, baseY, 'earth');
        ctx.lineTo(x, hy);
      }
      ctx.closePath();
      const og = ctx.createLinearGradient(0, topY, 0, baseY);
      og.addColorStop(0, '#075985');
      og.addColorStop(0.55, '#0284c7');
      og.addColorStop(1, '#38bdf8');
      ctx.fillStyle = og;
      ctx.fill();

      // Subtle sunlit pixel wave sparkles on the ocean
      ctx.fillStyle = 'rgba(224, 242, 254, 0.55)';
      for (let wx = 18; wx < w - 12; wx += 29) {
        const wy = this.getHorizonYAt(wx, w, topY + oceanH * ((wx % 3 + 1) / 4), 'earth');
        ctx.fillRect(wx, Math.floor(wy), 5, 1);
      }

      // White pixel surf line & curving sandy barrier-island beach
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      for (let x = -step; x <= w + step; x += step) {
        const sy = this.getHorizonYAt(x, w, baseY, 'earth') + Math.sin((x - parallax) * 0.04) * 1.2;
        if (x === -step) ctx.moveTo(x, sy);
        else ctx.lineTo(x, sy);
      }
      ctx.stroke();

      ctx.strokeStyle = '#d6c59a';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let x = -step; x <= w + step; x += step) {
        const sy = this.getHorizonYAt(x, w, baseY + 1.8, 'earth') + Math.sin((x - parallax) * 0.04) * 1.2;
        if (x === -step) ctx.moveTo(x, sy);
        else ctx.lineTo(x, sy);
      }
      ctx.stroke();

      // Organic overlapping Cape Canaveral coastal forest clusters along left & far-right shoreline
      for (let i = -3; i < Math.ceil(w / 14) + 4; i++) {
        const wx = i * 14;
        const screenX = wx + parallax;
        if (screenX < -24 || screenX > w + 24) continue;
        // Leave open sandy Atlantic beach cove across the right-center vista
        const wave = Math.sin(wx * 0.017 + 0.6) + Math.cos(wx * 0.039) * 0.45;
        if (wave < -0.05) continue;
        const by = this.getHorizonYAt(screenX, w, baseY + 2.8, 'earth');
        const r = 6 + Math.floor((wave + 0.2) * 3.2);
        ctx.fillStyle = '#0d3b20';
        ctx.beginPath(); ctx.ellipse(screenX + 2, by - r * 0.32, r * 1.15, r * 0.58, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#1b6b3a';
        ctx.beginPath(); ctx.ellipse(screenX - 1.5, by - r * 0.36, r * 0.82, r * 0.5, 0, Math.PI, 0); ctx.fill();
        ctx.fillStyle = '#2e8b52';
        ctx.fillRect(Math.floor(screenX - r * 0.5), Math.floor(by - r * 0.72), Math.max(2, Math.floor(r * 0.45)), 2);
      }
      ctx.restore();
      return;
    }

    // True 3D Diagonal-Spined Mountain / Martian Mesa Massifs (two parallax ranges)
    for (let layer = 0; layer < 2; layer++) {
      const pMult = layer === 0 ? 0.28 : 0.48;
      const spacing = layer === 0 ? 64 : 46;
      const startIdx = Math.floor((-this.panX * pMult - 90) / spacing);
      const endIdx = Math.ceil((w - this.panX * pMult + 90) / spacing);
      const litCol = layer === 0 ? world.palette.groundMid : world.palette.groundTop;
      const shdCol = layer === 0 ? '#2b3240' : world.palette.groundDeep;
      const marsShd = layer === 0 ? '#451d14' : world.palette.groundDeep;

      ctx.save();
      for (let idx = startIdx; idx <= endIdx; idx++) {
        const hSeed = mulberry32(hashStr(`${world.id}_mtn_${layer}_${idx}`));
        const wx = idx * spacing + (hSeed() - 0.5) * spacing * 0.42;
        const px = wx + this.panX * pMult;
        const halfW = (layer === 0 ? 44 : 32) * (0.78 + hSeed() * 0.52);
        const pkH = (layer === 0 ? 13 : 7) + hSeed() * (layer === 0 ? 16 : 9);
        const baseL = this.getHorizonYAt(px - halfW, w, baseY + layer * 4 + 4, world.id);
        const baseC = this.getHorizonYAt(px, w, baseY + layer * 4 + 4, world.id);
        const baseR = this.getHorizonYAt(px + halfW, w, baseY + layer * 4 + 4, world.id);
        const topY = baseC - pkH;
        const spineShift = (hSeed() - 0.35) * halfW * 0.28;

        if (world.id === 'mars') {
          // Flat-topped Valles Marineris mesa / stepped canyon butte
          const platW = halfW * (0.32 + hSeed() * 0.2);
          ctx.fillStyle = litCol;
          ctx.beginPath();
          ctx.moveTo(px - halfW, baseL);
          ctx.lineTo(px - platW, topY);
          ctx.lineTo(px + spineShift, topY);
          ctx.lineTo(px + spineShift + 5, baseC);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = marsShd;
          ctx.beginPath();
          ctx.moveTo(px + spineShift, topY);
          ctx.lineTo(px + platW, topY + 0.5);
          ctx.lineTo(px + halfW, baseR);
          ctx.lineTo(px + spineShift + 5, baseC);
          ctx.closePath();
          ctx.fill();

          ctx.strokeStyle = 'rgba(255, 226, 200, 0.34)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(px - halfW, baseL); ctx.lineTo(px - platW, topY); ctx.lineTo(px + platW, topY + 0.5);
          ctx.stroke();
        } else {
          // Craggy 3D lunar/asteroid massif with diagonal central ridge spine
          const midLx = px - halfW * 0.48;
          const midLy = topY + pkH * (0.42 + hSeed() * 0.14);
          const midRx = px + halfW * 0.52;
          const midRy = topY + pkH * (0.46 + hSeed() * 0.14);
          const spineMidX = px + spineShift * 0.6 + 3;
          const spineMidY = topY + pkH * 0.52;
          const spineFootX = px + spineShift + 6;

          // Sunlit left massif face
          ctx.fillStyle = litCol;
          ctx.beginPath();
          ctx.moveTo(px - halfW, baseL);
          ctx.lineTo(midLx, midLy);
          ctx.lineTo(px, topY);
          ctx.lineTo(spineMidX, spineMidY);
          ctx.lineTo(spineFootX, baseC);
          ctx.closePath();
          ctx.fill();

          // Shaded right lee face
          ctx.fillStyle = shdCol;
          ctx.beginPath();
          ctx.moveTo(px, topY);
          ctx.lineTo(midRx, midRy);
          ctx.lineTo(px + halfW, baseR);
          ctx.lineTo(spineFootX, baseC);
          ctx.lineTo(spineMidX, spineMidY);
          ctx.closePath();
          ctx.fill();

          // Sunlit upper-left ridge rim highlight
          ctx.strokeStyle = layer === 0 ? 'rgba(241, 245, 249, 0.3)' : 'rgba(255, 255, 255, 0.38)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(px - halfW, baseL);
          ctx.lineTo(midLx, midLy);
          ctx.lineTo(px, topY);
          ctx.stroke();
        }
      }

      // Continuous foothill ground skirt & soft blend so mountain bases melt seamlessly into the plain
      ctx.beginPath();
      for (let x = -12; x <= w + 12; x += 12) {
        const hy = this.getHorizonYAt(x, w, baseY + layer * 4 + 2, world.id);
        if (x === -12) ctx.moveTo(x, hy);
        else ctx.lineTo(x, hy);
      }
      for (let x = w + 12; x >= -12; x -= 12) {
        const hy = this.getHorizonYAt(x, w, baseY + layer * 4 + 7, world.id);
        ctx.lineTo(x, hy);
      }
      ctx.closePath();
      ctx.fillStyle = layer === 0 ? world.palette.groundDeep : world.palette.groundMid;
      ctx.fill();
      ctx.restore();
    }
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
    const horizonBaseY = this.getHorizonBaseY(cy, s);

    // 1. Upper Sky Backdrop
    const skyGrad = ctx.createLinearGradient(0, 0, 0, Math.max(horizonBaseY + 24, h * 0.45));
    if (isAerostat) {
      skyGrad.addColorStop(0, '#231507');
      skyGrad.addColorStop(0.55, '#6e4713');
      skyGrad.addColorStop(1, '#d99b26');
    } else if (world.id === 'earth') {
      const solHour = ((state.gameDay || 0) % 1) * 24;
      const rawDay = Math.max(0, Math.min(1, Math.sin(((solHour - 6) / 24) * Math.PI * 2) * 0.5 + 0.5));
      const dayFactor = (state.timeWarp >= 86400) ? 0.85 : rawDay;
      skyGrad.addColorStop(0, dayFactor < 0.35 ? '#060b19' : '#08152e');
      skyGrad.addColorStop(0.58, dayFactor < 0.35 ? '#102a52' : '#165091');
      skyGrad.addColorStop(1, dayFactor < 0.35 ? '#1e4e79' : '#67c3fa');
    } else if (world.id === 'mars') {
      skyGrad.addColorStop(0, '#0d0914');
      skyGrad.addColorStop(0.52, '#3a1c1a');
      skyGrad.addColorStop(1, '#9a4c30');
    } else {
      skyGrad.addColorStop(0, '#070812');
      skyGrad.addColorStop(0.65, '#0b1020');
      skyGrad.addColorStop(1, '#11192e');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, w, h);

    if (!isAerostat) {
      const starAlpha = world.id === 'earth' ? 0.42 : world.id === 'mars' ? 0.62 : 0.96;
      this.drawNebulaAndStars(ctx, w, Math.min(h, horizonBaseY + 18), timeSec, starAlpha);
      if (world.id !== 'earth') {
        const glowH = world.id === 'mars' ? 38 : 22;
        const rg = ctx.createLinearGradient(0, horizonBaseY - glowH, 0, horizonBaseY + 6);
        rg.addColorStop(0, 'rgba(0,0,0,0)');
        rg.addColorStop(1, world.id === 'mars' ? 'rgba(234, 128, 79, 0.36)' : 'rgba(203, 213, 225, 0.13)');
        ctx.fillStyle = rg;
        ctx.fillRect(0, Math.max(0, horizonBaseY - glowH), w, glowH + 10);
      }
    }

    // 2. Backdrop Planet Rising Above Distant Horizon (Earthrise on Moon, Looming Mars on Phobos)
    if (world.id === 'moon' || world.id === 'phobos') {
      const pSize = Math.max(38, Math.floor((world.id === 'phobos' ? 62 : 52) * Math.min(1.22, s)));
      const pSp = getPlanetSprite(world.id === 'moon' ? 'earth' : 'mars');
      const px = Math.floor(w * 0.16 + this.panX * 0.22);
      const py = Math.max(26, Math.floor(horizonBaseY - pSize * 0.86));
      ctx.drawImage(pSp, px, py, pSize, pSize);
    }

    // 3. Full-Bleed Continuous Surface Plane (or Endless Volumetric Venus Sulfuric Cloud Sea)
    if (isAerostat) {
      const cloudSea = ctx.createLinearGradient(0, horizonBaseY, 0, h);
      cloudSea.addColorStop(0, '#facc15');
      cloudSea.addColorStop(0.28, '#d99b26');
      cloudSea.addColorStop(0.7, '#925e18');
      cloudSea.addColorStop(1, '#54330c');
      ctx.fillStyle = cloudSea;
      ctx.fillRect(0, horizonBaseY, w, h - horizonBaseY + 2);

      // Volumetric 2-tone cloud billows (warm ochre shadow belly + sunlit cream top crest)
      for (let band = 0; band < 5; band++) {
        const yBand = horizonBaseY + 8 + (band / 4.5) * Math.max(60, h - horizonBaseY - 12);
        const speed = 4.5 + band * 3.2;
        const rW = 68 + band * 24;
        const rH = 9 + band * 4.2;
        for (let k = -1; k <= Math.ceil(w / (rW * 1.12)) + 1; k++) {
          const bx = ((k * rW * 1.12 + timeSec * speed + band * 53 + this.panX * (0.3 + band * 0.12)) % (w + rW * 2.4)) - rW * 1.2;
          const by = yBand + Math.sin(k * 1.7 + band) * 3.5;
          ctx.fillStyle = 'rgba(120, 69, 14, 0.24)';
          ctx.beginPath(); ctx.ellipse(bx + 4, by + 3, rW, rH, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = band % 2 === 0 ? 'rgba(254, 243, 199, 0.32)' : 'rgba(253, 224, 71, 0.24)';
          ctx.beginPath(); ctx.ellipse(bx, by, rW * 0.94, rH * 0.85, 0, 0, Math.PI * 2); ctx.fill();
        }
      }

      const pCanvas = this.getPlateauCanvas(world, true);
      const pw = Math.round(520 * s);
      const ph = Math.round(280 * s);
      ctx.drawImage(pCanvas, Math.round(cx - 260 * s), Math.round(cy - 132 * s), pw, ph);
    } else {
      ctx.save();
      ctx.beginPath();
      for (let x = -12; x <= w + 12; x += 12) {
        const hy = this.getHorizonYAt(x, w, horizonBaseY, world.id);
        if (x === -12) ctx.moveTo(x, hy);
        else ctx.lineTo(x, hy);
      }
      ctx.lineTo(w + 12, h + 12);
      ctx.lineTo(-12, h + 12);
      ctx.closePath();
      ctx.clip();

      const fillG = ctx.createLinearGradient(0, horizonBaseY, 0, h);
      if (world.id === 'earth') {
        fillG.addColorStop(0, '#32854d');
        fillG.addColorStop(0.5, '#237341');
        fillG.addColorStop(1, '#0f3d21');
      } else {
        fillG.addColorStop(0, world.palette.groundDeep);
        fillG.addColorStop(0.32, world.palette.groundTop);
        fillG.addColorStop(1, world.palette.groundDeep);
      }
      ctx.fillStyle = fillG;
      ctx.fillRect(0, horizonBaseY - 4, w, h - horizonBaseY + 8);

      const pCanvas = this.getPlateauCanvas(world, false);
      ctx.drawImage(
        pCanvas,
        Math.round(cx - 640 * s),
        Math.round(cy - 310 * s),
        Math.round(1280 * s),
        Math.round(840 * s)
      );
      ctx.restore();

      this.drawHorizonPanorama(ctx, world, w, horizonBaseY, timeSec);
    }

    // Sky-only telemetry grid + corner reticles + radar (NO graph-paper grid over planetary terrain!)
    const station = state.stations && state.stations[world.id];
    const sats = state.satellites.filter((sat) => sat.worldId === world.id && sat.lifeRemaining > 0);
    this.drawInstrumentationFrame(ctx, w, h, timeSec, sats.length, Boolean(station), Math.max(0, horizonBaseY - 4));

    // Overhead tappable Orbital Station
    if (station) {
      const stSp = getStationSprite(station.modules);
      const sx = Math.floor(((timeSec * 8) % (w + 96)) - 48);
      const sy = 14;
      ctx.drawImage(stSp, sx, sy, 46, 24);
      this.hitBoxes.push({ x: sx - 4, y: sy, w: 54, h: 30, meta: { stationWorldId: world.id, tab: 'base', label: station.name } });
    }

    // Orbiting satellites (+ scan beam when active)
    const activeScan = state.activeScans && state.activeScans[world.id];
    sats.forEach((sat, idx) => {
      const sp = getSatelliteSprite(sat.typeId);
      const sx = ((sat.orbitAngle * 90 + timeSec * (13 + idx * 3)) % (w + 56)) - 28;
      const sy = Math.min(Math.max(28, horizonBaseY - 22), 32 + (idx % 2) * 14);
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

    let outpost = null;
    if (world.id === 'earth') {
      this.drawLandingPad(ctx, cx, cy - 2 * s, s, timeSec);
      const hasEarthRocket = state.rockets.some((r) => r.location === 'earth' && r.status !== 'flying');
      this.drawEarthLaunchTower(
        ctx,
        cx,
        cy - 2 * s,
        s,
        timeSec,
        hasEarthRocket,
        activeAnim && activeAnim.kind === 'launch' ? activeAnim.t : 0
      );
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

        // Grounded armored power & propellant conduits connecting industrial modules to pad
        if (getLvl('solar_array') >= 1) {
          this.drawSurfaceConduit(ctx, cx + 58 * s, cy - 30 * s, cx + 24 * s, cy - 12 * s, s, '#38bdf8');
        }
        if (getLvl('fission_reactor') >= 1) {
          this.drawSurfaceConduit(ctx, cx + 102 * s, cy - 16 * s, cx + 34 * s, cy - 6 * s, s, '#34d399');
        }
        if (getLvl('mass_driver') >= 1 && isAirlessLowGWorld(world)) {
          this.drawSurfaceConduit(ctx, cx + 124 * s, cy + 30 * s, cx + 56 * s, cy + 16 * s, s, '#22d3ee');
        }
        if (getLvl('cloud_scoop') >= 1 && isAerostat) {
          this.drawSurfaceConduit(ctx, cx + 72 * s, cy + 14 * s, cx + 34 * s, cy + 6 * s, s, '#38bdf8');
        }
        if (getLvl('refinery') >= 1) {
          this.drawSurfaceConduit(ctx, cx + 48 * s, cy + 36 * s, cx + 22 * s, cy + 14 * s, s, '#fb923c');
        }
        if (getLvl('sabatier_plant') >= 1) {
          this.drawSurfaceConduit(ctx, cx - 18 * s, cy + 42 * s, cx - 8 * s, cy + 18 * s, s, '#22d3ee');
        }

        // 3D shaded ribbed pressurized Artemis connector tunnels on anchored ground piers
        if (getLvl('habitat') >= 1) {
          this.drawPressurizedTunnel(ctx, cx - 32 * s, cy - 1 * s, cx - 96 * s, cy + 12 * s, s);
        }
        if (getLvl('med_dome') >= 1) {
          const anchorX = getLvl('habitat') >= 1 ? cx - 92 * s : cx - 30 * s;
          const anchorY = getLvl('habitat') >= 1 ? cy + 8 * s : cy - 6 * s;
          this.drawPressurizedTunnel(ctx, anchorX, anchorY, cx - 110 * s, cy - 12 * s, s);
        }
        if (getLvl('surface_lab') >= 1) {
          this.drawPressurizedTunnel(ctx, cx + 12 * s, cy - 16 * s, cx + 24 * s, cy - 50 * s, s);
        }
        if (getLvl('greenhouse') >= 1) {
          const anchorX = getLvl('habitat') >= 1 ? cx - 64 * s : cx - 24 * s;
          const anchorY = getLvl('habitat') >= 1 ? cy + 5 * s : cy - 8 * s;
          this.drawPressurizedTunnel(ctx, anchorX, anchorY, cx - 72 * s, cy - 34 * s, s);
        }
        if (getLvl('storage_depot') >= 1 && getLvl('habitat') >= 1) {
          this.drawPressurizedTunnel(ctx, cx - 92 * s, cy + 16 * s, cx - 62 * s, cy + 36 * s, s);
        }

        // Warm flickering golden excavation glow inside miner crater pit
        if (getLvl('mine_rig') >= 1 && !outpost.hibernating && !isAerostat) {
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
          ctx.beginPath(); ctx.ellipse(cx, cy, 48 * s, 22 * s, 0, 0, Math.PI * 2); ctx.stroke();
          ctx.lineWidth = 1;
        }
        this.hitBoxes.push({ x: cx - 38 * s, y: cy - 18 * s, w: 76 * s, h: 36 * s, meta: { buildingId: 'landing_pad', tab: 'base', label: `Landing Pad Lv.${padLvl}` } });

        // Draw curated 3/4 isometric buildings in Y-order + subtle OLED ground light pools
        const bW = Math.round(58 * s);
        const bH = Math.round(49 * s);
        const validLayout = OFFWORLD_LAYOUT.filter((item) => {
          const def = OUTPOST_MODULES[item.id];
          if (!def) return false;
          if (def.airlessOnly && !isAirlessLowGWorld(world)) return false;
          if (def.aerostatOnly && !isAerostat) return false;
          return true;
        });
        const sorted = [...validLayout].sort((a, b) => a.dy - b.dy);
        for (const item of sorted) {
          const lvl = getLvl(item.id);
          const ix = cx + item.dx * s;
          const iy = cy + item.dy * s;
          const bx = Math.round(ix - bW / 2);
          const by = Math.round(iy - bH + 14 * s);
          if (lvl >= 1) {
            if (item.id === 'greenhouse') {
              const gg = ctx.createRadialGradient(ix, iy - 2 * s, 2, ix, iy + 2 * s, 30 * s);
              gg.addColorStop(0, 'rgba(52, 211, 153, 0.24)');
              gg.addColorStop(1, 'rgba(52, 211, 153, 0)');
              ctx.fillStyle = gg;
              ctx.beginPath(); ctx.ellipse(ix, iy + 2 * s, 30 * s, 13 * s, 0, 0, Math.PI * 2); ctx.fill();
            } else if (item.id === 'habitat' || item.id === 'med_dome') {
              const wg = ctx.createRadialGradient(ix - 4 * s, iy + 8 * s, 1, ix - 4 * s, iy + 8 * s, 22 * s);
              wg.addColorStop(0, item.id === 'med_dome' ? 'rgba(34, 211, 238, 0.20)' : 'rgba(251, 191, 36, 0.22)');
              wg.addColorStop(1, 'rgba(251, 191, 36, 0)');
              ctx.fillStyle = wg;
              ctx.beginPath(); ctx.ellipse(ix - 4 * s, iy + 9 * s, 22 * s, 8 * s, 0, 0, Math.PI * 2); ctx.fill();
            }
            const sp = getIsoBuildingSprite(item.id, animFrame, lvl);
            ctx.drawImage(sp, bx, by, bW, bH);
          } else {
            ctx.save();
            ctx.strokeStyle = 'rgba(147, 173, 201, 0.18)';
            ctx.setLineDash([2.5, 3]);
            ctx.beginPath(); ctx.ellipse(ix, iy + 2 * s, 14 * s, 6.5 * s, 0, 0, Math.PI * 2); ctx.stroke();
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

    // Soft translucent foreground sulfuric cloud wisps lapping around lower aerostat hull on Venus
    if (isAerostat) {
      for (let i = 0; i < 3; i++) {
        const fx = ((timeSec * (11 + i * 4) + i * 160) % (w + 220)) - 110;
        const fy = Math.min(h - 10, cy + (78 + i * 14) * s);
        ctx.fillStyle = 'rgba(254, 240, 138, 0.2)';
        ctx.beginPath();
        ctx.ellipse(fx, fy, 84 * s, 14 * s, 0, 0, Math.PI * 2);
        ctx.fill();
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
        ctx.drawImage(sp, Math.round(cx - sW / 2 + jitter), Math.round(padY - sH + yOffset + 7 * s), sW, sH);
      } else {
        const sp = getRocketSprite(activeAnim.rocketTypeId);
        const rW = Math.round(52 * s);
        const rH = Math.round(78 * s);
        ctx.drawImage(sp, Math.round(cx - rW / 2 + jitter), Math.round(padY - rH + yOffset + 10 * s), rW, rH);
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

        // Grounded directional right-cast hull shadow across blast deck (ZERO gap below base/legs!)
        ctx.save();
        ctx.fillStyle = 'rgba(9, 14, 23, 0.36)';
        ctx.beginPath();
        ctx.ellipse(shipCx + 11 * scaleShip, shipCy - 1.5 * scaleShip, 14 * scaleShip, 4.2 * scaleShip, -0.14, 0, Math.PI * 2);
        ctx.fill();
        const isLander = !r.stack && (r.typeId === 'hls_lander' || r.typeId === 'selene_lander' || r.typeId === 'valkyrie_lander');
        if (isLander) {
          // 4 exact footpad contact shadows planted directly under the splayed HLS legs
          for (const [fx, fy] of [[-17, -0.2], [19, -0.2], [-15, -5.8], [17, -5.8]]) {
            ctx.beginPath();
            ctx.ellipse(shipCx + (fx + 1.5) * scaleShip, shipCy + fy * scaleShip, 4.8 * scaleShip, 1.8 * scaleShip, 0, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();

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
          const ry = Math.round(shipCy - rH + 10.5 * scaleShip);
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

    // Artemis LTV Rover (Mk.I -> Mk.III tiered sprite)
    const roverTier = Math.max(1, Math.min(3, Math.floor(Number(outpost?.roverLevel) || 1)));
    const activeExps = state.expeditions.filter((e) => e.worldId === world.id);
    if (activeExps.length > 0) {
      activeExps.forEach((exp, i) => {
        const out = exp.progress < 0.5 ? exp.progress * 2 : (1 - exp.progress) * 2;
        const rx = cx + (12 + out * 70) * s;
        const ry = cy + (28 - out * 8 + i * 4) * s;
        const rv = getRoverSprite(animFrame, exp.roverLevel || roverTier);
        ctx.drawImage(rv, Math.round(rx), Math.round(ry - 18 * s), Math.round(36 * s), Math.round(22 * s));
        const badgeCol = outpost?.activeExpeditionEvent ? '#fb7185' : '#fbbf24';
        const badgeTxt = outpost?.activeExpeditionEvent ? 'ANOMALY!' : `${Math.round(exp.progress * 100)}%`;
        this.drawTinyBadge(ctx, rx + 18 * s, ry - 21 * s, badgeTxt, '#090e17', badgeCol);
      });
    } else if (world.id !== 'earth' && (outpost?.inventory?.rover_unit || 0) >= 1) {
      const rv = getRoverSprite(0, roverTier);
      const rx = Math.round(cx + 8 * s);
      const ry = Math.round(cy + 36 * s);
      ctx.drawImage(rv, rx, ry, Math.round(36 * s), Math.round(22 * s));
      if (outpost?.activeExpeditionEvent) {
        const pCol = Math.floor(timeSec * 3) % 2 === 0 ? '#fb7185' : '#fbbf24';
        this.drawTinyBadge(ctx, rx + 18 * s, ry - 4 * s, 'ANOMALY!', '#450a0a', pCol);
      } else if (roverTier >= 2) {
        this.drawTinyBadge(ctx, rx + 18 * s, ry - 3 * s, `Mk.${roverTier === 3 ? 'III' : 'II'}`, '#090e17', '#38bdf8');
      }
      this.hitBoxes.push({ x: rx, y: ry, w: Math.round(36 * s), h: Math.round(22 * s), meta: { tab: 'base', label: `Artemis LTV Mk.${roverTier === 3 ? 'III' : roverTier === 2 ? 'II' : 'I'}` } });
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

  computeHohmannArc(p1, p2, originId, targetId, cx, cy) {
    const oBase = worldIdFromLoc(originId || 'earth');
    const tBase = worldIdFromLoc(targetId || 'earth');
    const isLocalCislunar =
      (oBase === 'earth' && tBase === 'moon') ||
      (oBase === 'moon' && tBase === 'earth') ||
      (oBase === 'mars' && tBase === 'phobos') ||
      (oBase === 'phobos' && tBase === 'mars') ||
      oBase === tBase;

    const mx = (p1.x + p2.x) * 0.5;
    const my = (p1.y + p2.y) * 0.5;
    if (isLocalCislunar) {
      const dx = p2.x - p1.x;
      const dy = p2.y - p1.y;
      const chord = Math.hypot(dx, dy) || 1;
      const bow = Math.max(8 * this.zoom, chord * 0.36);
      const nx = -dy / chord;
      const ny = dx / chord;
      const apexX = mx + nx * bow;
      const apexY = my + ny * bow;
      return { x: 2 * apexX - mx, y: 2 * apexY - my };
    }

    const r1 = Math.hypot(p1.x - cx, p1.y - cy);
    const r2 = Math.hypot(p2.x - cx, p2.y - cy);
    const a1 = Math.atan2(p1.y - cy, p1.x - cx);
    const a2 = Math.atan2(p2.y - cy, p2.x - cx);
    const tau = Math.PI * 2;
    const dPrograde = ((a2 - a1) % tau + tau) % tau;

    let midAngle;
    if (dPrograde >= 0.28 && dPrograde <= Math.PI * 1.38) {
      midAngle = a1 + dPrograde * 0.5;
    } else if (dPrograde < 0.28) {
      midAngle = a1 + 0.32;
    } else {
      midAngle = a1 - (tau - dPrograde) * 0.5;
    }

    const apexR = (r1 + r2) * 0.52 + 8 * this.zoom;
    const apexX = cx + Math.cos(midAngle) * apexR;
    const apexY = cy + Math.sin(midAngle) * apexR;
    return { x: 2 * apexX - mx, y: 2 * apexY - my };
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

    const flightWorlds = new Set();
    for (const fl of (state.flights || [])) {
      if (fl.originWorldId) flightWorlds.add(worldIdFromLoc(fl.originWorldId));
      if (fl.targetWorldId) flightWorlds.add(worldIdFromLoc(fl.targetWorldId));
    }
    const visibleWorlds = WORLD_ORDER.filter((id) => isWorldVisible(state, id) || flightWorlds.has(id));
    const ringMap = {
      venus: maxR * 0.34,
      earth: maxR * 0.56,
      mars: maxR * 0.78,
      ceres: maxR * 0.96,
    };

    const positions = {};
    const worldAngles = {};
    for (const worldId of WORLD_ORDER) {
      const world = WORLDS[worldId];
      if (worldId === 'moon' || worldId === 'phobos') continue;
      const r = ringMap[worldId] || maxR * 0.5;
      const angle = world.angleOffset + (state.gameDay / world.orbitPeriod) * Math.PI * 2;
      worldAngles[worldId] = angle;
      positions[worldId] = { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
    }
    const moonOrbitR = 24 * this.zoom;
    const phobosOrbitR = 19 * this.zoom;
    const moonAngle = state.gameDay * 0.25;
    positions.moon = { x: positions.earth.x + Math.cos(moonAngle) * moonOrbitR, y: positions.earth.y + Math.sin(moonAngle) * moonOrbitR };
    const phobosAngle = state.gameDay * 0.4;
    positions.phobos = { x: positions.mars.x + Math.cos(phobosAngle) * phobosOrbitR, y: positions.mars.y + Math.sin(phobosAngle) * phobosOrbitR };

    // Heliocentric orbit rings + transfer-window phase cones
    const windowBadges = [];
    for (const wId of ['venus', 'earth', 'mars', 'ceres']) {
      if (!visibleWorlds.includes(wId)) continue;
      const r = ringMap[wId];
      ctx.strokeStyle = wId === 'earth' ? 'rgba(96, 165, 250, 0.28)' : 'rgba(147, 173, 201, 0.22)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();

      if (wId !== 'earth') {
        const win = getTransferWindow(wId, state.gameDay);
        const ang = worldAngles[wId];
        if (win.status === 'optimal' || win.status === 'shoulder') {
          const isOpt = win.status === 'optimal';
          const halfSpan = isOpt ? 0.28 : 0.20;
          const innerR = Math.min(ringMap.earth, r);
          const outerR = Math.max(ringMap.earth, r);

          // Soft phase-window radial corridor cone between Earth ring and target ring
          ctx.save();
          ctx.fillStyle = isOpt ? 'rgba(52, 211, 153, 0.085)' : 'rgba(251, 191, 36, 0.05)';
          ctx.beginPath();
          ctx.arc(cx, cy, outerR, ang - halfSpan, ang + halfSpan);
          ctx.arc(cx, cy, innerR, ang + halfSpan, ang - halfSpan, true);
          ctx.closePath();
          ctx.fill();

          // Glowing phase-window arc on target orbital ring + end ticks
          ctx.strokeStyle = isOpt ? 'rgba(52, 211, 153, 0.9)' : 'rgba(251, 191, 36, 0.65)';
          ctx.lineWidth = isOpt ? 2.6 : 1.8;
          ctx.beginPath(); ctx.arc(cx, cy, r, ang - halfSpan, ang + halfSpan); ctx.stroke();
          for (const edgeAng of [ang - halfSpan, ang + halfSpan]) {
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(edgeAng) * (r - 4), cy + Math.sin(edgeAng) * (r - 4));
            ctx.lineTo(cx + Math.cos(edgeAng) * (r + 4), cy + Math.sin(edgeAng) * (r + 4));
            ctx.stroke();
          }
          ctx.restore();
        }
        windowBadges.push({
          shortName: WORLDS[wId].shortName.toUpperCase(),
          status: win.status,
          nextInDays: win.nextInDays,
        });
      }
    }

    // Subtle cislunar / Martian moon sub-orbit rings
    if (visibleWorlds.includes('moon')) {
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
      ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.arc(positions.earth.x, positions.earth.y, moonOrbitR, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
    if (visibleWorlds.includes('phobos') && visibleWorlds.includes('mars')) {
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.22)';
      ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.arc(positions.mars.x, positions.mars.y, phobosOrbitR, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Sun corona + core
    const sunGlow = ctx.createRadialGradient(cx, cy, 4, cx, cy, Math.max(26, 36 * this.zoom));
    sunGlow.addColorStop(0, 'rgba(251, 191, 36, 0.6)');
    sunGlow.addColorStop(0.55, 'rgba(245, 158, 11, 0.18)');
    sunGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
    ctx.fillStyle = sunGlow; ctx.beginPath(); ctx.arc(cx, cy, Math.max(26, 36 * this.zoom), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f59e0b'; ctx.beginPath(); ctx.arc(cx, cy, Math.max(10, 15 * this.zoom), 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(cx - 1.5, cy - 1.5, Math.max(7, 10.5 * this.zoom), 0, Math.PI * 2); ctx.fill();

    // Faint curved logistics lanes for ships with active inter-world auto-routes
    const drawnRoutes = new Set();
    for (const r of (state.rockets || [])) {
      const ar = r && r.autoRoute;
      if (!ar || ar.mode === 'station_surface') continue;
      const fromId = ar.mode === 'station_station' ? ar.fromWorldId : 'earth';
      const toId = ar.mode === 'station_station' ? ar.toWorldId : ar.targetWorldId;
      if (!fromId || !toId || fromId === toId) continue;
      if (!visibleWorlds.includes(fromId) || !visibleWorlds.includes(toId)) continue;
      const key = fromId < toId ? `${fromId}:${toId}` : `${toId}:${fromId}`;
      if (drawnRoutes.has(key)) continue;
      drawnRoutes.add(key);
      const p1 = positions[fromId];
      const p2 = positions[toId];
      if (!p1 || !p2) continue;
      const cp = this.computeHohmannArc(p1, p2, fromId, toId, cx, cy);
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.34)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([2, 5]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.quadraticCurveTo(cp.x, cp.y, p2.x, p2.y);
      ctx.stroke();
      ctx.restore();
    }

    // Pass 1 for Active Flights: Curved Hohmann Bézier arcs & target pulses (drawn behind planet spheres)
    const flightRenderItems = [];
    for (const flight of state.flights) {
      const oId = worldIdFromLoc(flight.originWorldId || 'earth');
      const tId = worldIdFromLoc(flight.targetWorldId || 'earth');
      const p1 = positions[oId] || positions.earth;
      const p2 = positions[tId] || positions.earth;
      const cp = this.computeHohmannArc(p1, p2, oId, tId, cx, cy);
      const t = Math.max(0, Math.min(1, Number(flight.progress) || 0));

      const q0x = p1.x + (cp.x - p1.x) * t;
      const q0y = p1.y + (cp.y - p1.y) * t;
      const q1x = cp.x + (p2.x - cp.x) * t;
      const q1y = cp.y + (p2.y - cp.y) * t;
      const fx = q0x + (q1x - q0x) * t;
      const fy = q0y + (q1y - q0y) * t;

      ctx.save();
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.48)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([4, 4]);
      ctx.lineDashOffset = -(timeSec * 12) % 8;
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.quadraticCurveTo(q1x, q1y, p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);

      if (t > 0.01) {
        ctx.strokeStyle = 'rgba(34, 211, 238, 0.92)';
        ctx.lineWidth = 2.1;
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.quadraticCurveTo(q0x, q0y, fx, fy);
        ctx.stroke();
      }

      const pulseR = 4 + 2 * Math.sin(timeSec * 3.5);
      ctx.strokeStyle = 'rgba(34, 211, 238, 0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(p2.x, p2.y, pulseR + 8, 0, Math.PI * 2); ctx.stroke();
      ctx.restore();

      let tx = q1x - q0x;
      let ty = q1y - q0y;
      if (Math.hypot(tx, ty) < 0.001) {
        tx = p2.x - p1.x;
        ty = p2.y - p1.y;
      }
      const chord = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      flightRenderItems.push({ flight, fx, fy, heading: Math.atan2(ty, tx), t, chord, cp, p1, p2 });
    }

    // Pass 2: Worlds with shaded 3D illumination facing the Sun + colony/station rings
    for (const worldId of visibleWorlds) {
      const world = WORLDS[worldId];
      const pos = positions[worldId];
      const rad = (worldId === 'moon' || worldId === 'phobos' ? 5.2 : worldId === 'ceres' ? 6.4 : 10) * Math.min(1.25, this.zoom);

      const sunAngle = Math.atan2(cy - pos.y, cx - pos.x);
      const lx = pos.x + Math.cos(sunAngle) * rad * 0.38;
      const ly = pos.y + Math.sin(sunAngle) * rad * 0.38;
      const grad = ctx.createRadialGradient(lx, ly, rad * 0.12, pos.x, pos.y, rad);
      grad.addColorStop(0, '#f8fafc');
      grad.addColorStop(0.32, world.palette.planetColor);
      grad.addColorStop(1, '#0f172a');
      ctx.fillStyle = grad;
      ctx.beginPath(); ctx.arc(pos.x, pos.y, rad, 0, Math.PI * 2); ctx.fill();

      if (state.outposts[worldId] || worldId === 'earth') {
        ctx.strokeStyle = '#34d399'; ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(pos.x, pos.y, rad + 3.8, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
      }
      if (state.stations && state.stations[worldId]) {
        ctx.strokeStyle = '#22d3ee'; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.arc(pos.x, pos.y, rad + 6.8, 0, Math.PI * 2); ctx.stroke(); ctx.lineWidth = 1;
      }

      if (worldId !== 'earth' && worldId !== 'moon' && worldId !== 'phobos') {
        const win = getTransferWindow(worldId, state.gameDay);
        if (win.status === 'optimal') {
          this.drawTinyBadge(ctx, pos.x, pos.y - rad - 6, 'WIN GO', 'rgba(6, 78, 59, 0.92)', '#6ee7b7');
        }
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
        ctx.fillText(world.shortName, pos.x, pos.y + rad + 13);
      }
      this.hitBoxes.push({ x: pos.x - 20, y: pos.y - 20, w: 40, h: 40, meta: { worldId } });
    }

    // Pass 3: Directional spacecraft chevrons & de-overlapped telemetry callouts ON TOP of planets
    const placedBadges = [];
    for (const item of flightRenderItems) {
      const { flight, fx, fy, heading, t, chord, cp, p1, p2 } = item;
      ctx.save();
      ctx.translate(fx, fy);
      ctx.rotate(heading);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
      ctx.beginPath();
      ctx.moveTo(-4, -2.2);
      ctx.lineTo(-10 - 2 * Math.sin(timeSec * 16), 0);
      ctx.lineTo(-4, 2.2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#f8fafc';
      ctx.strokeStyle = '#0891b2';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(6.5, 0);
      ctx.lineTo(-4.5, -4.2);
      ctx.lineTo(-2.4, 0);
      ctx.lineTo(-4.5, 4.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      const isShortHop = chord < 38 * this.zoom;
      const shipName = (flight.rocketName || '').trim();
      const maxChars = w < 440 ? 7 : 10;
      const shortShip = shipName.length > maxChars ? `${shipName.slice(0, maxChars - 1)}…` : shipName;
      const pctText = `${Math.round(t * 100)}%`;
      const label = (isShortHop && w < 500)
        ? pctText
        : (shortShip ? `${shortShip} · ${pctText}` : pctText);

      // Push badge outward along the bow direction so short cislunar hops clear Earth/Moon spheres
      const mx = (p1.x + p2.x) * 0.5;
      const my = (p1.y + p2.y) * 0.5;
      let bx = fx;
      let by = fy - 11;
      if (isShortHop) {
        const bowDx = cp.x - mx;
        const bowDy = cp.y - my;
        const bowLen = Math.hypot(bowDx, bowDy) || 1;
        bx = fx + (bowDx / bowLen) * 14;
        by = fy + (bowDy / bowLen) * 14 + 3;
      }
      // Nudge vertically if colliding with an earlier flight badge
      for (const prev of placedBadges) {
        if (Math.abs(bx - prev.x) < 54 && Math.abs(by - prev.y) < 14) {
          by = prev.y - 14;
        }
      }
      placedBadges.push({ x: bx, y: by });
      this.drawTinyBadge(ctx, bx, by, label, 'rgba(9, 14, 23, 0.92)', '#22d3ee');
      this.hitBoxes.push({ x: fx - 16, y: fy - 18, w: 32, h: 32, meta: { flightId: flight.id } });
    }

    // Top-left Solar Telemetry Banner + Transfer Window strip
    const headerText = `SOLAR MAP · ${state.flights.length} IN TRANSIT`;
    ctx.font = 'bold 10px monospace';
    const headerW = Math.ceil(ctx.measureText(headerText).width + 16);
    ctx.fillStyle = 'rgba(9, 14, 23, 0.84)';
    ctx.fillRect(10, 10, headerW, 21);
    ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
    ctx.strokeRect(10.5, 10.5, headerW - 1, 20);
    ctx.fillStyle = '#22d3ee';
    ctx.textAlign = 'left';
    ctx.fillText(headerText, 18, 24);

    if (windowBadges.length > 0 && w >= 330) {
      let bx = 10;
      const by = 35;
      ctx.font = 'bold 8.5px monospace';
      for (const wb of windowBadges) {
        const txt = wb.status === 'optimal'
          ? `${wb.shortName}: GO`
          : wb.status === 'shoulder'
            ? `${wb.shortName}: OPEN`
            : `${wb.shortName}: T-${wb.nextInDays}d`;
        const pw = Math.ceil(ctx.measureText(txt).width + 10);
        if (bx + pw > w - 10) break;
        ctx.fillStyle = wb.status === 'optimal'
          ? 'rgba(6, 78, 59, 0.88)'
          : wb.status === 'shoulder'
            ? 'rgba(120, 53, 15, 0.84)'
            : 'rgba(15, 23, 42, 0.84)';
        ctx.fillRect(bx, by, pw, 15);
        ctx.strokeStyle = wb.status === 'optimal'
          ? 'rgba(52, 211, 153, 0.7)'
          : wb.status === 'shoulder'
            ? 'rgba(251, 191, 36, 0.6)'
            : 'rgba(148, 163, 184, 0.3)';
        ctx.strokeRect(bx + 0.5, by + 0.5, pw - 1, 14);
        ctx.fillStyle = wb.status === 'optimal'
          ? '#6ee7b7'
          : wb.status === 'shoulder'
            ? '#fcd34d'
            : '#94a3b8';
        ctx.textAlign = 'left';
        ctx.fillText(txt, bx + 5, by + 10.5);
        bx += pw + 5;
      }
    }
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
