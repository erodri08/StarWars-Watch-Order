// entries.js — pure functions for sorting, filtering and describing entries.

export const VITALITY_OPTIONS = [
  { value: 'vital', label: 'Vital', chipClass: 'active-vital' },
  { value: 'skippable', label: 'Non-Essential', chipClass: 'active-skippable' },
];

export const QUALITY_OPTIONS = [
  { value: 'great', label: 'Great', chipClass: 'active-great' },
  { value: 'good', label: 'Good', chipClass: 'active-good' },
  { value: 'meh', label: 'Meh', chipClass: 'active-meh' },
  { value: 'bad', label: 'Bad', chipClass: 'active-bad' },
];

export const TYPE_OPTIONS = [
  { value: 'movie', label: 'Movie', chipClass: 'active-movie' },
  { value: 'tv', label: 'TV', chipClass: 'active-tv' },
  { value: 'game', label: 'Game', chipClass: 'active-game' },
];

export const ERA_OPTIONS = [
  { value: 'george_lucas', label: 'George Lucas', chipClass: 'active-post' },
  { value: 'post_george', label: 'Post-George', chipClass: 'active-post' },
];

export const PROJECT_KINDS = [
  { value: 'series', label: 'Series' },
  { value: 'film', label: 'Films' },
  { value: 'game', label: 'Games' },
];

export const SORT_ORDERS = [
  { value: 'chronological', label: 'Chronological' },
  { value: 'release', label: 'Release' },
  { value: 'custom', label: 'Custom' },
];

/** Release dates are 'YYYY-MM-DD' strings, so they sort as text; undated entries go last. */
const releaseKey = entry => entry.release_date || '9999';

/** Friendly label for an episode code: '216' → '2x16'. */
export function formatEpisodeCode(code) {
  const s = String(code || '');
  return s.length === 3 ? `${s[0]}x${s.slice(1)}` : s;
}

/** Distinct values of a field, in first-seen order, ignoring null/empty. */
export function distinct(entries, pick) {
  return [...new Set(entries.flatMap(e => [].concat(pick(e) ?? [])).filter(v => v !== null && v !== ''))];
}

/** True when the entry passes every active filter. */
export function matchesFilters(entry, filters) {
  if (filters.vitality.length && !filters.vitality.includes(entry.vitality)) return false;
  if (filters.quality.length && !filters.quality.includes(entry.quality)) return false;
  if (filters.type.length && !filters.type.includes(entry.type)) return false;
  if (filters.excludedProjects.includes(entry.project_id)) return false;
  if (entry.era && !filters.eras.includes(entry.era)) return false;
  if (filters.tags.length) {
    // 'all': the entry must have every selected tag. 'any': at least one of them.
    const has = t => entry.tags.includes(t);
    if (filters.tagMode === 'any' ? !filters.tags.some(has) : !filters.tags.every(has)) return false;
  }
  return true;
}

/** Returns a new array of entries in the requested order. */
export function sortEntries(entries, order, customOrder = []) {
  const list = [...entries];
  if (order === 'release') {
    return list.sort((a, b) => releaseKey(a).localeCompare(releaseKey(b)) || a.position - b.position);
  }
  if (order === 'custom') {
    const rank = new Map(customOrder.map((id, i) => [id, i]));
    return list.sort((a, b) => (rank.get(a.id) ?? Infinity) - (rank.get(b.id) ?? Infinity) || a.position - b.position);
  }
  return list.sort((a, b) => a.position - b.position);
}
