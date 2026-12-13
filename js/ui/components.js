// components.js — presentational pieces. Each function takes data and returns
// an HTML string; interactivity is wired by the page via data-action attributes.

import { escapeHtml, cx } from '../lib/html.js';
import {
  formatEpisodeCode, VITALITY_OPTIONS, QUALITY_OPTIONS, TYPE_OPTIONS, ERA_OPTIONS, PROJECT_KINDS,
} from '../lib/entries.js';

/** A titled panel of toggle chips. `options` items: { value, label, chipClass }. */
export function renderChipPanel({ title, options, active, action, filter = '' }) {
  return `
    <section class="panel">
      <h2 class="panel-title">${escapeHtml(title)}</h2>
      <div class="filter-chips">
        ${options.map(o => `
          <button class="${cx('chip', active.includes(o.value) && o.chipClass)}"
                  data-action="${action}" data-filter="${filter}" data-value="${escapeHtml(o.value)}"
                  aria-pressed="${active.includes(o.value)}">${escapeHtml(o.label)}</button>`).join('')}
      </div>
    </section>`;
}

export function renderTagChips(tags, activeTags, search) {
  const q = search.toLowerCase().trim();
  const visible = q ? tags.filter(t => t.includes(q)) : tags;
  if (!visible.length) return '<span class="muted-note">No tags match</span>';
  return visible.map(t => `
    <button class="${cx('chip', activeTags.includes(t) && 'active-tag')}"
            data-action="toggle-filter" data-filter="tags" data-value="${escapeHtml(t)}"
            aria-pressed="${activeTags.includes(t)}">${escapeHtml(t)}</button>`).join('');
}

export function renderTagsPanel({ tags, activeTags, tagMode, expanded, search }) {
  return `
    <section class="panel panel--full">
      <h2 class="panel-title panel-title--toggle">
        <button class="panel-toggle" data-action="toggle-tags" aria-expanded="${expanded}">
          Tags
          ${activeTags.length ? `<span class="panel-badge">${activeTags.length} active</span>` : ''}
          <span class="tag-collapse-btn">${expanded ? '▲ Collapse' : `▼ Show (${tags.length})`}</span>
        </button>
      </h2>
      ${expanded ? `
        <div class="tag-mode" role="group" aria-label="How selected tags combine">
          <span class="tag-mode-label">Show entries with</span>
          ${[['all', 'All selected tags'], ['any', 'Any selected tag']].map(([value, label]) => `
            <button class="${cx('chip', tagMode === value && 'active-order')}" data-action="set-tag-mode"
                    data-value="${value}" aria-pressed="${tagMode === value}">${label}</button>`).join('')}
        </div>
        <input class="form-input form-input--compact" id="tagSearch" type="search" placeholder="Search tags…"
               value="${escapeHtml(search)}" data-action="search-tags" aria-label="Search tags" />
        <div class="filter-chips" id="tagChips">${renderTagChips(tags, activeTags, search)}</div>` : ''}
    </section>`;
}

/** CSS variables for a project's colour: --project (exact) and --project-text (readable). */
const projectColorVars = p => `--project:${escapeHtml(p.color)};--project-text:${escapeHtml(p.textColor)}`;

/**
 * The Project filter: every series/film/game as a chip, grouped by kind.
 * A highlighted chip is shown; click it to leave that project out.
 */
export function renderProjectsPanel({ projects, excluded, expanded }) {
  const shown = projects.length - excluded.length;
  const groups = PROJECT_KINDS.map(kind => ({ ...kind, items: projects.filter(p => p.kind === kind.value) }))
    .filter(g => g.items.length);
  return `
    <section class="panel panel--full">
      <h2 class="panel-title panel-title--toggle">
        <button class="panel-toggle" data-action="toggle-projects" aria-expanded="${expanded}">
          Projects
          <span class="panel-badge">${shown} of ${projects.length} shown</span>
          <span class="tag-collapse-btn">${expanded ? '▲ Collapse' : '▼ Show'}</span>
        </button>
      </h2>
      ${expanded ? `
        <p class="muted-note project-hint">Highlighted projects are in your list. Click one to leave it out.</p>
        <div class="project-bulk">
          <button class="btn hint-seed-btn" data-action="projects-all">Show all</button>
          <button class="btn hint-seed-btn" data-action="projects-none">Hide all</button>
        </div>
        ${groups.map(g => `
          <div class="project-group">
            <h3 class="project-group-label">${g.label}</h3>
            <div class="filter-chips">
              ${g.items.map(p => {
                const on = !excluded.includes(p.id);
                const color = p.textColor ? `style="${projectColorVars(p)}"` : '';
                return `<button class="${cx('chip', 'project-chip', on && (p.textColor ? 'active-project' : 'active-order'))}"
                                ${color} data-action="toggle-project"
                                data-value="${escapeHtml(p.id)}" aria-pressed="${on}">${escapeHtml(p.title)}</button>`;
              }).join('')}
            </div>
          </div>`).join('')}` : ''}
    </section>`;
}

export function renderWatchthroughBar({ watchthroughs, activeId, watchedCount, total }) {
  const hasActive = !!activeId;
  const pct = total > 0 ? Math.round((watchedCount / total) * 100) : 0;
  return `
    <div class="watchthrough-bar">
      <label class="wt-label" for="wtSelect">Watchthrough:</label>
      <select class="wt-select" id="wtSelect" data-action="select-watchthrough">
        <option value="">— None —</option>
        ${watchthroughs.map(w => `
          <option value="${escapeHtml(w.id)}" ${w.id === activeId ? 'selected' : ''}>${escapeHtml(w.name)}</option>`).join('')}
      </select>
      <button class="btn primary" data-action="new-watchthrough">+ New</button>
      ${hasActive ? `
        <button class="btn danger" data-action="delete-watchthrough">Delete</button>
        <button class="btn success" data-action="export-list">↓ Export List</button>` : ''}
    </div>
    ${hasActive ? `
      <div class="progress">
        <div class="progress-text">${watchedCount} / ${total} watched — ${pct}%</div>
        <div class="progress-bar"><div class="progress-fill" style="width:${pct}%"></div></div>
      </div>` : ''}`;
}

// -----------------------------------------------------------------------------
// The list: columns, header and rows
// -----------------------------------------------------------------------------

/** Every column the list can show, in display order. Visitors pick which appear. */
export const LIST_COLUMNS = [
  { id: 'number', label: '#', width: '34px' },
  { id: 'project', label: 'Project', width: 'minmax(190px, 1.3fr)' },
  { id: 'title', label: 'Episode Title', width: 'minmax(160px, 1fr)' },
  { id: 'code', label: 'Episode', width: '74px' },
  { id: 'vitality', label: 'Vitality', width: '80px' },
  { id: 'type', label: 'Type', width: '64px' },
  { id: 'quality', label: 'Quality', width: '66px' },
  { id: 'era', label: 'Era', width: '40px' },
  { id: 'released', label: 'Released', width: 'max-content' },
  { id: 'setIn', label: 'Set In', width: 'max-content' },
];
export const DEFAULT_COLUMNS = LIST_COLUMNS.map(c => c.id);

const visibleColumns = ids => LIST_COLUMNS.filter(c => ids.includes(c.id));

/** CSS grid columns for a list: [drag handle] checkbox, chosen columns, buttons. */
export function listGridTemplate(columnIds, draggable) {
  return [draggable && '16px', '18px', ...visibleColumns(columnIds).map(c => c.width), 'auto'].filter(Boolean).join(' ');
}

export function renderListHeader(columnIds, draggable) {
  return `
    <div class="list-header" aria-hidden="true">
      ${draggable ? '<span></span>' : ''}<span></span>
      ${visibleColumns(columnIds).map(c => `<span class="col-${c.id}">${escapeHtml(c.label)}</span>`).join('')}
      <span></span>
    </div>`;
}

/** The "Columns" button and, when open, its menu of checkboxes. */
export function renderColumnMenu(columnIds, open) {
  return `
    <div class="column-menu">
      <button class="btn" data-action="toggle-column-menu" aria-expanded="${open}">☷ Columns</button>
      ${open ? `
        <div class="column-menu-list" role="menu">
          ${LIST_COLUMNS.map(c => {
            const on = columnIds.includes(c.id);
            return `<button class="column-menu-item" role="menuitemcheckbox" aria-checked="${on}"
                            data-action="toggle-column" data-value="${c.id}">
                      <span class="${cx('item-check', on && 'checked')}">${on ? '✓' : ''}</span>
                      ${escapeHtml(c.id === 'number' ? 'Number' : c.label)}
                    </button>`;
          }).join('')}
          <button class="column-menu-item column-menu-reset" data-action="reset-columns">Show all</button>
        </div>` : ''}
    </div>`;
}

function columnCell(column, entry, { number, project, watched, columnIds }) {
  const isSeries = project?.kind === 'series';
  const note = entry.notes ? `<span class="item-note">${escapeHtml(entry.notes)}</span>` : '';
  switch (column.id) {
    case 'number':
      return `<div class="item-num">${number}</div>`;
    case 'project':
      // Episodes: the show's name. Films and games: their own title.
      return `<div class="${cx('item-title', watched && 'watched-title')}">${escapeHtml(isSeries ? project.title : entry.title)}
                ${!isSeries && !columnIds.includes('title') ? note : ''}</div>`;
    case 'title': {
      // Films and games have no episode title, unless the Project column is hidden.
      const title = isSeries || !columnIds.includes('project') ? entry.title : '';
      return `<div class="${cx('item-episode', watched && 'watched-title')}">${escapeHtml(title)}${note}</div>`;
    }
    case 'code':
      return `<div class="${cx('item-code', watched && 'watched-title')}">${escapeHtml(formatEpisodeCode(entry.episode_code))}</div>`;
    case 'vitality':
      return `<div>${entry.vitality === 'vital' ? '<span class="badge badge-vital">Vital</span>'
        : entry.vitality === 'skippable' ? '<span class="badge badge-skip">Non-Ess.</span>' : ''}</div>`;
    case 'type':
      return `<div>${entry.type ? `<span class="badge badge-${escapeHtml(entry.type)}">${escapeHtml(entry.type)}</span>` : ''}</div>`;
    case 'quality':
      return `<div>${entry.quality ? `<span class="badge badge-${escapeHtml(entry.quality)}">${escapeHtml(entry.quality)}</span>` : ''}</div>`;
    case 'era':
      return `<div>${entry.era === 'george_lucas' ? '<span class="gl-tag" title="George Lucas era">GL</span>' : ''}</div>`;
    case 'released':
      return `<div class="item-year">${escapeHtml(entry.release_date)}</div>`;
    case 'setIn':
      return `<div class="item-set">${escapeHtml(entry.timeline_position)}</div>`;
    default:
      return '<div></div>';
  }
}

/**
 * One row of the list. `mode` is 'normal', 'draggable' (custom order) or
 * 'hidden' (in the "Hidden from Watchthrough" section). `columnIds` are the
 * columns the visitor chose to show.
 */
export function renderEntryRow(entry, { number, watched, selected, mode, project, columnIds }) {
  const isHidden = mode === 'hidden';
  const showWatched = watched && !isHidden;
  const ctx = { number, project, watched: showWatched, columnIds };
  const color = project?.textColor;

  return `
    <div class="${cx('item-row', color && 'has-project-color', showWatched && 'watched', mode === 'draggable' && 'draggable', selected && 'selected', isHidden && 'hidden-row')}"
         ${color ? `style="${projectColorVars(project)}"` : ''} data-id="${escapeHtml(entry.id)}" ${isHidden ? '' : 'data-action="row"'}
         ${mode === 'draggable' ? 'draggable="true"' : ''}>
      ${mode === 'draggable' ? '<span class="drag-handle" title="Drag to reorder">⠿</span>' : ''}
      <div class="${cx('item-check', showWatched && 'checked')}">${showWatched ? '✓' : ''}</div>
      ${visibleColumns(columnIds).map(c => columnCell(c, entry, ctx)).join('')}
      <div class="item-actions">
        <button class="${cx('item-hide-btn', isHidden && 'item-hide-btn--show')}" data-action="toggle-hidden" data-id="${escapeHtml(entry.id)}"
                title="${isHidden ? 'Add back to watchthrough' : 'Hide from watchthrough'}">${isHidden ? 'Show' : 'Hide'}</button>
        <button class="item-info-btn" data-action="show-info" data-id="${escapeHtml(entry.id)}" title="View details">Info</button>
      </div>
    </div>`;
}

/** Episode/vitality/type/quality badges, used in the details dialog. */
function entryBadges(entry) {
  const ctx = { columnIds: [] };
  const code = entry.episode_code ? `<span class="badge badge-ep">${escapeHtml(formatEpisodeCode(entry.episode_code))}</span>` : '';
  return code + ['vitality', 'type', 'quality']
    .map(id => columnCell({ id }, entry, ctx).replace(/^<div>|<\/div>$/g, '')).join('');
}

const labelOf = (options, value) => options.find(o => o.value === value)?.label;

/**
 * Read-only details for one entry, shown in the dialog. Tags are buttons
 * that filter the list by that tag.
 */
export function renderEntryDetails(entry, { project, watched, hasWatchthrough, hidden, activeTags }) {
  const rows = [
    ['Project', project?.title],
    ['Type', labelOf(TYPE_OPTIONS, entry.type)],
    ['Season', entry.season && (/^\d+$/.test(entry.season) ? `Season ${entry.season}` : entry.season)],
    ['Episode', entry.episode_code && formatEpisodeCode(entry.episode_code)],
    ['Released', entry.release_date],
    ['Set in', entry.timeline_position],
    ['Era', labelOf(ERA_OPTIONS, entry.era)],
    ['Vitality', labelOf(VITALITY_OPTIONS, entry.vitality)],
    ['Quality', labelOf(QUALITY_OPTIONS, entry.quality)],
    ['Notes', entry.notes],
    ['Status', [
      hasWatchthrough ? (watched ? 'Watched' : 'Not watched') : null,
      hidden ? 'Hidden from watchthrough' : null,
    ].filter(Boolean).join(' · ')],
  ].filter(([, value]) => value !== null && value !== undefined && value !== '');

  return `
    <div class="item-badges details-badges">${entryBadges(entry)}</div>
    <dl class="details-list">
      ${rows.map(([label, value]) => `<dt>${label}</dt><dd>${escapeHtml(value)}</dd>`).join('')}
    </dl>
    <h3 class="details-subtitle">Tags</h3>
    ${entry.tags.length ? `
      <p class="dialog-note">Click a tag to filter the list by it.</p>
      <div class="filter-chips">
        ${entry.tags.map(t => `
          <button class="${cx('chip', activeTags.includes(t) && 'active-tag')}" data-action="filter-by-tag" data-value="${escapeHtml(t)}"
                  aria-pressed="${activeTags.includes(t)}">${escapeHtml(t)}</button>`).join('')}
      </div>` : '<p class="muted-note">No tags yet.</p>'}
    <div class="modal-actions">
      <button class="btn" data-action="close-dialog">Close</button>
    </div>`;
}
