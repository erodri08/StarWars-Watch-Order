-- =============================================================================
-- Star Wars Watchlist Maker — database schema.
--
--   projects     one row per series, film or game
--   entries      the list: every film, game and TV episode, in timeline order
--   tags         tag names (lowercase-with-dashes)
--   entry_tags   which entries have which tags
--
-- The website reads the entry_details view and the projects table with a
-- public key and can only SELECT. Developers edit content in the Supabase
-- dashboard; helpers for common edits live in the `admin` schema, which the
-- website's key cannot see. See docs/DATABASE.md and docs/EDITING-CONTENT.md.
-- =============================================================================

-- Tables ----------------------------------------------------------------------

create table public.projects (
  id     text primary key check (id ~ '^[a-z0-9_]+$'),
  title  text not null,
  kind   text not null check (kind in ('series', 'film', 'game')),
  color  text check (color ~ '^#[0-9a-fA-F]{6}$')
);

comment on table public.projects is 'One row per series, film or game. Every entry belongs to one project; visitors can filter projects in or out.';
comment on column public.projects.id is 'Short id, e.g. andor.';
comment on column public.projects.title is 'Name shown in the Projects filter and the Project column.';
comment on column public.projects.kind is 'series, film or game. Groups the Projects filter.';
comment on column public.projects.color is 'Colour #RRGGBB for the Projects filter chip and the tint behind this project''s entries. Text in dark colours is lightened on screen. Empty = no colour.';

create table public.entries (
  id                 text primary key,
  project_id         text not null references public.projects (id) on update cascade,
  position           numeric not null,
  title              text not null check (length(trim(title)) > 0),
  type               text not null check (type in ('movie', 'tv', 'game')),
  season             text,
  episode_code       text,
  release_date       date,
  timeline_position  text not null default '',
  era                text not null check (era in ('george_lucas', 'post_george')),
  vitality           text check (vitality in ('vital', 'skippable')),
  quality            text check (quality in ('great', 'good', 'meh', 'bad')),
  notes              text not null default ''
);

create index entries_project_idx on public.entries (project_id);
create index entries_position_idx on public.entries (position);

comment on table public.entries is 'Everything you can watch or play, in one list: films, games and individual episodes. Each belongs to a project.';
comment on column public.entries.id is 'Permanent id: <show>_s<season>e<episode> for episodes (e.g. cw_s1e05), <name>_<year> for films and games. Never change it once the site is live: visitors'' watched progress is saved against it.';
comment on column public.entries.project_id is 'The series, film or game this entry belongs to (projects.id).';
comment on column public.entries.position is 'Place in the whole list (chronological). Use gaps (10, 20, 30) so new entries can go in between, e.g. 15.';
comment on column public.entries.title is 'Episode title, or the film/game title.';
comment on column public.entries.type is 'movie, tv or game. Drives the Type filter.';
comment on column public.entries.season is 'Season number for episodes, e.g. 1. Empty for films and games.';
comment on column public.entries.episode_code is 'Season + 2-digit episode, e.g. 216 = season 2 episode 16 (shown as 2x16). Empty for films and games.';
comment on column public.entries.release_date is 'First release date. Shown in the Released column and used by the Release sort.';
comment on column public.entries.timeline_position is 'In-universe date as text, e.g. 22 BBY. Shown in the Set In column.';
comment on column public.entries.era is 'george_lucas or post_george. Drives the Era filter and the GL tag.';
comment on column public.entries.vitality is 'vital or skippable (shown as Non-Essential). Drives the Vitality filter.';
comment on column public.entries.quality is 'great, good, meh or bad. Drives the Quality filter.';
comment on column public.entries.notes is 'Short note shown under the title.';

create table public.tags (
  id  text primary key check (id = lower(id) and id !~ '\s' and length(id) > 0)
);

comment on table public.tags is 'Every tag. Ids are lowercase-with-dashes, e.g. anakin-skywalker.';

create table public.entry_tags (
  entry_id  text not null references public.entries (id) on update cascade on delete cascade,
  tag_id    text not null references public.tags (id) on update cascade on delete cascade,
  primary key (entry_id, tag_id)
);

create index entry_tags_tag_idx on public.entry_tags (tag_id);

comment on table public.entry_tags is 'Which entries have which tags (one row per entry + tag). Easiest to change with admin.tag() / admin.untag().';

-- Views -----------------------------------------------------------------------

create view public.entry_details
with (security_invoker = true)
as
select
  e.id,
  e.project_id,
  e.position,
  e.title,
  e.type,
  e.season,
  e.episode_code,
  e.release_date,
  e.timeline_position,
  e.era,
  e.vitality,
  e.quality,
  e.notes,
  coalesce(
    array_agg(et.tag_id order by et.tag_id) filter (where et.tag_id is not null),
    '{}'
  ) as tags
from public.entries e
left join public.entry_tags et on et.entry_id = e.id
group by e.id;

comment on view public.entry_details is 'Entries with their tags. This is what the website reads.';

create view public.tag_overview
with (security_invoker = true)
as
select
  t.id as tag,
  count(et.entry_id)::integer as entry_count,
  coalesce(array_agg(distinct e.project_id) filter (where e.project_id is not null), '{}') as projects
from public.tags t
left join public.entry_tags et on et.tag_id = t.id
left join public.entries e on e.id = et.entry_id
group by t.id;

comment on view public.tag_overview is 'Each tag with how many entries use it and in which projects. Unused tags show 0.';

-- Access: the website can read, nothing else --------------------------------------
-- Row Level Security allows SELECT only. Revoking the write privileges too
-- means a future permissive policy can't accidentally allow writes.

alter table public.projects   enable row level security;
alter table public.entries    enable row level security;
alter table public.tags       enable row level security;
alter table public.entry_tags enable row level security;

create policy "Content is publicly readable" on public.projects   for select to anon, authenticated using (true);
create policy "Content is publicly readable" on public.entries    for select to anon, authenticated using (true);
create policy "Content is publicly readable" on public.tags       for select to anon, authenticated using (true);
create policy "Content is publicly readable" on public.entry_tags for select to anon, authenticated using (true);

revoke insert, update, delete, truncate
  on public.projects, public.entries, public.tags, public.entry_tags
  from anon, authenticated;
grant select
  on public.projects, public.entries, public.tags, public.entry_tags, public.entry_details, public.tag_overview
  to anon, authenticated;

-- Admin helpers (dashboard / SQL editor only) ----------------------------------
-- The admin schema is not exposed through the API, and the website's roles
-- have no access to it.

create schema admin;
revoke all on schema admin from public, anon, authenticated;

-- 'Captain Rex' -> 'captain-rex'
create function admin.slugify(value text) returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(lower(trim(value)), '\s+', '-', 'g');
$$;

-- Add tags to an entry, creating any that don't exist yet.
--   select admin.tag('cw_s1e05', 'captain-rex', 'Commander Cody');
create function admin.tag(p_entry_id text, variadic p_tags text[]) returns void
language plpgsql
set search_path = ''
as $$
declare
  t text;
begin
  if not exists (select 1 from public.entries where id = p_entry_id) then
    raise exception 'No entry with id %', p_entry_id;
  end if;
  foreach t in array p_tags loop
    t := admin.slugify(t);
    insert into public.tags (id) values (t) on conflict do nothing;
    insert into public.entry_tags (entry_id, tag_id) values (p_entry_id, t) on conflict do nothing;
  end loop;
end;
$$;

-- Remove tags from an entry.
--   select admin.untag('cw_s1e05', 'commander-cody');
create function admin.untag(p_entry_id text, variadic p_tags text[]) returns void
language sql
set search_path = ''
as $$
  delete from public.entry_tags
  where entry_id = p_entry_id
    and tag_id in (select admin.slugify(t) from unnest(p_tags) as t);
$$;

-- Rename a tag everywhere. If the new name already exists, the two are merged.
--   select admin.rename_tag('rex', 'captain-rex');
create function admin.rename_tag(p_old text, p_new text) returns void
language plpgsql
set search_path = ''
as $$
begin
  p_new := admin.slugify(p_new);
  if not exists (select 1 from public.tags where id = p_old) then
    raise exception 'No tag named %', p_old;
  end if;
  if exists (select 1 from public.tags where id = p_new) then
    insert into public.entry_tags (entry_id, tag_id)
      select entry_id, p_new from public.entry_tags where tag_id = p_old
      on conflict do nothing;
    delete from public.tags where id = p_old;
  else
    update public.tags set id = p_new where id = p_old;
  end if;
end;
$$;

-- Delete tags no entry uses. Returns how many were deleted.
--   select admin.delete_unused_tags();
create function admin.delete_unused_tags() returns integer
language sql
set search_path = ''
as $$
  with removed as (
    delete from public.tags t
    where not exists (select 1 from public.entry_tags et where et.tag_id = t.id)
    returning 1
  )
  select count(*)::integer from removed;
$$;

-- Move an entry so it sits directly after another (NULL = move to the top).
--   select admin.move_after('clone_wars_film_2008', 'cw_s2e16');
create function admin.move_after(p_entry_id text, p_after_id text) returns numeric
language plpgsql
set search_path = ''
as $$
declare
  v_prev numeric;
  v_next numeric;
  v_new numeric;
begin
  if not exists (select 1 from public.entries where id = p_entry_id) then
    raise exception 'No entry with id %', p_entry_id;
  end if;

  if p_after_id is null then
    select min(position) into v_next from public.entries where id <> p_entry_id;
    v_new := coalesce(v_next, 10) - 10;
  else
    select position into v_prev from public.entries where id = p_after_id;
    if v_prev is null then
      raise exception 'No entry with id %', p_after_id;
    end if;
    select min(position) into v_next from public.entries
      where position > v_prev and id <> p_entry_id;
    v_new := case when v_next is null then v_prev + 10 else (v_prev + v_next) / 2 end;
  end if;

  update public.entries set position = v_new where id = p_entry_id;
  return v_new;
end;
$$;

-- Rewrite every position as 10, 20, 30... (keeps the current order).
--   select admin.renumber();
create function admin.renumber() returns void
language sql
set search_path = ''
as $$
  update public.entries e
  set position = r.rn * 10
  from (select id, row_number() over (order by position, id) as rn from public.entries) r
  where e.id = r.id;
$$;

revoke all on all functions in schema admin from public, anon, authenticated;
