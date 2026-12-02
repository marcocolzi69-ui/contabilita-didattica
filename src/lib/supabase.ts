import { createClient } from '@supabase/supabase-js';

// The URL and publishable key are meant to be public: data is protected by
// row level security on the server. They can be overridden at build time.
const URL = import.meta.env.VITE_SUPABASE_URL ?? 'https://oxqzkskhkilbpxetsbqd.supabase.co';
const KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_KzT972A0130JP16Z5t3mQg_dmT_y46t';

export const supabase = createClient(URL, KEY);

/**
 * Supabase Auth needs an e-mail address; students only have a nickname.
 * The address is never used to send mail (e-mail confirmation is off), and
 * the reserved .invalid domain guarantees it reaches no real mailbox.
 */
export const DOMINIO_FITTIZIO = 'studenti.contabilita-didattica.invalid';

export function emailDaNickname(nickname: string): string {
  return `${normalizzaNickname(nickname)}@${DOMINIO_FITTIZIO}`;
}

export function normalizzaNickname(n: string): string {
  return n.trim().toLowerCase();
}

export const NICKNAME_VALIDO = /^[a-z0-9._-]{3,30}$/;

/** Turn Supabase/Postgres errors into Italian messages for beginners. */
export function messaggioErrore(e: unknown): string {
  const m = (e as { message?: string })?.message ?? String(e);
  if (/Invalid login credentials/i.test(m)) return 'Nickname o password non corretti.';
  if (/already registered|already been registered/i.test(m)) return 'Questo nickname è già usato: scegline un altro.';
  if (/Codice classe inesistente/i.test(m)) return 'Il codice classe non esiste: controlla con il docente.';
  if (/Database error saving new user/i.test(m)) return 'Iscrizione non riuscita: controlla il codice classe o scegli un altro nickname.';
  if (/Password should be at least/i.test(m)) return 'La password deve avere almeno 6 caratteri.';
  if (/rate limit/i.test(m)) return 'Troppi tentativi in poco tempo: riprova tra qualche minuto.';
  if (/Failed to fetch|NetworkError/i.test(m)) return 'Connessione non riuscita: controlla internet e riprova.';
  return m;
}
