# Star Wars Watchlist Maker

A site for building and tracking a custom Star Wars watch order.
Live at [erodri08.github.io/StarWars-Watch-Order](https://erodri08.github.io/StarWars-Watch-Order/).

- **Front end:** plain HTML, CSS and JavaScript modules, no build step, hosted on GitHub Pages.
- **Content:** a [Supabase](https://supabase.com) Postgres database. The site can only *read* it.
  Entries, episodes and tags are changed by developers in the database (see [docs/DATABASE.md](docs/DATABASE.md)).
- **Personal data:** watchthroughs, watched progress, filters, custom order and hidden entries
  are saved in each visitor's browser (localStorage). Each watchthrough keeps its own filters,
  hidden entries and custom order. **⇅ Backup** copies or restores them.

## The list

The site is a single page (`index.html`) with one list of everything: films, games and every
individual TV episode. Each entry belongs to a **project** (a series, film or game).

Features: chronological, release or custom drag-and-drop order; filters for vitality, quality,
type, era, tags and **projects** (leave out any show or film); named watchthroughs with progress,
each with its own saved filters; hiding entries; an info dialog per entry; and exporting the list
as text.

## Project structure

```
index.html                   the page
css/style.css                all styles
js/
├── main.js                  entry point
├── watchlist-app.js         the controller: loads content, renders, handles clicks
├── config.js                database URL + public key (production and local)
├── api/content-api.js       read-only queries against Supabase's REST API
├── lib/
│   ├── entries.js           sorting, filtering and formatting rules (pure functions)
│   └── html.js              escaping and small DOM helpers
├── state/
│   ├── app-state.js         a visitor's saved data, old-site conversion, backup/restore
│   └── watchthroughs.js     watchthrough model (progress + its own settings)
└── ui/
    ├── components.js        filter panels, watchthrough bar, entry rows (return HTML)
    └── dialog.js            the shared <dialog>
supabase/
├── config.jsonc             Supabase CLI config for the local database
├── migrations/              database schema (the source of truth for structure)
└── seed.sql                 content loaded into the local database
docs/DATABASE.md             how to edit content and change the schema
```

## Setup

You need [Node.js](https://nodejs.org) 20+ and, for a local database, [Docker Desktop](https://www.docker.com/products/docker-desktop/).

```bash
npm install
```

### 1. Create the production database (once)

1. Sign up at [supabase.com](https://supabase.com) and create a new project (the free plan is enough).
   Save the database password it asks for in your password manager.
2. Link this repo to the project. The project ref is the `xxxx` in `https://xxxx.supabase.co`,
   also shown under **Project Settings → General**:

   ```bash
   npx supabase login
   ```

   ```bash
   npm run db:link -- --project-ref YOUR-PROJECT-REF
   ```

3. Create the tables and load the current content:

   ```bash
   npm run db:push -- --include-seed
   ```

   `--include-seed` loads `supabase/seed.sql`. Only use it this first time: after that the
   live database is the source of truth for content.
4. `js/config.js` already holds this project's URL and **publishable** key. If you ever switch
   projects, copy the new ones from **Project Settings → API Keys**. The publishable key is
   meant to be public: the database only lets it read. **Never** put the `secret` /
   `service_role` key in the site.
5. Commit and push. GitHub Pages serves the site as before.

### 2. Run it locally

```bash
npm run db:start
```

```bash
npm run dev
```

Then open <http://localhost:5173>. `db:start` runs Postgres in Docker, applies every migration
and loads `seed.sql`. The site served from localhost uses this local database. Add `?db=production`
to the URL (`http://localhost:5173/?db=production`) to read the live
database instead. The local database dashboard (Studio) is at <http://127.0.0.1:54323>.
Stop the database with `npm run db:stop`.

## npm scripts

| Script | What it does |
|---|---|
| `npm run dev` | Serves the site at http://localhost:5173 |
| `npm run db:start` / `db:stop` | Starts or stops the local database |
| `npm run db:reset` | Rebuilds the local database from migrations + `seed.sql` |
| `npm run db:new-migration -- name` | Creates an empty migration file for a schema change |
| `npm run db:push` | Applies new migrations to the live database |
| `npm run db:pull-seed` | Copies the live content into `supabase/seed.sql` (a backup you can commit) |
| `npm run db:link` | Links the repo to your Supabase project |

## Editing content

Visitors can't edit content. Developers change it in the database.
**To add tags or fix ratings and other details as you watch, follow
[docs/EDITING-CONTENT.md](docs/EDITING-CONTENT.md)**, a step-by-step guide with copy-paste SQL. The quickest way is the Table
Editor or SQL Editor in the Supabase dashboard. See [docs/DATABASE.md](docs/DATABASE.md)
for the tables, ready-made SQL helpers (`admin.tag`, `admin.move_after`, …) and how to
add a new show or episode.
