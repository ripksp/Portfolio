// 2D Pixel-Art Canvas Renderer: World Surface (7 Terrain Plots), Orbital Station, Live Flight & Solar Map
import { HQ_FACILITIES, OUTPOST_MODULES } from '../data/catalog.js';
import { TERRAIN_TYPES, WORLDS, WORLD_ORDER, isStationLoc, worldIdFromLoc } from '../data/worlds.js';
import { computeFlightTelemetry, formatDuration } from '../engine/physics.js';
import { getStationSciencePerDay } from '../engine/simulation.js';
import {
  getOutpostStorageCap,
  getOutpostStorageUsed,
  getParkedRocketForAstronaut,
  getStationBerths,
  getStationFuelCap,
  isSlotUnlocked,
} from '../engine/state.js';
import {
  getAstronautSprite,
  getBuildingSprite,
  getModularStackSprite,
  getRocketSprite,
  getRoverSprite,
  getSatelliteSprite,
  getStationSprite,
  getTugSprite,
} from './sprites.js';

export class CanvasView {
  constructor(canvas, onEntityTap) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onEntityTap = onEntityTap || (() => {});
    this.viewMode = 'earth'; // worldId | 'station:<worldId>' | 'flight' | 'map'
    this.selectedSlot = 3;
    this.selectedRocketId = null;
    this.panX = 0;
    this.dragging = false;
    this.dragMoved = false;
    this.lastPtrX = 0;
    this.particles = [];
    this.activeAnims = [];
    this.hitBoxes = [];
    this.hoverBox = null;
    this.stars = this.createStars(80);
    this.width = 640;
    this.height = 360;

    this.bindInput();
    this.resize();
  }

  createStars(count) {
    const list = [];
    for (let i = 0; i < count; i++) {
      list.push({
        x: Math.random(),
        y: Math.random() * 0.78,
        size: Math.random() < 0.2 ? 2 : 1,
        twinkle: Math.random() * Math.PI * 2,
      });
    }
    return list;
  }

  setView(viewId) {
    if (this.viewMode !== viewId) {
      this.viewMode = viewId;
      this.panX = 0;
    }
  }

  setSelectedSlot(slotIndex) {
    this.selectedSlot = slotIndex;
  }

  setSelectedRocket(rocketId) {
    this.selectedRocketId = rocketId || null;
  }

  triggerAnim(kind, worldId, rocketTypeId) {
    this.activeAnims.push({ kind, worldId, rocketTypeId: rocketTypeId || 'scout_1', t: 0 });
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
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
      if (Math.abs(dx) > 4) this.dragMoved = true;
      this.lastPtrX = e.clientX;
      if (this.viewMode !== 'map' && this.viewMode !== 'flight' && !isStationLoc(this.viewMode)) {
        this.panX = Math.max(-180, Math.min(180, this.panX + dx));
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

  render(state, realDtSec, timeSec) {
    this.resize();
    this.hitBoxes = [];

    for (const anim of this.activeAnims) {
      anim.t += realDtSec * 0.42;
      if (anim.worldId === this.viewMode && anim.t < 0.95) {
        this.spawnExhaust(anim);
      }
    }
    this.activeAnims = this.activeAnims.filter((a) => a.t < 1.0);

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
    const padX = this.getPadScreenX();
    const groundY = Math.floor(this.height * 0.72);
    const rocketY = anim.kind === 'launch'
      ? groundY - Math.pow(anim.t, 2.2) * (this.height + 80)
      : groundY - (1 - Math.pow(anim.t, 0.7)) * (this.height * 0.9);
    for (let i = 0; i < 3; i++) {
      this.particles.push({
        x: padX + (Math.random() - 0.5) * 14,
        y: rocketY + 4,
        vx: (Math.random() - 0.5) * 45,
        vy: 30 + Math.random() * 55,
        size: 3 + Math.random() * 4,
        color: Math.random() < 0.5 ? '#facc15' : Math.random() < 0.7 ? '#f97316' : '#cbd5e1',
        life: 0.35 + Math.random() * 0.35,
      });
    }
  }

  getPadScreenX() {
    return Math.floor(this.width * 0.5 + this.panX);
  }

  renderWorldSurface(state, timeSec) {
    const ctx = this.ctx;
    const world = WORLDS[this.viewMode] || WORLDS.earth;
    const w = this.width;
    const h = this.height;
    const groundY = Math.floor(h * 0.72);
    const animFrame = Math.floor(timeSec * 2) % 2;

    // SOL-driven day/night cycle (damped at >= 1d/s warp so sky never strobes)
    const solHour = ((state.gameDay || 0) % 1) * 24;
    const rawDay = Math.max(0, Math.min(1, Math.sin(((solHour - 6) / 24) * Math.PI * 2) * 0.5 + 0.5));
    const dayFactor = (state.timeWarp >= 86400) ? 0.85 : rawDay;
    const isNight = world.palette.atmosphere && dayFactor < 0.42;

    // Sky
    const grad = ctx.createLinearGradient(0, 0, 0, groundY);
    grad.addColorStop(0, world.palette.skyTop);
    grad.addColorStop(0.6, world.palette.skyMid);
    grad.addColorStop(1, world.palette.skyBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, groundY);

    // Atmosphere twilight / night tint
    if (world.palette.atmosphere) {
      const darkness = Math.max(0, (0.75 - dayFactor) * 0.82);
      if (darkness > 0.02) {
        ctx.fillStyle = `rgba(6, 10, 28, ${darkness.toFixed(2)})`;
        ctx.fillRect(0, 0, w, groundY);
      }
      if (dayFactor > 0.25 && dayFactor < 0.58) {
        const glow = 1 - Math.abs(dayFactor - 0.42) / 0.16;
        ctx.fillStyle = `rgba(251, 146, 60, ${(glow * 0.22).toFixed(2)})`;
        ctx.fillRect(0, Math.floor(groundY * 0.55), w, Math.ceil(groundY * 0.45));
      }
    }

    // Stars
    const starAlphaBase = world.palette.atmosphere
      ? Math.min(0.9, (world.id === 'earth' ? 0.15 : 0.12) + (1 - dayFactor) * 0.78)
      : 0.9;
    for (const st of this.stars) {
      const a = starAlphaBase * (0.55 + 0.45 * Math.sin(timeSec * 1.8 + st.twinkle));
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
      ctx.fillRect(Math.floor(st.x * w), Math.floor(st.y * h * 0.8), st.size, st.size);
    }

    // Backdrop props
    if (world.id === 'moon') {
      this.drawPixelPlanet(ctx, Math.floor(w * 0.8), Math.floor(h * 0.24), 22, '#3b82f6', '#1e40af', '#4ade80');
    } else if (world.id === 'phobos') {
      this.drawPixelPlanet(ctx, Math.floor(w * 0.78), Math.floor(h * 0.28), 34, '#dc5d3d', '#7c2d12', '#f59e0b');
    } else if (world.id === 'earth') {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      for (let i = 0; i < 4; i++) {
        const cx = ((i * 220 + timeSec * (6 + i * 2) + this.panX * 0.2) % (w + 120)) - 60;
        const cy = 44 + (i % 2) * 34;
        ctx.fillRect(Math.floor(cx), cy, 46, 10);
        ctx.fillRect(Math.floor(cx) + 10, cy - 6, 26, 8);
      }
    }

    // Overhead Orbital Station silhouette (tappable!)
    const station = state.stations && state.stations[world.id];
    if (station) {
      const stSp = getStationSprite(station.modules);
      const sx = Math.floor(((timeSec * 9) % (w + 100)) - 50);
      const sy = 18;
      ctx.drawImage(stSp, sx, sy, 48, 25);
      this.drawTinyBadge(ctx, sx + 24, sy + 36, 'Station', '#0f172a', '#38bdf8');
      this.hitBoxes.push({ x: sx - 4, y: sy, w: 56, h: 38, meta: { stationWorldId: world.id, tab: 'base' } });
    }

    // Orbiting satellites (+ orbital scan progress cone when scanning!)
    const activeScan = state.activeScans && state.activeScans[world.id];
    const sats = state.satellites.filter((s) => s.worldId === world.id && s.lifeRemaining > 0);
    sats.forEach((sat, idx) => {
      const sp = getSatelliteSprite(sat.typeId);
      const sx = ((sat.orbitAngle * 90 + timeSec * (14 + idx * 3)) % (w + 60)) - 30;
      const sy = 38 + (idx % 3) * 18;
      if (activeScan && (sat.typeId === 'recon_sat' || sat.typeId === 'deepspace_relay')) {
        const pulse = 0.14 + 0.10 * Math.sin(timeSec * 5);
        ctx.fillStyle = `rgba(56, 189, 248, ${pulse.toFixed(2)})`;
        ctx.beginPath();
        ctx.moveTo(sx + 14, sy + 12);
        ctx.lineTo(sx - 18, groundY);
        ctx.lineTo(sx + 46, groundY);
        ctx.closePath();
        ctx.fill();
        const scanPct = Math.round((activeScan.progress || 0) * 100);
        this.drawTinyBadge(ctx, sx + 14, sy - 6, `SCAN ${scanPct}%`, '#082f49', '#38bdf8');
      }
      ctx.drawImage(sp, Math.floor(sx), sy, 28, 14);
      this.hitBoxes.push({ x: sx, y: sy, w: 28, h: 14, meta: { tab: 'missions' } });
    });

    // Parallax ridges
    ctx.fillStyle = world.palette.groundMid;
    for (let x = -80; x < w + 80; x += 64) {
      const rx = Math.floor(x + (this.panX * 0.3) % 64);
      const rh = 16 + Math.abs(Math.sin((x + 12) * 0.04)) * 20;
      ctx.fillRect(rx, Math.floor(groundY - rh), 66, Math.ceil(rh + 4));
    }

    // Ground layers & functional subsurface cross-section
    ctx.fillStyle = world.palette.groundTop;
    ctx.fillRect(0, groundY, w, 12);
    ctx.fillStyle = world.palette.groundMid;
    ctx.fillRect(0, groundY + 12, w, 24);
    ctx.fillStyle = world.palette.groundDeep;
    ctx.fillRect(0, groundY + 36, w, h - groundY - 36);

    const subY = groundY + 36;
    const subH = Math.max(0, h - subY);
    if (subH > 14) {
      // Subtle strata lines
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(0, subY, w, 3);
      ctx.fillStyle = 'rgba(0,0,0,0.18)';
      ctx.fillRect(0, subY + Math.floor(subH * 0.55), w, 2);

      const centerXSub = this.getPadScreenX();
      if (world.id === 'earth') {
        const depotLvl = state.hq.fuel_depot || 1;
        const fuelCap = HQ_FACILITIES.fuel_depot.fuelCap[depotLvl - 1] || 120;
        const fillFrac = Math.max(0, Math.min(1, (state.earthInventory.fuel || 0) / fuelCap));
        // Pipe conduit from Fuel Depot silo to Launch Pad
        ctx.fillStyle = '#334155';
        ctx.fillRect(centerXSub - 4, groundY + 22, 168, 5);
        ctx.fillStyle = 'rgba(56,189,248,0.55)';
        ctx.fillRect(centerXSub - 2, groundY + 24, Math.floor(164 * fillFrac), 1);

        // Underground Cryo-Propellant Silos
        const siloXs = [centerXSub + 124, centerXSub + 162, centerXSub + 200];
        const siloH = Math.min(44, Math.max(18, subH - 8));
        const siloW = 28;
        siloXs.forEach((sx) => {
          ctx.fillStyle = '#0f172a';
          ctx.fillRect(sx, subY + 4, siloW, siloH);
          ctx.strokeStyle = '#475569';
          ctx.strokeRect(sx + 0.5, subY + 4.5, siloW - 1, siloH - 1);
          const fh = Math.floor((siloH - 4) * fillFrac);
          if (fh > 0) {
            ctx.fillStyle = fillFrac >= 0.98 ? '#f59e0b' : '#38bdf8';
            ctx.fillRect(sx + 2, subY + 4 + siloH - 2 - fh, siloW - 4, fh);
          }
        });
      } else {
        // Off-world subsurface ice & ore veins (brighten when sites discovered)
        const discCount = (state.discoveredSites && state.discoveredSites[world.id] && state.discoveredSites[world.id].length) || 0;
        const veinAlpha = discCount > 0 ? 0.65 : 0.28;
        for (let i = 0; i < 6; i++) {
          const vx = Math.floor(centerXSub - 200 + i * 78);
          const vy = subY + 8 + (i % 2) * 14;
          const isIce = i % 2 === 0;
          ctx.fillStyle = isIce ? `rgba(56, 189, 248, ${veinAlpha})` : `rgba(250, 204, 21, ${veinAlpha * 0.85})`;
          ctx.fillRect(vx, vy, 24 + (i % 3) * 8, 5);
          ctx.fillRect(vx + 6, vy + 5, 14, 3);
        }
      }
    }

    const scale = 2;
    const bW = 32 * scale;
    const bH = 26 * scale;
    const centerX = this.getPadScreenX();

    if (world.id === 'earth') {
      const layout = [
        { id: 'research_lab', dx: -195 },
        { id: 'astronaut_center', dx: -120 },
        { id: 'launch_pad', dx: -32 },
        { id: 'hangar', dx: 52 },
        { id: 'fuel_depot', dx: 130 },
      ];
      for (const item of layout) {
        const sp = getBuildingSprite(item.id, animFrame);
        const bx = centerX + item.dx;
        const by = groundY - bH + 4;
        ctx.drawImage(sp, bx, by, bW, bH);
        if (isNight) {
          ctx.fillStyle = 'rgba(253, 224, 71, 0.85)';
          ctx.fillRect(bx + 14, by + 26, 6, 6);
          ctx.fillRect(bx + 28, by + 26, 6, 6);
          if (item.id === 'research_lab' || item.id === 'astronaut_center') {
            ctx.fillRect(bx + 42, by + 26, 6, 6);
          }
        }
        const lvl = state.hq[item.id] || 1;
        this.drawTinyBadge(ctx, bx + bW / 2, by - 6, `Lv.${lvl}`, '#0f172a', '#38bdf8');
        if (item.id === 'fuel_depot') {
          const fuelCap = HQ_FACILITIES.fuel_depot.fuelCap[lvl - 1] || 120;
          if ((state.earthInventory.fuel || 0) >= fuelCap) {
            const pulseCol = Math.floor(timeSec * 3) % 2 === 0 ? '#f59e0b' : '#ef4444';
            this.drawTinyBadge(ctx, bx + bW / 2, by - 20, 'FULL!', '#451a03', pulseCol);
          }
        }
        this.hitBoxes.push({ x: bx, y: by, w: bW, h: bH, meta: { tab: 'base', focusFacility: item.id } });
      }
    } else {
      const outpost = state.outposts[world.id];
      if (!outpost) {
        ctx.fillStyle = 'rgba(15,23,42,0.78)';
        ctx.fillRect(w / 2 - 135, groundY - 46, 270, 32);
        ctx.strokeStyle = world.palette.accent;
        ctx.strokeRect(w / 2 - 135, groundY - 46, 270, 32);
        ctx.fillStyle = '#f8fafc';
        ctx.font = 'bold 12px monospace';
        ctx.textAlign = 'center';
        ctx.fillText('Unsettled — Land to claim 7 terrain plots', w / 2, groundY - 26);
      } else {
        // Render 7 interactive Terrain Plots at 68px pitch centered around slot 3
        const pitch = 68;
        for (const slot of outpost.slots || []) {
          const sx = Math.floor(centerX + (slot.index - 3) * pitch);
          const unlocked = isSlotUnlocked(outpost, slot.index);
          let plotY = groundY;

          // Distinct terrain geometry
          if (slot.plotType === 'ridge') {
            plotY = groundY - 8;
            ctx.fillStyle = world.palette.groundTop;
            ctx.fillRect(sx - 30, plotY, 60, 10);
            ctx.fillStyle = 'rgba(255,255,255,0.22)';
            ctx.fillRect(sx - 30, plotY, 60, 2);
          } else if (slot.plotType === 'crater') {
            plotY = groundY + 4;
            ctx.fillStyle = '#1e293b';
            ctx.fillRect(sx - 29, groundY, 58, 8);
            ctx.fillStyle = 'rgba(125,211,252,0.35)';
            ctx.fillRect(sx - 24, groundY + 4, 48, 3);
          } else if (slot.plotType === 'vein') {
            ctx.fillStyle = '#facc15';
            ctx.fillRect(sx - 18, groundY + 5, 4, 3);
            ctx.fillRect(sx + 6, groundY + 8, 5, 3);
            ctx.fillRect(sx + 16, groundY + 3, 3, 3);
          } else if (slot.plotType === 'lava_tube') {
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(sx - 26, groundY - 12, 52, 22);
            ctx.fillStyle = '#334155';
            ctx.fillRect(sx - 28, groundY - 14, 56, 4);
          }

          // Draw built module or empty pad marker
          const bx = sx - bW / 2;
          const by = plotY - bH + 4;
          if (!unlocked) {
            ctx.fillStyle = 'rgba(15,23,42,0.58)';
            ctx.fillRect(sx - 26, plotY - 22, 52, 20);
            this.drawTinyBadge(ctx, sx, plotY - 8, 'Pad Lv.2', '#0f172a', '#94a3b8');
          } else if (slot.index === 3 || (slot.moduleId && slot.level > 0)) {
            const modId = slot.index === 3 ? 'landing_pad' : slot.moduleId;
            const sp = getBuildingSprite(modId, animFrame);
            ctx.drawImage(sp, bx, by, bW, bH);
            if (slot.level > 0) {
              const badgeColor = modId === 'habitat' ? '#fbbf24' : modId === 'fission_reactor' ? '#f87171' : '#34d399';
              this.drawTinyBadge(ctx, sx, by - 4, `${OUTPOST_MODULES[modId].icon} ${slot.level}`, '#0f172a', badgeColor);
            }
          } else {
            ctx.strokeStyle = 'rgba(148,163,184,0.45)';
            ctx.setLineDash([3, 3]);
            ctx.strokeRect(sx - 22, plotY - 20, 44, 18);
            ctx.setLineDash([]);
            this.drawTinyBadge(ctx, sx, plotY - 6, TERRAIN_TYPES[slot.plotType].short, '#0f172a', '#adc0d8');
          }

          // Selection bracket highlight
          if (this.selectedSlot === slot.index) {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 2;
            ctx.strokeRect(sx - 31, plotY - bH - 2, 62, bH + 10);
            ctx.lineWidth = 1;
          }

          this.hitBoxes.push({ x: sx - 32, y: plotY - bH - 4, w: 64, h: bH + 18, meta: { slotIndex: slot.index, tab: 'base' } });
        }
      }
    }

    // Rocket on pad or launch/land anim
    const activeAnim = this.activeAnims.find((a) => a.worldId === world.id);
    if (activeAnim) {
      const sp = getRocketSprite(activeAnim.rocketTypeId);
      const rW = 24 * scale;
      const rH = 42 * scale;
      const yOffset = activeAnim.kind === 'launch'
        ? -Math.pow(activeAnim.t, 2.2) * (h + 90)
        : -(1 - Math.pow(activeAnim.t, 0.7)) * (h * 0.9);
      const jitter = activeAnim.t < 0.35 ? (Math.random() - 0.5) * 3 : 0;
      ctx.drawImage(sp, centerX - rW / 2 + jitter, groundY - rH + yOffset + 2, rW, rH);
    } else {
      const parked = state.rockets.filter((r) => r.location === world.id && r.status !== 'flying');
      parked.sort((a, b) => {
        const aSel = a.id === this.selectedRocketId ? 1 : 0;
        const bSel = b.id === this.selectedRocketId ? 1 : 0;
        if (world.id === 'earth' && aSel !== bSel) return bSel - aSel;
        const aReady = a.status === 'ready' ? 1 : 0;
        const bReady = b.status === 'ready' ? 1 : 0;
        return bReady - aReady;
      });
      const offsets = world.id === 'earth' ? [0, -48, 48] : [0, -34, 34];
      parked.slice(0, 3).forEach((r, idx) => {
        const shipCx = centerX + offsets[idx];
        const isSelected = r.id === this.selectedRocketId;
        if (r.stack) {
          const sp = getModularStackSprite(r.stack);
          const sW = idx === 0 ? 60 : 48;
          const sH = idx === 0 ? 120 : 96;
          const rx = shipCx - sW / 2;
          const ry = groundY - sH + 4;
          ctx.drawImage(sp, rx, ry, sW, sH);
          if (isSelected && parked.length > 1) {
            ctx.strokeStyle = '#38bdf8';
            ctx.strokeRect(rx - 2, ry - 2, sW + 4, sH + 2);
          }
          this.hitBoxes.push({ x: rx, y: ry, w: sW, h: sH, meta: { selectRocketId: r.id, openShipBay: true } });
        } else {
          const sp = getRocketSprite(r.typeId);
          const sc = idx === 0 ? scale : scale * 0.86;
          const rW = Math.round(24 * sc);
          const rH = Math.round(42 * sc);
          const rx = Math.round(shipCx - rW / 2);
          const ry = Math.round(groundY - rH + 2);
          ctx.drawImage(sp, rx, ry, rW, rH);
          const plot4AlreadyBoxed = idx === 0 && world.id !== 'earth' && state.outposts?.[world.id] && this.selectedSlot === 3;
          if (isSelected && parked.length > 1 && !plot4AlreadyBoxed) {
            ctx.strokeStyle = '#38bdf8';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(rx - 3, ry - 3, rW + 6, rH + 4);
            ctx.lineWidth = 1;
          }
          if (world.id !== 'earth' || parked.length > 1) {
            const hasCrew = Array.isArray(r.crewIds) && r.crewIds.length > 0;
            const lbl = r.status === 'refurb' ? 'REFURB' : `${r.name.slice(0, 8)}${hasCrew ? '·👩‍🚀' : ''}`;
            this.drawTinyBadge(ctx, shipCx, ry - 7, lbl, '#0f172a', isSelected ? '#38bdf8' : '#34d399');
          }
          this.hitBoxes.push({ x: rx - 4, y: ry - 12, w: rW + 8, h: rH + 14, meta: { selectRocketId: r.id, openShipBay: true } });
        }
        // Venting cryo-steam puffs when fueled & ready on the primary pad
        if (idx === 0 && r.status === 'ready' && (r.fuelLoaded || 0) > 0) {
          const ventY = r.stack ? groundY - 68 : groundY - 50;
          for (let i = 0; i < 4; i++) {
            const ph = (timeSec * 0.9 + i * 0.25) % 1;
            const px = shipCx + 10 + ph * 22;
            const py = ventY - ph * 14 + Math.sin(timeSec * 3 + i) * 2;
            const alpha = (1 - ph) * 0.45;
            ctx.fillStyle = `rgba(224, 242, 254, ${alpha.toFixed(2)})`;
            const sz = 4 + Math.floor(ph * 6);
            ctx.fillRect(Math.floor(px), Math.floor(py), sz, Math.max(3, sz - 1));
          }
        }
      });
    }

    // Astronauts walking on surface (seated crew are inside their parked ship!)
    const crew = state.astronauts.filter(
      (a) => a.location === world.id && a.status === 'idle' && !getParkedRocketForAstronaut(state, a.id)
    );
    crew.forEach((astro, i) => {
      const range = 90 + (i % 3) * 32;
      const walkX = centerX + Math.sin(timeSec * (0.45 + i * 0.08) + i * 1.9) * range;
      const aFrame = Math.floor(timeSec * 4 + i) % 2;
      const sp = getAstronautSprite(aFrame, astro.role === 'engineer' ? '#fef3c7' : '#f8fafc');
      ctx.drawImage(sp, Math.floor(walkX) - 10, groundY - 26, 20, 28);
      this.hitBoxes.push({ x: walkX - 10, y: groundY - 26, w: 20, h: 28, meta: { tab: 'crew' } });
    });

    // Active expedition rovers
    const activeExps = state.expeditions.filter((e) => e.worldId === world.id);
    activeExps.forEach((exp, i) => {
      const out = exp.progress < 0.5 ? exp.progress * 2 : (1 - exp.progress) * 2;
      const rx = centerX + 40 + out * Math.min(200, w * 0.35);
      const rv = getRoverSprite(animFrame);
      ctx.drawImage(rv, Math.floor(rx), groundY - 22 + i * 2, 40, 24);
      this.drawTinyBadge(ctx, rx + 20, groundY - 28, `${Math.round(exp.progress * 100)}%`, '#0f172a', '#fbbf24');
    });

    // Pulsing storage-cap warning on off-world outpost
    if (world.id !== 'earth' && state.outposts && state.outposts[world.id]) {
      const op = state.outposts[world.id];
      const used = getOutpostStorageUsed(op);
      const cap = getOutpostStorageCap(op);
      if (used >= cap - 0.5) {
        const pulseCol = Math.floor(timeSec * 3) % 2 === 0 ? '#f59e0b' : '#ef4444';
        this.drawTinyBadge(ctx, centerX, groundY - 124, 'STORAGE FULL', '#451a03', pulseCol);
      }
    }

    // Mars dust storm amber haze
    if (world.id === 'mars' && (state.gameDay || 0) < (state.marsDustStormUntil || 0)) {
      ctx.fillStyle = 'rgba(217, 119, 6, 0.24)';
      ctx.fillRect(0, 0, w, groundY);
      ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
      for (let i = 0; i < 14; i++) {
        const dx = ((i * 87 + timeSec * (65 + (i % 4) * 18)) % (w + 40)) - 20;
        const dy = Math.floor(((i * 31 + timeSec * 12) % Math.max(40, groundY - 12)));
        ctx.fillRect(Math.floor(dx), dy, 8 + (i % 3) * 4, 2);
      }
      this.drawTinyBadge(ctx, w / 2, 46, 'DUST STORM · SOLAR -60%', '#451a03', '#f59e0b');
    }

    // Hover highlight frame on clickable entities
    if (this.hoverBox && this.hitBoxes.some((b) => b.x === this.hoverBox.x && b.y === this.hoverBox.y)) {
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(this.hoverBox.x - 1, this.hoverBox.y - 1, this.hoverBox.w + 2, this.hoverBox.h + 2);
      ctx.lineWidth = 1;
    }

    // Exhaust particles
    for (const p of this.particles) {
      ctx.fillStyle = p.color;
      ctx.globalAlpha = Math.max(0, Math.min(1, p.life * 2));
      ctx.fillRect(Math.floor(p.x), Math.floor(p.y), Math.floor(p.size), Math.floor(p.size));
    }
    ctx.globalAlpha = 1;

    // Corner label
    ctx.fillStyle = 'rgba(11,16,33,0.72)';
    ctx.fillRect(10, 10, 168, 26);
    ctx.strokeStyle = 'rgba(56,189,248,0.45)';
    ctx.strokeRect(10, 10, 168, 26);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`${world.icon} ${world.name}`, 18, 27);

    if (sats.length > 0) {
      ctx.fillStyle = 'rgba(11,16,33,0.72)';
      ctx.fillRect(w - 110, 10, 100, 24);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'right';
      ctx.fillText(`🛰️ ${sats.length} in orbit`, w - 18, 26);
    }

    // Subtle edge pan chevrons on narrow screens for 7-plot bases
    if (w < 460 && world.id !== 'earth' && state.outposts[world.id]) {
      ctx.fillStyle = 'rgba(11,16,33,0.55)';
      ctx.fillRect(4, groundY - 26, 16, 22);
      ctx.fillRect(w - 20, groundY - 26, 16, 22);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 12px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('◀', 12, groundY - 11);
      ctx.fillText('▶', w - 12, groundY - 11);
    }
  }

  renderStationView(state, worldId, timeSec) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const world = WORLDS[worldId] || WORLDS.earth;
    const station = state.stations && state.stations[worldId];

    // Deep space background
    ctx.fillStyle = '#040712';
    ctx.fillRect(0, 0, w, h);
    for (const st of this.stars) {
      const a = 0.55 + 0.45 * Math.sin(timeSec * 1.4 + st.twinkle);
      ctx.fillStyle = `rgba(255,255,255,${a.toFixed(2)})`;
      ctx.fillRect(Math.floor(st.x * w), Math.floor(st.y * h * 1.15), st.size, st.size);
    }

    // Curved glowing planet horizon below
    const pr = Math.max(w * 0.9, 520);
    const pcy = h + pr - Math.floor(h * 0.28);
    if (world.palette.atmosphere) {
      ctx.fillStyle = 'rgba(56,189,248,0.22)';
      ctx.beginPath();
      ctx.arc(w / 2, pcy, pr + 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = world.palette.planetColor;
    ctx.beginPath();
    ctx.arc(w / 2, pcy, pr, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = world.palette.planetShade;
    ctx.beginPath();
    ctx.arc(w / 2 + 40, pcy + 20, pr - 16, 0, Math.PI * 2);
    ctx.fill();

    // Central modular station sprite floating gently (kept clear of bottom HUD bar on compact mobile canvas)
    const bob = Math.sin(timeSec * 1.1) * 3;
    const cx = Math.floor(w / 2);
    const cy = Math.floor(Math.max(58, Math.min(h * 0.41, h - 112)) + bob);
    if (!station) {
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`No Orbital Station at ${world.shortName}`, cx, cy);
      ctx.fillStyle = '#adc0d8';
      ctx.font = '11px monospace';
      ctx.fillText('Deploy a Station Core from the Launch tab', cx, cy + 20);
      return;
    }

    const stSp = getStationSprite(station.modules);
    ctx.drawImage(stSp, cx - 96, cy - 51, 192, 102);

    // Articulated Robotic Grapple Arm (Canadarm3) reaching toward Spacedock / berths
    const armBaseX = cx + 28;
    const armBaseY = cy + 6;
    const ang1 = 0.65 + Math.sin(timeSec * 0.6) * 0.25;
    const elbowX = armBaseX + Math.cos(ang1) * 24;
    const elbowY = armBaseY + Math.sin(ang1) * 24;
    const ang2 = ang1 + 0.95 + Math.cos(timeSec * 0.8) * 0.25;
    const wristX = elbowX + Math.cos(ang2) * 22;
    const wristY = elbowY + Math.sin(ang2) * 22;
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(armBaseX, armBaseY);
    ctx.lineTo(elbowX, elbowY);
    ctx.lineTo(wristX, wristY);
    ctx.stroke();
    ctx.lineWidth = 1;
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(Math.floor(armBaseX - 3), Math.floor(armBaseY - 3), 6, 6);
    ctx.fillRect(Math.floor(elbowX - 2), Math.floor(elbowY - 2), 4, 4);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(Math.floor(wristX - 3), Math.floor(wristY - 3), 6, 6);

    // Orbital RCS Assembly Tug + welding sparks anchored near the drydock gantry truss
    const assembling = (station.modules.drydock >= 1) || (Date.now() < (station.assemblyUntil || 0));
    if (assembling) {
      const tugSp = getTugSprite(Math.floor(timeSec * 3) % 2);
      const tCount = station.modules.drydock >= 1 ? 2 : 1;
      for (let i = 0; i < tCount; i++) {
        const phase = timeSec * (0.7 + i * 0.25) + i * Math.PI;
        const tx = Math.floor(cx + Math.cos(phase) * 44);
        const ty = Math.floor(cy + 34 + Math.sin(phase * 1.4) * 10);
        const movingLeft = Math.sin(phase) > 0;
        ctx.save();
        ctx.translate(tx, ty);
        if (movingLeft) ctx.scale(-1, 1);
        ctx.drawImage(tugSp, -12, -9, 24, 18);
        ctx.restore();
        if (Math.sin(timeSec * 9 + i * 4) > 0.65) {
          ctx.fillStyle = 'rgba(255,255,255,0.6)';
          ctx.fillRect(tx + (movingLeft ? 12 : -15), ty - 2, 4, 4);
        }
        // Welding spark onto drydock truss gantry
        if (Math.sin(timeSec * 14 + i * 3) > 0.45) {
          const sparkX = cx + (i === 0 ? -36 : 36);
          const sparkY = cy + 32;
          ctx.fillStyle = Math.random() < 0.5 ? '#38bdf8' : '#fef08a';
          ctx.fillRect(sparkX + Math.floor((Math.random() - 0.5) * 6), sparkY + Math.floor((Math.random() - 0.5) * 6), 3, 3);
        }
      }
    }

    // Docked rockets berthed beside station (tappable to open Ship Bay!)
    const docked = state.rockets.filter((r) => r.location === `station:${worldId}` && r.status !== 'flying');
    docked.forEach((r, idx) => {
      const sp = getRocketSprite(r.typeId);
      const rx = cx + (idx % 2 === 0 ? -20 - Math.floor(idx / 2) * 46 : 20 + Math.floor(idx / 2) * 46);
      const ry = cy + 20;
      ctx.drawImage(sp, rx - 13, ry, 26, 44);
      if (this.selectedRocketId === r.id) {
        ctx.strokeStyle = '#38bdf8';
        ctx.lineWidth = 1.5;
        ctx.strokeRect(rx - 15, ry - 2, 30, 48);
        ctx.lineWidth = 1;
      }
      const hasCrew = Array.isArray(r.crewIds) && r.crewIds.length > 0;
      const badgeLbl = `${r.name.slice(0, 8)}${hasCrew ? '·👩‍🚀' : ''}`;
      this.drawTinyBadge(ctx, rx, ry + 51, badgeLbl, '#0f172a', this.selectedRocketId === r.id ? '#38bdf8' : '#34d399');
      this.hitBoxes.push({ x: rx - 16, y: ry - 2, w: 32, h: 58, meta: { selectRocketId: r.id, openShipBay: true } });
    });

    // HUD Overlays (inset bottom bar so it never collides with collapse button on mobile)
    const fuelCap = getStationFuelCap(station);
    const berths = getStationBerths(station);
    const sciRate = getStationSciencePerDay(state, worldId);
    ctx.fillStyle = 'rgba(11,16,33,0.78)';
    ctx.fillRect(10, 10, Math.min(w - 20, 210), 26);
    ctx.strokeStyle = 'rgba(56,189,248,0.5)';
    ctx.strokeRect(10, 10, Math.min(w - 20, 210), 26);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`🛰️ ${station.name}`, 18, 27);

    const botW = Math.min(w - 56, 350);
    ctx.fillStyle = 'rgba(11,16,33,0.78)';
    ctx.fillRect(10, h - 34, botW, 24);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 10.5px monospace';
    ctx.fillText(`⛽ ${Math.floor(station.fuel || 0)}/${fuelCap} · ⚓ ${docked.length}/${berths} · +${sciRate} ⚗️/d`, 16, h - 18);
  }

  renderLiveFlight(state, timeSec) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;

    const flight = state.flights.find((f) => f.id === state.trackedFlightId) || state.flights[0];
    if (!flight) {
      ctx.fillStyle = '#060a18';
      ctx.fillRect(0, 0, w, h);
      for (const st of this.stars) {
        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.fillRect(Math.floor(st.x * w), Math.floor(st.y * h * 1.3), st.size, st.size);
      }
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 14px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('📺 Live Flight Telemetry — Standby', w / 2, h / 2 - 12);
      ctx.fillStyle = '#adc0d8';
      ctx.font = '11px monospace';
      ctx.fillText('Launch a mission to track ascent, cruise & landing live', w / 2, h / 2 + 10);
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
      grad.addColorStop(1, altT < 0.4 ? '#60a5fa' : '#172554');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      for (const st of this.stars) {
        ctx.fillStyle = `rgba(255,255,255,${(altT * 0.85).toFixed(2)})`;
        ctx.fillRect(Math.floor(st.x * w), Math.floor(st.y * h), st.size, st.size);
      }

      // Receding ground horizon
      const horizY = Math.floor(h * (0.78 + altT * 0.35));
      if (horizY < h + 20) {
        ctx.fillStyle = tel.originWorld.palette.groundTop;
        ctx.fillRect(0, horizY, w, h - horizY + 20);
      }

      // Pitched modular rocket + animated plume + separation events!
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(altT * 0.85);
      const flLen = 22 + Math.sin(timeSec * 40) * 8;
      ctx.fillStyle = tel.boosterSeparated ? '#38bdf8' : '#f97316';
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

        // Smoothly drift detached Stage 1 / SRBs aft
        if (tel.boosterSeparated && !tel.fairingJettisoned) {
          const drift = Math.min(60, Math.max(0, (altT - 0.35) * 180));
          ctx.fillStyle = '#e2e8f0';
          ctx.fillRect(-26 - drift * 0.3, 24 + drift, 8, 22);
          ctx.fillRect(18 + drift * 0.3, 24 + drift, 8, 22);
        }
        // Smoothly split fairing clamshell halves outward & aft
        if (tel.fairingJettisoned && flight.stack.topId && flight.stack.topId.startsWith('fairing_')) {
          const fDrift = Math.min(70, Math.max(0, (altT - 0.6) * 200));
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(-24 - fDrift * 0.5, -42 + fDrift * 0.6, 6, 18);
          ctx.fillRect(18 + fDrift * 0.5, -42 + fDrift * 0.6, 6, 18);
        }
      } else {
        ctx.drawImage(sp, -20, -35, 40, 70);
      }

      if (tel.phaseLabel.includes('Max-Q')) {
        ctx.strokeStyle = 'rgba(255,255,255,0.65)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, -24, 24, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }
      ctx.restore();
    } else if (tel.phase === 'cruise') {
      ctx.fillStyle = '#040712';
      ctx.fillRect(0, 0, w, h);
      for (const st of this.stars) {
        const sx = ((st.x * w - timeSec * 14) % w + w) % w;
        ctx.fillStyle = 'rgba(255,255,255,0.7)';
        ctx.fillRect(Math.floor(sx), Math.floor(st.y * h * 1.25), st.size, st.size);
      }

      // Origin (left) & Target (right — draw Orbital Station if same-world surface<->station hop!)
      const ox = 54;
      const tx = w - 58;
      const sameWorld = tel.originWorld.id === tel.targetWorld.id;
      ctx.fillStyle = tel.originWorld.palette.planetColor;
      ctx.beginPath();
      ctx.arc(ox, cy, 18, 0, Math.PI * 2);
      ctx.fill();
      if (sameWorld) {
        const stSp = getStationSprite((state.stations && state.stations[tel.targetWorld.id]?.modules) || {});
        ctx.drawImage(stSp, tx - 28, cy - 15, 56, 30);
      } else {
        ctx.fillStyle = tel.targetWorld.palette.planetColor;
        ctx.beginPath();
        ctx.arc(tx, cy, 26, 0, Math.PI * 2);
        ctx.fill();
      }

      // Dotted transfer line
      ctx.strokeStyle = 'rgba(56,189,248,0.5)';
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(ox + 22, cy);
      ctx.lineTo(tx - 30, cy);
      ctx.stroke();
      ctx.setLineDash([]);

      // Horizontal cruising spacecraft (preserves post-staging modular stack sprite!)
      const shipX = Math.floor(ox + 32 + (tx - ox - 74) * flight.progress);
      ctx.save();
      ctx.translate(shipX, cy);
      ctx.rotate(Math.PI / 2);
      if (flight.stack) {
        const ms = getModularStackSprite(flight.stack, { showSrb: false, showStage1: false, showFairing: false });
        ctx.drawImage(ms, -18, -32, 36, 68);
      } else {
        ctx.drawImage(sp, -14, -24, 28, 48);
      }
      ctx.restore();

      ctx.fillStyle = '#adc0d8';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(tel.originWorld.shortName, ox, cy + 32);
      ctx.fillText(sameWorld ? `${tel.targetWorld.shortName} Orbit` : tel.targetWorld.shortName, tx, cy + 40);
    } else {
      // Entry / Insertion / Powered Descent
      ctx.fillStyle = '#060a18';
      ctx.fillRect(0, 0, w, h);
      for (const st of this.stars) {
        ctx.fillStyle = 'rgba(255,255,255,0.6)';
        ctx.fillRect(Math.floor(st.x * w), Math.floor(st.y * h), st.size, st.size);
      }

      const groundY = Math.floor(h * 0.78);
      ctx.fillStyle = tel.targetWorld.palette.groundTop;
      ctx.fillRect(0, groundY, w, h - groundY);

      ctx.save();
      ctx.translate(cx, cy);
      if (tel.chutesDeployed) {
        // Dual orange-and-white pixel parachutes for Orion/Gemini splashdown!
        ctx.strokeStyle = '#cbd5e1';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(-6, -16); ctx.lineTo(-22, -48);
        ctx.moveTo(6, -16); ctx.lineTo(22, -48);
        ctx.stroke();
        for (const pxOff of [-22, 22]) {
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.arc(pxOff, -48, 16, Math.PI, 0);
          ctx.fill();
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(pxOff - 4, -62, 8, 14);
        }
      } else if (tel.hasPlasma) {
        ctx.strokeStyle = '#fb923c';
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(0, 12, 28, Math.PI * 0.12, Math.PI * 0.88);
        ctx.stroke();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 12, 23, Math.PI * 0.2, Math.PI * 0.8);
        ctx.stroke();
      } else {
        const flLen = 16 + Math.sin(timeSec * 38) * 6;
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(-5, 28, 10, flLen);
        ctx.fillStyle = '#e0f2fe';
        ctx.fillRect(-3, 28, 6, flLen * 0.6);
      }
      if (flight.stack) {
        const ms = getModularStackSprite(flight.stack, { showSrb: false, showStage1: false, showFairing: false });
        ctx.drawImage(ms, -24, -46, 48, 92);
      } else {
        ctx.drawImage(sp, -18, -32, 36, 64);
      }
      ctx.restore();
    }

    // Responsive Flight Telemetry Overlays (guaranteed non-overlapping on 390px mobile!)
    const leftW = Math.min(240, Math.floor(w * 0.55));
    const rightW = Math.min(140, Math.floor(w * 0.36));
    ctx.fillStyle = 'rgba(11,16,33,0.82)';
    ctx.fillRect(10, 10, leftW, 34);
    ctx.strokeStyle = 'rgba(56,189,248,0.55)';
    ctx.strokeRect(10, 10, leftW, 34);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 10.5px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`🚀 ${flight.rocketName.slice(0, 14)} (${Math.round(flight.progress * 100)}%)`, 16, 25);
    ctx.fillStyle = '#38bdf8';
    ctx.font = '9.5px monospace';
    ctx.fillText(tel.phaseLabel.slice(0, 26), 16, 39);

    ctx.fillStyle = 'rgba(11,16,33,0.82)';
    ctx.fillRect(w - rightW - 10, 10, rightW, 34);
    ctx.fillStyle = '#34d399';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'right';
    ctx.fillText(`MET +${formatDuration(tel.metDays)}`, w - 16, 25);
    ctx.fillStyle = '#fbbf24';
    ctx.fillText(`ETA -${formatDuration(tel.etaDays)}`, w - 16, 39);

    // Bottom live telemetry strip
    ctx.fillStyle = 'rgba(11,16,33,0.85)';
    ctx.fillRect(10, h - 32, w - 20, 24);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 10px monospace';
    ctx.textAlign = 'center';
    const distStr = tel.distanceRemainingKm >= 1000000
      ? `${(tel.distanceRemainingKm / 1000000).toFixed(1)}M km`
      : `${tel.distanceRemainingKm.toLocaleString()} km`;
    ctx.fillText(`ALT ${tel.altitudeKm.toLocaleString()} km  ·  VEL ${tel.velocityMs.toLocaleString()} m/s  ·  ${tel.gLoad.toFixed(1)}g  ·  DIST ${distStr}`, w / 2, h - 16);
  }

  renderOrbitalMap(state, timeSec) {
    const ctx = this.ctx;
    const w = this.width;
    const h = this.height;
    const cx = w / 2;
    const cy = h / 2;
    const maxR = Math.min(w, h) * 0.43;

    ctx.fillStyle = '#050814';
    ctx.fillRect(0, 0, w, h);

    for (const st of this.stars) {
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      ctx.fillRect(Math.floor(st.x * w), Math.floor(st.y * h * 1.4), st.size, st.size);
    }

    const ringMap = {
      venus: maxR * 0.34,
      earth: maxR * 0.56,
      mars: maxR * 0.78,
      ceres: maxR * 0.98,
    };

    ctx.strokeStyle = 'rgba(148,163,184,0.22)';
    for (const r of Object.values(ringMap)) {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.arc(cx, cy, 18, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(cx - 2, cy - 2, 13, 0, Math.PI * 2);
    ctx.fill();

    const positions = {};
    for (const worldId of WORLD_ORDER) {
      const world = WORLDS[worldId];
      if (worldId === 'moon' || worldId === 'phobos') continue;
      const r = ringMap[worldId] || maxR * 0.5;
      const angle = world.angleOffset + (state.gameDay / world.orbitPeriod) * Math.PI * 2;
      positions[worldId] = { x: cx + Math.cos(angle) * r, y: cy + Math.sin(angle) * r };
    }
    const moonAngle = state.gameDay * 0.25;
    positions.moon = { x: positions.earth.x + Math.cos(moonAngle) * 24, y: positions.earth.y + Math.sin(moonAngle) * 24 };
    const phobosAngle = state.gameDay * 0.4;
    positions.phobos = { x: positions.mars.x + Math.cos(phobosAngle) * 19, y: positions.mars.y + Math.sin(phobosAngle) * 19 };

    // Active flights (clickable to open Live Flight Screen!)
    for (const flight of state.flights) {
      const p1 = positions[flight.originWorldId] || positions.earth;
      const p2 = positions[flight.targetWorldId] || positions.earth;
      ctx.strokeStyle = 'rgba(56,189,248,0.65)';
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
      ctx.setLineDash([]);

      const fx = p1.x + (p2.x - p1.x) * flight.progress;
      const fy = p1.y + (p2.y - p1.y) * flight.progress;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(fx - 4, fy - 4, 8, 8);
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 10px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(`${Math.round(flight.progress * 100)}%`, fx, fy - 8);
      this.hitBoxes.push({ x: fx - 14, y: fy - 14, w: 28, h: 28, meta: { flightId: flight.id } });
    }

    for (const worldId of WORLD_ORDER) {
      const world = WORLDS[worldId];
      const pos = positions[worldId];
      const rad = worldId === 'moon' || worldId === 'phobos' ? 5 : worldId === 'ceres' ? 6 : 10;
      ctx.fillStyle = world.palette.planetColor;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, rad, 0, Math.PI * 2);
      ctx.fill();

      if (state.outposts[worldId] || worldId === 'earth') {
        ctx.strokeStyle = '#34d399';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, rad + 4, 0, Math.PI * 2);
        ctx.stroke();
        ctx.lineWidth = 1;
      }
      if (state.stations && state.stations[worldId]) {
        ctx.strokeStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(pos.x, pos.y, rad + 7, 0, Math.PI * 2);
        ctx.stroke();
      }

      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      const labelY = worldId === 'moon' ? pos.y + 15 : pos.y + rad + 13;
      ctx.fillText(world.shortName, pos.x, labelY);

      this.hitBoxes.push({ x: pos.x - 20, y: pos.y - 20, w: 40, h: 40, meta: { worldId } });
    }

    ctx.fillStyle = 'rgba(11,16,33,0.72)';
    ctx.fillRect(10, 10, 195, 26);
    ctx.fillStyle = '#38bdf8';
    ctx.font = 'bold 11px monospace';
    ctx.textAlign = 'left';
    ctx.fillText(`🪐 Solar Map (${state.flights.length} in transit)`, 18, 27);
  }

  drawPixelPlanet(ctx, cx, cy, r, base, shade, land) {
    ctx.fillStyle = shade;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = base;
    ctx.beginPath();
    ctx.arc(cx - 3, cy - 3, r * 0.85, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = land;
    ctx.fillRect(cx - r / 2, cy - 4, 12, 6);
    ctx.fillRect(cx + 2, cy + 4, 8, 5);
  }

  drawTinyBadge(ctx, cx, cy, text, bg, fg) {
    ctx.font = 'bold 9px monospace';
    const tw = ctx.measureText(text).width + 8;
    ctx.fillStyle = bg;
    ctx.fillRect(Math.floor(cx - tw / 2), cy - 9, tw, 12);
    ctx.fillStyle = fg;
    ctx.textAlign = 'center';
    ctx.fillText(text, Math.floor(cx), cy);
  }
}
