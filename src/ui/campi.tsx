import { useEffect, useState } from 'react';
import { PIANO_DEI_CONTI, trovaConto } from '../domain/conti';
import { euro, parseEuro } from '../domain/formato';

/** Amount field: free typing, normalised to 1.234,56 when leaving the field. */
export function CampoImporto(props: { value: number; onChange: (c: number) => void; disabled?: boolean; label?: string }) {
  const [text, setText] = useState(euro(props.value));
  useEffect(() => setText(euro(props.value)), [props.value]);
  return (
    <input
      className="importo"
      inputMode="decimal"
      aria-label={props.label}
      disabled={props.disabled}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const c = parseEuro(text);
        props.onChange(c);
        setText(euro(c));
      }}
    />
  );
}

const percento = (n: number) => (n ? String(n).replace('.', ',') : '');

/** Rate field: "12,5" or "12.5" -> 12.5. */
export function CampoPercentuale(props: { value: number; onChange: (n: number) => void; label?: string }) {
  const [text, setText] = useState(percento(props.value));
  useEffect(() => setText(percento(props.value)), [props.value]);
  return (
    <input
      className="percentuale"
      inputMode="decimal"
      aria-label={props.label}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const n = Number(text.trim().replace('%', '').replace(',', '.'));
        const v = Number.isFinite(n) && n >= 0 && n <= 100 ? n : 0;
        props.onChange(v);
        setText(percento(v));
      }}
    />
  );
}

const etichetta = (codice: number) => `${codice} - ${trovaConto(codice)?.nome ?? ''}`;

/** Account picker: type the code or part of the name, pick from the list. */
export function CampoConto(props: { value: number | null; onChange: (c: number | null) => void; label?: string }) {
  const [text, setText] = useState(props.value != null ? etichetta(props.value) : '');
  useEffect(() => setText(props.value != null ? etichetta(props.value) : ''), [props.value]);
  const commit = (t: string) => {
    const m = /^\s*(\d+)/.exec(t);
    if (m && trovaConto(Number(m[1]))) {
      props.onChange(Number(m[1]));
      setText(etichetta(Number(m[1])));
      return;
    }
    const q = t.trim().toLowerCase();
    const hit = q ? PIANO_DEI_CONTI.filter((c) => c.nome.toLowerCase().includes(q)) : [];
    if (hit.length === 1) {
      props.onChange(hit[0].codice);
      setText(etichetta(hit[0].codice));
    } else if (!q) {
      props.onChange(null);
    }
  };
  return (
    <input
      className="conto"
      list="piano-dei-conti"
      aria-label={props.label}
      placeholder="codice o nome del conto"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        // Picking from the datalist sets the full label at once.
        if (/^\d+ - /.test(e.target.value)) commit(e.target.value);
      }}
      onBlur={() => commit(text)}
    />
  );
}

export function ElencoConti() {
  return (
    <datalist id="piano-dei-conti">
      {PIANO_DEI_CONTI.map((c) => (
        <option key={c.codice} value={etichetta(c.codice)} />
      ))}
    </datalist>
  );
}
