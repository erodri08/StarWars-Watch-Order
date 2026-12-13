// app-state.js — the visitor's personal data, kept in localStorage.
//
// Content comes from the database; this only holds what belongs to the
// visitor. Everything lives under one key:
//
//   {
//     activeWatchthroughId,
//     defaultSettings,              // used when no watchthrough is selected
//     columns,                      // list columns shown (same for every watchthrough)
//     watchthroughs: [{ id, name, watched, created, saved, settings }]
//   }
//
// "settings" = { filters, customOrder, hiddenIds }. Each watchthrough has its
// own, so every watchthrough remembers its own filters, hidden entries and order.

const STORAGE_KEY = 'swwo:list';

export function defaultFilters() {
  return {
    order: 'chronological',
    vitality: [],
    quality: [],
    type: [],
    eras: ['george_lucas', 'post_george'],
    tags: [],
    tagMode: 'all',          // 'all' = entries with every selected tag, 'any' = with at least one
    excludedProjects: [],
  };
}

export function defaultSettings() {
  return { filters: defaultFilters(), customOrder: [], hiddenIds: [] };
}

const asArray = v => (Array.isArray(v) ? v : []);

/** Fills in anything missing, so saved data always has the current shape. */
export function normalizeSettings(raw) {
  const base = defaultSettings();
  if (!raw || typeof raw !== 'object') return base;
  const filters = { ...base.filters, ...(raw.filters || {}) };
  for (const key of ['vitality', 'quality', 'type', 'eras', 'tags', 'excludedProjects']) filters[key] = asArray(filters[key]);
  if (filters.tagMode !== 'any') filters.tagMode = 'all';
  return { filters, customOrder: asArray(raw.customOrder), hiddenIds: asArray(raw.hiddenIds) };
}

export function copySettings(settings) {
  return normalizeSettings(JSON.parse(JSON.stringify(settings)));
}

function normalizeState(raw) {
  return {
    activeWatchthroughId: raw?.activeWatchthroughId ?? null,
    defaultSettings: normalizeSettings(raw?.defaultSettings),
    columns: Array.isArray(raw?.columns) ? raw.columns : null,   // null = all columns
    watchthroughs: asArray(raw?.watchthroughs).map(w => ({ ...w, settings: normalizeSettings(w.settings) })),
  };
}

export class AppStateStore {
  load() {
    try {
      return normalizeState(JSON.parse(localStorage.getItem(STORAGE_KEY)));
    } catch {
      return normalizeState(null);
    }
  }

  save(state) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }
}

/** Backup text for the Backup dialog. */
export function exportBackup(state) {
  return { app: 'star-wars-watch-order', exported: new Date().toISOString(), state };
}

/** Reads a backup made by exportBackup. */
export function importBackup(data) {
  if (!data?.state || typeof data.state !== 'object') throw new Error('Unrecognised backup format');
  return normalizeState(data.state);
}
