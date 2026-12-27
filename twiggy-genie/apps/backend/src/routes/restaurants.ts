import { Router, Request, Response } from 'express';
import { getDb } from '../db/db';

const router = Router();

// ─── GET /api/restaurants ────────────────────────────────────────────────────
// Query params: city, cuisine, veg (bool), price_band, rating, is_open (bool),
//               q (name search), limit, offset

router.get('/', (req: Request, res: Response): void => {
  const db = getDb();

  const {
    city,
    cuisine,
    veg,
    price_band,
    rating,
    is_open,
    q,
    limit  = '20',
    offset = '0',
  } = req.query as Record<string, string | undefined>;

  const conditions: string[] = [];
  const params: unknown[]    = [];

  if (city) {
    conditions.push('LOWER(city) = LOWER(?)');
    params.push(city);
  }
  if (cuisine) {
    conditions.push('LOWER(cuisine) = LOWER(?)');
    params.push(cuisine);
  }
  if (veg === 'true') {
    // Only restaurants that have at least one veg dish
    conditions.push(`id IN (SELECT DISTINCT restaurant_id FROM dishes WHERE veg_type = 'veg')`);
  }
  if (price_band) {
    conditions.push('price_band = ?');
    params.push(Number(price_band));
  }
  if (rating) {
    conditions.push('rating >= ?');
    params.push(Number(rating));
  }
  if (is_open === 'true') {
    conditions.push('is_open = 1');
  } else if (is_open === 'false') {
    conditions.push('is_open = 0');
  }
  if (q) {
    conditions.push('LOWER(name) LIKE LOWER(?)');
    params.push(`%${q}%`);
  }

  const where = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
  const lim   = Math.min(Number(limit) || 20, 100);
  const off   = Number(offset) || 0;

  const rows = db.prepare(`
    SELECT * FROM restaurants ${where}
    ORDER BY rating DESC
    LIMIT ? OFFSET ?
  `).all(...params, lim, off) as Record<string, unknown>[];

  const total = (db.prepare(`
    SELECT COUNT(*) as cnt FROM restaurants ${where}
  `).get(...params) as { cnt: number }).cnt;

  // Cast is_open back to boolean
  const data = rows.map(r => ({ ...r, is_open: r['is_open'] === 1 }));

  res.json({ data, total, limit: lim, offset: off });
});

// ─── GET /api/restaurants/:id ────────────────────────────────────────────────

router.get('/:id', (req: Request, res: Response): void => {
  const db  = getDb();
  const row = db.prepare('SELECT * FROM restaurants WHERE id = ?').get(req.params['id']) as
    Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'Restaurant not found' });
    return;
  }

  res.json({ ...row, is_open: row['is_open'] === 1 });
});

export default router;
