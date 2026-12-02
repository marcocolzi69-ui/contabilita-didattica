-- Lets a teacher set a new password for a student of one of their classes.
-- Students have no real e-mail, so the usual "forgot password" mail cannot
-- work: the teacher chooses a new password and tells it to the student.
create or replace function public.reimposta_password(p_studente uuid, p_password text)
returns void
language plpgsql security definer set search_path = public, extensions as $$
begin
  if not public.e_docente() then
    raise exception 'Solo il docente può reimpostare le password';
  end if;
  if not exists (
    select 1 from profili p join classi c on c.id = p.classe_id
    where p.id = p_studente and c.docente_id = auth.uid() and p.ruolo = 'studente'
  ) then
    raise exception 'Lo studente non è in una tua classe';
  end if;
  if length(coalesce(p_password, '')) < 6 then
    raise exception 'La password deve avere almeno 6 caratteri';
  end if;
  update auth.users
     set encrypted_password = extensions.crypt(p_password, extensions.gen_salt('bf')),
         updated_at = now()
   where id = p_studente;
end;
$$;

revoke execute on function public.reimposta_password(uuid, text) from public, anon;
grant execute on function public.reimposta_password(uuid, text) to authenticated;
