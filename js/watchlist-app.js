// watchlist-app.js — the controller for the site's single list.
//
// Content (projects, entries) is loaded read-only from the database. The
// visitor's data is kept in localStorage via AppStateStore. Settings (filters,
// hidden entries, custom order) belong to the selected watchthrough, or to
// `defaultSettings` when none is selected.

import { fetchProjects, fetchEntries } from './api/content-api.js';
import { escapeHtml, downloadText } from './lib/html.js';
import { readableTextColor } from './lib/colors.js';
import {
  VITALITY_OPTIONS, QUALITY_OPTIONS, TYPE_OPTIONS, ERA_OPTIONS, SORT_ORDERS,
  distinct, matchesFilters, sortEntries,
} from './lib/entries.js';
import { AppStateStore, copySettings, exportBackup, importBackup } from './state/app-state.js';
import { WatchthroughList } from './state/watchthroughs.js';
import {
  renderChipPanel, renderTagsPanel, renderTagChips, renderProjectsPanel,
  renderWatchthroughBar, renderEntryRow, renderEntryDetails,
  renderListHeader, renderColumnMenu, listGridTemplate, LIST_COLUMNS, DEFAULT_COLUMNS,
} from './ui/components.js';
import { Dialog } from './ui/dialog.js';

export class WatchlistApp {
  constructor() {
    this.store = new AppStateStore();

    // Content from the database.
    this.projects = [];          // sorted: by kind, then by first appearance in the list
    this.projectsById = new Map();
    this.entries = [];

    // Visitor data.
    this.defaultSettings = null;
    this.columns = [...DEFAULT_COLUMNS];   // which list columns are shown
    this.watchthroughs = new WatchthroughList();

    // UI-only state (not saved).
    this.selectedIds = new Set();
    this.tagsExpanded = false;
    this.projectsExpanded = false;
    this.columnMenuOpen = false;
    this.tagSearch = '';

    this.els = {
      app: document.getElementById('app'),
      saved: document.getElementById('saveIndicator'),
    };
    this.dialog = new Dialog(document.getElementById('dialog'));
  }

  // ---------------------------------------------------------------------------
  // Startup
  // ---------------------------------------------------------------------------

  async init() {
    this.bindEvents();
    try {
      const [projects, entries] = await Promise.all([fetchProjects(), fetchEntries()]);
      this.entries = entries;
      this.setProjects(projects);
    } catch (err) {
      console.error(err);
      this.renderError(err.message);
      return;
    }
    this.applyState(this.store.load());
    this.render();
  }

  setProjects(projects) {
    const firstPosition = new Map();
    this.entries.forEach(e => { if (!firstPosition.has(e.project_id)) firstPosition.set(e.project_id, e.position); });
    const kindOrder = { series: 0, film: 1, game: 2 };
    // `textColor`: the project's colour, lightened if needed so text in it stays readable.
    projects = projects.map(p => ({ ...p, textColor: readableTextColor(p.color) }));
    this.projects = [...projects].sort((a, b) =>
      kindOrder[a.kind] - kindOrder[b.kind] || (firstPosition.get(a.id) ?? Infinity) - (firstPosition.get(b.id) ?? Infinity));
    this.projectsById = new Map(projects.map(p => [p.id, p]));
  }

  applyState(state) {
    this.defaultSettings = state.defaultSettings;
    this.columns = state.columns ? DEFAULT_COLUMNS.filter(id => state.columns.includes(id)) : [...DEFAULT_COLUMNS];
    this.watchthroughs = new WatchthroughList(state.watchthroughs, state.activeWatchthroughId);
    this.selectedIds.clear();
  }

  renderError(message) {
    this.els.app.innerHTML = `
      <div class="empty-state empty-state--error">
        <strong>Couldn't load the list.</strong><br />${escapeHtml(message)}
      </div>`;
  }

  // ---------------------------------------------------------------------------
  // Persistence
  // ---------------------------------------------------------------------------

  currentState() {
    return {
      activeWatchthroughId: this.watchthroughs.activeId,
      defaultSettings: this.defaultSettings,
      columns: this.columns,
      watchthroughs: this.watchthroughs.items.map(w => w.toJSON()),
    };
  }

  save() {
    this.store.save(this.currentState());
    this.flashSaved();
  }

  flashSaved() {
    const el = this.els.saved;
    el.classList.add('show');
    clearTimeout(this.savedTimer);
    this.savedTimer = setTimeout(() => el.classList.remove('show'), 1400);
  }

  // ---------------------------------------------------------------------------
  // Derived data
  // ---------------------------------------------------------------------------

  /** Filters, hidden entries and custom order of the selected watchthrough (or the defaults). */
  get settings() {
    return this.watchthroughs.active?.settings ?? this.defaultSettings;
  }

  get filters() {
    return this.settings.filters;
  }

  get hiddenIds() {
    return new Set(this.settings.hiddenIds);
  }

  /** The custom order, completed with any entries it doesn't mention yet. */
  effectiveCustomOrder() {
    const known = new Set(this.entries.map(e => e.id));
    const order = this.settings.customOrder.filter(id => known.has(id));
    const inOrder = new Set(order);
    this.entries.forEach(e => { if (!inOrder.has(e.id)) order.push(e.id); });
    return order;
  }

  visibleEntries() {
    const hidden = this.hiddenIds;
    const shown = this.entries.filter(e => !hidden.has(e.id) && matchesFilters(e, this.filters));
    return sortEntries(shown, this.filters.order, this.effectiveCustomOrder());
  }

  /** Hidden entries, still respecting the project filter (a left-out project stays out of sight). */
  hiddenEntries() {
    const hidden = this.hiddenIds;
    const excluded = new Set(this.filters.excludedProjects);
    return sortEntries(this.entries.filter(e => hidden.has(e.id) && !excluded.has(e.project_id)),
      this.filters.order, this.effectiveCustomOrder());
  }

  allTags() {
    return distinct(this.entries, e => e.tags).sort();
  }

  isWatched(id) {
    return !!this.watchthroughs.active?.isWatched(id);
  }

  // ---------------------------------------------------------------------------
  // Rendering
  // ---------------------------------------------------------------------------

  render() {
    const visible = this.visibleEntries();
    const hidden = this.hiddenEntries();
    const isCustom = this.filters.order === 'custom';
    const wt = this.watchthroughs.active;
    const row = (e, i, mode, watched, selected) => renderEntryRow(e, {
      number: i + 1, watched, selected, mode, project: this.projectsById.get(e.project_id), columnIds: this.columns,
    });
    const grid = draggable => `style="--list-columns: ${listGridTemplate(this.columns, draggable)}"`;

    this.els.app.innerHTML = `
      ${renderWatchthroughBar({
        watchthroughs: this.watchthroughs.items,
        activeId: this.watchthroughs.activeId,
        watchedCount: wt ? wt.countWatched(visible.map(e => e.id)) : 0,
        total: visible.length,
      })}
      <p class="settings-owner">${wt
        ? `Filters below are saved with <strong>${escapeHtml(wt.name)}</strong>.`
        : 'No watchthrough selected — filters below are your default settings.'}</p>
      ${this.renderFilters()}
      ${this.renderToolbar(visible.length)}
      <div class="items-list" id="itemsList" ${grid(isCustom)}>
        ${visible.length ? renderListHeader(this.columns, isCustom) : ''}
        ${visible.length
          ? visible.map((e, i) => row(e, i, isCustom ? 'draggable' : 'normal', this.isWatched(e.id), this.selectedIds.has(e.id))).join('')
          : '<div class="empty-state">No entries match the current filters</div>'}
      </div>
      ${hidden.length ? `
        <section class="hidden-section">
          <div class="hidden-section-header">
            <h2 class="hidden-section-title">◈ Hidden from Watchthrough</h2>
            <span class="hidden-section-count">${hidden.length} entr${hidden.length === 1 ? 'y' : 'ies'}</span>
          </div>
          <div class="items-list" ${grid(false)}>
            ${renderListHeader(this.columns, false)}
            ${hidden.map((e, i) => row(e, i, 'hidden', false, false)).join('')}
          </div>
        </section>` : ''}`;

    if (isCustom) this.bindDragAndDrop();
  }

  renderFilters() {
    const f = this.filters;
    const tags = this.allTags();
    const panels = [
      renderChipPanel({
        title: 'Sort Order', action: 'set-order', active: [f.order],
        options: SORT_ORDERS.map(o => ({ ...o, chipClass: 'active-order' })),
      }),
      renderChipPanel({ title: 'Vitality', action: 'toggle-filter', filter: 'vitality', options: VITALITY_OPTIONS, active: f.vitality }),
      renderChipPanel({ title: 'Quality', action: 'toggle-filter', filter: 'quality', options: QUALITY_OPTIONS, active: f.quality }),
      renderChipPanel({ title: 'Type', action: 'toggle-filter', filter: 'type', options: TYPE_OPTIONS, active: f.type }),
      renderChipPanel({ title: 'Era', action: 'toggle-filter', filter: 'eras', options: ERA_OPTIONS, active: f.eras }),
      renderProjectsPanel({ projects: this.projects, excluded: f.excludedProjects, expanded: this.projectsExpanded }),
    ];
    if (tags.length) {
      panels.push(renderTagsPanel({ tags, activeTags: f.tags, tagMode: f.tagMode, expanded: this.tagsExpanded, search: this.tagSearch }));
    }
    return `<div class="filters">${panels.join('')}</div>`;
  }

  renderToolbar(count) {
    const isCustom = this.filters.order === 'custom';
    const sel = this.selectedIds.size;
    return `
      <div class="top-actions">
        ${isCustom && sel ? `
          <span class="multi-sel-info">${sel} selected</span>
          <button class="btn" data-action="move-selected" data-value="up">▲ Move Up</button>
          <button class="btn" data-action="move-selected" data-value="down">▼ Move Down</button>
          <button class="btn danger" data-action="clear-selection">✕ Clear</button>` : ''}
        <span class="entry-count">${count} entr${count === 1 ? 'y' : 'ies'}</span>
        ${renderColumnMenu(this.columns, this.columnMenuOpen)}
      </div>
      ${isCustom ? `
        <div class="custom-order-hint">
          <span>⠿ DRAG TO REORDER — OR CTRL/⌘/SHIFT-CLICK ROWS AND USE ▲ ▼</span>
          <span class="hint-seed-label">RESET TO:</span>
          <button class="btn hint-seed-btn" data-action="reset-custom-order" data-value="chronological">Chronological</button>
          <button class="btn hint-seed-btn" data-action="reset-custom-order" data-value="release">Release</button>
        </div>` : ''}`;
  }

  // ---------------------------------------------------------------------------
  // Events
  // ---------------------------------------------------------------------------

  bindEvents() {
    document.addEventListener('click', e => {
      // Clicking anywhere outside the Columns menu closes it.
      if (this.columnMenuOpen && !e.target.closest('.column-menu')) {
        this.columnMenuOpen = false;
        this.render();
      }
      const el = e.target.closest('[data-action]');
      if (!el || el.tagName === 'SELECT' || el.tagName === 'INPUT') return;
      this.handleAction(el.dataset.action, el, e);
    });
    document.addEventListener('change', e => {
      if (e.target.dataset.action === 'select-watchthrough') this.selectWatchthrough(e.target.value);
    });
    document.addEventListener('input', e => {
      if (e.target.dataset.action === 'search-tags') this.updateTagSearch(e.target.value);
    });
    document.addEventListener('submit', e => {
      if (e.target.id === 'newWatchthroughForm') {
        e.preventDefault();
        this.createWatchthrough(e.target.elements.name.value);
      }
    });
  }

  handleAction(action, el, event) {
    const { value, filter, id } = el.dataset;
    switch (action) {
      case 'row': return this.handleRowClick(id, event);
      case 'toggle-hidden': return this.toggleHidden(id);
      case 'show-info': return this.openEntryDetails(id);
      case 'filter-by-tag': return this.filterByTag(value);
      case 'toggle-filter': return this.toggleFilter(filter, value);
      case 'set-order': return this.setOrder(value);
      case 'toggle-tags': this.tagsExpanded = !this.tagsExpanded; return this.render();
      case 'toggle-projects': this.projectsExpanded = !this.projectsExpanded; return this.render();
      case 'toggle-project': return this.toggleProject(value);
      case 'set-tag-mode': return this.setTagMode(value);
      case 'toggle-column-menu': this.columnMenuOpen = !this.columnMenuOpen; return this.render();
      case 'toggle-column': return this.toggleColumn(value);
      case 'reset-columns': return this.setColumns(DEFAULT_COLUMNS);
      case 'projects-all': return this.setExcludedProjects([]);
      case 'projects-none': return this.setExcludedProjects(this.projects.map(p => p.id));
      case 'new-watchthrough': return this.openNewWatchthroughDialog();
      case 'delete-watchthrough': return this.deleteActiveWatchthrough();
      case 'export-list': return this.exportWatchlist();
      case 'move-selected': return this.moveSelected(value);
      case 'clear-selection': this.selectedIds.clear(); return this.render();
      case 'reset-custom-order': return this.resetCustomOrder(value);
      case 'open-backup': return this.openBackupDialog();
      case 'copy-backup': return this.copyBackup();
      case 'import-backup': return this.restoreBackup();
      case 'close-dialog': return this.dialog.close();
      default: return undefined;
    }
  }

  handleRowClick(id, event) {
    if (event.target.closest('.drag-handle')) return;
    if (this.filters.order === 'custom' && (event.ctrlKey || event.metaKey || event.shiftKey)) {
      if (this.selectedIds.has(id)) this.selectedIds.delete(id); else this.selectedIds.add(id);
      this.render();
      return;
    }
    const wt = this.watchthroughs.active;
    if (!wt) {
      alert('Create or select a watchthrough first!');
      return;
    }
    wt.toggle(id);
    this.save();
    this.render();
  }

  // ---------------------------------------------------------------------------
  // Filters & ordering (all saved in the current settings)
  // ---------------------------------------------------------------------------

  toggleFilter(category, value) {
    const list = this.filters[category];
    const i = list.indexOf(value);
    if (i >= 0) list.splice(i, 1); else list.push(value);
    this.save();
    this.render();
  }

  toggleProject(projectId) {
    this.toggleFilter('excludedProjects', projectId);
  }

  setExcludedProjects(ids) {
    this.filters.excludedProjects = [...ids];
    this.save();
    this.render();
  }

  // ---------------------------------------------------------------------------
  // Columns (a display preference, shared by all watchthroughs)
  // ---------------------------------------------------------------------------

  toggleColumn(id) {
    const on = this.columns.includes(id);
    this.setColumns(on ? this.columns.filter(c => c !== id) : [...this.columns, id]);
  }

  setColumns(ids) {
    this.columns = LIST_COLUMNS.map(c => c.id).filter(id => ids.includes(id));
    this.save();
    this.render();
  }

  /** 'all': entries must have every selected tag; 'any': at least one. */
  setTagMode(mode) {
    this.filters.tagMode = mode === 'any' ? 'any' : 'all';
    this.save();
    this.render();
  }

  setOrder(order) {
    this.filters.order = order;
    this.selectedIds.clear();
    this.save();
    this.render();
  }

  /** Updates only the chip list so the search box keeps focus while typing. */
  updateTagSearch(value) {
    this.tagSearch = value;
    const chips = document.getElementById('tagChips');
    if (chips) chips.innerHTML = renderTagChips(this.allTags(), this.filters.tags, value);
  }

  /** Shows an entry's details (read-only; content is edited in the database). */
  openEntryDetails(id) {
    const entry = this.entries.find(e => e.id === id);
    if (!entry) return;
    this.dialog.open(entry.title, renderEntryDetails(entry, {
      project: this.projectsById.get(entry.project_id),
      watched: this.isWatched(id),
      hasWatchthrough: !!this.watchthroughs.active,
      hidden: this.hiddenIds.has(id),
      activeTags: this.filters.tags,
    }));
  }

  /** From the details dialog: show only entries with this tag. */
  filterByTag(tag) {
    this.filters.tags = [tag];
    this.tagsExpanded = true;
    this.dialog.close();
    this.save();
    this.render();
  }

  toggleHidden(id) {
    const hidden = this.hiddenIds;
    if (hidden.has(id)) hidden.delete(id); else hidden.add(id);
    this.settings.hiddenIds = [...hidden];
    this.selectedIds.delete(id);
    this.save();
    this.render();
  }

  resetCustomOrder(basis) {
    const label = basis === 'release' ? 'release date' : 'chronological';
    if (!confirm(`Reset your custom order to ${label} order? This will overwrite your current arrangement.`)) return;
    this.settings.customOrder = sortEntries(this.entries, basis).map(e => e.id);
    this.selectedIds.clear();
    this.save();
    this.render();
  }

  /** Writes a new order for the visible entries back into the full custom order,
   *  leaving filtered-out and hidden entries in their existing slots. */
  applyVisibleOrder(visibleIds) {
    const visibleSet = new Set(visibleIds);
    let next = 0;
    this.settings.customOrder = this.effectiveCustomOrder().map(id => (visibleSet.has(id) ? visibleIds[next++] : id));
    this.save();
    this.render();
  }

  moveSelected(direction) {
    const ids = this.visibleEntries().map(e => e.id);
    const sel = this.selectedIds;
    if (!sel.size) return;
    if (direction === 'up') {
      if (sel.has(ids[0])) return;
      for (let i = 1; i < ids.length; i++) {
        if (sel.has(ids[i]) && !sel.has(ids[i - 1])) [ids[i - 1], ids[i]] = [ids[i], ids[i - 1]];
      }
    } else {
      if (sel.has(ids[ids.length - 1])) return;
      for (let i = ids.length - 2; i >= 0; i--) {
        if (sel.has(ids[i]) && !sel.has(ids[i + 1])) [ids[i], ids[i + 1]] = [ids[i + 1], ids[i]];
      }
    }
    this.applyVisibleOrder(ids);
  }

  bindDragAndDrop() {
    const list = document.getElementById('itemsList');
    let dragged = null;
    const clearMarkers = () => list.querySelectorAll('.drag-over').forEach(r => r.classList.remove('drag-over'));

    list.querySelectorAll('.item-row.draggable').forEach(row => {
      row.addEventListener('dragstart', () => {
        dragged = row;
        requestAnimationFrame(() => row.classList.add('dragging'));
      });
      row.addEventListener('dragend', () => {
        row.classList.remove('dragging');
        clearMarkers();
      });
      row.addEventListener('dragover', e => {
        e.preventDefault();
        if (row === dragged) return;
        clearMarkers();
        row.classList.add('drag-over');
      });
      row.addEventListener('drop', e => {
        e.preventDefault();
        if (!dragged || dragged === row) return;
        const ids = [...list.querySelectorAll('.item-row[data-id]')].map(r => r.dataset.id);
        // Dragging down drops after the target row; dragging up drops before it.
        const from = ids.indexOf(dragged.dataset.id);
        const to = ids.indexOf(row.dataset.id);
        ids.splice(from, 1);
        ids.splice(to, 0, dragged.dataset.id);
        this.applyVisibleOrder(ids);
      });
    });
  }

  // ---------------------------------------------------------------------------
  // Watchthroughs
  // ---------------------------------------------------------------------------

  selectWatchthrough(id) {
    this.watchthroughs.select(id);
    this.selectedIds.clear();
    this.save();
    this.render();
  }

  openNewWatchthroughDialog() {
    this.dialog.open('New Watchthrough', `
      <form id="newWatchthroughForm">
        <div class="form-group">
          <label class="form-label" for="wtName">Watchthrough Name</label>
          <input class="form-input" id="wtName" name="name" required autofocus placeholder="e.g. First Watch 2026" />
        </div>
        <p class="dialog-note">It starts with your current filters, hidden entries and order. Changes after that are saved with this watchthrough only.</p>
        <div class="modal-actions">
          <button class="btn primary" type="submit">Create</button>
          <button class="btn" type="button" data-action="close-dialog">Cancel</button>
        </div>
      </form>`);
  }

  createWatchthrough(name) {
    if (!name.trim()) return;
    this.watchthroughs.create(name.trim(), copySettings(this.settings));
    this.selectedIds.clear();
    this.dialog.close();
    this.save();
    this.render();
  }

  deleteActiveWatchthrough() {
    if (!confirm('Delete this watchthrough? Its progress and filters will be lost.')) return;
    this.watchthroughs.deleteActive();
    this.save();
    this.render();
  }

  exportWatchlist() {
    const lines = this.visibleEntries().map(e => {
      const project = this.projectsById.get(e.project_id);
      return project?.kind === 'series' ? `${project.title} — ${e.title}` : e.title;
    });
    const name = (this.watchthroughs.active?.name || 'watchlist').replace(/[^\w-]+/g, '-').toLowerCase();
    downloadText(lines.join('\n'), `${name}.txt`);
  }

  // ---------------------------------------------------------------------------
  // Backup (personal data only)
  // ---------------------------------------------------------------------------

  openBackupDialog() {
    this.save();
    const json = JSON.stringify(exportBackup(this.currentState()), null, 2);
    this.dialog.open('Backup / Restore', `
      <p class="dialog-note">
        Your watchthroughs, progress and settings are saved in this browser. Copy this text
        somewhere safe, or paste a backup here and restore it.
      </p>
      <textarea class="backup-text" id="backupText" spellcheck="false">${escapeHtml(json)}</textarea>
      <div class="modal-actions">
        <button class="btn primary" data-action="copy-backup">Copy to Clipboard</button>
        <button class="btn success" data-action="import-backup">Restore from Above</button>
        <button class="btn" data-action="close-dialog">Close</button>
      </div>
      <p class="dialog-status" id="backupStatus" role="status"></p>`);
  }

  async copyBackup() {
    await navigator.clipboard.writeText(this.dialog.$('#backupText').value);
    this.dialog.$('#backupStatus').textContent = 'Copied!';
  }

  restoreBackup() {
    let state;
    try {
      state = importBackup(JSON.parse(this.dialog.$('#backupText').value));
    } catch {
      alert('That backup could not be read. Please check the text and try again.');
      return;
    }
    this.applyState(state);
    this.dialog.close();
    this.save();
    this.render();
  }
}
