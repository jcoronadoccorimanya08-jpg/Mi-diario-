/**
 * Para Val Q (solo en este teléfono, mismo sitio): qué días escribiste a tiempo, en `midiario.dias`. Solo fechas,
 * nunca lo que escribes. Val Q lo usa para marcar solo su «Diario del día».
 */
import { daysShare } from './engine';
import type { AppState } from './types';

export const DAYS_KEY = 'midiario.dias';

export function publishDays(state: AppState, now: Date = new Date()): void {
  try {
    const next = daysShare(state, now);
    const prev = JSON.parse(localStorage.getItem(DAYS_KEY) ?? 'null') as { days?: unknown } | null;
    if (JSON.stringify(prev?.days) === JSON.stringify(next.days)) return;
    localStorage.setItem(DAYS_KEY, JSON.stringify(next));
  } catch {
    /* sin espacio o modo privado: Val Q simplemente no lo marca solo */
  }
}
