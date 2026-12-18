-- Pointregler i databasen. Skal regne præcis som lib/point.mjs (det tjekker testene).
-- Nye runder får altid deres point herfra, så appen ikke kan skrive forkerte point.

create or replace function public.beregn_point(
  p_spiltype text,
  p_melder text,
  p_makker text,
  p_meldt int,
  p_stik int,
  p_trumf text,
  p_meldere text[],
  p_stik_taget jsonb
)
returns jsonb language plpgsql immutable set search_path = public as $$
declare
  spillere constant text[] := array['Peter', 'Bjørn', 'Kirk', 'Wehner'];
  point int[] := array[0, 0, 0, 0];
  t text;
  grund int;
  over int;
  under int;
  forskel int;
  r int;
  enhed int;
  maks int;
  hjem jsonb := '{}';
  s text;
  v text;
  a_melder boolean;
  b_melder boolean;
  til_a int;
  i int;
  j int;
begin
  if p_spiltype in ('sol', 'rensol', 'bord') then
    enhed := case p_spiltype when 'sol' then 60 when 'rensol' then 80 else 120 end;
    maks := case p_spiltype when 'sol' then 1 else 0 end;
    if p_meldere is null or cardinality(p_meldere) = 0 then
      raise exception 'Vælg melder';
    end if;
    if (select count(distinct m) from unnest(p_meldere) m) <> cardinality(p_meldere)
       or not (p_meldere <@ spillere) then
      raise exception 'Ugyldige meldere';
    end if;
    if cardinality(p_meldere) >= 4 then
      raise exception 'Mindst én spiller skal spille imod';
    end if;
    foreach s in array p_meldere loop
      v := p_stik_taget ->> s;
      if v is null or v !~ '^\d{1,2}$' or v::int > 13 then
        raise exception 'Angiv stik for %', s;
      end if;
      hjem := hjem || jsonb_build_object(s, v::int <= maks);
    end loop;

    -- Afregning mellem hvert par af spillere
    for i in 1..4 loop
      for j in (i + 1)..4 loop
        a_melder := hjem ? spillere[i];
        b_melder := hjem ? spillere[j];
        til_a := 0;
        if a_melder and b_melder then
          if (hjem ->> spillere[i]) <> (hjem ->> spillere[j]) then
            til_a := case when (hjem ->> spillere[i])::boolean then enhed else -enhed end;
          end if;
        elsif a_melder then
          til_a := case when (hjem ->> spillere[i])::boolean then enhed else -enhed end;
        elsif b_melder then
          til_a := case when (hjem ->> spillere[j])::boolean then -enhed else enhed end;
        end if;
        point[i] := point[i] + til_a;
        point[j] := point[j] - til_a;
      end loop;
    end loop;

  elsif p_spiltype in ('almindelig', 'gode', 'halve') then
    if p_melder is null or not (p_melder = any (spillere)) then
      raise exception 'Vælg melder';
    end if;
    if p_meldt is null or p_meldt not between 8 and 13 then
      raise exception 'Meldingen skal være 8–13';
    end if;
    if p_stik is null or p_stik not between 0 and 13 then
      raise exception 'Stik skal være 0–13';
    end if;
    if p_makker is null or (p_makker <> 'selv' and (not (p_makker = any (spillere)) or p_makker = p_melder)) then
      raise exception 'Vælg makker eller selvmakker';
    end if;

    t := case when p_spiltype = 'halve' and p_trumf = 'klør' then 'halveGode' else p_spiltype end;
    grund := case t
      when 'almindelig' then (array[40, 60, 80, 120, 180, 240])[p_meldt - 7]
      when 'halveGode' then (array[80, 120, 180, 240, 360, 420])[p_meldt - 7]
      else (array[60, 80, 120, 180, 240, 360])[p_meldt - 7]
    end;
    over := case t when 'almindelig' then 5 when 'halveGode' then 20 else 10 end;
    under := case t when 'almindelig' then 10 when 'halveGode' then 40 else 20 end;

    forskel := p_stik - p_meldt;
    if forskel >= 0 then
      -- Overstik: tillægget rundes op til nærmeste 10
      r := grund + case when forskel > 0 then (ceil(forskel * over / 10.0) * 10)::int else 0 end;
    else
      r := -grund - (-forskel) * under;
    end if;

    for i in 1..4 loop
      if p_makker = 'selv' then
        point[i] := case when spillere[i] = p_melder then 3 * r else -r end;
      else
        point[i] := case when spillere[i] in (p_melder, p_makker) then r else -r end;
      end if;
    end loop;

  else
    raise exception 'Ukendt spiltype';
  end if;

  return jsonb_build_object(
    spillere[1], point[1], spillere[2], point[2], spillere[3], point[3], spillere[4], point[4]
  );
end;
$$;

-- Før hver ny eller rettet runde: regn pointene ud (medmindre administrator har skrevet dem i hånden).
create or replace function public.runde_point()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Kun import (migration eller administrator) må markere runder som importerede
  if new.importeret and (tg_op = 'INSERT' or not old.importeret)
     and auth.uid() is not null and not public.er_admin() then
    raise exception 'Kun administrator kan importere runder';
  end if;

  if new.spiltype in ('sol', 'rensol', 'bord') then
    new.melder := new.meldere[1];
  end if;

  -- Importerede runder beholder deres point (pointene er facit)
  if new.importeret then
    return new;
  end if;

  if new.manuelt then
    if auth.uid() is not null and not public.er_admin() then
      raise exception 'Kun administrator kan skrive point i hånden';
    end if;
    return new;
  end if;

  new.point := public.beregn_point(
    new.spiltype, new.melder, new.makker, new.meldt, new.stik, new.trumf, new.meldere, new.stik_taget
  );
  return new;
end;
$$;

create trigger runde_point before insert or update on public.runder
  for each row execute function public.runde_point();

grant execute on function public.beregn_point(text, text, text, int, int, text, text[], jsonb) to authenticated;
