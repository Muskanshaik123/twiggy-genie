// @ts-nocheck
/* eslint-disable */
/**
 * Twiggy Genie MCP Server – Streamable HTTP (SDK 1.32.x)
 * Endpoint: POST /mcp   Auth: Bearer <JWT>
 */

import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { randomUUID } from 'crypto';
import { z } from 'zod';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { isInitializeRequest } from '@modelcontextprotocol/sdk/types.js';
import { ApiClient } from './apiClient';
import { handleTool } from './tools';

const app  = express();
const PORT = Number(process.env.MCP_PORT ?? 3002);

app.use(cors({ origin: '*', credentials: true }));
app.use(express.json());

// ─── Tool input schemas ───────────────────────────────────────────────────────

const SearchShape = {
  city:       z.string().optional(),
  cuisine:    z.string().optional(),
  veg:        z.boolean().optional(),
  price_band: z.number().int().min(1).max(4).optional(),
  min_rating: z.number().optional(),
  is_open:    z.boolean().optional(),
  q:          z.string().optional(),
  limit:      z.number().int().min(1).max(50).optional(),
};

const GetMenuShape = {
  restaurant_id: z.string(),
  veg_type:      z.enum(['veg', 'egg', 'nonveg']).optional(),
  jain:          z.boolean().optional(),
  max_spice:     z.number().int().min(1).max(5).optional(),
  max_price:     z.number().optional(),
  allergen_free: z.array(z.string()).optional(),
};

const AddToCartShape = {
  dish_id:  z.string(),
  quantity: z.number().int().positive().optional(),
};

const PlaceOrderShape = {
  confirmation_id:  z.string(),
  delivery_address: z.string().optional(),
};

const OrderIdShape = { order_id: z.string() };

// ─── Session store ────────────────────────────────────────────────────────────

const sessions = new Map();

function extractToken(req) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return null;
  return auth.slice(7);
}

// ─── Build a per-user MCP server ─────────────────────────────────────────────

function buildMcpServer(token) {
  const client = new ApiClient(token);
  const server = new McpServer({ name: 'twiggy-genie', version: '1.0.0' });

  server.tool('search_restaurants',
    'Search restaurants by city, cuisine, veg, price band, rating, open status.',
    SearchShape,
    async (args) => handleTool('search_restaurants', args, client));

  server.tool('get_menu',
    'Get menu for a restaurant. Filter by veg type, jain, spice level, price, allergens.',
    GetMenuShape,
    async (args) => handleTool('get_menu', args, client));

  server.tool('add_to_cart',
    'Add a dish to the cart.',
    AddToCartShape,
    async (args) => handleTool('add_to_cart', args, client));

  server.tool('view_cart',
    'View the current cart contents and total.',
    {},
    async (args) => handleTool('view_cart', args, client));

  server.tool('preview_order',
    'Preview the order and get a confirmation_id (expires 10 min). Call before place_order.',
    {},
    async (args) => handleTool('preview_order', args, client));

  server.tool('place_order',
    'Place the order. Requires confirmation_id from preview_order.',
    PlaceOrderShape,
    async (args) => handleTool('place_order', args, client));

  server.tool('track_order',
    'Track order status and history.',
    OrderIdShape,
    async (args) => handleTool('track_order', args, client));

  server.tool('cancel_order',
    'Cancel an order (PLACED or ACCEPTED only).',
    OrderIdShape,
    async (args) => handleTool('cancel_order', args, client));

  return server;
}

// ─── POST /mcp ────────────────────────────────────────────────────────────────

app.post('/mcp', async (req, res) => {
  const token = extractToken(req);
  if (!token) {
    res.status(401).json({ jsonrpc: '2.0', error: { code: -32001, message: 'Unauthorized: missing Bearer token' }, id: null });
    return;
  }

  try {
    const sessionId = req.headers['mcp-session-id'];
    let session = sessionId ? sessions.get(sessionId) : undefined;

    if (!session) {
      if (!isInitializeRequest(req.body)) {
        res.status(400).json({ jsonrpc: '2.0', error: { code: -32000, message: 'Send initialize first' }, id: null });
        return;
      }

      const transport = new StreamableHTTPServerTransport({
        sessionIdGenerator: () => randomUUID(),
        onsessioninitialized: (sid) => { sessions.set(sid, { transport, server }); },
      });

      const server = buildMcpServer(token);
      await server.connect(transport);
      session = { transport, server };
      transport.onclose = () => { if (transport.sessionId) sessions.delete(transport.sessionId); };
    }

    await session.transport.handleRequest(req, res, req.body);
  } catch (err) {
    console.error('[MCP]', err);
    if (!res.headersSent) {
      res.status(500).json({ jsonrpc: '2.0', error: { code: -32603, message: 'Internal server error' }, id: null });
    }
  }
});

// ─── GET /mcp (SSE) ───────────────────────────────────────────────────────────

app.get('/mcp', async (req, res) => {
  const token = extractToken(req);
  if (!token) { res.status(401).json({ error: 'Unauthorized' }); return; }
  const sid = req.headers['mcp-session-id'];
  if (!sid) { res.status(400).json({ error: 'Missing mcp-session-id header' }); return; }
  const session = sessions.get(sid);
  if (!session) { res.status(404).json({ error: 'Session not found' }); return; }
  await session.transport.handleRequest(req, res);
});

// ─── DELETE /mcp ─────────────────────────────────────────────────────────────

app.delete('/mcp', async (req, res) => {
  const sid = req.headers['mcp-session-id'];
  if (sid) {
    const session = sessions.get(sid);
    if (session) { await session.transport.handleRequest(req, res); sessions.delete(sid); return; }
  }
  res.status(404).json({ error: 'Session not found' });
});

// ─── Health ───────────────────────────────────────────────────────────────────

app.get('/health', (_req, res) => res.json({ status: 'ok', sessions: sessions.size }));

// ─── Start ────────────────────────────────────────────────────────────────────

app.listen(PORT, () => {
  console.log(`🧞 Twiggy Genie MCP server on http://localhost:${PORT}/mcp`);
  console.log('   Auth: Bearer <token from POST /api/eval/token or /api/auth/login>');
});
