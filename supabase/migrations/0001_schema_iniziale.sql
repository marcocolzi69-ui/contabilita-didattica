-- Contabilità didattica: initial schema.
-- Paste the whole file into Supabase > SQL Editor and press Run.
-- Students never give personal data: they sign up with a class code,
-- a nickname and a password. The app turns the nickname into a fake
-- e-mail address (nickname@studenti.contabilita-didattica.it) only because
-- Supabase Auth needs one; no e-mail is ever sent.

-- ---------------------------------------------------------------- tables

create table public.classi (
  id uuid primary key default gen_random_uuid(),
  docente_id uuid not null references auth.users (id) on delete cascade,
  nome text not null,
  codice text not null unique check (codice ~ '^[A-Z0-9]{4,12}$'),
  creata_il timestamptz not null default now()
);

create table public.profili (
  id uuid primary key references auth.users (id) on delete cascade,
  nickname text not null unique check (nickname ~ '^[a-z0-9._-]{3,30}$'),
  ruolo text not null default 'studente' check (ruolo in ('studente', 'docente')),
  classe_id uuid references public.classi (id) on delete set null,
  creato_il timestamptz not null default now()
);

create table public.esercizi (
  id uuid primary key default gen_random_uuid(),
  docente_id uuid not null references auth.users (id) on delete cascade,
  titolo text not null,
  testo text not null default '',
  regime text not null default 'ordinario' check (regime in ('ordinario', 'semplificato')),
  causali_attive boolean not null default true,
  pubblicato boolean not null default false,
  creato_il timestamptz not null default now(),
  aggiornato_il timestamptz not null default now()
);

-- Kept apart from esercizi so that students, who can read their assigned
-- exercises, can never read the solution.
create table public.soluzioni (
  esercizio_id uuid primary key references public.esercizi (id) on delete cascade,
  registrazioni jsonb not null default '[]'::jsonb,
  aggiornata_il timestamptz not null default now()
);

create table public.assegnazioni (
  id uuid primary key default gen_random_uuid(),
  esercizio_id uuid not null references public.esercizi (id) on delete cascade,
  classe_id uuid not null references public.classi (id) on delete cascade,
  scadenza date,
  creata_il timestamptz not null default now(),
  unique (esercizio_id, classe_id)
);

create table public.lavori (
  id uuid primary key default gen_random_uuid(),
  studente_id uuid not null references auth.users (id) on delete cascade,
  assegnazione_id uuid references public.assegnazioni (id) on delete cascade,
  stato text not null default 'bozza' check (stato in ('bozza', 'consegnato', 'corretto')),
  registrazioni jsonb not null default '[]'::jsonb,
  esito_automatico jsonb,
  voto text,
  commento text,
  consegnato_il timestamptz,
  aggiornato_il timestamptz not null default now(),
  unique (studente_id, assegnazione_id)
);

create index on public.profili (classe_id);
create index on public.assegnazioni (classe_id);
create index on public.lavori (assegnazione_id);

-- ---------------------------------------------------------------- helpers
-- security definer so policies can read profiles without recursion.

create or replace function public.e_docente() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profili where id = auth.uid() and ruolo = 'docente');
$$;

create or replace function public.mia_classe() returns uuid
language sql stable security definer set search_path = public as $$
  select classe_id from profili where id = auth.uid();
$$;

create or replace function public.classe_mia_come_docente(c uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from classi where id = c and docente_id = auth.uid());
$$;

-- ---------------------------------------------------------------- sign-up
-- Runs when an account is created. Students must give a valid class code;
-- an account without a code gets no class and sees nothing until the
-- teacher promotes it (see the end of this file).

create or replace function public.nuovo_utente() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_nick text := lower(coalesce(new.raw_user_meta_data ->> 'nickname', ''));
  v_codice text := upper(coalesce(new.raw_user_meta_data ->> 'codice_classe', ''));
  v_classe uuid;
begin
  if v_codice <> '' then
    select id into v_classe from classi where codice = v_codice;
    if v_classe is null then
      raise exception 'Codice classe inesistente: %', v_codice;
    end if;
  end if;
  insert into profili (id, nickname, classe_id) values (new.id, v_nick, v_classe);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.nuovo_utente();

-- ---------------------------------------------------------------- work rules
-- A submitted work is frozen for the student; only the teacher can grade it.

create or replace function public.regole_lavoro() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.aggiornato_il := now();
  if public.e_docente() then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.stato <> 'bozza' then
    raise exception 'Il lavoro è già stato consegnato';
  end if;
  if new.stato = 'corretto' then
    raise exception 'Solo il docente può correggere';
  end if;
  new.voto := null;
  new.commento := null;
  if new.stato = 'consegnato' then
    new.consegnato_il := now();
  end if;
  return new;
end;
$$;

create trigger lavori_regole
  before insert or update on public.lavori
  for each row execute function public.regole_lavoro();

-- ---------------------------------------------------------------- row level security

alter table public.classi enable row level security;
alter table public.profili enable row level security;
alter table public.esercizi enable row level security;
alter table public.soluzioni enable row level security;
alter table public.assegnazioni enable row level security;
alter table public.lavori enable row level security;

-- classi
create policy "docente gestisce le sue classi" on public.classi
  for all using (docente_id = auth.uid() and public.e_docente())
  with check (docente_id = auth.uid() and public.e_docente());
create policy "studente vede la sua classe" on public.classi
  for select using (id = public.mia_classe());

-- profili
create policy "ognuno vede il suo profilo" on public.profili
  for select using (id = auth.uid());
create policy "docente vede gli studenti delle sue classi" on public.profili
  for select using (public.classe_mia_come_docente(classe_id));

-- esercizi
create policy "docente gestisce i suoi esercizi" on public.esercizi
  for all using (docente_id = auth.uid() and public.e_docente())
  with check (docente_id = auth.uid() and public.e_docente());
create policy "studente vede gli esercizi assegnati" on public.esercizi
  for select using (
    pubblicato and exists (
      select 1 from public.assegnazioni a
      where a.esercizio_id = esercizi.id and a.classe_id = public.mia_classe()
    )
  );

-- soluzioni: teacher only
create policy "solo il docente vede e scrive le soluzioni" on public.soluzioni
  for all using (exists (select 1 from public.esercizi e where e.id = esercizio_id and e.docente_id = auth.uid()))
  with check (exists (select 1 from public.esercizi e where e.id = esercizio_id and e.docente_id = auth.uid()));

-- assegnazioni
create policy "docente gestisce le assegnazioni" on public.assegnazioni
  for all using (public.classe_mia_come_docente(classe_id))
  with check (public.classe_mia_come_docente(classe_id));
create policy "studente vede le assegnazioni della classe" on public.assegnazioni
  for select using (classe_id = public.mia_classe());

-- lavori
create policy "studente vede i suoi lavori" on public.lavori
  for select using (studente_id = auth.uid());
create policy "studente cancella le sue bozze" on public.lavori
  for delete using (studente_id = auth.uid() and stato = 'bozza');
create policy "studente modifica i suoi lavori" on public.lavori
  for update using (studente_id = auth.uid());
create policy "studente crea i suoi lavori" on public.lavori
  for insert with check (
    studente_id = auth.uid() and (
      assegnazione_id is null or exists (
        select 1 from public.assegnazioni a
        where a.id = assegnazione_id and a.classe_id = public.mia_classe()
      )
    )
  );
create policy "docente vede e corregge i lavori delle sue classi" on public.lavori
  for select using (exists (
    select 1 from public.assegnazioni a
    where a.id = lavori.assegnazione_id and public.classe_mia_come_docente(a.classe_id)
  ));
create policy "docente aggiorna i lavori delle sue classi" on public.lavori
  for update using (exists (
    select 1 from public.assegnazioni a
    where a.id = lavori.assegnazione_id and public.classe_mia_come_docente(a.classe_id)
  ));

-- ---------------------------------------------------------------- promote the teacher
-- After signing up in the app without a class code, run once in the
-- SQL Editor, with the nickname you chose:
--   update public.profili set ruolo = 'docente' where nickname = 'marco';
