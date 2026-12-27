'use client';

import { useState, useEffect, useCallback } from 'react';

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3001';

interface CartItem {
  id: string; dish_id: string; name: string;
  price: number; quantity: number; veg_type: string; allergens: string[];
}
interface Cart {
  id: string; restaurant_id: string; items: CartItem[]; total: number;
}
interface Order {
  id: string; total: number; status: string; placed_at: string;
  items: Array<{ name: string; quantity: number; price: number }>;
  restaurant_id: string;
}

const VEG_DOT: Record<string, string> = { veg: '🟢', egg: '🟡', nonveg: '🔴' };

const STATUS_CONFIG: Record<string, { icon: string; color: string; label: string }> = {
  PLACED:           { icon: '📋', color: '#6B7280', label: 'Placed' },
  ACCEPTED:         { icon: '✅', color: '#10B981', label: 'Accepted' },
  PREPARING:        { icon: '👨‍🍳', color: '#F59E0B', label: 'Preparing' },
  OUT_FOR_DELIVERY: { icon: '🛵', color: '#FF6B00', label: 'On the way' },
  DELIVERED:        { icon: '🎉', color: '#10B981', label: 'Delivered' },
  CANCELLED:        { icon: '❌', color: '#EF4444', label: 'Cancelled' },
};

export function CartPanel({ cart, loading, token }: { cart: Cart | null; loading?: boolean; token: string }) {
  const [tab, setTab] = useState<'cart' | 'orders'>('cart');
  const [orders, setOrders] = useState<Order[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(false);

  const fetchOrders = useCallback(() => {
    if (!token) return;
    setOrdersLoading(true);
    fetch(`${BACKEND}/api/orders/history`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json())
      .then((d: { orders: Order[] }) => setOrders(d.orders ?? []))
      .catch(() => {})
      .finally(() => setOrdersLoading(false));
  }, [token]);

  useEffect(() => {
    if (tab === 'orders') fetchOrders();
  }, [tab, fetchOrders]);

  // Poll active orders every 15s
  useEffect(() => {
    const id = setInterval(() => {
      if (tab === 'orders') fetchOrders();
    }, 15000);
    return () => clearInterval(id);
  }, [tab, fetchOrders]);

  return (
    <div className="flex flex-col h-full" style={{ background: 'rgba(45,21,0,0.6)' }}>
      {/* Tab switcher */}
      <div className="flex p-3 gap-2 border-b" style={{ borderColor: 'rgba(255,107,0,0.15)' }}>
        <button onClick={() => setTab('cart')}
          className="flex-1 py-2 rounded-lg text-xs font-semibold transition-all"
          style={tab === 'cart'
            ? { background: 'linear-gradient(135deg,#FF6B00,#F59E0B)', color: 'white' }
            : { background: 'rgba(255,107,0,0.1)', color: 'rgba(253,244,231,0.5)' }}>
          🛒 Cart {cart && cart.items.length > 0 ? `(${cart.items.length})` : ''}
        </button>
        <button onClick={() => setTab('orders')}
          className="flex-1 py-2 rounded-lg text-xs font-semibold transition-all"
          style={tab === 'orders'
            ? { background: 'linear-gradient(135deg,#FF6B00,#F59E0B)', color: 'white' }
            : { background: 'rgba(255,107,0,0.1)', color: 'rgba(253,244,231,0.5)' }}>
          📦 Orders
        </button>
      </div>

      {tab === 'cart' ? (
        <CartTab cart={cart} loading={loading} />
      ) : (
        <OrdersTab orders={orders} loading={ordersLoading} onRefresh={fetchOrders} />
      )}
    </div>
  );
}

function CartTab({ cart, loading }: { cart: Cart | null; loading?: boolean }) {
  if (loading) return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-amber-400/50 text-sm animate-pulse">Loading cart…</div>
    </div>
  );

  if (!cart || cart.items.length === 0) return (
    <div className="flex-1 flex flex-col items-center justify-center gap-2 px-4 text-center">
      <div className="text-5xl">🛒</div>
      <p className="text-amber-200/40 text-sm">Your cart is empty</p>
      <p className="text-amber-200/25 text-xs">Ask Genie to find something delicious</p>
    </div>
  );

  return (
    <div className="flex flex-col flex-1 overflow-hidden">
      <div className="px-3 py-2">
        <p className="text-amber-200/50 text-xs">📍 {cart.restaurant_id}</p>
      </div>
      <div className="flex-1 overflow-y-auto px-3 space-y-2 pb-2">
        {cart.items.map(item => (
          <div key={item.id} className="flex items-start gap-2 rounded-xl p-3"
            style={{ background: 'rgba(255,107,0,0.08)', border: '1px solid rgba(255,107,0,0.12)' }}>
            <span className="text-sm mt-0.5 flex-shrink-0">{VEG_DOT[item.veg_type] ?? '⚪'}</span>
            <div className="flex-1 min-w-0">
              <p className="text-amber-50 text-xs font-medium leading-tight truncate">{item.name}</p>
              {item.allergens.length > 0 && (
                <p className="text-amber-400/60 text-[10px] mt-0.5 truncate">⚠ {item.allergens.join(', ')}</p>
              )}
            </div>
            <div className="text-right flex-shrink-0">
              <p className="text-orange-400 text-xs font-bold">₹{item.price * item.quantity}</p>
              <p className="text-amber-200/40 text-[10px]">×{item.quantity}</p>
            </div>
          </div>
        ))}
      </div>
      <div className="p-3 border-t" style={{ borderColor: 'rgba(255,107,0,0.15)', background: 'rgba(255,107,0,0.05)' }}>
        <div className="flex justify-between items-center mb-1">
          <span className="text-amber-200/70 text-xs">Total</span>
          <span className="font-black text-lg" style={{ color: '#FF6B00' }}>₹{cart.total}</span>
        </div>
        {cart.total > 2000 && (
          <p className="text-yellow-400 text-[10px] rounded-lg px-2 py-1 mt-1"
            style={{ background: 'rgba(245,158,11,0.1)', border: '1px solid rgba(245,158,11,0.2)' }}>
            ⚠️ Over ₹2,000 — Genie will ask for confirmation
          </p>
        )}
        <p className="text-amber-200/30 text-[10px] mt-2 text-center">Say "place my order" to Genie</p>
      </div>
    </div>
  );
}

function OrdersTab({ orders, loading, onRefresh }: { orders: Order[]; loading: boolean; onRefresh: () => void }) {
  const [expanded, setExpanded] = useState<string | null>(null);

  if (loading) return (
    <div className="flex-1 flex items-center justify-center">
      <div className="text-amber-400/50 text-sm animate-pulse">Loading orders…</div>
    </div>
  );

  if (orders.length === 0) return (
    <div className="flex-1 flex flex-col items-center justify-center gap-2 px-4 text-center">
      <div className="text-5xl">📦</div>
      <p className="text-amber-200/40 text-sm">No orders yet</p>
      <p className="text-amber-200/25 text-xs">Your order history will appear here</p>
    </div>
  );

  return (
    <div className="flex-1 overflow-y-auto">
      <div className="flex justify-between items-center px-3 py-2">
        <span className="text-amber-200/50 text-xs">{orders.length} order{orders.length !== 1 ? 's' : ''}</span>
        <button onClick={onRefresh} className="text-orange-400/70 hover:text-orange-400 text-xs transition-colors">↻ Refresh</button>
      </div>
      <div className="px-3 space-y-2 pb-3">
        {orders.map(order => {
          const cfg = STATUS_CONFIG[order.status] ?? STATUS_CONFIG['PLACED'];
          const isActive = ['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY'].includes(order.status);
          const isOpen = expanded === order.id;

          return (
            <div key={order.id} className="rounded-xl overflow-hidden cursor-pointer"
              style={{ background: 'rgba(255,107,0,0.07)', border: `1px solid ${isActive ? 'rgba(255,107,0,0.3)' : 'rgba(255,107,0,0.12)'}` }}
              onClick={() => setExpanded(isOpen ? null : order.id)}>
              <div className="flex items-center gap-2 p-3">
                <span className={`text-lg flex-shrink-0 ${isActive ? 'status-active' : ''}`}>{cfg.icon}</span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-amber-50 truncate">{order.restaurant_id}</span>
                    <span className="text-xs font-bold flex-shrink-0" style={{ color: '#FF6B00' }}>₹{order.total}</span>
                  </div>
                  <div className="flex items-center justify-between mt-0.5">
                    <span className="text-[10px] font-medium" style={{ color: cfg.color }}>{cfg.label}</span>
                    <span className="text-[10px] text-amber-200/30">
                      {new Date(order.placed_at).toLocaleDateString('en-IN', { day:'numeric', month:'short' })}
                    </span>
                  </div>
                  {isActive && (
                    <div className="mt-1.5 flex gap-0.5">
                      {['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED'].map((s, i) => {
                        const statuses = ['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED'];
                        const current = statuses.indexOf(order.status);
                        const done = i <= current;
                        return <div key={s} className="flex-1 h-1 rounded-full transition-all"
                          style={{ background: done ? '#FF6B00' : 'rgba(255,107,0,0.2)' }} />;
                      })}
                    </div>
                  )}
                </div>
                <span className="text-amber-200/30 text-xs flex-shrink-0">{isOpen ? '▲' : '▼'}</span>
              </div>

              {isOpen && (
                <div className="px-3 pb-3 border-t" style={{ borderColor: 'rgba(255,107,0,0.1)' }}>
                  <div className="mt-2 space-y-1">
                    {order.items.map((item, i) => (
                      <div key={i} className="flex justify-between text-[11px]">
                        <span className="text-amber-200/70 truncate">{item.name} ×{item.quantity}</span>
                        <span className="text-orange-400/80 flex-shrink-0 ml-2">₹{item.price * item.quantity}</span>
                      </div>
                    ))}
                  </div>
                  <p className="text-[9px] text-amber-200/25 mt-2 font-mono truncate"># {order.id.slice(0, 16)}…</p>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
