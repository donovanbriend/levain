import { api, type Me } from '../api';

export const DEMO_SLUG = 'fournil-augustine';
export const REPO_URL = 'https://github.com/donovanbriend/levain';

/** Ouvre une session sur la boulangerie de démonstration. */
export function enterDemo(): Promise<Me> {
  return api<Me>('/auth/demo', { method: 'POST' });
}
