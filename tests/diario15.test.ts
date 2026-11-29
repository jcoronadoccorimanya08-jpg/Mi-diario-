import { describe, expect, it } from 'vitest';
import { keepNewFields, mergeCapsules } from '../src/lib/compat';
import { capsuleNudge, capsuleState, daysShare, hasContent, mergeEntries, search, todoOf, todoText } from '../src/lib/engine';
import { initialState } from '../src/lib/store';
import { sanitizeState } from '../src/lib/sanitize';
import type { AppState, Capsule, Entry } from '../src/lib/types';

const lp = (date: string, hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number) as [number, number];
  return new Date(Date.UTC(+date.slice(0, 4), +date.slice(5, 7) - 1, +date.slice(8, 10), h + 4, m));
};
const base = (): AppState => initialState('2026-11-20');
const cap = (id: string, at: string, open: string, extra: Partial<Capsule> = {}): Capsule => ({ id, at, open, text: `carta ${id}`, ...extra });

describe('para mañana como lista (1.5)', () => {
  it('la lista vieja en texto se parte por líneas, comas o «1.»', () => {
    expect(todoOf({ date: '2026-11-20', tomorrow: 'Llevar el mandil, repasar anatomía' }).map((x) => x.t)).toEqual(['Llevar el mandil', 'repasar anatomía']);
    expect(todoOf({ date: '2026-11-20', tomorrow: '1. Gym 2. Leer\n3) Llamar a mi mamá' }).map((x) => x.t)).toEqual(['Gym', 'Leer', 'Llamar a mi mamá']);
    expect(todoOf({ date: '2026-11-20' })).toEqual([]);
  });

  it('con la lista guardada se usa la lista (con sus ✓) y el texto queda para las versiones viejas', () => {
    const todo = [{ t: 'Gym', ok: true as const }, { t: 'Leer' }];
    const e: Entry = { date: '2026-11-20', todo, tomorrow: todoText(todo) };
    expect(todoText(todo)).toBe('1. Gym\n2. Leer');
    expect(todoOf(e)).toEqual(todo);
    expect(hasContent({ date: '2026-11-20', todo: [{ t: 'Gym' }] })).toBe(true);
  });

  it('si una versión vieja cambió el texto en el otro dispositivo, gana ese texto y quedan los ✓ de lo que sigue igual', () => {
    const todo = [{ t: 'Gym', ok: true as const }, { t: 'Leer' }];
    const e: Entry = { date: '2026-11-20', todo, tomorrow: '1. Gym\n2. Leer\n3. Comprar pan' };
    expect(todoOf(e)).toEqual([{ t: 'Gym', ok: true }, { t: 'Leer' }, { t: 'Comprar pan' }]);
    // Si en la versión vieja borró todo, la lista también se va.
    expect(todoOf({ date: '2026-11-20', todo })).toEqual([]);
  });
});

describe('sueños y búsqueda', () => {
  it('lo que soñaste cuenta como escrito y se puede buscar', () => {
    const s = base();
    s.entries['2026-11-21'] = { date: '2026-11-21', dream: 'Volaba sobre el Illimani', savedAt: lp('2026-11-21', '07:00').toISOString() };
    expect(hasContent(s.entries['2026-11-21'])).toBe(true);
    expect(search(s, { text: 'illimani' }).map((e) => e.date)).toEqual(['2026-11-21']);
    // «No soñé» solo no cuenta como día escrito.
    expect(hasContent({ date: '2026-11-22', noDream: true })).toBe(false);
  });
});

describe('cápsula del tiempo', () => {
  it('cerrada hasta su fecha, lista ese día y leída después', () => {
    const c = cap('a', '2026-11-20', '2027-02-20');
    expect(capsuleState(c, '2027-02-19')).toBe('closed');
    expect(capsuleState(c, '2027-02-20')).toBe('ready');
    expect(capsuleState({ ...c, read: '2027-02-20T12:00:00.000Z' }, '2027-03-01')).toBe('read');
  });

  it('el domingo te recuerda escribir una si no escribiste ninguna en la semana', () => {
    const s = base();
    expect(capsuleNudge(s, '2026-11-29')).toBe(true); // domingo
    expect(capsuleNudge(s, '2026-11-28')).toBe(false); // sábado
    s.capsules = [cap('a', '2026-11-25', '2027-02-25')];
    expect(capsuleNudge(s, '2026-11-29')).toBe(false);
    expect(capsuleNudge(s, '2026-12-06')).toBe(true);
  });

  it('las cápsulas de los dos dispositivos se juntan sin perder la lectura', () => {
    const a = [cap('a', '2026-11-20', '2027-02-20', { read: '2027-02-20T12:00:00.000Z' }), cap('b', '2026-11-22', '2027-05-22')];
    const b = [cap('a', '2026-11-20', '2027-02-20'), cap('c', '2026-11-21', '2027-11-21')];
    const m = mergeCapsules(a, b)!;
    expect(m.map((c) => c.id)).toEqual(['a', 'c', 'b']);
    expect(m[0]!.read).toBe('2027-02-20T12:00:00.000Z');
    expect(mergeCapsules(undefined, undefined)).toBeUndefined();
  });
});

describe('versiones viejas en el otro dispositivo', () => {
  it('lo nuevo que llegó borrado se recupera de lo que ya había aquí', () => {
    const local = base();
    local.entries['2026-11-21'] = { date: '2026-11-21', text: 'hoy', todo: [{ t: 'Gym' }], tomorrow: '1. Gym', dream: 'un sueño', noDream: undefined };
    local.capsules = [cap('a', '2026-11-21', '2027-02-21')];
    const remote = base();
    remote.entries['2026-11-21'] = { date: '2026-11-21', text: 'hoy y más', tomorrow: '1. Gym' };
    const out = keepNewFields(remote, local);
    expect(out.entries['2026-11-21']).toMatchObject({ text: 'hoy y más', todo: [{ t: 'Gym' }], dream: 'un sueño' });
    expect(out.capsules?.map((c) => c.id)).toEqual(['a']);
    // Si no faltaba nada, queda tal cual.
    expect(keepNewFields(out, local)).toBe(out);
  });

  it('al juntar el diario de otro dispositivo, la lista de un día se queda con el más nuevo', () => {
    const mine = { '2026-11-21': { date: '2026-11-21', text: 'a', todo: [{ t: 'Gym' }], tomorrow: '1. Gym', updatedAt: '2026-11-21T10:00:00.000Z' } };
    const other = { '2026-11-21': { date: '2026-11-21', text: 'a', todo: [{ t: 'Gym', ok: true as const }], tomorrow: '1. Gym', updatedAt: '2026-11-22T10:00:00.000Z' } };
    expect(todoOf(mergeEntries(mine, other).entries['2026-11-21'])).toEqual([{ t: 'Gym', ok: true }]);
  });

  it('lo nuevo se valida al abrir: lista de hasta 8, sueño y cápsulas (una lista vacía se guarda)', () => {
    const s = base() as unknown as Record<string, unknown>;
    const raw = {
      ...s,
      entries: {
        '2026-11-21': { date: '2026-11-21', todo: [...Array.from({ length: 10 }, (_, i) => ({ t: `cosa ${i}` })), { t: '' }, { t: 'x', ok: 'si' }], dream: 'soñé', noDream: true },
      },
      capsules: [cap('a', '2026-11-21', '2027-02-21'), { id: 'mal', at: 'ayer', open: '2027-01-01', text: 'x' }],
    };
    const st = sanitizeState(raw)!;
    expect(st.entries['2026-11-21']!.todo).toHaveLength(8);
    expect(st.entries['2026-11-21']!.dream).toBe('soñé');
    expect(st.capsules?.map((c) => c.id)).toEqual(['a']);
    expect(sanitizeState({ ...s, capsules: [] })!.capsules).toEqual([]);
    expect(sanitizeState({ ...s })!.capsules).toBeUndefined();
  });
});

describe('para Val Q (solo fechas)', () => {
  it('manda solo qué días escribiste a tiempo en los últimos 30 días, sin nada del texto', () => {
    const s = base();
    s.entries['2026-11-21'] = { date: '2026-11-21', text: 'secreto', savedAt: lp('2026-11-21', '22:00').toISOString() };
    s.entries['2026-11-22'] = { date: '2026-11-22', text: 'tarde', savedAt: lp('2026-11-24', '10:00').toISOString() };
    s.entries['2026-11-23'] = { date: '2026-11-23', mood: 4, savedAt: lp('2026-11-24', '01:30').toISOString() };
    const out = daysShare(s, lp('2026-11-24', '09:00'));
    expect(out.days).toEqual({ '2026-11-21': 1, '2026-11-23': 1 });
    expect(JSON.stringify(out)).not.toContain('secreto');
  });
});
