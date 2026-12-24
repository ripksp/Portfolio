// Capacitor-ready, Node-safe 3-slot StorageAdapter with legacy v1 detection & strict validation
import { getAgencyEra } from './progression.js';

export const LEGACY_SAVE_KEY = 'pocket_space_program_v1';
export const META_KEY = 'psp_v2_meta';
export const SLOT_IDS = Object.freeze([1, 2, 3]);
export const SLOT_KEYS = Object.freeze({
  1: 'psp_v2_slot_1',
  2: 'psp_v2_slot_2',
  3: 'psp_v2_slot_3',
});

export const DEFAULT_MISSION_PATCH = Object.freeze({
  shape: 'shield',
  icon: 'rocket',
  primary: '#22d3ee',
  secondary: '#fb7185',
  accent: '#f8fafc',
});

const VALID_PATCH_SHAPES = new Set(['shield', 'circle', 'hex', 'diamond']);
const VALID_PATCH_ICONS = new Set(['rocket', 'orbit', 'moon', 'star', 'mars', 'saturn']);
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
export const MAX_JSON_BYTES = 2_000_000;
const MAX_DEPTH = 24;

function isPlainObject(val) {
  return Boolean(val && typeof val === 'object' && !Array.isArray(val));
}

export function normalizeSlotId(slotId) {
  if (typeof slotId === 'number' && Number.isInteger(slotId) && slotId >= 1 && slotId <= 3) {
    return slotId;
  }
  if (typeof slotId === 'string' && /^[123]$/.test(slotId.trim())) {
    return Number(slotId.trim());
  }
  return null;
}

export function sanitizeAgencyName(raw) {
  if (typeof raw !== 'string') return 'Pocket Space Program';
  const cleaned = raw
    .replace(/[<>]/g, '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);
  return cleaned || 'Pocket Space Program';
}

export function sanitizeMissionPatch(raw) {
  if (!isPlainObject(raw)) return { ...DEFAULT_MISSION_PATCH };
  const shape = VALID_PATCH_SHAPES.has(raw.shape) ? raw.shape : DEFAULT_MISSION_PATCH.shape;
  const icon = VALID_PATCH_ICONS.has(raw.icon) ? raw.icon : DEFAULT_MISSION_PATCH.icon;
  const primary = (typeof raw.primary === 'string' && HEX_COLOR_RE.test(raw.primary))
    ? raw.primary
    : DEFAULT_MISSION_PATCH.primary;
  const secondary = (typeof raw.secondary === 'string' && HEX_COLOR_RE.test(raw.secondary))
    ? raw.secondary
    : DEFAULT_MISSION_PATCH.secondary;
  const accent = (typeof raw.accent === 'string' && HEX_COLOR_RE.test(raw.accent))
    ? raw.accent
    : DEFAULT_MISSION_PATCH.accent;
  return { shape, icon, primary, secondary, accent };
}

export function inspectObjectSafety(val, depth = 0) {
  if (depth > MAX_DEPTH) {
    return { ok: false, error: 'Save payload nesting depth exceeded.' };
  }
  if (val === null || typeof val !== 'object') {
    return { ok: true };
  }
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) {
      const check = inspectObjectSafety(val[i], depth + 1);
      if (!check.ok) return check;
    }
    return { ok: true };
  }
  const names = Object.getOwnPropertyNames(val);
  for (let i = 0; i < names.length; i++) {
    const key = names[i];
    if (FORBIDDEN_KEYS.has(key)) {
      return { ok: false, error: `Unsafe property key detected: ${key}` };
    }
    const check = inspectObjectSafety(val[key], depth + 1);
    if (!check.ok) return check;
  }
  return { ok: true };
}

export function validateSavePayload(parsed) {
  if (!isPlainObject(parsed)) {
    return { ok: false, error: 'Save payload must be a JSON object.' };
  }
  const safety = inspectObjectSafety(parsed, 0);
  if (!safety.ok) return safety;

  if (typeof parsed.credits !== 'number' || !Number.isFinite(parsed.credits) || parsed.credits < 0) {
    return { ok: false, error: 'Save payload missing valid non-negative finite credits.' };
  }

  const hasAnchor =
    typeof parsed.version === 'number' ||
    typeof parsed.science === 'number' ||
    Array.isArray(parsed.rockets) ||
    isPlainObject(parsed.hq);
  if (!hasAnchor) {
    return { ok: false, error: 'Save payload is missing Pocket Space Program state fields.' };
  }

  if (parsed.version !== undefined) {
    if (typeof parsed.version !== 'number' || !Number.isFinite(parsed.version) || parsed.version < 1 || parsed.version > 99) {
      return { ok: false, error: 'Invalid save schema version.' };
    }
  }
  if (parsed.gameDay !== undefined) {
    if (typeof parsed.gameDay !== 'number' || !Number.isFinite(parsed.gameDay) || parsed.gameDay < 0) {
      return { ok: false, error: 'Invalid gameDay value.' };
    }
  }

  const numericFields = ['science', 'nextUid', 'commercialSeq', 'reputation', 'prestigeResearch'];
  for (const field of numericFields) {
    if (
      parsed[field] !== undefined &&
      (typeof parsed[field] !== 'number' || !Number.isFinite(parsed[field]) || parsed[field] < 0)
    ) {
      return { ok: false, error: `Invalid numeric field: ${field}` };
    }
  }

  const arrayFields = [
    'rockets', 'astronauts', 'satellites', 'flights', 'expeditions',
    'unlockedTechs', 'activeContracts', 'completedContractIds',
    'customBlueprints', 'recruitPool', 'contractBoard',
  ];
  for (const field of arrayFields) {
    if (parsed[field] !== undefined && !Array.isArray(parsed[field])) {
      return { ok: false, error: `Expected array for field: ${field}` };
    }
  }

  const objectFields = [
    'hq', 'earthInventory', 'outposts', 'stations', 'stats', 'settings',
    'trophies', 'tutorial', 'exportBonusStock', 'megaProjects',
    'activeScans', 'discoveredSites', 'sampledSites', 'veinBonuses',
  ];
  for (const field of objectFields) {
    if (parsed[field] !== undefined && !isPlainObject(parsed[field])) {
      return { ok: false, error: `Expected object for field: ${field}` };
    }
  }

  return { ok: true };
}

function createMemoryBackend() {
  const store = new Map();
  return {
    getItem(key) {
      return store.has(String(key)) ? store.get(String(key)) : null;
    },
    setItem(key, value) {
      store.set(String(key), String(value));
    },
    removeItem(key) {
      store.delete(String(key));
    },
  };
}

function resolveBackend(customBackend) {
  if (
    customBackend &&
    typeof customBackend.getItem === 'function' &&
    typeof customBackend.setItem === 'function' &&
    typeof customBackend.removeItem === 'function'
  ) {
    return customBackend;
  }
  try {
    const ls = globalThis && globalThis.localStorage;
    if (ls && typeof ls.getItem === 'function' && typeof ls.setItem === 'function' && typeof ls.removeItem === 'function') {
      const probe = '__psp_storage_probe__';
      ls.setItem(probe, '1');
      ls.removeItem(probe);
      return ls;
    }
  } catch {
    // Restricted WebView, private mode, or headless Node fallback
  }
  return createMemoryBackend();
}

function emptySlotMeta(slotId) {
  return {
    slotId,
    agencyName: null,
    mode: null,
    missionPatch: null,
    day: 0,
    credits: 0,
    era: 0,
    lastSavedAt: null,
    createdAt: null,
    empty: true,
  };
}

function extractSlotMeta(slotId, state) {
  const now = Date.now();
  const lastSavedAt = Number.isFinite(state.lastSavedAt)
    ? state.lastSavedAt
    : (Number.isFinite(state.lastRealTime) ? state.lastRealTime : now);
  const createdAt = Number.isFinite(state.createdAt) ? state.createdAt : lastSavedAt;
  return {
    slotId,
    agencyName: sanitizeAgencyName(state.agencyName),
    mode: state.mode === 'sandbox' ? 'sandbox' : 'campaign',
    missionPatch: sanitizeMissionPatch(state.missionPatch),
    day: Math.max(1, Math.floor(Number.isFinite(state.gameDay) ? state.gameDay : 1)),
    credits: Math.floor(Number.isFinite(state.credits) ? state.credits : 0),
    era: getAgencyEra(state),
    lastSavedAt,
    createdAt,
    empty: false,
  };
}

function defaultMetaIndex() {
  return {
    version: 4,
    lastActiveSlotId: null,
    slots: {
      1: emptySlotMeta(1),
      2: emptySlotMeta(2),
      3: emptySlotMeta(3),
    },
  };
}

function safeParseJson(raw) {
  if (typeof raw !== 'string' || raw.length === 0 || raw.length > MAX_JSON_BYTES) {
    return { ok: false, error: 'Invalid or oversized JSON payload.' };
  }
  try {
    const parsed = JSON.parse(raw);
    return { ok: true, value: parsed };
  } catch {
    return { ok: false, error: 'Malformed JSON syntax.' };
  }
}

export function createStorageAdapter(customBackend = null) {
  const backend = resolveBackend(customBackend);

  function readMetaIndex() {
    try {
      const raw = backend.getItem(META_KEY);
      if (!raw) return defaultMetaIndex();
      const parsed = JSON.parse(raw);
      if (!isPlainObject(parsed)) return defaultMetaIndex();
      const base = defaultMetaIndex();
      base.lastActiveSlotId = normalizeSlotId(parsed.lastActiveSlotId);
      if (isPlainObject(parsed.slots)) {
        for (const id of SLOT_IDS) {
          const entry = parsed.slots[String(id)] || parsed.slots[id];
          if (isPlainObject(entry)) {
            base.slots[id] = entry.empty === false ? { ...emptySlotMeta(id), ...entry, slotId: id, empty: false } : emptySlotMeta(id);
          }
        }
      }
      return base;
    } catch {
      return defaultMetaIndex();
    }
  }

  function writeMetaIndex(meta) {
    try {
      backend.setItem(META_KEY, JSON.stringify(meta));
      return true;
    } catch {
      return false;
    }
  }

  function loadSlot(slotId) {
    const id = normalizeSlotId(slotId);
    if (!id) return null;
    try {
      const raw = backend.getItem(SLOT_KEYS[id]);
      if (!raw) return null;
      const parsedRes = safeParseJson(raw);
      if (!parsedRes.ok) return null;
      const valid = validateSavePayload(parsedRes.value);
      if (!valid.ok) return null;
      return { ...parsedRes.value, slotId: id };
    } catch {
      return null;
    }
  }

  function saveSlot(slotId, state) {
    const id = normalizeSlotId(slotId);
    if (!id || !isPlainObject(state)) return false;
    try {
      const now = Date.now();
      const createdAt = Number.isFinite(state.createdAt) ? state.createdAt : now;
      const payload = {
        ...state,
        slotId: id,
        agencyName: sanitizeAgencyName(state.agencyName),
        mode: state.mode === 'sandbox' ? 'sandbox' : 'campaign',
        missionPatch: sanitizeMissionPatch(state.missionPatch),
        createdAt,
        lastSavedAt: now,
        lastRealTime: now,
        pendingEvents: [],
      };
      const serialized = JSON.stringify(payload);
      if (serialized.length > MAX_JSON_BYTES) return false;
      backend.setItem(SLOT_KEYS[id], serialized);

      const meta = readMetaIndex();
      meta.slots[id] = extractSlotMeta(id, payload);
      meta.lastActiveSlotId = id;
      writeMetaIndex(meta);
      return true;
    } catch {
      return false;
    }
  }

  function deleteSlot(slotId) {
    const id = normalizeSlotId(slotId);
    if (!id) return false;
    try {
      backend.removeItem(SLOT_KEYS[id]);
      const meta = readMetaIndex();
      meta.slots[id] = emptySlotMeta(id);
      if (meta.lastActiveSlotId === id) {
        meta.lastActiveSlotId = null;
      }
      writeMetaIndex(meta);
      return true;
    } catch {
      return false;
    }
  }

  function listSlots() {
    const meta = readMetaIndex();
    let dirty = false;
    const out = [];

    for (const id of SLOT_IDS) {
      let raw = null;
      try {
        raw = backend.getItem(SLOT_KEYS[id]);
      } catch {
        raw = null;
      }

      if (!raw) {
        const empty = emptySlotMeta(id);
        if (!meta.slots[id] || meta.slots[id].empty === false) {
          meta.slots[id] = empty;
          dirty = true;
        }
        out.push(empty);
        continue;
      }

      const parsedRes = safeParseJson(raw);
      if (!parsedRes.ok || !validateSavePayload(parsedRes.value).ok) {
        const empty = emptySlotMeta(id);
        if (!meta.slots[id] || meta.slots[id].empty === false) {
          meta.slots[id] = empty;
          dirty = true;
        }
        out.push(empty);
        continue;
      }

      const rebuilt = extractSlotMeta(id, parsedRes.value);
      const cached = meta.slots[id];
      if (
        !cached ||
        cached.empty !== false ||
        cached.agencyName !== rebuilt.agencyName ||
        cached.mode !== rebuilt.mode ||
        cached.day !== rebuilt.day ||
        cached.credits !== rebuilt.credits ||
        cached.era !== rebuilt.era ||
        cached.lastSavedAt !== rebuilt.lastSavedAt
      ) {
        meta.slots[id] = rebuilt;
        dirty = true;
      }
      out.push(rebuilt);
    }

    if (dirty) {
      writeMetaIndex(meta);
    }
    return out;
  }

  function getLastActiveSlotId() {
    const meta = readMetaIndex();
    return normalizeSlotId(meta.lastActiveSlotId);
  }

  function setLastActiveSlotId(slotId) {
    const normalized = slotId === null ? null : normalizeSlotId(slotId);
    if (slotId !== null && !normalized) return false;
    const meta = readMetaIndex();
    meta.lastActiveSlotId = normalized;
    return writeMetaIndex(meta);
  }

  function detectLegacySave() {
    try {
      const raw = backend.getItem(LEGACY_SAVE_KEY);
      if (!raw) return false;
      const parsedRes = safeParseJson(raw);
      if (!parsedRes.ok) return false;
      return validateSavePayload(parsedRes.value).ok;
    } catch {
      return false;
    }
  }

  function exportLegacySaveJson() {
    if (!detectLegacySave()) return null;
    try {
      return backend.getItem(LEGACY_SAVE_KEY);
    } catch {
      return null;
    }
  }

  function exportSlotJson(slotId) {
    const data = loadSlot(slotId);
    if (!data) return null;
    try {
      return JSON.stringify({ ...data, pendingEvents: [] }, null, 2);
    } catch {
      return null;
    }
  }

  function importSlotJson(slotId, jsonStr) {
    const id = normalizeSlotId(slotId);
    if (!id) {
      return { ok: false, error: 'Invalid save slot ID (must be 1, 2, or 3).' };
    }
    if (typeof jsonStr !== 'string' || jsonStr.trim().length === 0) {
      return { ok: false, error: 'Save JSON string is empty.' };
    }
    if (jsonStr.length > MAX_JSON_BYTES) {
      return { ok: false, error: 'Save JSON exceeds maximum allowed size.' };
    }
    const parsedRes = safeParseJson(jsonStr);
    if (!parsedRes.ok) {
      return { ok: false, error: parsedRes.error };
    }
    const valid = validateSavePayload(parsedRes.value);
    if (!valid.ok) {
      return { ok: false, error: valid.error };
    }

    const now = Date.now();
    const sanitized = {
      ...parsedRes.value,
      slotId: id,
      agencyName: sanitizeAgencyName(parsedRes.value.agencyName),
      mode: parsedRes.value.mode === 'sandbox' ? 'sandbox' : 'campaign',
      missionPatch: sanitizeMissionPatch(parsedRes.value.missionPatch),
      createdAt: Number.isFinite(parsedRes.value.createdAt) ? parsedRes.value.createdAt : now,
      lastSavedAt: now,
      lastRealTime: now,
      pendingEvents: [],
    };
    const saved = saveSlot(id, sanitized);
    if (!saved) {
      return { ok: false, error: 'Storage backend failed to persist imported slot.' };
    }
    return {
      ok: true,
      slotId: id,
      state: sanitized,
      meta: extractSlotMeta(id, sanitized),
    };
  }

  return {
    listSlots,
    loadSlot,
    saveSlot,
    deleteSlot,
    getLastActiveSlotId,
    setLastActiveSlotId,
    detectLegacySave,
    exportLegacySaveJson,
    exportSlotJson,
    importSlotJson,
  };
}

const defaultAdapter = createStorageAdapter();

export function listSlots() { return defaultAdapter.listSlots(); }
export function loadSlot(slotId) { return defaultAdapter.loadSlot(slotId); }
export function saveSlot(slotId, state) { return defaultAdapter.saveSlot(slotId, state); }
export function deleteSlot(slotId) { return defaultAdapter.deleteSlot(slotId); }
export function getLastActiveSlotId() { return defaultAdapter.getLastActiveSlotId(); }
export function setLastActiveSlotId(slotId) { return defaultAdapter.setLastActiveSlotId(slotId); }
export function detectLegacySave() { return defaultAdapter.detectLegacySave(); }
export function exportLegacySaveJson() { return defaultAdapter.exportLegacySaveJson(); }
export function exportSlotJson(slotId) { return defaultAdapter.exportSlotJson(slotId); }
export function importSlotJson(slotId, jsonStr) { return defaultAdapter.importSlotJson(slotId, jsonStr); }
