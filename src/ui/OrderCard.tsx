import type { ActiveOrder } from './store';

/** Kartu "Pesanan aktif": judul, status tunda, dan langkah dengan tanda selesai, sedang, belum. */
export function OrderCard({ order }: { order: ActiveOrder }) {
  return (
    <div className="card">
      <h3>Pesanan aktif</h3>
      <p className="order-title">{order.title}</p>
      {order.paused && <p className="tag">Ditunda: {order.paused}</p>}
      <ol className="steps">
        {order.steps.map((st, i) => (
          <li key={i} className={st.done ? 'done' : i === order.current ? 'now' : ''}>
            {st.done ? '✓' : i === order.current ? '▶' : '○'} {st.label}
          </li>
        ))}
      </ol>
    </div>
  );
}
