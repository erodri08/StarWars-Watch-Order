// config.js — where the site reads its content from.
//
// The publishable (anon) key is safe to commit: the database only lets it
// READ content (see supabase/migrations). Never put the service_role /
// secret key in front-end code.

/** Production database: Supabase dashboard → Project Settings → API. */
const PRODUCTION = {
  url: 'https://gnpxofpxwuvzwtusjotv.supabase.co',
  key: 'sb_publishable_uGD4hUS0XBa7-eYT-HYWbw_k4BadDDG',
};

/** Local database started with `npm run db:start` (values from `npm run db:status`). */
const LOCAL = {
  url: 'http://127.0.0.1:54321',
  // The Supabase CLI's built-in default for every local project; not a secret.
  key: 'sb_publishable_ACJWlzQHlZjBrEguHvfOxg_3BJgxAaH',
};

const isLocalhost = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const forceProduction = new URLSearchParams(location.search).get('db') === 'production';

/** Pages served from localhost use the local database unless the URL has ?db=production. */
export const DATABASE = isLocalhost && !forceProduction ? LOCAL : PRODUCTION;

export const isDatabaseConfigured = () => !DATABASE.url.includes('YOUR-') && !DATABASE.key.includes('YOUR-');
