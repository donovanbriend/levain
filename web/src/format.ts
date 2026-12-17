const euro = new Intl.NumberFormat('fr-FR', { style: 'currency', currency: 'EUR' });
export const eur = (cents: number) => euro.format(cents / 100);

const d = (date: string) => new Date(`${date}T12:00:00`);
const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', o);
export const dayLong = (date: string) => fmt({ weekday: 'long', day: 'numeric', month: 'long' }).format(d(date));
export const dayShort = (date: string) => fmt({ weekday: 'short', day: 'numeric', month: 'short' }).format(d(date));
export const weekdayShort = (date: string) => fmt({ weekday: 'short' }).format(d(date)).replace('.', '');
export const dayNum = (date: string) => d(date).getDate();

export const WEEKDAYS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];

/** Date du jour à Paris, au format AAAA-MM-JJ. */
export function todayParis(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Paris' }).format(new Date());
}

export function addDays(date: string, n: number): string {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
}

export const SOURCE_LABEL = { en_ligne: 'En ligne', telephone: 'Téléphone', comptoir: 'Comptoir' } as const;
export const STATUS_LABEL = { a_preparer: 'À préparer', prete: 'Prête', retiree: 'Retirée', annulee: 'Annulée' } as const;

export const plural = (n: number, one: string, many: string) => `${n} ${n > 1 ? many : one}`;

/** « 12,50 » → 1250 ; accepte la virgule ou le point. */
export function parseEuros(input: string): number | null {
  const v = Number(input.replace(/\s/g, '').replace('€', '').replace(',', '.'));
  return Number.isFinite(v) && v >= 0 ? Math.round(v * 100) : null;
}

/** Majuscule initiale seulement (« Jeudi 17 décembre », pas « Jeudi 17 Décembre »). */
export const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
