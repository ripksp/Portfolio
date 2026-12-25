// Lean Title Screen: Continue, 3 Save Slots, New Agency (Campaign/Sandbox), and Legacy v1 Import
import { getEraMeta } from '../engine/progression.js';
import {
  detectLegacySave,
  getLastActiveSlotId,
  listSlots,
} from '../engine/storage.js';

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtCompactCredits(n) {
  const v = Math.floor(Number(n) || 0);
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 10_000) return `$${Math.round(v / 1000)}K`;
  return `$${v.toLocaleString()}`;
}

export function renderTitleScreen(container, uiState = {}) {
  if (!container) return;
  const slots = listSlots();
  const lastId = getLastActiveSlotId();
  const occupied = slots.filter((s) => !s.empty);
  const continueSlot = occupied.find((s) => s.slotId === lastId) || occupied[0] || null;
  const hasLegacy = detectLegacySave();
  const creatingId = uiState.creatingSlotId || null;
  const newMode = uiState.newMode === 'sandbox' ? 'sandbox' : 'campaign';
  const draftName = typeof uiState.draftName === 'string' ? uiState.draftName : 'Artemis Program';
  const confirmDelId = uiState.confirmDeleteSlotId || null;

  const continueHtml = continueSlot ? (() => {
    const era = getEraMeta(continueSlot.era);
    const modeLabel = continueSlot.mode === 'sandbox' ? 'SANDBOX' : 'CAMPAIGN';
    return `<div class="title-continue-card">
      <div class="row">
        <span class="tag good">SLOT ${continueSlot.slotId} · ${modeLabel}</span>
        <span class="tag">${esc(era.shortName)}</span>
      </div>
      <div>
        <div class="card-title" style="font-size:15px;text-transform:none;letter-spacing:0;">${esc(continueSlot.agencyName)}</div>
        <div class="sub">SOL ${continueSlot.day} · <strong class="green">${fmtCompactCredits(continueSlot.credits)}</strong> · ${esc(era.name)}</div>
      </div>
      <div class="title-cta-row">
        <button type="button" class="btn-launch-cta" data-title-action="play-slot" data-slot="${continueSlot.slotId}">CONTINUE MISSION</button>
        <button type="button" class="title-trophy-cta" data-title-action="view-trophies" data-slot="${continueSlot.slotId}" title="View Trophies &amp; Agency Stats">★ TROPHIES</button>
      </div>
    </div>`;
  })() : '';

  const legacyHtml = hasLegacy ? `<div class="title-legacy-banner">
    <div class="row">
      <strong class="cyan">Previous v1 Save Detected</strong>
      <span class="tag">BACKUP SAFE</span>
    </div>
    <div class="sub">Import your older Pocket Space Program save into a slot without deleting the original backup.</div>
    <div class="grid-2">
      <button type="button" class="btn sm primary" data-title-action="import-legacy">Import to Slot</button>
      <button type="button" class="btn sm" data-title-action="export-legacy">Backup JSON</button>
    </div>
  </div>` : '';

  const slotsHtml = slots.map((slot) => {
    if (!slot.empty) {
      const era = getEraMeta(slot.era);
      const modeLabel = slot.mode === 'sandbox' ? 'SANDBOX' : 'CAMPAIGN';
      const confirming = confirmDelId === slot.slotId;
      return `<div class="title-slot-card occupied">
        <div class="row">
          <div>
            <strong>Slot ${slot.slotId}: ${esc(slot.agencyName)}</strong>
            <div class="sub">SOL ${slot.day} · <span class="green">${fmtCompactCredits(slot.credits)}</span> · ${esc(era.shortName)}</div>
          </div>
          <span class="tag ${slot.mode === 'sandbox' ? 'warn' : 'good'}">${modeLabel}</span>
        </div>
        ${confirming ? `
          <div class="row" style="padding-top:4px;border-top:1px solid rgba(251,113,133,0.4);">
            <span class="sub red">Delete Slot ${slot.slotId} permanently?</span>
            <div style="display:flex;gap:5px;">
              <button type="button" class="btn sm" data-title-action="cancel-delete">Cancel</button>
              <button type="button" class="btn sm danger" data-title-action="confirm-delete-slot" data-slot="${slot.slotId}">Confirm Delete</button>
            </div>
          </div>
        ` : `
          <div class="row">
            <div style="display:flex;gap:5px;flex-wrap:wrap;">
              <button type="button" class="btn sm primary" data-title-action="play-slot" data-slot="${slot.slotId}">Play</button>
              <button type="button" class="btn sm" data-title-action="view-trophies" data-slot="${slot.slotId}">★ Trophies</button>
              <button type="button" class="btn sm" data-title-action="export-slot" data-slot="${slot.slotId}">Export</button>
            </div>
            <button type="button" class="btn sm danger" data-title-action="delete-slot" data-slot="${slot.slotId}">Delete</button>
          </div>
        `}
      </div>`;
    }

    if (creatingId === slot.slotId) {
      return `<div class="title-slot-card creating">
        <div class="row">
          <strong class="cyan">New Agency — Slot ${slot.slotId}</strong>
          <button type="button" class="btn sm" data-title-action="cancel-new-slot">Cancel</button>
        </div>
        <label class="sub">Agency Name
          <input type="text" id="new-agency-name" maxlength="40" value="${esc(draftName)}" placeholder="Artemis Program" style="width:100%;margin-top:3px;">
        </label>
        <div class="mode-toggle-row">
          <button type="button" class="mode-pill-btn ${newMode === 'campaign' ? 'active' : ''}" data-title-action="pick-new-mode" data-mode="campaign">
            Campaign
            <span>Guided Era Unlocks</span>
          </button>
          <button type="button" class="mode-pill-btn ${newMode === 'sandbox' ? 'active' : ''}" data-title-action="pick-new-mode" data-mode="sandbox">
            Sandbox
            <span>All Systems Unlocked</span>
          </button>
        </div>
        <button type="button" class="btn good block" data-title-action="create-slot" data-slot="${slot.slotId}">Launch Program</button>
      </div>`;
    }

    return `<div class="title-slot-card">
      <div class="row">
        <div>
          <strong style="color:var(--muted);">Slot ${slot.slotId} — Empty</strong>
          <div class="sub">Start a Campaign or Sandbox agency</div>
        </div>
        <button type="button" class="btn sm primary" data-title-action="open-new-slot" data-slot="${slot.slotId}">+ New Agency</button>
      </div>
    </div>`;
  }).join('');

  container.innerHTML = `<div class="title-inner">
    <div class="title-hero">
      <div class="title-hero-frame">
        <canvas id="title-hero-canvas" class="title-hero-canvas" width="320" height="112"></canvas>
      </div>
      <h1 class="title-heading">POCKET SPACE PROGRAM</h1>
      <div class="title-badge-row">
        <span class="tag">ARTEMIS EDITION</span>
        <span class="tag good">3 SAVE SLOTS</span>
      </div>
      <div class="title-sub">Mission Control · Cislunar Colonies · Offline Local Saves</div>
    </div>

    ${continueHtml}
    ${legacyHtml}

    <div class="card-title" style="padding:2px 2px 0;color:var(--muted);">Save Slots</div>
    <div class="title-slot-list">${slotsHtml}</div>

    <button type="button" class="btn block" data-title-action="import-json-title">Import Save JSON into Slot</button>
  </div>`;
}
