# Editing content as you watch

A quick guide for adding tags and fixing information (ratings, notes, dates…) while you
watch. Everything here happens in the **Supabase dashboard**, and changes show on the
site the next time the page loads. No code, commits or deploys are needed.

> For how the database is laid out and for bigger changes (new shows, new columns), see
> [DATABASE.md](DATABASE.md).

---

## 1. Open the dashboard

1. Go to <https://supabase.com/dashboard/project/gnpxofpxwuvzwtusjotv> and sign in.
2. In the left sidebar you'll use two tools:
   - **Table Editor**: a spreadsheet view. Best for changing one value at a time.
   - **SQL Editor**: type a command and press **Run** (or ⌘/Ctrl + Enter). Best for tags
     and for changing several entries at once.

> **Tip:** in the SQL Editor, click **+ New query → Save** to keep a "Watch log" query
> open. You can then reuse the lines below and just change the names.

---

## 2. Find the entry you want to change

Each entry has a permanent **id** (e.g. `cw_s1e05`, `new_hope_1977`). Most commands need it.
Episode ids follow a pattern, `<show>_s<season>e<episode>`, so the Clone Wars episode shown
as **1x05** is `cw_s1e05`. Show prefixes: `cw`, `reb`, `res`, `bb`, `mando`, `boba`, `andor`,
`ahsoka`, `acolyte`, `obi_wan`, `maul`, `skeleton_crew`, `tales_jedi`, `tales_empire`,
`tales_underworld`. If you're unsure, search by title:

```sql
select id, project_id, title, season, episode_code
from entries
where title ilike '%rookies%';
```

`ilike` ignores capitals, and `%` means "anything here", so `'%rook%'` also works.

To list a whole show or season:

```sql
select id, title, episode_code, vitality, quality
from entries
where project_id = 'the_clone_wars' and season = '1'
order by position;
```

Show ids (`project_id`) are listed in the **projects** table. Common ones: `the_clone_wars`,
`rebels`, `the_bad_batch`, `andor`, `the_mandalorian`, `book_of_boba_fett`, `ahsoka`,
`resistance`, `tales_of_the_jedi`, `tales_of_the_empire`, `tales_of_the_underworld`.

---

## 3. Add tags

Tags are written in lowercase with dashes: `captain-rex`, `order-66`. You don't have to type
them that way: the helper tidies them for you (`'Captain Rex'` becomes `captain-rex`). New
tags are created automatically.

**One episode, one or more tags:**

```sql
select admin.tag('cw_s1e05', 'captain-rex', 'commander-cody', 'rishi-moon');
```

**By title instead of id** (check the title is unique first, see step 2):

```sql
select admin.tag(id, 'captain-rex') from entries where title = 'Rookies';
```

**The same tag on a range of episodes**, e.g. an arc:

```sql
-- The Malevolence arc: episodes 1x02 to 1x04 of The Clone Wars
select admin.tag(id, 'malevolence-arc')
from entries
where project_id = 'the_clone_wars' and episode_code between '102' and '104';

-- A whole season
select admin.tag(id, 'ghorman') from entries where project_id = 'andor' and season = '2';
```

**Before inventing a tag, check whether it already exists** so you don't end up with both
`rex` and `captain-rex`:

```sql
select tag, entry_count from tag_overview where tag ilike '%rex%';
```

---

## 4. Remove or rename tags

```sql
-- Remove tags from one entry
select admin.untag('cw_s1e05', 'commander-cody');

-- Rename a tag everywhere. If the new name already exists, the two are merged.
select admin.rename_tag('rex', 'captain-rex');

-- Delete tags that no entry uses any more
select admin.delete_unused_tags();
```

---

## 5. Change an entry's information

### Easiest: the Table Editor

1. **Table Editor → `entries`**.
2. Use **Filter → `title` contains `Rookies`** (or filter by `id`).
3. Double-click a cell, change it and press Enter. It saves immediately.

### Or with SQL

```sql
-- Rating
update entries set vitality = 'vital', quality = 'great' where id = 'cw_s1e05';

-- A note shown under the title on the site ('' removes it)
update entries set notes = 'Introduces Echo and Fives' where id = 'cw_s1e05';

-- Several episodes at once
update entries set quality = 'good'
where project_id = 'the_bad_batch' and season = '1' and episode_code in ('103', '104');
```

**Allowed values** (anything else is rejected, so typos can't slip in):

| Column | What it is | Values |
|---|---|---|
| `vitality` | Vital or Non-Essential | `vital`, `skippable` (or empty) |
| `quality` | Your rating | `great`, `good`, `meh`, `bad` (or empty) |
| `type` | Badge | `movie`, `tv`, `game` |
| `era` | The GL tag | `george_lucas`, `post_george` |
| `notes` | Small text under the title | any text |
| `timeline_position` | "Set In" column | text, e.g. `22 BBY`, `19–18 BBY` |
| `release_date` | "Released" column | `2008-10-03` |
| `title`, `season`, `episode_code` | Episode details | `episode_code` `109` shows as 1x09 |

> ⚠️ **Don't change an `id` once the site is live.** Visitors' "watched" ticks are saved against it.

---

## 6. Move an entry in the list

The list's order comes from `position`. To place one entry directly after another:

```sql
select admin.move_after('clone_wars_film_2008', 'cw_s2e16');   -- put the film right after 2x16
select admin.move_after('clone_wars_film_2008', null);         -- move to the very top
```

---

## 7. Check your work

- **See an entry with its tags**, exactly as the site does:

  ```sql
  select title, tags, vitality, quality, notes from entry_details where id = 'cw_s1e05';
  ```

- **Reload the site.** Click **Info** on the episode to see its tags and details.

## 8. Made a mistake?

- A single-value change: just set it back (Table Editor or `update`).
- Wrong tag: `admin.untag(...)`. A misspelled tag everywhere: `admin.rename_tag(...)`.
- **Try risky SQL safely**: wrap it in `begin;` … `rollback;`. It runs and shows the result,
  then undoes everything. Replace `rollback` with `commit` when it looks right.

  ```sql
  begin;
  update entries set quality = 'bad' where project_id = 'the_clone_wars';
  select title, quality from entries where project_id = 'the_clone_wars' limit 5;
  rollback;
  ```

---

## 9. Save a backup copy (every so often)

The live database is the master copy. After a batch of tagging, save a copy into the repo
so your work is also in git:

```bash
npm run db:pull-seed
```

Then commit `supabase/seed.sql`. This also makes your local database (`npm run db:reset`)
match the live site.
