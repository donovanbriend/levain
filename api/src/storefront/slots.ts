import { addDays, daysBetween, fromMinutes, isoWeekday, toMinutes } from '../common/clock';

export interface SlotRules {
  hours: { weekday: number; opens: string; closes: string }[];
  closures: string[];
  slotMinutes: number;
  slotCapacity: number;
  leadHours: number;
  bookingDays: number;
}

export interface Slot {
  time: string;
  remaining: number;
}

/**
 * Créneaux de retrait d'une journée. Un créneau commence à l'ouverture puis
 * toutes les `slotMinutes`, tant qu'il finit avant la fermeture. Il disparaît
 * s'il tombe avant le délai de préparation (`leadHours`), et il est complet
 * quand `slotCapacity` commandes y sont déjà prévues.
 */
export function slotsForDay(
  date: string,
  rules: SlotRules,
  taken: Map<string, number>,
  now: { date: string; minutes: number },
): Slot[] {
  const dayOffset = daysBetween(now.date, date);
  if (dayOffset < 0 || dayOffset > rules.bookingDays) return [];
  if (rules.closures.includes(date)) return [];

  const earliest = now.minutes + rules.leadHours * 60 - dayOffset * 24 * 60;
  const weekday = isoWeekday(date);
  const slots: Slot[] = [];
  for (const h of rules.hours.filter((x) => x.weekday === weekday).sort((a, b) => a.opens.localeCompare(b.opens))) {
    const end = toMinutes(h.closes);
    for (let t = toMinutes(h.opens); t + rules.slotMinutes <= end; t += rules.slotMinutes) {
      if (t < earliest) continue;
      const time = fromMinutes(t);
      slots.push({ time, remaining: Math.max(0, rules.slotCapacity - (taken.get(time) ?? 0)) });
    }
  }
  return slots;
}

/** Premiers jours qui ont au moins un créneau libre (pour le sélecteur de date). */
export function openDays(rules: SlotRules, now: { date: string; minutes: number }, limit: number): string[] {
  const days: string[] = [];
  for (let i = 0; i <= rules.bookingDays && days.length < limit; i++) {
    const date = addDays(now.date, i);
    if (slotsForDay(date, rules, new Map(), now).length) days.push(date);
  }
  return days;
}
