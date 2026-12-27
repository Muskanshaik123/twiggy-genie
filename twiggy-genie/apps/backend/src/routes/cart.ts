import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/db';
import { requireAuth, AuthPayload } from '../middleware/auth';

const router = Router();

// All cart routes require authentication
router.use(requireAuth);

// ─── Types ───────────────────────────────────────────────────────────────────

interface CartRow {
  id: string;
  user_id: string;
  restaurant_id: string;
  created_at: string;
  updated_at: string;
}

interface CartItemRow {
  id: string;
  cart_id: string;
  dish_id: string;
  quantity: number;
}

interface DishRow {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: number;
  spice_level: number;
  allergens: string;
  price: number;
  prep_minutes: number;
  rating: number;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function getActiveCart(userId: string): CartRow | undefined {
  return getDb()
    .prepare('SELECT * FROM carts WHERE user_id = ? ORDER BY created_at DESC LIMIT 1')
    .get(userId) as CartRow | undefined;
}

function buildCartResponse(cart: CartRow) {
  const db    = getDb();
  const items = db.prepare(`
    SELECT ci.id, ci.dish_id, ci.quantity,
           d.name, d.price, d.veg_type, d.jain_friendly, d.allergens, d.prep_minutes
    FROM cart_items ci
    JOIN dishes d ON d.id = ci.dish_id
    WHERE ci.cart_id = ?
  `).all(cart.id) as Array<Record<string, unknown>>;

  interface EnrichedItem extends Record<string, unknown> {
    price: number;
    quantity: number;
    jain_friendly: boolean;
    allergens: string[];
  }

  const enriched = items.map(i => ({
    ...i,
    jain_friendly: i['jain_friendly'] === 1,
    allergens: JSON.parse(i['allergens'] as string) as string[],
  })) as EnrichedItem[];

  const total = enriched.reduce(
    (sum, i) => sum + i.price * i.quantity,
    0
  );

  return { ...cart, items: enriched, total };
}

// ─── GET /api/cart ───────────────────────────────────────────────────────────

router.get('/', (req: Request, res: Response): void => {
  const { userId } = req.user as AuthPayload;
  const cart = getActiveCart(userId);

  if (!cart) {
    res.json({ cart: null });
    return;
  }

  res.json({ cart: buildCartResponse(cart) });
});

// ─── POST /api/cart/items ─────────────────────────────────────────────────────

const AddItemSchema = z.object({
  dish_id:  z.string(),
  quantity: z.number().int().positive().default(1),
});

router.post('/items', (req: Request, res: Response): void => {
  const parsed = AddItemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const { userId } = req.user as AuthPayload;
  const { dish_id, quantity } = parsed.data;
  const db = getDb();

  // Look up the dish
  const dish = db.prepare('SELECT * FROM dishes WHERE id = ?').get(dish_id) as DishRow | undefined;
  if (!dish) {
    res.status(404).json({ error: 'Dish not found' });
    return;
  }

  let cart = getActiveCart(userId);

  // If there's a cart for a different restaurant, clear it first
  if (cart && cart.restaurant_id !== dish.restaurant_id) {
    db.prepare('DELETE FROM cart_items WHERE cart_id = ?').run(cart.id);
    db.prepare('DELETE FROM carts WHERE id = ?').run(cart.id);
    cart = undefined;
  }

  // Create cart if needed
  if (!cart) {
    const newCartId = uuidv4();
    db.prepare(`
      INSERT INTO carts (id, user_id, restaurant_id) VALUES (?, ?, ?)
    `).run(newCartId, userId, dish.restaurant_id);
    cart = db.prepare('SELECT * FROM carts WHERE id = ?').get(newCartId) as CartRow;
  }

  // Upsert cart item
  const existing = db.prepare(
    'SELECT * FROM cart_items WHERE cart_id = ? AND dish_id = ?'
  ).get(cart.id, dish_id) as CartItemRow | undefined;

  if (existing) {
    db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?')
      .run(existing.quantity + quantity, existing.id);
  } else {
    db.prepare('INSERT INTO cart_items (id, cart_id, dish_id, quantity) VALUES (?, ?, ?, ?)')
      .run(uuidv4(), cart.id, dish_id, quantity);
  }

  // Update cart timestamp
  db.prepare(`UPDATE carts SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`)
    .run(cart.id);

  cart = db.prepare('SELECT * FROM carts WHERE id = ?').get(cart.id) as CartRow;
  res.status(201).json({ cart: buildCartResponse(cart) });
});

// ─── PUT /api/cart/items/:itemId ─────────────────────────────────────────────

const UpdateItemSchema = z.object({
  quantity: z.number().int().min(0),
});

router.put('/items/:itemId', (req: Request, res: Response): void => {
  const parsed = UpdateItemSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const { userId } = req.user as AuthPayload;
  const db         = getDb();
  const { quantity } = parsed.data;
  const { itemId }   = req.params;

  const item = db.prepare('SELECT * FROM cart_items WHERE id = ?').get(itemId) as CartItemRow | undefined;
  if (!item) {
    res.status(404).json({ error: 'Cart item not found' });
    return;
  }

  const cart = db.prepare('SELECT * FROM carts WHERE id = ? AND user_id = ?')
    .get(item.cart_id, userId) as CartRow | undefined;
  if (!cart) {
    res.status(403).json({ error: 'Not your cart' });
    return;
  }

  if (quantity === 0) {
    db.prepare('DELETE FROM cart_items WHERE id = ?').run(itemId);
  } else {
    db.prepare('UPDATE cart_items SET quantity = ? WHERE id = ?').run(quantity, itemId);
  }

  db.prepare(`UPDATE carts SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`)
    .run(cart.id);

  const updated = db.prepare('SELECT * FROM carts WHERE id = ?').get(cart.id) as CartRow;
  res.json({ cart: buildCartResponse(updated) });
});

// ─── DELETE /api/cart/items/:itemId ──────────────────────────────────────────

router.delete('/items/:itemId', (req: Request, res: Response): void => {
  const { userId } = req.user as AuthPayload;
  const db         = getDb();
  const { itemId } = req.params;

  const item = db.prepare('SELECT * FROM cart_items WHERE id = ?').get(itemId) as CartItemRow | undefined;
  if (!item) {
    res.status(404).json({ error: 'Cart item not found' });
    return;
  }

  const cart = db.prepare('SELECT * FROM carts WHERE id = ? AND user_id = ?')
    .get(item.cart_id, userId) as CartRow | undefined;
  if (!cart) {
    res.status(403).json({ error: 'Not your cart' });
    return;
  }

  db.prepare('DELETE FROM cart_items WHERE id = ?').run(itemId);
  db.prepare(`UPDATE carts SET updated_at = strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE id = ?`)
    .run(cart.id);

  const updated = db.prepare('SELECT * FROM carts WHERE id = ?').get(cart.id) as CartRow;
  res.json({ cart: buildCartResponse(updated) });
});

// ─── DELETE /api/cart ─────────────────────────────────────────────────────────

router.delete('/', (req: Request, res: Response): void => {
  const { userId } = req.user as AuthPayload;
  const db         = getDb();

  const cart = getActiveCart(userId);
  if (!cart) {
    res.json({ message: 'Cart already empty' });
    return;
  }

  db.prepare('DELETE FROM cart_items WHERE cart_id = ?').run(cart.id);
  db.prepare('DELETE FROM carts WHERE id = ?').run(cart.id);

  res.json({ message: 'Cart cleared' });
});

export default router;
