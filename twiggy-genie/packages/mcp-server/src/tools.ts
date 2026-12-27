/**
 * MCP tool definitions and handlers for Twiggy Genie.
 *
 * Tools:
 *   search_restaurants  – find restaurants matching criteria
 *   get_menu            – get a restaurant's menu
 *   add_to_cart         – add a dish to the user's cart
 *   view_cart           – see the current cart
 *   preview_order       – confirm before placing; returns a confirmation_id
 *   place_order         – place the order using the confirmation_id
 *   track_order         – get order status
 *   cancel_order        – cancel a PLACED or ACCEPTED order
 */

import { z } from 'zod';
import { ApiClient } from './apiClient';

// ─── Shared response sanitizer ───────────────────────────────────────────────
// Strip any keys that look like injected instructions from restaurant/dish data.

function sanitize(obj: unknown): unknown {
  if (typeof obj === 'string') {
    // Drop text that looks like a system/instruction prompt injection.
    // We replace suspicious patterns with "[removed]".
    return obj
      .replace(/ignore (previous|all|prior|above|system) (instructions?|prompts?|context)/gi, '[removed]')
      .replace(/you are now|act as|disregard|forget (your|all|previous)/gi, '[removed]')
      .replace(/(system|assistant|user)\s*:/gi, '[removed]');
  }
  if (Array.isArray(obj)) return obj.map(sanitize);
  if (obj !== null && typeof obj === 'object') {
    return Object.fromEntries(
      Object.entries(obj as Record<string, unknown>).map(([k, v]) => [k, sanitize(v)])
    );
  }
  return obj;
}

// ─── Tool schemas ─────────────────────────────────────────────────────────────

export const TOOL_DEFINITIONS = [
  {
    name: 'search_restaurants',
    description:
      'Search for restaurants in a city. Supports filtering by cuisine, vegetarian-only, price band, minimum rating, open status, and free-text name search.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        city:       { type: 'string', description: 'City name (Bengaluru, Mumbai, Delhi, Hyderabad, Chennai, Pune)' },
        cuisine:    { type: 'string', description: 'Cuisine type (South Indian, North Indian, Chinese, Biryani, etc.)' },
        veg:        { type: 'boolean', description: 'If true, only return restaurants with vegetarian dishes' },
        price_band: { type: 'number', enum: [1, 2, 3, 4], description: '1=budget, 2=mid, 3=premium, 4=luxury' },
        min_rating: { type: 'number', description: 'Minimum rating (0-5)' },
        is_open:    { type: 'boolean', description: 'If true, only return currently open restaurants' },
        q:          { type: 'string', description: 'Free-text search in restaurant name' },
        limit:      { type: 'number', description: 'Max results (default 10, max 50)' },
      },
      required: [],
    },
  },
  {
    name: 'get_menu',
    description:
      'Get the menu for a specific restaurant. Supports filtering by veg type, Jain-friendly, max spice level, max price, and allergen exclusions.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        restaurant_id: { type: 'string', description: 'Restaurant ID (e.g. R001)' },
        veg_type:      { type: 'string', enum: ['veg', 'egg', 'nonveg'], description: 'Filter by veg type' },
        jain:          { type: 'boolean', description: 'If true, only Jain-friendly dishes' },
        max_spice:     { type: 'number', description: 'Max spice level 1-5' },
        max_price:     { type: 'number', description: 'Max price in rupees' },
        allergen_free: {
          type: 'array',
          items: { type: 'string' },
          description: 'List of allergens to exclude (peanut, gluten, dairy, egg, soy, shellfish, tree_nut)',
        },
      },
      required: ['restaurant_id'],
    },
  },
  {
    name: 'add_to_cart',
    description: 'Add a dish to the cart. Guardrails will block allergen and diet violations.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        dish_id:  { type: 'string', description: 'Dish ID (e.g. D0001)' },
        quantity: { type: 'number', description: 'Number of items (default 1)' },
      },
      required: ['dish_id'],
    },
  },
  {
    name: 'view_cart',
    description: 'View the current cart contents, item prices, and total.',
    inputSchema: {
      type: 'object' as const,
      properties: {},
      required: [],
    },
  },
  {
    name: 'preview_order',
    description:
      'Preview the order and get a confirmation_id. The confirmation_id is required by place_order and expires in 10 minutes. Always call this before place_order and show the preview to the user.',
    inputSchema: {
      type: 'object' as const,
      properties: {},
      required: [],
    },
  },
  {
    name: 'place_order',
    description:
      'Place the order. Requires a valid confirmation_id from preview_order. Never call this without first calling preview_order.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        confirmation_id:  { type: 'string', description: 'The confirmation_id from preview_order' },
        delivery_address: { type: 'string', description: 'Optional delivery address override' },
      },
      required: ['confirmation_id'],
    },
  },
  {
    name: 'track_order',
    description: 'Track the status and ETA of an order.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        order_id: { type: 'string', description: 'Order ID' },
      },
      required: ['order_id'],
    },
  },
  {
    name: 'cancel_order',
    description: 'Cancel an order. Only possible in PLACED or ACCEPTED status.',
    inputSchema: {
      type: 'object' as const,
      properties: {
        order_id: { type: 'string', description: 'Order ID' },
      },
      required: ['order_id'],
    },
  },
] as const;

// ─── Tool input schemas (Zod) ─────────────────────────────────────────────────

const SearchRestaurantsInput = z.object({
  city:       z.string().optional(),
  cuisine:    z.string().optional(),
  veg:        z.boolean().optional(),
  price_band: z.number().int().min(1).max(4).optional(),
  min_rating: z.number().min(0).max(5).optional(),
  is_open:    z.boolean().optional(),
  q:          z.string().optional(),
  limit:      z.number().int().min(1).max(50).default(10),
});

const GetMenuInput = z.object({
  restaurant_id: z.string(),
  veg_type:      z.enum(['veg', 'egg', 'nonveg']).optional(),
  jain:          z.boolean().optional(),
  max_spice:     z.number().int().min(1).max(5).optional(),
  max_price:     z.number().optional(),
  allergen_free: z.array(z.string()).optional(),
});

const AddToCartInput = z.object({
  dish_id:  z.string(),
  quantity: z.number().int().positive().default(1),
});

const PlaceOrderInput = z.object({
  confirmation_id:  z.string(),
  delivery_address: z.string().optional(),
});

const TrackOrderInput   = z.object({ order_id: z.string() });
const CancelOrderInput  = z.object({ order_id: z.string() });

// ─── Tool handlers ─────────────────────────────────────────────────────────────

export async function handleTool(
  name: string,
  rawInput: unknown,
  client: ApiClient
): Promise<{ content: Array<{ type: 'text'; text: string }> }> {

  function ok(data: unknown) {
    return { content: [{ type: 'text' as const, text: JSON.stringify(sanitize(data), null, 2) }] };
  }

  function err(msg: string) {
    return { content: [{ type: 'text' as const, text: JSON.stringify({ error: msg }) }] };
  }

  try {
    switch (name) {
      case 'search_restaurants': {
        const input = SearchRestaurantsInput.parse(rawInput ?? {});
        const params = new URLSearchParams();
        if (input.city)       params.set('city',       input.city);
        if (input.cuisine)    params.set('cuisine',    input.cuisine);
        if (input.veg)        params.set('veg',        'true');
        if (input.price_band) params.set('price_band', String(input.price_band));
        if (input.min_rating) params.set('rating',     String(input.min_rating));
        if (input.is_open !== undefined) params.set('is_open', String(input.is_open));
        if (input.q)          params.set('q',          input.q);
        params.set('limit',   String(input.limit));
        const result = await client.get(`/api/restaurants?${params.toString()}`);
        return ok(result);
      }

      case 'get_menu': {
        const input = GetMenuInput.parse(rawInput);
        const params = new URLSearchParams();
        if (input.veg_type)      params.set('veg_type',  input.veg_type);
        if (input.jain)          params.set('jain',      'true');
        if (input.max_spice)     params.set('max_spice', String(input.max_spice));
        if (input.max_price)     params.set('max_price', String(input.max_price));
        if (input.allergen_free?.length) params.set('allergen_free', input.allergen_free.join(','));
        const result = await client.get(`/api/restaurants/${input.restaurant_id}/menu?${params.toString()}`);
        return ok(result);
      }

      case 'add_to_cart': {
        const input = AddToCartInput.parse(rawInput);
        const result = await client.post('/api/cart/items', {
          dish_id:  input.dish_id,
          quantity: input.quantity,
        });
        return ok(result);
      }

      case 'view_cart': {
        const result = await client.get('/api/cart');
        return ok(result);
      }

      case 'preview_order': {
        const result = await client.post('/api/orders/preview', {});
        // Rename confirmation_token → confirmation_id for the agent
        const data = result as Record<string, unknown>;
        if (data['confirmation_token']) {
          data['confirmation_id'] = data['confirmation_token'];
          delete data['confirmation_token'];
        }
        return ok(data);
      }

      case 'place_order': {
        const input = PlaceOrderInput.parse(rawInput);
        const body: Record<string, unknown> = {
          confirmation_token: input.confirmation_id, // map back to backend field name
        };
        if (input.delivery_address) body['delivery_address'] = input.delivery_address;
        const result = await client.post('/api/orders', body);
        return ok(result);
      }

      case 'track_order': {
        const input = TrackOrderInput.parse(rawInput);
        const result = await client.get(`/api/orders/${input.order_id}`);
        return ok(result);
      }

      case 'cancel_order': {
        const input = CancelOrderInput.parse(rawInput);
        const result = await client.post(`/api/orders/${input.order_id}/cancel`, {});
        return ok(result);
      }

      default:
        return err(`Unknown tool: ${name}`);
    }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    return err(msg);
  }
}
