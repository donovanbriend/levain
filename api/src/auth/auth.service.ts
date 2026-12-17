import { ConflictException, Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { hash, verify } from '@node-rs/argon2';
import { randomUUID } from 'node:crypto';
import { Database } from '../db/database';
import { Session } from './session';

export interface SignupInput {
  bakeryName: string;
  slug: string;
  city: string;
  name: string;
  email: string;
  password: string;
}

/** Horaires par défaut d'une nouvelle boutique : du mardi au samedi en journée continue, dimanche matin. */
const DEFAULT_HOURS: [number, string, string][] = [
  [2, '07:00', '19:30'], [3, '07:00', '19:30'], [4, '07:00', '19:30'],
  [5, '07:00', '19:30'], [6, '07:00', '19:30'], [7, '07:00', '13:00'],
];

// Hachage factice : la connexion d'un e-mail inconnu coûte autant qu'un vrai mot de passe faux.
const DUMMY_HASH = hash('levain-dummy-password');

@Injectable()
export class AuthService {
  constructor(
    private readonly db: Database,
    private readonly jwt: JwtService,
  ) {}

  async signup(input: SignupInput): Promise<Session> {
    const taken = await this.db.anonymous((sql) =>
      sql.query<{ taken: boolean }>('select slug_taken($1) as taken', [input.slug]),
    );
    if (taken.rows[0].taken) throw new ConflictException('Cette adresse de boutique est déjà prise.');

    const bakeryId = randomUUID();
    const passwordHash = await hash(input.password);
    try {
      const userId = await this.db.tenant(bakeryId, async (sql) => {
        await sql.query(`insert into bakeries (id, slug, name, city) values ($1, $2, $3, $4)`, [
          bakeryId, input.slug, input.bakeryName, input.city,
        ]);
        for (const [weekday, opens, closes] of DEFAULT_HOURS) {
          await sql.query(`insert into opening_hours (bakery_id, weekday, opens, closes) values ($1, $2, $3, $4)`, [
            bakeryId, weekday, opens, closes,
          ]);
        }
        const u = await sql.query<{ id: string }>(
          `insert into users (bakery_id, email, name, password_hash) values ($1, $2, $3, $4) returning id`,
          [bakeryId, input.email, input.name, passwordHash],
        );
        return u.rows[0].id;
      });
      return { userId, bakeryId, demo: false };
    } catch (err: any) {
      if (err?.code === '23505') {
        throw new ConflictException(
          String(err.constraint ?? err.message).includes('email')
            ? 'Un compte existe déjà avec cet e-mail.'
            : 'Cette adresse de boutique est déjà prise.',
        );
      }
      throw err;
    }
  }

  async login(email: string, password: string): Promise<Session> {
    const found = await this.db.anonymous((sql) =>
      sql.query<{ user_id: string; bakery_id: string; password_hash: string }>('select * from login_lookup($1)', [email]),
    );
    const row = found.rows[0];
    const ok = row ? await verify(row.password_hash, password) : (await verify(await DUMMY_HASH, password), false);
    if (!row || !ok) throw new UnauthorizedException('E-mail ou mot de passe incorrect.');
    return { userId: row.user_id, bakeryId: row.bakery_id, demo: false };
  }

  sign(session: Session): Promise<string> {
    return this.jwt.signAsync({ sub: session.userId, bid: session.bakeryId, demo: session.demo });
  }

  async me(session: Session) {
    return this.db.tenant(session.bakeryId, async (sql) => {
      const u = await sql.query(`select id, email, name from users where id = $1`, [session.userId]);
      const b = await sql.query(`select id, slug, name, city, is_demo as "isDemo" from bakeries where id = $1`, [session.bakeryId]);
      if (!u.rows[0] || !b.rows[0]) throw new UnauthorizedException('Compte introuvable : reconnectez-vous.');
      return { user: u.rows[0], bakery: b.rows[0] };
    });
  }
}
