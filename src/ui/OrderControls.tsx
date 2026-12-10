import { useState } from 'react';
import { ORDERS } from '../sim/orders';
import type { AcceptCheck, OrderId } from '../sim/types';
import { OrderCard } from './OrderCard';
import type { ActiveOrder } from './store';

interface Props { check: AcceptCheck; order: ActiveOrder | null; onAccept: (id: OrderId) => void }

const BUSY = 'Pesanan lain sedang berjalan';

/** Tombol "Terima pesanan" dengan tiga pilihan, alasan saat nonaktif, dan kartu "Pesanan aktif". */
export function OrderControls({ check, order, onAccept }: Props) {
  const [open, setOpen] = useState(false);
  const reason = order ? BUSY : check.ok ? null : check.reason;
  if (open && reason !== null) setOpen(false);   // tombol nonaktif menutup menu agar tidak muncul lagi sendiri
  const showMenu = open && reason === null;
  return (
    <div className="orders">
      <div className="card">
        <button type="button" className="primary" disabled={reason !== null} onClick={() => setOpen(!open)}>Terima pesanan</button>
        {reason && <p className="reason">{reason}</p>}
        {showMenu && (
          <div className="choices">
            {(Object.keys(ORDERS) as OrderId[]).map((id) => (
              <button type="button" key={id} onClick={() => { setOpen(false); onAccept(id); }}>{ORDERS[id].title}</button>
            ))}
          </div>
        )}
      </div>
      {order && <OrderCard order={order} />}
    </div>
  );
}
