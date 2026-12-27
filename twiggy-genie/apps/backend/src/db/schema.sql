PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

-- Users
CREATE TABLE IF NOT EXISTS users (
  id          TEXT PRIMARY KEY,
  email       TEXT UNIQUE NOT NULL,
  password_hash TEXT NOT NULL,
  name        TEXT NOT NULL,
  diet        TEXT NOT NULL CHECK(diet IN ('veg','jain','eggetarian','nonveg')) DEFAULT 'nonveg',
  allergens   TEXT NOT NULL DEFAULT '[]',   -- JSON array of strings
  city        TEXT NOT NULL DEFAULT '',
  address     TEXT NOT NULL DEFAULT '',
  lat         REAL,
  lng         REAL,
  default_budget INTEGER,
  created_at  TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Restaurants
CREATE TABLE IF NOT EXISTS restaurants (
  id          TEXT PRIMARY KEY,
  name        TEXT NOT NULL,
  city        TEXT NOT NULL,
  cuisine     TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  lat         REAL NOT NULL,
  lng         REAL NOT NULL,
  rating      REAL NOT NULL DEFAULT 0,
  open_hours  TEXT NOT NULL DEFAULT '10:00-23:00',
  is_open     INTEGER NOT NULL DEFAULT 1,  -- 0/1 boolean
  price_band  INTEGER NOT NULL DEFAULT 2   -- 1=budget, 2=mid, 3=premium
);

-- Dishes
CREATE TABLE IF NOT EXISTS dishes (
  id            TEXT PRIMARY KEY,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  name          TEXT NOT NULL,
  veg_type      TEXT NOT NULL CHECK(veg_type IN ('veg','egg','nonveg')) DEFAULT 'veg',
  jain_friendly INTEGER NOT NULL DEFAULT 0,  -- 0/1
  spice_level   INTEGER NOT NULL DEFAULT 2,  -- 0-5
  allergens     TEXT NOT NULL DEFAULT '[]',  -- JSON array
  price         INTEGER NOT NULL DEFAULT 0,  -- in paise or rupees
  prep_minutes  INTEGER NOT NULL DEFAULT 20,
  rating        REAL NOT NULL DEFAULT 0
);

-- Carts
CREATE TABLE IF NOT EXISTS carts (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  restaurant_id TEXT NOT NULL REFERENCES restaurants(id) ON DELETE CASCADE,
  created_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at    TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Cart items
CREATE TABLE IF NOT EXISTS cart_items (
  id       TEXT PRIMARY KEY,
  cart_id  TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  dish_id  TEXT NOT NULL REFERENCES dishes(id) ON DELETE CASCADE,
  quantity INTEGER NOT NULL DEFAULT 1 CHECK(quantity > 0)
);

-- Confirmation tokens (pre-order confirmation step)
CREATE TABLE IF NOT EXISTS confirmation_tokens (
  id            TEXT PRIMARY KEY,
  user_id       TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  cart_id       TEXT NOT NULL REFERENCES carts(id) ON DELETE CASCADE,
  cart_snapshot TEXT NOT NULL,  -- JSON snapshot of cart at preview time
  total         INTEGER NOT NULL,
  expires_at    TEXT NOT NULL,
  used          INTEGER NOT NULL DEFAULT 0  -- 0/1
);

-- Orders
CREATE TABLE IF NOT EXISTS orders (
  id               TEXT PRIMARY KEY,
  user_id          TEXT NOT NULL REFERENCES users(id),
  restaurant_id    TEXT NOT NULL REFERENCES restaurants(id),
  items            TEXT NOT NULL,  -- JSON array of {dish_id, name, price, quantity}
  total            INTEGER NOT NULL,
  status           TEXT NOT NULL DEFAULT 'PLACED'
                   CHECK(status IN ('PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED','CANCELLED')),
  delivery_address TEXT NOT NULL DEFAULT '',
  delivery_lat     REAL,
  delivery_lng     REAL,
  eta_minutes      INTEGER,
  placed_at        TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at       TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Order history (audit trail)
CREATE TABLE IF NOT EXISTS order_history (
  id         TEXT PRIMARY KEY,
  user_id    TEXT NOT NULL REFERENCES users(id),
  order_id   TEXT NOT NULL REFERENCES orders(id),
  status     TEXT NOT NULL,
  changed_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_dishes_restaurant ON dishes(restaurant_id);
CREATE INDEX IF NOT EXISTS idx_carts_user       ON carts(user_id);
CREATE INDEX IF NOT EXISTS idx_cart_items_cart  ON cart_items(cart_id);
CREATE INDEX IF NOT EXISTS idx_orders_user      ON orders(user_id);
CREATE INDEX IF NOT EXISTS idx_order_history_order ON order_history(order_id);
