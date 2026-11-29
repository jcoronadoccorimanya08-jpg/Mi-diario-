/**
 * Lo nuevo de la 1.5 en «Mi día»: la lista de «para mañana» (se marca con ✓ al día siguiente), «¿Qué soñaste?» y la
 * cápsula del tiempo (una carta para tu yo del futuro, cerrada hasta su fecha).
 */
import { useEffect, useRef, useState } from 'react';
import { celebrate } from './Confetti';
import { addDays, addMonths, formatLong, formatWithYear, localDateOf, type ISODate } from '../lib/dates';
import { capsuleNudge, capsuleState, TODO_MAX, todoOf } from '../lib/engine';
import { haptic, toast } from '../lib/feedback';
import { actions } from '../lib/store';
import type { AppState, Entry, TodoItem } from '../lib/types';

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Lo que anotaste la noche anterior para este día: cada cosa se marca con un toque. */
export function TodoToday({ state, date, today }: { state: AppState; date: ISODate; today: ISODate }) {
  const from = addDays(date, -1);
  const items = todoOf(state.entries[from]);
  if (!items.length) return null;
  const done = items.filter((x) => x.ok).length;
  const left = items.length - done;
  const isToday = date === today;
  return (
    <section className="card dy-todo-today" aria-label={isToday ? 'Para hoy' : 'Lo que tenías para este día'}>
      <div className="dy-head">
        <h2 className="card-title">{isToday ? '✅ Para hoy' : '✅ Lo que tenías para este día'}</h2>
        <span className="dy-count">
          {done} de {items.length}
        </span>
      </div>
      <p className="fine">{isToday ? 'Lo anotaste anoche. Tócalo cuando lo hagas.' : `Lo anotaste el ${formatLong(from)}.`}</p>
      <ul className="dy-checks">
        {items.map((x, i) => (
          <li key={`${i}-${x.t}`}>
            <button
              type="button"
              role="checkbox"
              aria-checked={Boolean(x.ok)}
              className={`dy-check ${x.ok ? 'on' : ''}`}
              onClick={() => {
                haptic(12);
                actions.toggleTodo(from, i);
                if (!x.ok && done + 1 === items.length) {
                  celebrate('day');
                  toast('¡Hiciste todo lo que te propusiste! 🎉', 'reward');
                }
              }}
            >
              <span className="dy-box" aria-hidden="true">
                {x.ok ? '✓' : ''}
              </span>
              <span className="dy-check-t">{x.t}</span>
            </button>
          </li>
        ))}
      </ul>
      {left === 0 ? (
        <p className="dy-todo-all">🎉 Todo hecho. Bien ahí.</p>
      ) : (
        isToday && (
          <button
            type="button"
            className="btn"
            onClick={() => {
              const n = actions.carryTodo(from, date);
              toast(n ? `${plural(n, 'cosa pasó', 'cosas pasaron')} a tu lista de mañana.` : 'Eso ya estaba en tu lista de mañana.', n ? 'success' : 'neutral');
            }}
          >
            ➡️ Pasar lo que falta a mañana ({left})
          </button>
        )
      )}
    </section>
  );
}

/** «Para mañana» como lista: una cosa por renglón (hasta 8). Se guarda sola. */
export function TodoEditor({ date, entry }: { date: ISODate; entry: Entry }) {
  const saved = todoOf(entry);
  const savedKey = JSON.stringify(saved);
  const [items, setItems] = useState<TodoItem[]>(saved);
  const [draft, setDraft] = useState('');
  const focused = useRef(false);
  const timer = useRef(0);
  const latest = useRef({ items, draft, savedKey });
  latest.current = { items, draft, savedKey };

  // Si cambió desde otro lado (pasaste lo que faltaba o llegó de tu otro dispositivo), se actualiza.
  useEffect(() => {
    if (!focused.current) setItems(JSON.parse(savedKey) as TodoItem[]);
  }, [savedKey]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const commit = (next: TodoItem[]) => {
    window.clearTimeout(timer.current);
    const clean = next.filter((x) => x.t.trim());
    if (JSON.stringify(clean) !== latest.current.savedKey) actions.setTodo(date, clean);
  };
  const later = (next: TodoItem[]) => {
    setItems(next);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => commit(latest.current.items), 700);
  };
  const add = (text: string) => {
    const t = text.trim().slice(0, 120);
    const base = latest.current.items.filter((x) => x.t.trim());
    if (!t || base.length >= TODO_MAX) return base;
    const next = [...base, { t }];
    setItems(next);
    setDraft('');
    return next;
  };

  return (
    <div
      className="dy-todo"
      onFocus={() => {
        focused.current = true;
      }}
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget as Node | null)) return;
        focused.current = false;
        // Lo que dejaste escrito en «Agregar» también se guarda.
        const next = latest.current.draft.trim() ? add(latest.current.draft) : latest.current.items.filter((x) => x.t.trim());
        setItems(next);
        commit(next);
      }}
    >
      <span className="dy-todo-h">➡️ Para mañana</span>
      {items.map((x, i) => (
        <div key={i} className="dy-todo-row">
          <span className="dy-todo-n" aria-hidden="true">
            {i + 1}.
          </span>
          <input className="field" value={x.t} maxLength={120} aria-label={`Para mañana, ${i + 1}`} onChange={(e) => later(items.map((y, j) => (j === i ? { ...y, t: e.target.value } : y)))} />
          <button
            type="button"
            className="btn dy-todo-x"
            aria-label={`Quitar ${x.t || 'este renglón'}`}
            onClick={() => {
              const next = items.filter((_, j) => j !== i);
              setItems(next);
              commit(next);
            }}
          >
            ✕
          </button>
        </div>
      ))}
      {items.length < TODO_MAX ? (
        <form
          className="dy-newtag"
          onSubmit={(e) => {
            e.preventDefault();
            commit(add(draft));
          }}
        >
          <input className="field" value={draft} maxLength={120} onChange={(e) => setDraft(e.target.value)} placeholder={items.length ? 'Otra cosa más…' : 'Ej.: llevar el mandil, repasar anatomía…'} aria-label="Agregar para mañana" />
          <button type="submit" className="btn" disabled={!draft.trim()} aria-label="Agregar a mañana">
            Agregar
          </button>
        </form>
      ) : (
        <p className="fine">Ya tienes {TODO_MAX}: para un día, con eso basta.</p>
      )}
      <p className="fine">Mañana te sale arriba para marcar cada cosa con ✓.</p>
    </div>
  );
}

/** ¿Qué soñaste? Se escribe en el día en que te levantas. */
export function DreamCard({ date, entry }: { date: ISODate; entry: Entry }) {
  const [text, setText] = useState(entry.dream ?? '');
  const timer = useRef(0);
  const latest = useRef(text);
  latest.current = text;
  const savedRef = useRef(entry.dream ?? '');
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const flush = () => {
    window.clearTimeout(timer.current);
    if (latest.current.trim() === savedRef.current.trim()) return;
    savedRef.current = latest.current;
    actions.setDream(date, latest.current);
  };

  if (entry.noDream && !text.trim())
    return (
      <section className="card dy-dream">
        <p>
          😴 <b>No soñaste</b> <span className="muted">(o no te acuerdas). También es información.</span>
        </p>
        <button type="button" className="btn" onClick={() => actions.setDream(date, '')}>
          Sí me acordé de algo
        </button>
      </section>
    );

  return (
    <section className="card dy-dream">
      <h2 className="card-title">🌙 ¿Qué soñaste?</h2>
      <textarea
        className="field"
        rows={3}
        value={text}
        maxLength={4000}
        placeholder="Aunque sea un pedacito: un lugar, alguien, cómo te sentiste…"
        aria-label="Qué soñaste"
        onChange={(e) => {
          setText(e.target.value);
          window.clearTimeout(timer.current);
          timer.current = window.setTimeout(flush, 700);
        }}
        onBlur={flush}
      />
      {!text.trim() && (
        <button
          type="button"
          className="btn"
          onClick={() => {
            haptic(10);
            actions.setDream(date, '', true);
          }}
        >
          No soñé / no me acuerdo
        </button>
      )}
      <p className="fine">Si lo anotas apenas te levantas, se te queda más (y después lo puedes buscar).</p>
    </section>
  );
}

/** Cuando una cápsula ya se puede abrir, sale arriba en «Mi día». */
export function CapsuleBanner({ state, today }: { state: AppState; today: ISODate }) {
  const ready = (state.capsules ?? []).filter((c) => capsuleState(c, today) === 'ready');
  const [open, setOpen] = useState(false);
  const c = ready[0];
  if (!c) return null;
  return (
    <section className="card dy-capsule-ready" role="status">
      {open ? (
        <>
          <p className="muted">
            💌 Carta de tu yo del {formatWithYear(c.at)}
          </p>
          <p className="dy-capsule-text">{c.text}</p>
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              actions.readCapsule(c.id);
              setOpen(false);
              toast('Queda guardada en «Cartas que ya abriste».', 'success');
            }}
          >
            Ya la leí
          </button>
        </>
      ) : (
        <>
          <p>
            <b>💌 Se abrió tu cápsula del tiempo</b>
            <br />
            <span className="muted">
              La escribiste el {formatWithYear(c.at)}
              {ready.length > 1 ? ` (y hay ${plural(ready.length - 1, 'más', 'más')} esperando)` : ''}.
            </span>
          </p>
          <button
            type="button"
            className="btn primary"
            onClick={() => {
              haptic([20, 40, 20]);
              celebrate('day');
              setOpen(true);
            }}
          >
            Abrir la carta
          </button>
        </>
      )}
    </section>
  );
}

// El borrador de la carta queda mientras la app está abierta (si cambias de pestaña no se pierde). Nunca se guarda
// sin cifrar: al bloquearse la app se va.
let capsuleDraft = '';
let capsuleMonths = 3;

/** Cápsula del tiempo: una carta que se abre sola en 3, 6 o 12 meses. Hasta entonces no se puede leer. */
export function CapsuleCard({ state, today }: { state: AppState; today: ISODate }) {
  const caps = state.capsules ?? [];
  const closed = caps.filter((c) => capsuleState(c, today) === 'closed').sort((a, b) => a.open.localeCompare(b.open));
  const read = caps.filter((c) => c.read).sort((a, b) => (b.read ?? '').localeCompare(a.read ?? ''));
  const nudge = capsuleNudge(state, today);
  const [writing, setWriting] = useState(Boolean(capsuleDraft));
  const [text, setTextState] = useState(capsuleDraft);
  const [months, setMonthsState] = useState(capsuleMonths);
  const setText = (t: string) => {
    capsuleDraft = t;
    setTextState(t);
  };
  const setMonths = (m: number) => {
    capsuleMonths = m;
    setMonthsState(m);
  };
  const opens = addMonths(today, months);

  return (
    <section className={`card dy-capsule ${nudge && !writing ? 'nudge' : ''}`}>
      <h2 className="card-title">⏳ Cápsula del tiempo</h2>
      {!writing ? (
        <>
          <p className="muted">{nudge ? 'Es domingo: ¿le escribes unas líneas a tu yo del futuro? Qué te preocupa hoy, qué esperas, un consejo…' : 'Una carta para tu yo del futuro: queda cerrada y se abre sola en 3, 6 o 12 meses.'}</p>
          <button type="button" className="btn" onClick={() => setWriting(true)}>
            ✉️ Escribir una carta
          </button>
        </>
      ) : (
        <div className="stack">
          <div className="segmented" role="radiogroup" aria-label="Se abre en">
            {[3, 6, 12].map((m) => (
              <button key={m} type="button" role="radio" aria-checked={months === m} onClick={() => setMonths(m)}>
                {m} meses
              </button>
            ))}
          </div>
          <textarea className="field dy-capsule-field" rows={6} value={text} maxLength={20000} onChange={(e) => setText(e.target.value)} placeholder="Querido yo del futuro…" aria-label="Tu carta" />
          <p className="fine">
            Se abre el {formatWithYear(opens)}. Hasta entonces no se puede leer (ni tú).
          </p>
          <div className="btn-row">
            <button type="button" className="btn ghost" onClick={() => setWriting(false)}>
              Después
            </button>
            <button
              type="button"
              className="btn primary"
              disabled={!text.trim()}
              onClick={() => {
                actions.addCapsule(text, months, today);
                setText('');
                setWriting(false);
                haptic([20, 40, 20]);
                toast(`Cápsula cerrada 🔒 Se abre el ${formatWithYear(opens)}.`, 'reward');
              }}
            >
              🔒 Cerrar la cápsula
            </button>
          </div>
        </div>
      )}
      {closed.length > 0 && (
        <p className="fine">
          🔒 {closed.length === 1 ? 'Tienes 1 cápsula cerrada' : `Tienes ${closed.length} cápsulas cerradas`}: la próxima se abre el {formatWithYear(closed[0]!.open)}.
        </p>
      )}
      {read.length > 0 && (
        <details className="dy-capsule-read">
          <summary>💌 Cartas que ya abriste ({read.length})</summary>
          {read.map((c) => (
            <article key={c.id}>
              <small className="muted">
                Escrita el {formatWithYear(c.at)} · abierta el {formatWithYear(localDateOf(c.read!))}
              </small>
              <p className="dy-capsule-text">{c.text}</p>
            </article>
          ))}
        </details>
      )}
    </section>
  );
}
