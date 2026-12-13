// content-api.js — read-only access to site content in Supabase.
//
// Uses Supabase's REST endpoint (PostgREST) directly with fetch, so the site
// needs no SDK or build step. Every query here is a SELECT; the database
// rejects writes from this key.

import { DATABASE, isDatabaseConfigured } from '../config.js';

export class ContentApiError extends Error {}

async function select(resource, params) {
  if (!isDatabaseConfigured()) {
    throw new ContentApiError('The database connection is not configured. Fill in js/config.js (see README.md).');
  }
  const url = new URL(`${DATABASE.url}/rest/v1/${resource}`);
  Object.entries(params).forEach(([k, v]) => url.searchParams.set(k, v));

  const headers = { apikey: DATABASE.key, Accept: 'application/json' };

  let response;
  try {
    response = await fetch(url, { headers });
  } catch (err) {
    throw new ContentApiError(`Could not reach the database (${err.message}).`);
  }
  if (!response.ok) {
    const detail = await response.text().catch(() => '');
    throw new ContentApiError(`Database request failed: ${response.status} ${detail}`);
  }
  return response.json();
}

/** Every series, film and game. */
export async function fetchProjects() {
  return select('projects', { select: 'id,title,kind,color' });
}

/** The whole list in default (chronological) order, with tags. */
export async function fetchEntries() {
  const rows = await select('entry_details', { select: '*', order: 'position.asc,id.asc' });
  return rows.map(row => ({ ...row, position: Number(row.position), tags: row.tags || [] }));
}
