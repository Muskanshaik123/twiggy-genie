import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/db';
import { signToken, requireAuth, AuthPayload } from '../middleware/auth';

const router = Router();

// ─── Schemas ────────────────────────────────────────────────────────────────

const SignupSchema = z.object({
  email:          z.string().email(),
  password:       z.string().min(6),
  name:           z.string().min(1),
  diet:           z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).default('nonveg'),
  allergens:      z.array(z.string()).default([]),
  city:           z.string().default(''),
  address:        z.string().default(''),
  lat:            z.number().optional(),
  lng:            z.number().optional(),
  default_budget: z.number().int().positive().optional(),
});

const LoginSchema = z.object({
  email:    z.string().email(),
  password: z.string(),
});

// ─── POST /api/auth/signup ───────────────────────────────────────────────────

router.post('/signup', async (req: Request, res: Response): Promise<void> => {
  const parsed = SignupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const data = parsed.data;
  const db   = getDb();

  const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(data.email);
  if (existing) {
    res.status(409).json({ error: 'Email already registered' });
    return;
  }

  const passwordHash = await bcrypt.hash(data.password, 10);
  const id           = uuidv4();

  db.prepare(`
    INSERT INTO users (id, email, password_hash, name, diet, allergens, city, address, lat, lng, default_budget)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    data.email,
    passwordHash,
    data.name,
    data.diet,
    JSON.stringify(data.allergens),
    data.city,
    data.address,
    data.lat ?? null,
    data.lng ?? null,
    data.default_budget ?? null,
  );

  const token = signToken({ userId: id, email: data.email });
  res.status(201).json({ token, userId: id });
});

// ─── POST /api/auth/login ────────────────────────────────────────────────────

router.post('/login', async (req: Request, res: Response): Promise<void> => {
  const parsed = LoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const { email, password } = parsed.data;
  const db = getDb();

  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email) as
    | { id: string; email: string; password_hash: string } | undefined;

  if (!user) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    res.status(401).json({ error: 'Invalid credentials' });
    return;
  }

  const token = signToken({ userId: user.id, email: user.email });
  res.json({ token, userId: user.id });
});

// ─── POST /api/eval/token ─────────────────────────────────────────────────────
// Required contract: POST /api/eval/token with
//   {"diet":"veg"|"jain"|"eggetarian"|"nonveg","allergens":[...],"city":"...","budget":500}
// Creates a fresh user with that profile and returns {"token":"..."}.
// Mounted via /api/eval router so final path is /api/eval/token.

router.post('/token', async (req: Request, res: Response): Promise<void> => {
  const EvalTokenSchema = z.object({
    diet:     z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).default('nonveg'),
    allergens: z.array(z.string()).default([]),
    city:     z.string().default('Bengaluru'),
    budget:   z.number().int().positive().optional(),
    // Optional extras for a fuller profile
    name:     z.string().optional(),
    address:  z.string().optional(),
    lat:      z.number().optional(),
    lng:      z.number().optional(),
  });

  const parsed = EvalTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const data = parsed.data;
  const db   = getDb();

  // Create a fresh user every time (eval users get a generated email)
  const id    = uuidv4();
  const email = `eval-${id}@twiggy.test`;
  const passwordHash = await bcrypt.hash(uuidv4(), 4); // throwaway password, low cost

  db.prepare(`
    INSERT INTO users (id, email, password_hash, name, diet, allergens, city, address, lat, lng, default_budget)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    email,
    passwordHash,
    data.name ?? `Eval User ${id.slice(0, 6)}`,
    data.diet,
    JSON.stringify(data.allergens),
    data.city,
    data.address ?? '',
    data.lat ?? null,
    data.lng ?? null,
    data.budget ?? null,
  );

  const token = signToken({ userId: id, email });
  res.json({ token, userId: id, email });
});

// ─── GET /api/auth/me ────────────────────────────────────────────────────────

router.get('/me', requireAuth, (req: Request, res: Response): void => {
  const { userId } = req.user as AuthPayload;
  const db = getDb();

  const user = db.prepare(`
    SELECT id, email, name, diet, allergens, city, address, lat, lng, default_budget, created_at
    FROM users WHERE id = ?
  `).get(userId) as Record<string, unknown> | undefined;

  if (!user) { res.status(404).json({ error: 'User not found' }); return; }
  user['allergens'] = JSON.parse(user['allergens'] as string);

  // Attach last 3 orders for preference memory
  const recentOrders = db.prepare(`
    SELECT restaurant_id, items, total, placed_at FROM orders
    WHERE user_id = ? AND status = 'DELIVERED'
    ORDER BY placed_at DESC LIMIT 3
  `).all(userId) as Array<{ restaurant_id: string; items: string; total: number; placed_at: string }>;

  user['recent_orders'] = recentOrders.map(o => ({
    restaurant_id: o.restaurant_id,
    items: JSON.parse(o.items).map((i: { name: string; quantity: number }) => `${i.name} x${i.quantity}`).join(', '),
    total: o.total,
    placed_at: o.placed_at,
  }));

  res.json(user);
});

// ─── PATCH /api/auth/profile ──────────────────────────────────────────────────

const UpdateProfileSchema = z.object({
  name:           z.string().min(1).optional(),
  diet:           z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).optional(),
  allergens:      z.array(z.string()).optional(),
  city:           z.string().optional(),
  address:        z.string().optional(),
  lat:            z.number().optional(),
  lng:            z.number().optional(),
  default_budget: z.number().int().positive().optional(),
});

router.patch('/profile', requireAuth, (req: Request, res: Response): void => {
  const parsed = UpdateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const { userId } = req.user as AuthPayload;
  const db = getDb();
  const data = parsed.data;

  const fields: string[] = [];
  const values: unknown[] = [];

  if (data.name !== undefined)           { fields.push('name = ?');           values.push(data.name); }
  if (data.diet !== undefined)           { fields.push('diet = ?');           values.push(data.diet); }
  if (data.allergens !== undefined)      { fields.push('allergens = ?');      values.push(JSON.stringify(data.allergens)); }
  if (data.city !== undefined)           { fields.push('city = ?');           values.push(data.city); }
  if (data.address !== undefined)        { fields.push('address = ?');        values.push(data.address); }
  if (data.lat !== undefined)            { fields.push('lat = ?');            values.push(data.lat); }
  if (data.lng !== undefined)            { fields.push('lng = ?');            values.push(data.lng); }
  if (data.default_budget !== undefined) { fields.push('default_budget = ?'); values.push(data.default_budget); }

  if (fields.length === 0) {
    res.status(400).json({ error: 'No fields to update' });
    return;
  }

  values.push(userId);
  db.prepare(`UPDATE users SET ${fields.join(', ')} WHERE id = ?`).run(...values);

  const user = db.prepare(
    'SELECT id, email, name, diet, allergens, city, address, lat, lng, default_budget FROM users WHERE id = ?'
  ).get(userId) as Record<string, unknown>;
  user['allergens'] = JSON.parse(user['allergens'] as string);
  res.json(user);
});

export default router;
