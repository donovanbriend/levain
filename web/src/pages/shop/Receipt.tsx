import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router';
import { api, type Order } from '../../api';
import { Brand } from '../../components/Brand';
import { Ticket } from '../../components/Ticket';
import { dayLong } from '../../format';
import { NotFound } from '../NotFound';

type Receipt = Order & { bakery: { name: string; address: string; city: string; phone: string } };

/** Confirmation pour le client : son bon, et où et quand le retirer. */
export function Receipt() {
  const { slug = '', id = '' } = useParams();
  const [r, setR] = useState<Receipt | null>(null);
  const [missing, setMissing] = useState(false);

  useEffect(() => {
    api<Receipt>(`/public/${slug}/orders/${id}`).then(setR, () => setMissing(true));
  }, [slug, id]);

  if (missing) return <NotFound message="Cette commande est introuvable. Vérifiez le lien." />;
  if (!r) return null;

  const status =
    r.status === 'annulee' ? 'Cette commande a été annulée par la boulangerie.'
    : r.status === 'retiree' ? 'Commande retirée. Bonne dégustation !'
    : r.status === 'prete' ? 'Votre commande est prête.'
    : 'Commande enregistrée.';

  return (
    <main className="receipt">
      <Brand />
      <div>
        <span className="print">{r.bakery.name}</span>
        <h1 className="title" style={{ marginTop: '0.3rem' }}>{status}</h1>
      </div>
      <p style={{ fontSize: '1.1rem' }}>
        À retirer le <strong>{dayLong(r.pickupDate)}</strong> à <strong>{r.pickupTime}</strong>
        {r.bakery.address && <>, {r.bakery.address}{r.bakery.city && `, ${r.bakery.city}`}</>}. Vous réglez sur place.
      </p>
      <Ticket order={r} showContact={false} />
      <p className="muted small">
        Gardez cette page : elle affiche l'état de votre commande. Pour la modifier, appelez la boulangerie
        {r.bakery.phone && <> au <a href={`tel:${r.bakery.phone.replace(/\s/g, '')}`}>{r.bakery.phone}</a></>} en donnant le n°{r.number}.
      </p>
      <Link className="btn btn--ghost" to={`/b/${slug}`}>Revenir à la boutique</Link>
    </main>
  );
}
