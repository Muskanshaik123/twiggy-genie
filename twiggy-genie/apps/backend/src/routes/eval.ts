/**
 * POST /api/eval/token
 *
 * Required contract from the problem spec:
 *   POST /api/eval/token
 *   Body: { "diet": "veg"|"jain"|"eggetarian"|"nonveg", "allergens": [...], "city": "...", "budget": 500 }
 *   Returns: { "token": "..." }
 *
 * Creates a fresh user with that profile and returns a usable MCP bearer token.
 */
import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { z } from 'zod';
import { getDb } from '../db/db';
import { signToken } from '../middleware/auth';

const router = Router();

const EvalTokenSchema = z.object({
  diet:      z.enum(['veg', 'jain', 'eggetarian', 'nonveg']).default('nonveg'),
  allergens: z.array(z.string()).default([]),
  city:      z.string().default('Bengaluru'),
  budget:    z.number().int().positive().optional(),
  // optional extras
  name:      z.string().optional(),
  address:   z.string().optional(),
  lat:       z.number().optional(),
  lng:       z.number().optional(),
});

router.post('/token', async (req: Request, res: Response): Promise<void> => {
  const parsed = EvalTokenSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.flatten() });
    return;
  }

  const data = parsed.data;
  const db   = getDb();

  const id    = uuidv4();
  const email = `eval-${id}@twiggy.test`;
  // Low-cost hash — this is a throwaway eval user
  const passwordHash = await bcrypt.hash(uuidv4(), 4);

  db.prepare(`
    INSERT INTO users
      (id, email, password_hash, name, diet, allergens, city, address, lat, lng, default_budget)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    email,
    passwordHash,
    data.name ?? `Eval User`,
    data.diet,
    JSON.stringify(data.allergens),
    data.city,
    data.address ?? '',
    data.lat    ?? null,
    data.lng    ?? null,
    data.budget ?? null,
  );

  const token = signToken({ userId: id, email });
  // Spec says return { token: "..." }
  res.status(201).json({ token });
});

export default router;
