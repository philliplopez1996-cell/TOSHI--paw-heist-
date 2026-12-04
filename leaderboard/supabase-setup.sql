-- =========================================================================
-- Toshi: Cat Burglar — online Top 10 leaderboard (Supabase)
-- Paste ALL of this into Supabase → SQL Editor → New query → Run. Safe to run again.
--
-- One row per player (a random id kept on their phone). The game sends the
-- player's TOTAL score (sum of their best score on every vault, Rookie + Pro);
-- the server only ever keeps the higher number.
-- Players never touch the table directly: they can only call the two
-- functions below, and nobody can read another player's id.
-- =========================================================================

create table if not exists public.toshi_scores (
  player_id  uuid primary key,
  name       text not null check (char_length(name) between 1 and 16),
  score      integer not null check (score between 0 and 200000),
  updated_at timestamptz not null default now()
);

alter table public.toshi_scores enable row level security;
revoke all on public.toshi_scores from anon, authenticated;

-- Save a score (keeps the best) and the player's current name.
create or replace function public.toshi_submit(p_id uuid, p_name text, p_score integer)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare clean text := left(btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g')), 16);
begin
  if p_id is null or p_score is null or p_score < 0 or p_score > 200000 then return; end if;
  if clean = '' then clean := 'Agent Toshi'; end if;
  insert into toshi_scores (player_id, name, score) values (p_id, clean, p_score)
  on conflict (player_id) do update
    set name = excluded.name,
        score = greatest(toshi_scores.score, excluded.score),
        updated_at = case when excluded.score > toshi_scores.score then now() else toshi_scores.updated_at end;
end;
$$;

-- The Top 10 (name + score only), plus the caller's own rank if p_id is given.
create or replace function public.toshi_top10(p_id uuid default null)
returns table (rank bigint, name text, score integer, is_you boolean)
language sql
stable
security definer
set search_path = public
as $$
  with ranked as (
    select player_id, name, score,
           rank() over (order by score desc, updated_at asc) as rank
    from toshi_scores
  )
  select rank, name, score, (player_id = p_id) as is_you
  from ranked
  where rank <= 10 or player_id = p_id
  order by rank
  limit 11;
$$;

revoke all on function public.toshi_submit(uuid, text, integer) from public;
revoke all on function public.toshi_top10(uuid) from public;
grant execute on function public.toshi_submit(uuid, text, integer) to anon, authenticated;
grant execute on function public.toshi_top10(uuid) to anon, authenticated;
