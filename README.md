# Levain

**Le carnet de commandes des boulangeries artisanales, sans le carnet.**

Bûches de Noël, galettes, pièces montées, pains en nombre pour un mariage : ces commandes spéciales arrivent en ligne, au téléphone et au comptoir. Levain les range dans un seul carnet, calcule la fournée du lendemain et donne à chaque boulangerie sa propre page de commande.

> Projet personnel conçu comme un SaaS B2B multi-boulangeries. La boulangerie de démonstration, *Le Fournil d'Augustine*, est fictive. Son carnet est régénéré chaque nuit autour de la date du jour, en suivant la saison (bûches en décembre, galettes en janvier).

![Levain : le carnet de commandes, la boutique sur mobile et la fournée imprimée](docs/vitrine.png)

## Ce que fait la V1

| Écran | Pour qui | Ce qu'il fait |
|---|---|---|
| **Carnet** | le comptoir | Les commandes d'un jour, rangées par heure de retrait, avec un bandeau sur deux semaines. On passe une commande de « à préparer » à « prête » puis « retirée » (coup de tampon), et on cherche par nom, téléphone ou numéro. |
| **Noter une commande** | le comptoir | La saisie des commandes prises au téléphone ou au comptoir. Le boulanger reste maître de son planning : pas de limite de créneau. |
| **Fournée** | le labo | Pour un jour donné : les quantités à produire par produit et par format, les inscriptions à écrire sur les gâteaux et la liste des retraits. La page est mise en forme pour l'impression. |
| **Catalogue** | le boulanger | Produits, rubriques et formats (4, 6, 8 parts…) avec leurs prix, et mise en vente ou retrait de la vente en ligne. |
| **Réglages** | le boulanger | Horaires de retrait par jour (plusieurs plages), durée et capacité des créneaux, délai de préparation, fermetures exceptionnelles. |
| **Boutique** `/b/<adresse>` | les clients | Le client remplit son bon de commande, choisit un jour puis un créneau (les créneaux complets ne sont pas proposés) et suit sa commande sur une page de confirmation. |

<p align="center">
  <img src="docs/boutique-mobile.png" alt="Boutique publique sur mobile : produits et formats, avec quantités" width="260">
  &nbsp;&nbsp;
  <img src="docs/fournee-feuille.png" alt="Fournée imprimable : quantités à produire par produit et format, puis la liste des retraits" width="420">
</p>
<p align="center"><sub>La boutique d'une boulangerie, sur mobile · la fournée du lendemain, prête à imprimer</sub></p>

Pas encore dans la V1, volontairement : l'acompte en ligne (Stripe Connect), les rappels SMS et l'abonnement. La page d'accueil affiche un tarif envisagé et recueille une liste d'attente.

## Architecture

```
web/   React 19 + Vite + React Router — aucun kit d'interface, CSS écrit à la main
api/   NestJS 12 + PostgreSQL 17 (SQL écrit à la main, driver pg) — sert aussi le front compilé
```

### Multi-boulangeries par Row-Level Security

L'isolation entre boulangeries est garantie **par la base**, pas par la discipline du code :

- chaque table métier porte `bakery_id` et une politique RLS `bakery_id = app_bakery()` ([`api/sql/001_init.sql`](api/sql/001_init.sql)) ;
- l'API se connecte avec le rôle `levain_app`, qui n'est pas propriétaire des tables et ne peut donc pas contourner la RLS. Le compte propriétaire ne sert qu'aux migrations ;
- chaque requête passe par `Database.tenant(bakeryId, …)`, qui ouvre une transaction et y pose `app.bakery_id` avec `set_config(…, true)` : le réglage ne survit pas à la transaction et ne peut donc pas fuiter d'une requête à l'autre dans le pool ([`api/src/db/database.ts`](api/src/db/database.ts)) ;
- la boulangerie vient toujours du jeton de session, jamais d'un paramètre envoyé par le client ;
- les rares lectures qui traversent les boulangeries (trouver une boutique par son adresse, retrouver un compte à la connexion) passent par trois fonctions `SECURITY DEFINER` étroites, qui ne renvoient que le strict nécessaire.

Résultat : une requête qui oublierait son `where bakery_id = …` ne renvoie que les lignes de la boulangerie courante. Un test le vérifie directement en SQL ([`api/test/tenancy.test.ts`](api/test/tenancy.test.ts)).

### Autres choix

- **Capacité des créneaux sans dépassement.** La création d'une commande commence par incrémenter le compteur de la boulangerie (`update … returning order_seq`). Ce verrou de ligne sérialise les commandes simultanées : deux clients ne peuvent pas prendre la dernière place du même créneau. Le même compteur donne des numéros de commande courts, propres à chaque boulangerie.
- **Les commandes gardent une copie du nom et du prix** de chaque produit : modifier le catalogue ne réécrit pas les commandes déjà passées.
- **Heure de Paris** pour les créneaux et le délai de préparation (`date` + `time` locaux, pas de fuseau à convertir) ; l'horloge est injectable pour les tests.
- **Sécurité** : mots de passe Argon2id, session JWT en cookie `HttpOnly` / `SameSite=Lax`, limites de débit sur la connexion et les commandes publiques, CSP stricte (aucun script inline), validation zod de chaque entrée.

## Lancer le projet

Node 20.19 ou plus récent. **Ni Docker ni Postgres** nécessaires en développement : l'API tourne alors sur [PGlite](https://pglite.dev), Postgres compilé en WebAssembly, RLS comprise.

```bash
npm run setup   # dépendances api + web
npm run dev     # compile le front, lance l'API sur http://localhost:3012 (base en mémoire)
npm test        # 20 tests d'API sur un vrai moteur Postgres (PGlite)
```

Pour travailler sur le front avec rechargement à chaud : `cd web && npx vite` (proxy `/api` → `:3012`).

En production : `deploy/docker-compose.yml` (Postgres + une image Levain), secrets dans `deploy/.env` (modèle : `deploy/.env.example`).

## Tests

- `api/test/slots.test.ts` : découpage des créneaux, délai de préparation, capacité, fermetures.
- `api/test/tenancy.test.ts` : isolation entre boulangeries, au niveau HTTP et directement en SQL sous le rôle applicatif.
- `api/test/flows.test.ts` : inscription et connexion, commande en ligne (total, créneau complet, refus), commande prise au téléphone, récap de production, annulation, recherche, démo, liste d'attente.

La vérification des types (`npm run typecheck`) et les tests tournent aussi avant chaque déploiement.
