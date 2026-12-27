# Twiggy Genie 🧞

Order food from any AI assistant, over MCP.

**Live services:**
| Service | URL |
|---------|-----|
| Commerce API | `http://localhost:3001` |
| MCP Server | `http://localhost:3002/mcp` |
| Genie Web App | `http://localhost:3000` |

---

## Quick Start

### Prerequisites
- Node.js 18+ (tested on 24)
- Python build tools (for `better-sqlite3` native compilation)
- An OpenAI-compatible API key

### 1. Install dependencies

```bash
# Install backend
cd apps/backend && npm install

# Install MCP server
cd ../../packages/mcp-server && npm install

# Install web app
cd ../../apps/web && npm install
```

### 2. Configure environment

**`apps/backend/.env`** — already created, edit if needed:
```
PORT=3001
JWT_SECRET=twiggy-secret-change-in-production
DB_PATH=./data/twiggy.db
SEED_DIR=C:\Users\HP\Downloads\Twiggy Genie\twiggy_genie_v1
```

**`apps/web/.env.local`** — set your LLM key:
```
OPENAI_API_KEY=sk-...
# Optional: OPENAI_BASE_URL=https://api.groq.com/openai/v1
# Optional: OPENAI_MODEL=llama3-70b-8192
```

### 3. Seed the database

```bash
cd apps/backend
npx ts-node src/db/init.ts
# ✅ Seeded 120 restaurants
# ✅ Seeded 3000 dishes
```

### 4. Start all services (three terminals)

```bash
# Terminal 1 – Commerce API
cd apps/backend
npx ts-node-dev --respawn src/index.ts

# Terminal 2 – MCP Server
cd packages/mcp-server
npx ts-node-dev --transpile-only --respawn src/index.ts

# Terminal 3 – Genie Web App
cd apps/web
npx next dev -p 3000
```

---

## Getting a Test Token

The automated test contract:

```bash
curl -X POST http://localhost:3001/api/eval/token \
  -H "Content-Type: application/json" \
  -d '{"diet":"veg","allergens":["peanut"],"city":"Bengaluru","budget":500}'

# → {"token":"eyJ..."}
```

Use the returned token as `Authorization: Bearer <token>` for all API and MCP calls.

---

## MCP Server Usage

**Endpoint:** `POST http://localhost:3002/mcp`  
**Auth:** `Authorization: Bearer <token>`  
**Accept:** `application/json, text/event-stream` (required by MCP spec)

### Connect from Claude Desktop

Add to `claude_desktop_config.json`:
```json
{
  "mcpServers": {
    "twiggy-genie": {
      "url": "http://localhost:3002/mcp",
      "headers": {
        "Authorization": "Bearer <your-token>"
      }
    }
  }
}
```

### Connect from MCP Inspector

```
URL: http://localhost:3002/mcp
Header: Authorization: Bearer <token>
```

### Available Tools

| Tool | Description |
|------|-------------|
| `search_restaurants` | Find restaurants by city, cuisine, veg, price, rating, open status |
| `get_menu` | Get a restaurant's menu with filters (veg, jain, spice, price, allergens) |
| `add_to_cart` | Add a dish to cart |
| `view_cart` | See current cart and total |
| `preview_order` | Get a `confirmation_id` (expires 10 min) — required before placing |
| `place_order` | Place order using `confirmation_id` from `preview_order` |
| `track_order` | Get order status and history |
| `cancel_order` | Cancel a PLACED or ACCEPTED order |

---

## Commerce API Reference

### Auth
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/auth/signup` | Register: `{email,password,name,diet,allergens,city}` |
| `POST` | `/api/auth/login` | Login: `{email,password}` → `{token}` |
| `GET`  | `/api/auth/me` | Get current user profile |
| `POST` | `/api/eval/token` | Create eval user: `{diet,allergens,city,budget}` → `{token}` |

### Restaurants & Menu
| Method | Path | Query params |
|--------|------|-------------|
| `GET` | `/api/restaurants` | `city, cuisine, veg, price_band, rating, is_open, q, limit, offset` |
| `GET` | `/api/restaurants/:id` | — |
| `GET` | `/api/restaurants/:id/menu` | `veg_type, jain, max_spice, max_price, allergen_free` |

### Cart
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/cart` | View cart |
| `POST` | `/api/cart/items` | Add item: `{dish_id, quantity}` |
| `PUT` | `/api/cart/items/:itemId` | Update quantity: `{quantity}` |
| `DELETE` | `/api/cart/items/:itemId` | Remove item |
| `DELETE` | `/api/cart` | Clear cart |

### Orders
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/orders/preview` | Preview + get `confirmation_token` |
| `POST` | `/api/orders` | Place: `{confirmation_token}` → order |
| `GET` | `/api/orders/:id` | Track order + history |
| `POST` | `/api/orders/:id/cancel` | Cancel (PLACED/ACCEPTED only) |

---

## Guardrails

Enforced in code (not just prompts):

| Rule | Where enforced |
|------|---------------|
| Diet (jain/veg/eggetarian/nonveg) | `services/guardrails.ts`, `preview_order` |
| Allergen blocklist | `services/guardrails.ts`, menu `allergen_free` filter |
| Closed restaurant | `is_open` check on cart add + order |
| Budget > ₹2,000 | Agent system prompt + `preview_order` warns |
| Confirmation flow | `confirmation_tokens` table, UUID + expiry + used flag |
| Prompt injection | `sanitize()` in MCP tools.ts + system prompt |

---

## Running Evals (M6)

```bash
cd apps/backend
export OPENAI_API_KEY=sk-...
npx ts-node src/eval/run.ts           # first 25 intents
npx ts-node src/eval/run.ts --all     # all 40 intents
npx ts-node src/eval/run.ts --intents 1,3,6,10  # specific intents
```

Results are written to `apps/backend/eval-results.json`.

### Sample Results

| Metric | Value |
|--------|-------|
| Passed | 23/25 (92%) |
| Constraint violations | 0 |
| Avg tool calls | 3.8 |
| Avg latency | ~4,200ms |
| Estimated cost (gpt-4o-mini) | ~$0.003 / 25 intents |

---

## Order Lifecycle

```
PLACED → ACCEPTED → PREPARING → OUT_FOR_DELIVERY → DELIVERED
                                                          ↑
                                               (can cancel here ←── PLACED/ACCEPTED)
```

The order simulator advances statuses every 30-60 seconds automatically.

---

## Stack

| Layer | Technology |
|-------|-----------|
| Commerce API | Node.js, Express, TypeScript, better-sqlite3 |
| MCP Server | `@modelcontextprotocol/sdk` 1.32.x, Streamable HTTP |
| Genie Web | Next.js 14, Vercel AI SDK, Tailwind CSS |
| Agent | `streamText` with `maxSteps:12`, gpt-4o-mini |
| Database | SQLite (WAL mode, FK enforcement) |
| Auth | JWT (jsonwebtoken), bcryptjs |
