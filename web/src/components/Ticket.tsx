import type { ReactNode } from 'react';
import type { Order } from '../api';
import { eur, SOURCE_LABEL } from '../format';

/**
 * Une commande dessinée comme un bon de carnet à souches : la souche rose porte
 * le numéro et l'heure de retrait, le bon porte ce qui a été « écrit » à
 * l'encre carbone. Un tampon s'y imprime quand la commande est retirée ou annulée.
 */
export function Ticket({
  order,
  freshStamp = false,
  showContact = true,
  children,
}: {
  order: Pick<Order, 'number' | 'pickupTime' | 'customerName' | 'source' | 'status' | 'items' | 'note' | 'totalCents'> &
    Partial<Pick<Order, 'customerPhone' | 'customerEmail'>>;
  freshStamp?: boolean;
  showContact?: boolean;
  children?: ReactNode;
}) {
  const stamped = order.status === 'retiree' || order.status === 'annulee';
  return (
    <article className="ticket" data-status={order.status} aria-label={`Commande n°${order.number}, ${order.customerName}`}>
      <div className="ticket-stub">
        <span className="print">N°</span>
        <span className="hand ticket-number">{order.number}</span>
        <span className="print" style={{ marginTop: '0.5rem' }}>Retrait</span>
        <span className="hand ticket-time">{order.pickupTime}</span>
      </div>
      <div className="ticket-body">
        <div className="ticket-head">
          <span className="print">Bon de commande</span>
          <span className="print" style={{ color: order.source === 'en_ligne' ? 'var(--encre)' : undefined }}>
            {SOURCE_LABEL[order.source]}
            {order.status === 'prete' && ' · prête'}
          </span>
        </div>
        <p className="hand ticket-name">{order.customerName}</p>
        {showContact && (order.customerPhone || order.customerEmail) && (
          <p className="ticket-contact">
            {order.customerPhone && <a href={`tel:${order.customerPhone.replace(/\s/g, '')}`}>{order.customerPhone}</a>}
            {order.customerPhone && order.customerEmail && ' · '}
            {order.customerEmail}
          </p>
        )}
        <ul className="ticket-lines">
          {order.items.map((it, i) => (
            <li className="ticket-line" key={i}>
              <span className="hand qty">{it.quantity}</span>
              <span className="what">
                × {it.productName} {it.variantLabel && <span className="variant">{it.variantLabel}</span>}
                {it.inscription && <span className="hand inscription">« {it.inscription} »</span>}
              </span>
              <span className="price">{eur(it.unitPriceCents * it.quantity)}</span>
            </li>
          ))}
        </ul>
        {order.note && <p className="hand ticket-note">{order.note}</p>}
        <div className="ticket-foot">
          <span>
            <span className="print">Total </span>
            <span className="hand ticket-total">{eur(order.totalCents)}</span>
          </span>
          {children}
        </div>
        {stamped && (
          <span className={`stamp${freshStamp ? ' stamp--fresh' : ''}`} data-kind={order.status}>
            {order.status === 'retiree' ? 'Retirée' : 'Annulée'}
          </span>
        )}
      </div>
    </article>
  );
}
