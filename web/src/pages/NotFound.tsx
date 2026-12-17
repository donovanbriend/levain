import { Link } from 'react-router';

export function NotFound({ message = 'Cette page n’existe pas.' }: { message?: string }) {
  return (
    <main className="auth">
      <div className="auth-card">
        <span className="print">Erreur 404</span>
        <p className="title">Page introuvable</p>
        <p>{message}</p>
        <Link className="btn btn--ghost" to="/">Revenir à l'accueil</Link>
      </div>
    </main>
  );
}
