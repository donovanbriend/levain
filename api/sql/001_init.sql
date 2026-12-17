-- Levain : schéma initial.
--
-- Multi-boulangeries par Row-Level Security : chaque table métier porte
-- bakery_id, et l'API se connecte avec le rôle levain_app, qui ne voit que les
-- lignes de la boulangerie posée dans le paramètre de transaction app.bakery_id.
-- Une requête qui oublierait son « where bakery_id = … » ne fuit donc rien.
--
-- Les rares lectures qui doivent traverser les boulangeries (trouver une
-- boutique par son adresse, retrouver un compte à la connexion) passent par des
-- fonctions SECURITY DEFINER étroites, qui ne renvoient que le strict nécessaire.

do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'levain_app') then
    create role levain_app nologin;
  end if;
end $$;

create function app_bakery() returns uuid
  language sql stable
  as $$ select nullif(current_setting('app.bakery_id', true), '')::uuid $$;

-- Boulangeries -----------------------------------------------------------------

create table bakeries (
  id            uuid primary key,
  slug          text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) between 3 and 40),
  name          text not null check (length(name) between 2 and 80),
  city          text not null default '',
  address       text not null default '',
  phone         text not null default '',
  is_demo       boolean not null default false,
  slot_minutes  int not null default 30 check (slot_minutes in (15, 20, 30, 60)),
  slot_capacity int not null default 6 check (slot_capacity between 1 and 200),
  lead_hours    int not null default 24 check (lead_hours between 0 and 336),
  booking_days  int not null default 30 check (booking_days between 1 and 120),
  order_seq     int not null default 0,
  created_at    timestamptz not null default now()
);

create table users (
  id            uuid primary key default gen_random_uuid(),
  bakery_id     uuid not null references bakeries on delete cascade,
  email         text not null check (email ~ '^[^@\s]+@[^@\s]+$'),
  name          text not null default '',
  password_hash text not null,
  created_at    timestamptz not null default now()
);
create unique index users_email_key on users (lower(email));
create index on users (bakery_id);

-- Horaires d'ouverture (jours ISO : 1 = lundi … 7 = dimanche) et fermetures.
create table opening_hours (
  bakery_id uuid not null references bakeries on delete cascade,
  weekday   smallint not null check (weekday between 1 and 7),
  opens     time not null,
  closes    time not null check (closes > opens),
  primary key (bakery_id, weekday, opens)
);

create table closures (
  bakery_id uuid not null references bakeries on delete cascade,
  day       date not null,
  reason    text not null default '',
  primary key (bakery_id, day)
);

-- Catalogue ----------------------------------------------------------------------

create table products (
  id          uuid primary key default gen_random_uuid(),
  bakery_id   uuid not null references bakeries on delete cascade,
  name        text not null check (length(name) between 1 and 80),
  description text not null default '',
  category    text not null default '',
  active      boolean not null default true,
  position    int not null default 0,
  created_at  timestamptz not null default now()
);
create index on products (bakery_id, position);

-- Une variante = une taille ou un format vendu à un prix donné (« 6 parts »).
create table variants (
  id          uuid primary key default gen_random_uuid(),
  bakery_id   uuid not null references bakeries on delete cascade,
  product_id  uuid not null references products on delete cascade,
  label       text not null default '',
  price_cents int not null check (price_cents between 0 and 1000000),
  position    int not null default 0
);
create index on variants (product_id, position);

-- Commandes ----------------------------------------------------------------------

create table orders (
  id             uuid primary key default gen_random_uuid(),
  bakery_id      uuid not null references bakeries on delete cascade,
  number         int not null,
  customer_name  text not null check (length(customer_name) between 1 and 80),
  customer_phone text not null default '',
  customer_email text not null default '',
  pickup_date    date not null,
  pickup_time    time not null,
  source         text not null check (source in ('en_ligne', 'telephone', 'comptoir')),
  status         text not null default 'a_preparer' check (status in ('a_preparer', 'prete', 'retiree', 'annulee')),
  note           text not null default '',
  total_cents    int not null default 0,
  created_at     timestamptz not null default now(),
  unique (bakery_id, number)
);
create index on orders (bakery_id, pickup_date, pickup_time);

-- Les lignes gardent une copie du nom et du prix : modifier le catalogue
-- ne réécrit pas les commandes déjà passées.
create table order_items (
  id               uuid primary key default gen_random_uuid(),
  bakery_id        uuid not null references bakeries on delete cascade,
  order_id         uuid not null references orders on delete cascade,
  variant_id       uuid references variants on delete set null,
  product_name     text not null,
  variant_label    text not null default '',
  unit_price_cents int not null,
  quantity         int not null check (quantity between 1 and 500),
  inscription      text not null default ''
);
create index on order_items (order_id);

-- Liste d'attente de la page tarifs (hors boulangerie, insertion seule).
create table waitlist (
  id          uuid primary key default gen_random_uuid(),
  email       text not null check (email ~ '^[^@\s]+@[^@\s]+$'),
  bakery_name text not null default '',
  created_at  timestamptz not null default now()
);
create unique index waitlist_email_key on waitlist (lower(email));

-- Row-Level Security --------------------------------------------------------------

alter table bakeries enable row level security;
create policy tenant on bakeries
  using (id = app_bakery()) with check (id = app_bakery());

do $$
declare t text;
begin
  foreach t in array array['users', 'opening_hours', 'closures', 'products', 'variants', 'orders', 'order_items'] loop
    execute format('alter table %I enable row level security', t);
    execute format('create policy tenant on %I using (bakery_id = app_bakery()) with check (bakery_id = app_bakery())', t);
    execute format('grant select, insert, update, delete on %I to levain_app', t);
  end loop;
end $$;

grant select, insert, update on bakeries to levain_app;

alter table waitlist enable row level security;
create policy insert_only on waitlist for insert to levain_app with check (true);
grant insert on waitlist to levain_app;

-- Fonctions transverses (SECURITY DEFINER, sortie minimale) -----------------------

create function public_bakery(p_slug text)
  returns table (id uuid, slug text, name text, city text, address text, phone text, is_demo boolean)
  language sql stable security definer set search_path = public
  as $$ select id, slug, name, city, address, phone, is_demo from bakeries where slug = lower(p_slug) $$;

create function login_lookup(p_email text)
  returns table (user_id uuid, bakery_id uuid, password_hash text)
  language sql stable security definer set search_path = public
  as $$ select id, bakery_id, password_hash from users where lower(email) = lower(p_email) $$;

create function slug_taken(p_slug text) returns boolean
  language sql stable security definer set search_path = public
  as $$ select exists (select 1 from bakeries where slug = lower(p_slug)) $$;

revoke all on function public_bakery(text), login_lookup(text), slug_taken(text) from public;
grant execute on function public_bakery(text), login_lookup(text), slug_taken(text), app_bakery() to levain_app;
