/** Client HTTP de l'API Levain : cookies de session, erreurs en français. */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method: init.method ?? 'GET',
    headers: init.body !== undefined ? { 'content-type': 'application/json' } : undefined,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    credentials: 'same-origin',
  });
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = Array.isArray(data.message) ? data.message[0] : data.message;
    throw new ApiError(
      res.status,
      res.status === 429 ? 'Trop de tentatives : patientez une minute.' : msg || 'Le serveur ne répond pas : réessayez.',
    );
  }
  return data as T;
}

export type Source = 'en_ligne' | 'telephone' | 'comptoir';
export type Status = 'a_preparer' | 'prete' | 'retiree' | 'annulee';

export interface Variant { id?: string; label: string; priceCents: number }
export interface Product { id: string; name: string; description: string; category: string; active: boolean; variants: Variant[] }
export interface OrderItem { productName: string; variantLabel: string; unitPriceCents: number; quantity: number; inscription: string }
export interface Order {
  id: string; number: number; customerName: string; customerPhone: string; customerEmail: string;
  pickupDate: string; pickupTime: string; source: Source; status: Status; note: string; totalCents: number;
  items: OrderItem[];
}
export interface Me { user: { id: string; email: string; name: string }; bakery: { id: string; slug: string; name: string; city: string; isDemo: boolean } }
export interface Hours { weekday: number; opens: string; closes: string }
export interface Settings {
  slug: string; isDemo: boolean; name: string; city: string; address: string; phone: string;
  slotMinutes: number; slotCapacity: number; leadHours: number; bookingDays: number;
  hours: Hours[]; closures: { day: string; reason: string }[];
}
export interface Production {
  date: string;
  lines: { productName: string; variantLabel: string; quantity: number; orders: number; inscriptions: string[] }[];
  pickups: Order[];
}
export interface Shop {
  bakery: { slug: string; name: string; city: string; address: string; phone: string; isDemo: boolean };
  products: Product[]; days: string[]; hours: Hours[]; leadHours: number;
}
export interface Slot { time: string; remaining: number }
