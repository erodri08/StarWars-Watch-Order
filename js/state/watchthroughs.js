// watchthroughs.js — a visitor's named watchthroughs. Each one has its own
// watched progress and its own settings (filters, hidden entries, custom order).

import { normalizeSettings } from './app-state.js';

function newId() {
  return `wt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

export class Watchthrough {
  constructor({ id, name, watched = {}, created = null, saved = null, settings = null }) {
    this.id = id || newId();
    this.name = name;
    this.watched = { ...watched };
    this.created = created || new Date().toISOString();
    this.saved = saved || this.created;
    this.settings = normalizeSettings(settings);
  }

  isWatched(entryId) {
    return !!this.watched[entryId];
  }

  toggle(entryId) {
    if (this.watched[entryId]) delete this.watched[entryId];
    else this.watched[entryId] = true;
    this.saved = new Date().toISOString();
  }

  countWatched(entryIds) {
    return entryIds.filter(id => this.isWatched(id)).length;
  }

  toJSON() {
    const { id, name, watched, created, saved, settings } = this;
    return { id, name, watched, created, saved, settings };
  }
}

export class WatchthroughList {
  constructor(items = [], activeId = null) {
    this.items = items.map(w => new Watchthrough(w));
    this.activeId = this.items.some(w => w.id === activeId) ? activeId : null;
  }

  get active() {
    return this.items.find(w => w.id === this.activeId) || null;
  }

  select(id) {
    this.activeId = this.items.some(w => w.id === id) ? id : null;
  }

  /** Creates and selects a watchthrough starting from the given settings. */
  create(name, settings) {
    const wt = new Watchthrough({ name, settings });
    this.items.push(wt);
    this.activeId = wt.id;
    return wt;
  }

  deleteActive() {
    this.items = this.items.filter(w => w.id !== this.activeId);
    this.activeId = null;
  }
}
