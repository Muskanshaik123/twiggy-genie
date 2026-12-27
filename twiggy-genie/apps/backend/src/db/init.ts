/**
 * Database initializer and seeder.
 * Run with: ts-node src/db/init.ts
 */
import path from 'path';
// Load .env from apps/backend/ regardless of cwd
import dotenv from 'dotenv';
// Load .env from apps/backend/ — works from both ts-node (src/db/) and compiled (dist/db/)
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
import fs from 'fs';
import { getDb } from './db';

const SCHEMA_PATH = path.resolve(__dirname, 'schema.sql');
// Resolve seed directory: prefer env var, then auto-detect relative to this file
// When run via ts-node: __dirname = .../apps/backend/src/db  → go up 5 to get sibling folder
// When compiled:        __dirname = .../apps/backend/dist/db → go up 5 to get sibling folder
function resolveSeedDir(): string {
  if (process.env.SEED_DIR) return process.env.SEED_DIR;
  // 5 levels up from src/db or dist/db lands at the monorepo parent
  const candidate = path.resolve(__dirname, '../../../../../twiggy_genie_v1');
  if (fs.existsSync(candidate)) return candidate;
  // fallback: same parent as the project root
  const alt = path.resolve(__dirname, '../../../../../../twiggy_genie_v1');
  return alt;
}

const SEED_DIR = resolveSeedDir();

interface Restaurant {
  id: string;
  name: string;
  city: string;
  cuisine: string;
  description: string;
  lat: number;
  lng: number;
  rating: number;
  open_hours: string;
  is_open: boolean;
  price_band: number;
}

interface Dish {
  id: string;
  restaurant_id: string;
  name: string;
  veg_type: string;
  jain_friendly: boolean;
  spice_level: number;
  allergens: string[];
  price: number;
  prep_minutes: number;
  rating: number;
}

function initDb(): void {
  const db = getDb();

  // Run schema
  const schema = fs.readFileSync(SCHEMA_PATH, 'utf8');
  db.exec(schema);
  console.log('✅ Schema applied');

  // Seed restaurants
  const restaurantsFile = path.join(SEED_DIR, 'restaurants.json');
  if (fs.existsSync(restaurantsFile)) {
    const restaurants: Restaurant[] = JSON.parse(fs.readFileSync(restaurantsFile, 'utf8'));

    const insertRestaurant = db.prepare(`
      INSERT OR REPLACE INTO restaurants
        (id, name, city, cuisine, description, lat, lng, rating, open_hours, is_open, price_band)
      VALUES
        (@id, @name, @city, @cuisine, @description, @lat, @lng, @rating, @open_hours, @is_open, @price_band)
    `);

    const seedRestaurants = db.transaction((rows: Restaurant[]) => {
      for (const r of rows) {
        insertRestaurant.run({
          ...r,
          is_open: r.is_open ? 1 : 0,
        });
      }
    });

    seedRestaurants(restaurants);
    console.log(`✅ Seeded ${restaurants.length} restaurants`);
  } else {
    console.warn(`⚠️  restaurants.json not found at ${restaurantsFile}`);
  }

  // Seed dishes
  const dishesFile = path.join(SEED_DIR, 'dishes.json');
  if (fs.existsSync(dishesFile)) {
    const dishes: Dish[] = JSON.parse(fs.readFileSync(dishesFile, 'utf8'));

    const insertDish = db.prepare(`
      INSERT OR REPLACE INTO dishes
        (id, restaurant_id, name, veg_type, jain_friendly, spice_level, allergens, price, prep_minutes, rating)
      VALUES
        (@id, @restaurant_id, @name, @veg_type, @jain_friendly, @spice_level, @allergens, @price, @prep_minutes, @rating)
    `);

    const seedDishes = db.transaction((rows: Dish[]) => {
      for (const d of rows) {
        insertDish.run({
          ...d,
          jain_friendly: d.jain_friendly ? 1 : 0,
          allergens: JSON.stringify(d.allergens ?? []),
        });
      }
    });

    seedDishes(dishes);
    console.log(`✅ Seeded ${dishes.length} dishes`);
  } else {
    console.warn(`⚠️  dishes.json not found at ${dishesFile}`);
  }

  console.log('✅ Database initialization complete');
  db.close();
}

initDb();
