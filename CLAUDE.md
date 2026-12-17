# Levain — règles du dépôt

- **RLS d'abord** : toute nouvelle table métier porte `bakery_id`, active la RLS avec la politique `tenant`, et n'est accordée qu'à `levain_app`. Jamais de lecture inter-boulangeries hors fonction `SECURITY DEFINER` dédiée et minimale.
- Toute requête métier passe par `Database.tenant()` ; la boulangerie vient de la session (`CurrentSession`), jamais du corps ou de l'URL.
- Migrations : nouveau fichier `api/sql/NNN_*.sql`, jamais de modification d'un fichier déjà appliqué.
- Chaque entrée est validée par un schéma zod (`ZodPipe`) ; les messages d'erreur sont en français, sans excuse, et disent quoi corriger.
- Front : jetons de `web/src/styles.css` uniquement. Le manuscrit (Kalam, encre carbone) est réservé aux valeurs saisies ; le tampon est la seule animation.
- `npm test` (dans `api/`) doit passer avant tout commit. Rien d'infrastructure privée (IP, chemins d'hôte) dans le dépôt : `scripts/deploy.env` et `deploy/.env` restent hors git.
