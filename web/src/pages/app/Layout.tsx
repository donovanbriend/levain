import { Navigate, NavLink, Outlet, useNavigate } from 'react-router';
import { useAuth } from '../../auth';
import { Brand } from '../../components/Brand';

export function AppLayout() {
  const { me, loading, logout } = useAuth();
  const navigate = useNavigate();
  if (loading) return null;
  if (!me) return <Navigate to="/connexion" replace />;

  return (
    <div className="shell">
      <aside className="rail">
        <Brand to="/app/carnet" />
        <div className="rail-bakery">
          <span className="print">Boutique</span>
          <strong>{me.bakery.name}</strong>
          {me.bakery.city && <span className="small" style={{ opacity: 0.75 }}>{me.bakery.city}</span>}
        </div>
        <nav aria-label="Back-office">
          <NavLink to="/app/carnet">Carnet</NavLink>
          <NavLink to="/app/fournee">Fournée</NavLink>
          <NavLink to="/app/catalogue">Catalogue</NavLink>
          <NavLink to="/app/reglages">Réglages</NavLink>
        </nav>
        <div className="rail-foot">
          <a className="btn btn--quiet btn--small" href={`/b/${me.bakery.slug}`} target="_blank" rel="noreferrer">
            Voir ma boutique ↗
          </a>
          <button
            className="btn btn--quiet btn--small"
            onClick={async () => {
              await logout();
              navigate('/');
            }}
          >
            Se déconnecter
          </button>
        </div>
      </aside>
      <main className="main">
        {me.bakery.isDemo && (
          <p className="demo-banner">
            <strong>Démonstration.</strong>
            <span>Boulangerie fictive : modifiez tout ce que vous voulez, le carnet est remis à zéro chaque nuit.</span>
          </p>
        )}
        <Outlet />
      </main>
    </div>
  );
}
