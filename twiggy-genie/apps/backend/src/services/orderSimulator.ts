/**
 * Order status simulator.
 *
 * Advances active orders through the pipeline at random intervals:
 *   PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED
 *
 * Each transition fires every 30-60 seconds.
 */
import { getDb } from '../db/db';
import { v4 as uuidv4 } from 'uuid';

type OrderStatus =
  | 'PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'CANCELLED';

const NEXT_STATUS: Partial<Record<OrderStatus, OrderStatus>> = {
  PLACED:           'ACCEPTED',
  ACCEPTED:         'PREPARING',
  PREPARING:        'OUT_FOR_DELIVERY',
  OUT_FOR_DELIVERY: 'DELIVERED',
};

function advanceOrders(): void {
  const db = getDb();

  const activeOrders = db.prepare(`
    SELECT id, user_id, status FROM orders
    WHERE status NOT IN ('DELIVERED', 'CANCELLED')
  `).all() as Array<{ id: string; user_id: string; status: OrderStatus }>;

  for (const order of activeOrders) {
    const next = NEXT_STATUS[order.status];
    if (!next) continue;

    db.prepare(`
      UPDATE orders
      SET status = ?, updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now')
      WHERE id = ?
    `).run(next, order.id);

    db.prepare(`
      INSERT INTO order_history (id, user_id, order_id, status)
      VALUES (?, ?, ?, ?)
    `).run(uuidv4(), order.user_id, order.id, next);
  }
}

/**
 * Start the simulator. Each tick is a random 30-60 second interval.
 */
export function startOrderSimulator(): void {
  function tick(): void {
    try {
      advanceOrders();
    } catch (err) {
      console.error('[OrderSimulator] Error advancing orders:', err);
    }

    // Schedule next tick at a random interval between 30 and 60 seconds
    const delay = (30 + Math.floor(Math.random() * 30)) * 1000;
    setTimeout(tick, delay);
  }

  // Start first tick after 10 seconds
  setTimeout(tick, 10_000);
  console.log('✅ Order simulator started');
}
