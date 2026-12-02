-- Exercises made of blocks, deadlines with a time, hand-in lock,
-- reopening by the teacher and showing the solution after hand-in.
-- Paste the whole file into Supabase > SQL Editor and press Run.

alter table public.esercizi add column if not exists blocchi jsonb not null default '[]'::jsonb;
alter table public.soluzioni add column if not exists risposte jsonb not null default '{}'::jsonb;
alter table public.lavori add column if not exists risposte jsonb not null default '{}'::jsonb;
-- Set by the teacher when reopening a work: the student may edit until then.
alter table public.lavori add column if not exists riaperto_fino timestamptz;
-- Deadlines now have a time of day.
alter table public.assegnazioni alter column scadenza type timestamptz using scadenza::timestamptz;

-- True while the student may still change a work of this assignment.
create or replace function public.lavoro_aperto(p_assegnazione uuid, p_riaperto timestamptz) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select a.scadenza is null or now() < a.scadenza from assegnazioni a where a.id = p_assegnazione), true
  ) or (p_riaperto is not null and now() < p_riaperto);
$$;

create or replace function public.regole_lavoro() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.aggiornato_il := now();
  if public.e_docente() then
    return new;
  end if;
  if tg_op = 'UPDATE' then
    if old.stato <> 'bozza' then
      raise exception 'Il lavoro è già stato consegnato';
    end if;
    new.studente_id := old.studente_id;
    new.assegnazione_id := old.assegnazione_id;
    new.riaperto_fino := old.riaperto_fino;
  else
    -- An upsert fires this insert trigger even when the row exists: keep its reopening.
    new.riaperto_fino := (select l.riaperto_fino from lavori l
      where l.studente_id = new.studente_id and l.assegnazione_id = new.assegnazione_id);
  end if;
  if new.stato = 'corretto' then
    raise exception 'Solo il docente può correggere';
  end if;
  if new.assegnazione_id is not null and not public.lavoro_aperto(new.assegnazione_id, new.riaperto_fino) then
    raise exception 'Tempo scaduto: il lavoro non si può più modificare';
  end if;
  new.voto := null;
  new.commento := null;
  if new.stato = 'consegnato' then
    new.consegnato_il := now();
  end if;
  return new;
end;
$$;

-- The student sees the solution once the work is handed in, or once time is up.
drop policy if exists "studente vede la soluzione dopo la consegna" on public.soluzioni;
create policy "studente vede la soluzione dopo la consegna" on public.soluzioni
  for select using (exists (
    select 1 from public.lavori l
    join public.assegnazioni a on a.id = l.assegnazione_id
    where a.esercizio_id = soluzioni.esercizio_id
      and l.studente_id = auth.uid()
      and (l.stato <> 'bozza' or not public.lavoro_aperto(a.id, l.riaperto_fino))
  ));

grant execute on function public.lavoro_aperto(uuid, timestamptz) to authenticated;
