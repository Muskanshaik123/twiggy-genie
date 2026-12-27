import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/db';
import { requireAuth, AuthPayload } from '../middleware/auth';
import { validateCartForUser, DishLike, DietType } from '../services/guardrails';
import { calculateEta } from '../services/eta';

const router = Router();
router.use(requireAuth);

// ─── Types ───────────────────────────────────────────────────────────────────

interface UserRow {
  id: string; diet: DietType; allergens: string;
  lat: number | null; lng: number | null; address: string;
}
interface DishRow {
  id: string; name: string; restaurant_id: string; veg_type: string;
  jain_friendly: number; allergens: string; price: number;
  prep_minutes: number; rating: number; spice_level: number;
}
interface CartRow {
  id: string; user_id: string; restaurant_id: string;
}
interface CartItemRow {
  id: string; cart_id: string; dish_id: string; quantity: number;
}
interface RestaurantRow {
  id: string; name: string; lat: number; lng: number; city: string;
}
interface OrderRow {
  id: string; user_id: string; restaurant_id: string; items: string;
  total: number; status: string; delivery_address: string;
  delivery_lat: number | null; delivery_lng: number | null;
  eta_minutes: number | null; placed_at: string; updated_at: string;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getCart(userId: string): CartRow | undefined {
  return getDb().prepare('SELECT * FROM carts WHERE user_id = ? ORDER BY created_at DESC LIMIT 1').get(userId) as CartRow | undefined;
}
function getCartItems(cartId: string): CartItemRow[] {
  return getDb().prepare('SELECT * FROM cart_items WHERE cart_id = ?').all(cartId) as CartItemRow[];
}
function buildOrderItems(items: CartItemRow[]) {
  const db = getDb();
  return items.map(item => {
    const dish = db.prepare('SELECT * FROM dishes WHERE id = ?').get(item.dish_id) as DishRow;
    return { dish_id: dish.id, name: dish.name, price: dish.price, quantity: item.quantity, veg_type: dish.veg_type, allergens: JSON.parse(dish.allergens) as string[] };
  });
}

// ─── GET /api/orders/history ─────────────────────────────────────────────────

router.get('/history', (req: Request, res: Response): void => {
  const { userId } = req.user as AuthPayload;
  const db = getDb();
  const orders = db.prepare('SELECT * FROM orders WHERE user_id = ? ORDER BY placed_at DESC LIMIT 20').all(userId) as OrderRow[];
  res.json({ orders: orders.map(o => ({ ...o, items: JSON.parse(o.items) })) });
});

// ─── GET /api/orders/:id/track (SSE live tracking) ───────────────────────────

router.get('/:id/track', (req: Request, res: Response): void => {
  const { userId } = req.user as AuthPayload;
  const db = getDb();

  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params['id'], userId) as OrderRow | undefined;
  if (!order) { res.status(404).json({ error: 'Order not found' }); return; }

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.flushHeaders();

  function sendUpdate() {
    const current = db.prepare('SELECT status, updated_at, eta_minutes FROM orders WHERE id = ?')
      .get(req.params['id']) as { status: string; updated_at: string; eta_minutes: number | null } | undefined;
    if (!current) return;
    res.write(`data: ${JSON.stringify(current)}\n\n`);
    if (['DELIVERED', 'CANCELLED'].includes(current.status)) {
      clearInterval(interval);
      res.end();
    }
  }

  sendUpdate();
  const interval = setInterval(sendUpdate, 5000);
  req.on('close', () => clearInterval(interval));
});

// ─── POST /api/orders/preview ─────────────────────────────────────────────────

router.post('/preview', (req: Request, res: Response): void => {
  const { userId } = req.user as AuthPayload;
  const db = getDb();

  const user = db.prepare('SELECT id, diet, allergens, lat, lng, address FROM users WHERE id = ?').get(userId) as UserRow | undefined;
  if (!user) { res.status(404).json({ error: 'User not found' }); return; }

  const cart = getCart(userId);
  if (!cart) { res.status(400).json({ error: 'Cart is empty' }); return; }

  const cartItems = getCartItems(cart.id);
  if (cartItems.length === 0) { res.status(400).json({ error: 'Cart is empty' }); return; }

  const dishesForValidation = cartItems.map(ci => {
    const dish = db.prepare('SELECT * FROM dishes WHERE id = ?').get(ci.dish_id) as DishRow;
    return { dish: { id: dish.id, name: dish.name, veg_type: dish.veg_type as 'veg' | 'egg' | 'nonveg', jain_friendly: dish.jain_friendly, allergens: JSON.parse(dish.allergens) as string[] }, quantity: ci.quantity };
  });

  const userAllergens: string[] = JSON.parse(user.allergens);
  const validation = validateCartForUser({ items: dishesForValidation }, { diet: user.diet, allergens: userAllergens });

  const orderItems = buildOrderItems(cartItems);
  const total = orderItems.reduce((s, i) => s + i.price * i.quantity, 0);

  const restaurant = db.prepare('SELECT * FROM restaurants WHERE id = ?').get(cart.restaurant_id) as RestaurantRow;
  const maxPrep = Math.max(...cartItems.map(ci => {
    const d = db.prepare('SELECT prep_minutes FROM dishes WHERE id = ?').get(ci.dish_id) as { prep_minutes: number };
    return d.prep_minutes;
  }));

  let etaMinutes: number | null = null;
  if (user.lat && user.lng) {
    etaMinutes = calculateEta({ maxPrepMinutes: maxPrep, restaurantLat: restaurant.lat, restaurantLng: restaurant.lng, deliveryLat: user.lat, deliveryLng: user.lng });
  }

  const tokenId = uuidv4();
  const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

  db.prepare('INSERT INTO confirmation_tokens (id, user_id, cart_id, cart_snapshot, total, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
    .run(tokenId, userId, cart.id, JSON.stringify(orderItems), total, expiresAt);

  res.json({ confirmation_token: tokenId, restaurant: { id: restaurant.id, name: restaurant.name }, items: orderItems, total, eta_minutes: etaMinutes, delivery_address: user.address, guardrails: validation, expires_at: expiresAt });
});

// ─── POST /api/orders ─────────────────────────────────────────────────────────

const PlaceOrderSchema = z.object({
  confirmation_token: z.string(),
  delivery_address:   z.string().optional(),
  delivery_lat:       z.number().optional(),
  delivery_lng:       z.number().optional(),
});

router.post('/', (req: Request, res: Response): void => {
  const parsed = PlaceOrderSchema.safeParse(req.body);
  if (!parsed.success) { res.status(400).json({ error: parsed.error.flatten() }); return; }

  const { userId } = req.user as AuthPayload;
  const db = getDb();
  const { confirmation_token, delivery_address, delivery_lat, delivery_lng } = parsed.data;

  const token = db.prepare(`SELECT * FROM confirmation_tokens WHERE id = ? AND user_id = ? AND used = 0 AND expires_at > strftime('%Y-%m-%dT%H:%M:%fZ','now')`).get(confirmation_token, userId) as { id: string; cart_id: string; cart_snapshot: string; total: number } | undefined;
  if (!token) { res.status(400).json({ error: 'Invalid or expired confirmation token' }); return; }

  const user = db.prepare('SELECT id, lat, lng, address FROM users WHERE id = ?').get(userId) as UserRow | undefined;
  if (!user) { res.status(404).json({ error: 'User not found' }); return; }

  const cart = db.prepare('SELECT * FROM carts WHERE id = ?').get(token.cart_id) as CartRow | undefined;
  if (!cart) { res.status(400).json({ error: 'Cart no longer exists' }); return; }

  const orderItems = JSON.parse(token.cart_snapshot) as Array<{ dish_id: string; name: string; price: number; quantity: number }>;
  const restaurant = db.prepare('SELECT * FROM restaurants WHERE id = ?').get(cart.restaurant_id) as RestaurantRow;
  const dLat = delivery_lat ?? user.lat ?? null;
  const dLng = delivery_lng ?? user.lng ?? null;
  const dAddr = delivery_address ?? user.address ?? '';

  let etaMinutes: number | null = null;
  if (dLat && dLng) {
    const maxPrep = Math.max(...orderItems.map(i => { const d = db.prepare('SELECT prep_minutes FROM dishes WHERE id = ?').get(i.dish_id) as { prep_minutes: number } | undefined; return d?.prep_minutes ?? 20; }));
    etaMinutes = calculateEta({ maxPrepMinutes: maxPrep, restaurantLat: restaurant.lat, restaurantLng: restaurant.lng, deliveryLat: dLat, deliveryLng: dLng });
  }

  const orderId = uuidv4();
  db.transaction(() => {
    db.prepare(`INSERT INTO orders (id, user_id, restaurant_id, items, total, status, delivery_address, delivery_lat, delivery_lng, eta_minutes) VALUES (?, ?, ?, ?, ?, 'PLACED', ?, ?, ?, ?)`)
      .run(orderId, userId, cart.restaurant_id, token.cart_snapshot, token.total, dAddr, dLat, dLng, etaMinutes);
    db.prepare(`INSERT INTO order_history (id, user_id, order_id, status) VALUES (?, ?, ?, 'PLACED')`).run(uuidv4(), userId, orderId);
    db.prepare('UPDATE confirmation_tokens SET used = 1 WHERE id = ?').run(token.id);
    db.prepare('DELETE FROM cart_items WHERE cart_id = ?').run(cart.id);
    db.prepare('DELETE FROM carts WHERE id = ?').run(cart.id);
  })();

  const order = db.prepare('SELECT * FROM orders WHERE id = ?').get(orderId) as OrderRow;
  res.status(201).json({ ...order, items: JSON.parse(order.items) });
});

// ─── GET /api/orders/:id ──────────────────────────────────────────────────────

router.get('/:id', (req: Request, res: Response): void => {
  const { userId } = req.user as AuthPayload;
  const db = getDb();
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params['id'], userId) as OrderRow | undefined;
  if (!order) { res.status(404).json({ error: 'Order not found' }); return; }
  const history = db.prepare('SELECT status, changed_at FROM order_history WHERE order_id = ? ORDER BY changed_at ASC').all(order.id);
  res.json({ ...order, items: JSON.parse(order.items), history });
});

// ─── POST /api/orders/:id/cancel ─────────────────────────────────────────────

router.post('/:id/cancel', (req: Request, res: Response): void => {
  const { userId } = req.user as AuthPayload;
  const db = getDb();
  const order = db.prepare('SELECT * FROM orders WHERE id = ? AND user_id = ?').get(req.params['id'], userId) as OrderRow | undefined;
  if (!order) { res.status(404).json({ error: 'Order not found' }); return; }
  if (!['PLACED', 'ACCEPTED'].includes(order.status)) { res.status(400).json({ error: `Cannot cancel order with status ${order.status}` }); return; }
  db.prepare(`UPDATE orders SET status = 'CANCELLED', updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`).run(order.id);
  db.prepare(`INSERT INTO order_history (id, user_id, order_id, status) VALUES (?, ?, ?, 'CANCELLED')`).run(uuidv4(), userId, order.id);
  res.json({ message: 'Order cancelled', orderId: order.id });
});

export default router;
