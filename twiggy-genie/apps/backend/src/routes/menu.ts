import { Router, Request, Response } from 'express';
import { getDb } from '../db/db';

const router = Router({ mergeParams: true });

// ─── GET /api/restaurants/:id/menu ───────────────────────────────────────────
// Mounted at /api/restaurants, so the full path is /api/restaurants/:id/menu
// Query params: veg_type (veg|egg|nonveg), jain (bool), max_spice,
//               max_price, allergen_free (comma-separated allergens to exclude)

router.get('/:id/menu', (req: Request, res: Response): void => {
  const db  = getDb();
  const rid = req.params['id'];

  // Check restaurant exists
  const restaurant = db.prepare('SELECT id FROM restaurants WHERE id = ?').get(rid);
  if (!restaurant) {
    res.status(404).json({ error: 'Restaurant not found' });
    return;
  }

  const { veg_type, jain, max_spice, max_price, allergen_free } = req.query as
    Record<string, string | undefined>;

  const conditions: string[] = ['restaurant_id = ?'];
  const params: unknown[]    = [rid];

  if (veg_type) {
    conditions.push('veg_type = ?');
    params.push(veg_type);
  }
  if (jain === 'true') {
    conditions.push('jain_friendly = 1');
  }
  if (max_spice !== undefined) {
    conditions.push('spice_level <= ?');
    params.push(Number(max_spice));
  }
  if (max_price !== undefined) {
    conditions.push('price <= ?');
    params.push(Number(max_price));
  }

  const where = `WHERE ${conditions.join(' AND ')}`;

  const rows = db.prepare(`
    SELECT * FROM dishes ${where}
    ORDER BY rating DESC
  `).all(...params) as Record<string, unknown>[];

  // Parse allergens JSON and optionally filter out items with specific allergens
  let dishes = rows.map(d => ({
    ...d,
    jain_friendly: d['jain_friendly'] === 1,
    allergens: JSON.parse(d['allergens'] as string) as string[],
  }));

  if (allergen_free) {
    const avoid = allergen_free.split(',').map(a => a.trim().toLowerCase());
    dishes = dishes.filter(d =>
      !d.allergens.some(a => avoid.includes(a.toLowerCase()))
    );
  }

  res.json({ data: dishes, restaurant_id: rid });
});

export default router;
