-- Import af historikken fra den gamle app.
-- Den gamle app gemte alt som én JSON-liste i tabellen sessions (række 1).
-- Pointene er facit: de gemte point bevares uændret.
-- Runder, hvor den gamle app regnede pointene ud automatisk (og ikke gemte dem),
-- regnes ud med de godkendte regler og får en note i "rettelse".

create or replace function public.dansk_dato(t text)
returns date language plpgsql immutable as $$
declare
  m text[];
  maaned int;
begin
  m := regexp_match(coalesce(t, ''), '^\s*(\d{1,2})\.\s*([a-zæøå]+)\s+(\d{4})\s*$', 'i');
  if m is null then return null; end if;
  maaned := array_position(
    array['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august',
          'september', 'oktober', 'november', 'december'],
    lower(m[2])
  );
  if maaned is null then return null; end if;
  return make_date(m[3]::int, maaned, m[1]::int);
exception when others then
  return null;
end;
$$;

create or replace function public.importer_historik(data jsonb, erstat boolean default false)
returns json language plpgsql security definer set search_path = public as $$
declare
  spillere constant text[] := array['Peter', 'Bjørn', 'Kirk', 'Wehner'];
  trumfer constant jsonb := '{"♣": "klør", "♦": "ruder", "♥": "hjerter", "♠": "spar"}';
  s jsonb;
  r jsonb;
  rnr int;
  aften bigint;
  n_aftener int := 0;
  n_runder int := 0;
  n_beregnet int := 0;
  n_sprunget int := 0;
  n_ikke_nul int := 0;
  spiltype text;
  melder text;
  makker text;
  meldere text[];
  meldt int;
  stik int;
  gemt jsonb;
  point jsonb;
  note text;
  navn text;
  v text;
begin
  if auth.uid() is not null and not public.er_admin() then
    raise exception 'Kun administrator kan importere';
  end if;
  if jsonb_typeof(data) <> 'array' then
    raise exception 'Importen skal være en liste af kortaftener';
  end if;
  if exists (select 1 from aftener where importeret) then
    if not erstat then
      raise exception 'Historikken er allerede importeret';
    end if;
    -- Erstat: kun de importerede aftener slettes. Aftener spillet i den nye app bliver.
    delete from aftener where importeret;
  end if;

  -- Ældste aften først, så id'erne følger tiden
  for s in
    select e from jsonb_array_elements(data) e
    order by (e ->> 'season')::int nulls first, (e ->> 'eveningNum')::int nulls first, (e ->> 'id')::numeric
  loop
    insert into aftener (saeson, nr, dato, dato_tekst, afsluttet, importeret)
    values (
      nullif(s ->> 'season', '')::int,
      nullif(s ->> 'eveningNum', '')::int,
      public.dansk_dato(s ->> 'date'),
      s ->> 'date',
      true,
      true
    )
    returning id into aften;
    n_aftener := n_aftener + 1;
    rnr := 0;

    for r in select e from jsonb_array_elements(coalesce(s -> 'rounds', '[]')) e loop
      spiltype := r ->> 'gameType';
      if spiltype is null or spiltype not in ('almindelig', 'gode', 'halve', 'sol', 'rensol', 'bord') then
        n_sprunget := n_sprunget + 1;
        continue;
      end if;
      rnr := rnr + 1;

      melder := case when r ->> 'declarer' = any (spillere) then r ->> 'declarer' end;
      makker := case when r ->> 'partner' = 'selv' or r ->> 'partner' = any (spillere) then r ->> 'partner' end;
      meldt := case when r ->> 'bid' ~ '^\d{1,2}$' and (r ->> 'bid')::int between 8 and 13 then (r ->> 'bid')::int end;
      stik := case when r ->> 'taken' ~ '^\d{1,2}$' and (r ->> 'taken')::int <= 13 then (r ->> 'taken')::int end;
      meldere := null;
      if spiltype in ('sol', 'rensol', 'bord') and melder is not null then
        meldere := array[melder] || coalesce(
          (select array_agg(c) from jsonb_array_elements_text(coalesce(r -> 'coDeclarers', '[]')) c
           where c = any (spillere) and c <> melder),
          '{}'
        );
      end if;

      -- De gemte point (tomme felter tæller som 0)
      gemt := '{}';
      foreach navn in array spillere loop
        v := trim(coalesce(r -> 'points' ->> navn, ''));
        gemt := gemt || jsonb_build_object(navn, case when v ~ '^-?\d+$' then v::int else 0 end);
      end loop;

      point := gemt;
      note := null;
      if coalesce((r ->> 'autoPoints')::boolean, false) then
        begin
          point := public.beregn_point(
            spiltype, melder, makker, meldt, stik, trumfer ->> (r ->> 'trump'), meldere, r -> 'solTaken'
          );
          note := 'Point regnet ud ved import med de godkendte regler (den gamle app gemte dem ikke).';
          n_beregnet := n_beregnet + 1;
        exception when others then
          point := gemt;
        end;
      end if;

      if (select sum((x.value::text)::int) from jsonb_each(point) x) <> 0 then
        n_ikke_nul := n_ikke_nul + 1;
      end if;

      insert into runder (
        aften_id, nr, spiltype, melder, makker, meldere, trumf, meldt, stik, stik_taget,
        point, importeret, rettelse
      ) values (
        aften, rnr, spiltype, melder, makker, meldere, trumfer ->> (r ->> 'trump'), meldt, stik,
        case when jsonb_typeof(r -> 'solTaken') = 'object' and r -> 'solTaken' <> '{}' then r -> 'solTaken' end,
        point, true, note
      );
      n_runder := n_runder + 1;
    end loop;
  end loop;

  return json_build_object(
    'aftener', n_aftener,
    'runder', n_runder,
    'regnet_ud', n_beregnet,
    'sprunget_over', n_sprunget,
    'ikke_nul', n_ikke_nul
  );
end;
$$;

revoke all on function public.importer_historik(jsonb, boolean) from public, anon;
grant execute on function public.importer_historik(jsonb, boolean) to authenticated;

-- Importér nu fra den gamle app, hvis dens tabel findes i denne database.
-- Ellers (eller hvis tabellen ikke er helt opdateret) kan administrator importere
-- en JSON-backup fra den gamle app i appen. Den erstatter så den importerede historik.
do $$
declare
  kilde jsonb;
  resultat json;
begin
  if to_regclass('public.sessions') is null then
    raise notice 'Ingen gammel sessions-tabel. Historikken importeres fra appen.';
    return;
  end if;
  execute 'select data from public.sessions where id = 1' into kilde;
  if kilde is null then
    raise notice 'Sessions-tabellen er tom. Historikken importeres fra appen.';
    return;
  end if;
  resultat := public.importer_historik(kilde);
  raise notice 'Import: %', resultat;
end;
$$;
