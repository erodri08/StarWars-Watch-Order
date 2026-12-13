# Database guide (developers)

All site content lives in a Supabase Postgres database. The website can only **read** it.
Developers change it through the Supabase dashboard or SQL.
For everyday tagging and editing while you watch, see the shorter
[EDITING-CONTENT.md](EDITING-CONTENT.md).

## Start here: the whole database in one picture

```
 projects               entries                    entry_tags           tags
 ──────────             ──────────────             ──────────           ──────────
 id  ◄───────────────── project_id
 title                  id  ◄───────────────────── entry_id
 kind, color            title                      tag_id  ──────────►  id
 (series/film/game)     position                                        (e.g. 'captain-rex')
                        vitality, quality, …
```

- **`entries`**: the list. One row per thing you can watch or play: a film, a game, or **one
  TV episode**. `position` is its place in the single chronological list.
- **`projects`**: what each entry belongs to: a series (`andor`, `the_clone_wars`…), a film
  (`a_new_hope`) or a game (`jedi_survivor`). Visitors can leave projects out with the
  **Projects** filter. To see one show, filter `entries` by `project_id`.
- **`tags`** + **`entry_tags`**: one shared set of tags, and which entries have them.

## Columns

Every column also has a description in the Supabase dashboard (hover the column in the Table Editor).

### `projects`

| Column | Meaning |
|---|---|
| `id` | Short id, e.g. `andor` |
| `title` | Name shown in the Projects filter and next to episode titles |
| `kind` | `series`, `film` or `game`. Groups the Projects filter |
| `color` | `#RRGGBB`. Colours the project's filter chip and tints its entries in the list. Text in very dark colours is lightened on screen so it stays readable; the tint and bar use the exact colour. Empty = no colour |

### `entries`

Leave a column empty if it doesn't apply.

| Column | Meaning | Filter it drives |
|---|---|---|
| `id` | Permanent id. Episodes: `<show>_s<season>e<episode>`, e.g. `cw_s1e05`, `andor_s2e03`. Films and games: `<name>_<year>`, e.g. `new_hope_1977`. **Never change it once the site is live**: visitors' watched progress is saved against it | |
| `project_id` | The series, film or game it belongs to | Projects |
| `position` | Place in the whole list (chronological). Use gaps, so `15` goes between `10` and `20` | Sort: Chronological |
| `title`, `notes` | Display text. Episodes show their series name in front automatically | |
| `type` | `movie`, `tv`, `game` | Type |
| `season` | `1`, `2`…; empty for films and games | |
| `episode_code` | Season + 2-digit episode: `216` is shown as 2x16. Empty for films and games | |
| `release_date` | First release date | Sort: Release |
| `timeline_position` | In-universe date text, e.g. `22 BBY` | |
| `era` | `george_lucas` or `post_george` | Era |
| `vitality` | `vital` or `skippable` (shown as Non-Essential) | Vitality |
| `quality` | `great`, `good`, `meh`, `bad` | Quality |

### Views (read-only, built from the tables)

| View | What it's for |
|---|---|
| `entry_details` | Entries plus a `tags` array. This is what the website reads |
| `tag_overview` | Every tag, how many entries use it and in which projects. Handy for spotting duplicates like `anakin-skywalker` vs `anakin-skywalker-(vader)` |

## How to make changes

| Where | Use it for |
|---|---|
| **Table Editor** (dashboard) | Quick fixes: a typo, a rating, a note |
| **SQL Editor** (dashboard) | Tagging, reordering, adding entries. The `admin.*` helpers below make these one-liners |
| **Migrations** (`supabase/migrations/`) | Changing the *structure*: new columns, tables, rules |

Changes appear on the site the next time it loads. To try something safely, test it
locally first (`npm run db:start`, then the local dashboard at http://127.0.0.1:54323),
or wrap SQL in `begin; … rollback;`.

### Tags

```sql
-- Add tags. Missing tags are created; free text is tidied ('Captain Rex' → 'captain-rex').
select admin.tag('cw_s1e05', 'captain-rex', 'Commander Cody');

-- Same tag on several entries (e.g. a whole season)
select admin.tag(id, 'ghorman') from entries where project_id = 'andor' and season = '2';

-- Remove tags from an entry
select admin.untag('cw_s1e05', 'commander-cody');

-- Rename a tag everywhere (merges if the new name already exists)
select admin.rename_tag('anakin-skywalker-(vader)', 'anakin-skywalker');

-- See all tags / delete unused ones
select * from tag_overview order by tag;
select admin.delete_unused_tags();
```

### Edit an entry

```sql
update entries set quality = 'great', notes = 'Must watch' where id = 'reb_s2e17';
```

### Add an episode or film

Find where it goes in the list, then insert with a `position` between its neighbours:

```sql
select id, position, project_id, title from entries
where timeline_position like '9 ABY%' order by position;

insert into entries (id, project_id, position, title, type, season, episode_code,
                     release_date, timeline_position, era, vitality, quality)
values ('ahsoka_s2e01', 'ahsoka', 3545, 'Part Nine: …', 'tv', '2', '201',
        '2027-01-20', '9 ABY', 'post_george', 'skippable', null);

select admin.tag('ahsoka_s2e01', 'ahsoka-tano');
```

### Add a new show, film or game

Add its project first, then its entries as above:

```sql
insert into projects (id, title, kind, color) values ('lego_rebuild', 'LEGO Star Wars: Rebuild the Galaxy', 'series', '#e3b12c');
```

It appears in the Projects filter automatically (visitors see it included by default).

### Reorder

```sql
-- Put the Clone Wars film directly after 2x16 (pass NULL as the second argument to move it to the top)
select admin.move_after('clone_wars_film_2008', 'cw_s2e16');

-- Tidy all positions back to 10, 20, 30… (keeps the order)
select admin.renumber();
```

### Delete an entry

```sql
delete from entries where id = 'some_id';   -- its tag links are removed automatically
```

Once the site is live, deleting an entry also drops visitors' "watched" tick on it.

## Who can change what

| Who | Access |
|---|---|
| Website visitors (publishable key) | Read only. Writes are refused, and the `admin` helpers are invisible to them |
| You in the dashboard / SQL editor | Everything |
| `secret` / `service_role` key | Everything. Keep it secret; never put it in the site |

This is enforced by Row Level Security (read-only policies), revoked write privileges, and
the `admin` schema not being exposed through the API (see `supabase/migrations/`).

## Changing the structure (migrations)

Don't change tables by hand in production. Write a migration so the change is saved in git and
can be repeated:

```bash
npm run db:new-migration -- add_runtime_column
```

Edit the new file in `supabase/migrations/`, e.g.:

```sql
alter table public.entries add column runtime_minutes smallint;
comment on column public.entries.runtime_minutes is 'Length in minutes.';
-- If the site should read it, recreate the entry_details view with the new column.
```

Test locally (rebuilds the local database from all migrations + `seed.sql`):

```bash
npm run db:reset
```

Then apply it to the live database:

```bash
npm run db:push
```

## Backups

The live database is the source of truth for content. To save a copy into the repo (this also
makes your local database match production):

```bash
npm run db:pull-seed
```

Then commit `supabase/seed.sql`.
