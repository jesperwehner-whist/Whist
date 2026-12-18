-- Whist: spillere, kortaftener og runder.
-- Regel: kun de fire spillere kan se og rette. Wehner (Jesper) er administrator.
-- En afsluttet aften kan kun rettes af administrator.

-- ---------------------------------------------------------------
-- Spillere
-- ---------------------------------------------------------------
create table public.spillere (
  navn text primary key,
  raekkefoelge int not null,
  email text unique check (email is null or (email = lower(trim(email)) and position('@' in email) > 1)),
  user_id uuid unique references auth.users(id) on delete set null,
  er_admin boolean not null default false
);

insert into public.spillere (navn, raekkefoelge, er_admin) values
  ('Peter', 1, false),
  ('Bjørn', 2, false),
  ('Kirk', 3, false),
  ('Wehner', 4, true);

-- ---------------------------------------------------------------
-- Hjælpefunktioner (security definer, så de ikke selv rammes af RLS)
-- ---------------------------------------------------------------
create or replace function public.er_spiller()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from spillere where user_id = auth.uid());
$$;

create or replace function public.er_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from spillere where user_id = auth.uid() and er_admin);
$$;

-- Point skal have præcis de fire spillere som nøgler, med hele tal.
-- Nye runder skal give 0 i sum. Importerede runder bevares, som de var.
create or replace function public.point_ok(p jsonb, importeret boolean)
returns boolean language sql immutable as $$
  select jsonb_typeof(p) = 'object'
    and (select count(*) from jsonb_object_keys(p)) = 4
    and p ?& array['Peter', 'Bjørn', 'Kirk', 'Wehner']
    and (select bool_and(jsonb_typeof(v) = 'number' and (v::text)::numeric = trunc((v::text)::numeric))
         from jsonb_each(p) as e(k, v))
    and (importeret or (select sum((v::text)::numeric) from jsonb_each(p) as e(k, v)) = 0);
$$;

-- ---------------------------------------------------------------
-- Kortaftener
-- ---------------------------------------------------------------
create table public.aftener (
  id bigint generated always as identity primary key,
  saeson int check (saeson > 0),
  nr int check (nr > 0),
  dato date,
  dato_tekst text, -- datoen som den stod i den gamle app, fx "Sæson 9, aften 2"
  vaert text references public.spillere(navn), -- hvem der holdt aftenen ("Arena" i Excel-arket)
  afsluttet boolean not null default false,
  importeret boolean not null default false,
  oprettet timestamptz not null default now(),
  oprettet_af uuid default auth.uid() references auth.users(id) on delete set null
);
create index aftener_saeson_idx on public.aftener (saeson, nr);

-- ---------------------------------------------------------------
-- Runder
-- ---------------------------------------------------------------
create table public.runder (
  id bigint generated always as identity primary key,
  aften_id bigint not null references public.aftener(id) on delete cascade,
  nr int not null,
  spiltype text not null check (spiltype in ('almindelig', 'gode', 'halve', 'sol', 'rensol', 'bord')),
  melder text references public.spillere(navn),
  makker text check (makker is null or makker in ('selv', 'Peter', 'Bjørn', 'Kirk', 'Wehner')),
  meldere text[], -- sol, ren sol og bordlægger: alle der meldte
  trumf text check (trumf is null or trumf in ('klør', 'ruder', 'hjerter', 'spar')),
  meldt int check (meldt between 8 and 13),
  stik int check (stik between 0 and 13),
  stik_taget jsonb, -- sol-spil: { navn: antal stik }
  point jsonb not null,
  manuelt boolean not null default false, -- point skrevet i hånden af administrator
  importeret boolean not null default false,
  rettelse text, -- note, hvis registreringen er rettet efter import
  oprettet timestamptz not null default now(),
  oprettet_af uuid default auth.uid() references auth.users(id) on delete set null,
  constraint point_gyldige check (public.point_ok(point, importeret))
);
create index runder_aften_idx on public.runder (aften_id, nr);

create or replace function public.aften_aaben(a bigint)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from aftener where id = a and not afsluttet);
$$;

-- ---------------------------------------------------------------
-- Adgang (RLS)
-- ---------------------------------------------------------------
alter table public.spillere enable row level security;
alter table public.aftener enable row level security;
alter table public.runder enable row level security;

create policy "spillere ser spillere" on public.spillere
  for select to authenticated using (public.er_spiller());
create policy "admin retter spillere" on public.spillere
  for update to authenticated using (public.er_admin()) with check (public.er_admin());

create policy "spillere ser aftener" on public.aftener
  for select to authenticated using (public.er_spiller());
create policy "spillere opretter aftener" on public.aftener
  for insert to authenticated with check (public.er_spiller() and (not importeret or public.er_admin()));
create policy "spillere retter åbne aftener" on public.aftener
  for update to authenticated
  using (public.er_admin() or (public.er_spiller() and not afsluttet))
  with check (public.er_spiller());
create policy "admin sletter aftener" on public.aftener
  for delete to authenticated using (public.er_admin());

create policy "spillere ser runder" on public.runder
  for select to authenticated using (public.er_spiller());
create policy "spillere tilføjer runder til åbne aftener" on public.runder
  for insert to authenticated
  with check (public.er_admin() or (public.er_spiller() and public.aften_aaben(aften_id)));
create policy "spillere retter runder i åbne aftener" on public.runder
  for update to authenticated
  using (public.er_admin() or (public.er_spiller() and public.aften_aaben(aften_id)))
  with check (public.er_admin() or (public.er_spiller() and public.aften_aaben(aften_id)));
create policy "spillere sletter runder i åbne aftener" on public.runder
  for delete to authenticated
  using (public.er_admin() or (public.er_spiller() and public.aften_aaben(aften_id)));

-- Kun administrator kan genåbne en afsluttet aften
create or replace function public.vogt_aften()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and old.afsluttet and not new.afsluttet
     and auth.uid() is not null and not public.er_admin() then
    raise exception 'Kun administrator kan genåbne en afsluttet aften';
  end if;
  if new.importeret and (tg_op = 'INSERT' or not old.importeret)
     and auth.uid() is not null and not public.er_admin() then
    raise exception 'Kun administrator kan importere';
  end if;
  return new;
end;
$$;
create trigger vogt_aften before insert or update on public.aftener
  for each row execute function public.vogt_aften();

-- ---------------------------------------------------------------
-- Stilling (views kører med brugerens egne rettigheder)
-- ---------------------------------------------------------------
-- meldinger: antal runder, hvor spilleren var melder (i sol-spil tæller alle meldere).
-- Bruges, når to har lige mange point på en aften: flest meldinger giver bedste placering.
create view public.aften_point with (security_invoker = true) as
select r.aften_id, p.key as navn, sum((p.value::text)::numeric)::int as point, count(*)::int as runder,
       (count(*) filter (where r.melder = p.key or p.key = any (coalesce(r.meldere, '{}'))))::int as meldinger
from public.runder r
cross join lateral jsonb_each(r.point) as p
group by r.aften_id, p.key;

create view public.saeson_stilling with (security_invoker = true) as
select a.saeson, ap.navn, sum(ap.point)::int as point, count(distinct a.id)::int as aftener
from public.aftener a
join public.aften_point ap on ap.aften_id = a.id
where a.afsluttet
group by a.saeson, ap.navn;

-- ---------------------------------------------------------------
-- Login: knyt brugeren til en spiller
-- 1) allerede knyttet → den spiller
-- 2) administrator har skrevet brugerens e-mail på en spiller → knyttes
-- 3) ingen er knyttet endnu → første login bliver Wehner (administrator)
-- 4) ellers null (ikke spiller)
-- ---------------------------------------------------------------
create or replace function public.min_spiller()
returns json language plpgsql security definer set search_path = public as $$
declare
  uid uuid := auth.uid();
  mail text;
  r json;
begin
  if uid is null then return null; end if;
  select lower(email) into mail from auth.users where id = uid;

  if not exists (select 1 from spillere where user_id = uid) then
    update spillere set user_id = uid where email = mail and user_id is null;
    if not found then
      -- Lås, så to samtidige første-logins ikke begge bliver administrator
      lock table spillere in exclusive mode;
      if not exists (select 1 from spillere where user_id is not null) then
        update spillere set user_id = uid, email = mail where er_admin;
      end if;
    end if;
  end if;

  select row_to_json(s) into r
  from (select navn, email, er_admin from spillere where user_id = uid) s;
  return r;
end;
$$;

revoke all on function public.min_spiller() from public, anon;
grant execute on function public.min_spiller() to authenticated;
revoke all on function public.er_spiller() from public, anon;
revoke all on function public.er_admin() from public, anon;
revoke all on function public.aften_aaben(bigint) from public, anon;
grant execute on function public.er_spiller() to authenticated;
grant execute on function public.er_admin() to authenticated;
grant execute on function public.aften_aaben(bigint) to authenticated;
