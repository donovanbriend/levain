import { describe, expect, it } from 'vitest';
import { openDays, slotsForDay, SlotRules } from '../src/storefront/slots';

const rules: SlotRules = {
  hours: [
    { weekday: 2, opens: '07:00', closes: '12:00' },
    { weekday: 2, opens: '15:00', closes: '16:00' },
    { weekday: 3, opens: '07:00', closes: '09:00' },
  ],
  closures: ['2026-12-23'],
  slotMinutes: 30,
  slotCapacity: 2,
  leadHours: 24,
  bookingDays: 30,
};
const now = { date: '2026-12-15', minutes: 10 * 60 }; // mardi 10 h

describe('créneaux de retrait', () => {
  it('découpe les plages horaires et ne propose rien sur un jour sans ouverture', () => {
    const slots = slotsForDay('2026-12-22', rules, new Map(), now); // mardi suivant
    expect(slots.map((s) => s.time)).toEqual([
      '07:00', '07:30', '08:00', '08:30', '09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '15:00', '15:30',
    ]);
    expect(slotsForDay('2026-12-21', rules, new Map(), now)).toEqual([]); // lundi
  });

  it('respecte le délai de préparation', () => {
    // Demain mercredi : 24 h après mardi 10 h = mercredi 10 h, après la fermeture de 9 h.
    expect(slotsForDay('2026-12-16', rules, new Map(), now)).toEqual([]);
    const sooner = slotsForDay('2026-12-16', { ...rules, leadHours: 22 }, new Map(), now);
    expect(sooner.map((s) => s.time)).toEqual(['08:00', '08:30']);
  });

  it('décompte les places prises et ferme les jours de fermeture exceptionnelle', () => {
    const taken = new Map([['07:00', 2], ['07:30', 1]]);
    const slots = slotsForDay('2026-12-22', rules, taken, now);
    expect(slots[0]).toEqual({ time: '07:00', remaining: 0 });
    expect(slots[1]).toEqual({ time: '07:30', remaining: 1 });
    expect(slotsForDay('2026-12-23', rules, new Map(), now)).toEqual([]);
  });

  it('refuse le passé et l’au-delà de la fenêtre de réservation', () => {
    expect(slotsForDay('2026-12-08', rules, new Map(), now)).toEqual([]);
    expect(slotsForDay('2027-01-19', rules, new Map(), now)).toEqual([]);
  });

  it('liste les prochains jours ouverts', () => {
    expect(openDays(rules, now, 3)).toEqual(['2026-12-22', '2026-12-29', '2026-12-30']);
  });
});
