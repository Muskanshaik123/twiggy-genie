import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { getDb } from './db/db';
import fs from 'fs';
import path from 'path';

// Routes
import authRouter        from './routes/auth';
import evalRouter        from './routes/eval';
import restaurantsRouter from './routes/restaurants';
import menuRouter        from './routes/menu';
import cartRouter        from './routes/cart';
import ordersRouter      from './routes/orders';

// Order simulator
import { startOrderSimulator } from './services/orderSimulator';

const app  = express();
const PORT = Number(process.env.PORT ?? 3001);

// ─── Middleware ───────────────────────────────────────────────────────────────

app.use(cors({
  origin: process.env.CORS_ORIGIN ?? '*',
  credentials: true,
}));
app.use(express.json());

// ─── Bootstrap DB ─────────────────────────────────────────────────────────────

function bootstrapDb(): void {
  const db         = getDb();
  const schemaPath = path.resolve(__dirname, 'db/schema.sql');
  const schema     = fs.readFileSync(schemaPath, 'utf8');
  db.exec(schema);
  console.log('✅ Database schema applied');
}

// ─── Routes ───────────────────────────────────────────────────────────────────

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', ts: new Date().toISOString() });
});

app.use('/api/auth',        authRouter);
app.use('/api/eval',        evalRouter);           // POST /api/eval/token — required test contract
app.use('/api/restaurants', restaurantsRouter);
app.use('/api/restaurants', menuRouter);           // GET /api/restaurants/:id/menu (mergeParams)
app.use('/api/cart',        cartRouter);
app.use('/api/orders',      ordersRouter);

// ─── 404 handler ─────────────────────────────────────────────────────────────

app.use((_req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

// ─── Error handler ───────────────────────────────────────────────────────────

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[Error]', err);
  res.status(500).json({ error: 'Internal server error' });
});

// ─── Start ────────────────────────────────────────────────────────────────────

bootstrapDb();
startOrderSimulator();

app.listen(PORT, () => {
  console.log(`🚀 Twiggy Genie backend running on http://localhost:${PORT}`);
});

export default app;
