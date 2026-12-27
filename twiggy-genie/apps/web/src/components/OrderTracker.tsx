'use client';

import { useEffect, useState } from 'react';

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3001';

interface TrackData {
  status: string;
  updated_at: string;
  eta_minutes: number | null;
}

const STATUS_STEPS = ['PLACED','ACCEPTED','PREPARING','OUT_FOR_DELIVERY','DELIVERED'];
const STATUS_INFO: Record<string, { icon: string; label: string; msg: string }> = {
  PLACED:           { icon: '📋', label: 'Order Placed',    msg: 'Your order has been placed!' },
  ACCEPTED:         { icon: '✅', label: 'Accepted',        msg: 'Restaurant accepted your order!' },
  PREPARING:        { icon: '👨‍🍳', label: 'Preparing',      msg: 'Chef is cooking your food 🍳' },
  OUT_FOR_DELIVERY: { icon: '🛵', label: 'On the Way',      msg: 'Rider is heading your way!' },
  DELIVERED:        { icon: '🎉', label: 'Delivered!',      msg: 'Enjoy your meal! 😋' },
  CANCELLED:        { icon: '❌', label: 'Cancelled',       msg: 'Order was cancelled.' },
};

interface Props {
  orderId: string;
  token: string;
  onDismiss: () => void;
}

export function OrderTracker({ orderId, token, onDismiss }: Props) {
  const [data, setData] = useState<TrackData | null>(null);
  const [error, setError] = useState(false);

  useEffect(() => {
    const es = new EventSource(`${BACKEND}/api/orders/${orderId}/track`, {
      // EventSource doesn't support custom headers natively — use URL param
    });

    // Fallback: poll since EventSource can't send auth headers
    // Use fetch-based polling instead
    es.close();

    let active = true;
    async function poll() {
      try {
        const r = await fetch(`${BACKEND}/api/orders/${orderId}`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const d = await r.json() as { status: string; updated_at: string; eta_minutes: number | null };
        if (active) setData({ status: d.status, updated_at: d.updated_at, eta_minutes: d.eta_minutes });
        if (d.status !== 'DELIVERED' && d.status !== 'CANCELLED' && active) {
          setTimeout(poll, 10000);
        }
      } catch { setError(true); }
    }
    poll();
    return () => { active = false; };
  }, [orderId, token]);

  if (!data) return (
    <div className="rounded-2xl p-4 my-2 animate-pulse" style={{ background: 'rgba(255,107,0,0.08)', border: '1px solid rgba(255,107,0,0.2)' }}>
      <div className="text-sm" style={{ color: 'rgba(253,244,231,0.4)' }}>📡 Connecting to live tracker…</div>
    </div>
  );

  const cfg = STATUS_INFO[data.status] ?? STATUS_INFO['PLACED'];
  const currentIdx = STATUS_STEPS.indexOf(data.status);
  const isActive = !['DELIVERED','CANCELLED'].includes(data.status);

  return (
    <div className="rounded-2xl p-4 my-2" style={{ background: 'rgba(255,107,0,0.08)', border: '1px solid rgba(255,107,0,0.25)', boxShadow: '0 4px 20px rgba(255,107,0,0.1)' }}>
      {/* Header */}
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2">
          <span className={`text-xl ${isActive ? 'status-active' : ''}`}>{cfg.icon}</span>
          <div>
            <p className="text-sm font-bold" style={{ color: '#FF6B00' }}>{cfg.label}</p>
            <p className="text-xs" style={{ color: 'rgba(253,244,231,0.5)' }}>{cfg.msg}</p>
          </div>
        </div>
        <button onClick={onDismiss} className="text-lg" style={{ color: 'rgba(253,244,231,0.3)' }}>×</button>
      </div>

      {/* Progress bar */}
      {data.status !== 'CANCELLED' && (
        <div className="flex gap-1 mb-3">
          {STATUS_STEPS.slice(0,5).map((s, i) => (
            <div key={s} className="flex-1 h-1.5 rounded-full transition-all duration-500"
              style={{ background: i <= currentIdx ? 'linear-gradient(90deg,#FF6B00,#F59E0B)' : 'rgba(255,107,0,0.15)' }} />
          ))}
        </div>
      )}

      {/* Steps */}
      <div className="space-y-1">
        {STATUS_STEPS.slice(0,5).map((s, i) => {
          const sCfg = STATUS_INFO[s];
          const done = i < currentIdx;
          const current = i === currentIdx;
          return (
            <div key={s} className="flex items-center gap-2 text-xs"
              style={{ color: current ? '#FF6B00' : done ? 'rgba(253,244,231,0.5)' : 'rgba(253,244,231,0.2)' }}>
              <span>{done ? '✓' : current ? sCfg.icon : '○'}</span>
              <span className={current ? 'font-semibold' : ''}>{sCfg.label}</span>
              {current && isActive && <span className="ml-auto text-[10px] animate-pulse" style={{ color: '#F59E0B' }}>● Live</span>}
            </div>
          );
        })}
      </div>

      {/* ETA */}
      {data.eta_minutes && isActive && (
        <div className="mt-3 text-center text-xs rounded-lg py-1.5"
          style={{ background: 'rgba(255,107,0,0.1)', color: '#F59E0B' }}>
          ⏱️ Estimated delivery: ~{data.eta_minutes} min
        </div>
      )}

      {error && <p className="text-red-400 text-xs mt-2 text-center">⚠️ Tracking unavailable</p>}
    </div>
  );
}
