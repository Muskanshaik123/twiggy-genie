'use client';

import { useEffect, useRef, useState, useCallback } from 'react';
import { CartPanel } from './CartPanel';
import { ToolCallBadge } from './ToolCallBadge';
import { ProfileEditor } from './ProfileEditor';
import { OrderTracker } from './OrderTracker';
import { Confetti } from './Confetti';

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3001';

interface UserProfile {
  id: string; name: string; diet: string;
  allergens: string[]; city: string; default_budget?: number; address?: string;
  recent_orders?: Array<{ restaurant_id: string; items: string }>;
}
interface CartItem {
  id: string; dish_id: string; name: string;
  price: number; quantity: number; veg_type: string; allergens: string[];
}
interface Cart {
  id: string; restaurant_id: string; items: CartItem[]; total: number;
}
interface Props { token: string; onLogout: () => void; }

function getTimeGreeting(city: string) {
  const h = new Date().getHours();
  if (h < 11) return { emoji: '🌅', text: 'Good morning! Ready for breakfast?', suggestions: ['Light South Indian breakfast', 'Idli or dosa?', 'Something healthy to start the day'] };
  if (h < 15) return { emoji: '☀️', text: 'Lunchtime! What are you craving?', suggestions: [`Veg thali in ${city}`, 'Quick biryani under ₹200', 'Healthy salad bowl'] };
  if (h < 18) return { emoji: '🌤️', text: 'Afternoon snack time!', suggestions: ['Chai & snacks', 'Street food', 'Something light under ₹100'] };
  if (h < 21) return { emoji: '🌆', text: "Dinner time! Let's find something delicious.", suggestions: ['Family dinner under ₹500', 'Spicy dinner', `Best rated in ${city}`] };
  return { emoji: '🌙', text: 'Late night cravings? I\'ve got you.', suggestions: ['Late night biryani', 'Quick delivery under 30 min', 'Something spicy'] };
}

const DIET_EMOJI: Record<string, string> = { veg: '🌿', jain: '🕊️', eggetarian: '🥚', nonveg: '🍗' };

function md(text: string): string {
  return text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`(.+?)`/g, '<code style="background:rgba(255,107,0,0.15);padding:1px 5px;border-radius:4px;color:#FFB347">$1</code>')
    .replace(/\n/g, '<br>');
}

export function ChatInterface({ token, onLogout }: Props) {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [cartLoading, setCartLoading] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [showProfileEditor, setShowProfileEditor] = useState(false);
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [showConfetti, setShowConfetti] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    fetch(`${BACKEND}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then((d: UserProfile) => setProfile(d)).catch(console.error);
  }, [token]);

  const refreshCart = useCallback(() => {
    setCartLoading(true);
    fetch(`${BACKEND}/api/cart`, { headers: { Authorization: `Bearer ${token}` } })
      .then(r => r.json()).then((d: { cart: Cart | null }) => setCart(d.cart))
      .catch(console.error).finally(() => setCartLoading(false));
  }, [token]);

  useEffect(() => { refreshCart(); }, [refreshCart]);

  const [messages, setMessages] = useState<Array<{id: string; role: 'user'|'assistant'; content: string; toolInvocations?: Array<{toolName: string; args: unknown; result?: unknown; state: 'call'|'result'|'partial-call'}>}>>([]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => setInput(e.target.value);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim() || isLoading) return;
    const userMsg = { id: Date.now().toString(), role: 'user' as const, content: input };
    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsLoading(true);

    const assistantId = (Date.now() + 1).toString();
    setMessages(prev => [...prev, { id: assistantId, role: 'assistant', content: '', toolInvocations: [] }]);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          messages: [...messages, userMsg].map(m => ({ role: m.role, content: m.content })),
          token,
          userProfile: profile,
        }),
      });

      if (!res.ok || !res.body) throw new Error(`HTTP ${res.status}`);

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.trim()) continue;
          // Text chunk: 0:"text"
          if (line.startsWith('0:')) {
            try {
              const text = JSON.parse(line.slice(2)) as string;
              setMessages(prev => prev.map(m =>
                m.id === assistantId ? { ...m, content: m.content + text } : m
              ));
            } catch { /* skip */ }
          }
          // Tool call start: 9:{...}
          if (line.startsWith('9:')) {
            try {
              const tool = JSON.parse(line.slice(2)) as { toolCallId: string; toolName: string; args: unknown };
              setMessages(prev => prev.map(m =>
                m.id === assistantId ? {
                  ...m,
                  toolInvocations: [...(m.toolInvocations ?? []), { toolName: tool.toolName, args: tool.args, state: 'call' as const }]
                } : m
              ));
            } catch { /* skip */ }
          }
          // Tool result: a:{...}
          if (line.startsWith('a:')) {
            try {
              const res2 = JSON.parse(line.slice(2)) as { toolCallId: string; result: unknown };
              // Handle place_order result
              try {
                const r = JSON.parse(typeof res2.result === 'string' ? res2.result : JSON.stringify(res2.result)) as Record<string, unknown>;
                if (r['_placed'] && r['id'] && !activeOrderId) {
                  setActiveOrderId(r['id'] as string);
                  setShowConfetti(true);
                  setTimeout(() => setShowConfetti(false), 4000);
                }
              } catch { /* skip */ }
              setMessages(prev => prev.map(m =>
                m.id === assistantId ? {
                  ...m,
                  toolInvocations: (m.toolInvocations ?? []).map((t, idx) =>
                    idx === (m.toolInvocations?.length ?? 1) - 1
                      ? { ...t, result: res2.result, state: 'result' as const }
                      : t
                  )
                } : m
              ));
            } catch { /* skip */ }
          }
        }
      }
      refreshCart();
    } catch (err) {
      console.error('Chat error:', err);
      setMessages(prev => prev.map(m =>
        m.id === assistantId ? { ...m, content: '⚠️ Error connecting. Please try again.' } : m
      ));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const greeting = getTimeGreeting(profile?.city ?? 'your city');

  function renderContent(message: typeof messages[number]) {
    const parts: React.ReactNode[] = [];

    if (message.toolInvocations && message.toolInvocations.length > 0) {
      message.toolInvocations.forEach((inv, i) => {
        parts.push(
          <ToolCallBadge key={`t${i}`} toolName={inv.toolName} input={inv.args}
            output={inv.result} state={inv.state} />
        );
      });
    }

    if (message.content) {
      parts.push(
        <div key="text" className="prose prose-sm max-w-none"
          style={{ color: '#fdf4e7' }}
          dangerouslySetInnerHTML={{ __html: md(message.content) }} />
      );
    }

    return parts;
  }

  return (
    <div className="flex h-screen overflow-hidden" style={{ background: '#1a0a00' }}>
      <Confetti active={showConfetti} />

      {/* Sidebar */}
      <div className={`${sidebarOpen ? 'w-72' : 'w-0'} flex-shrink-0 transition-all duration-300 overflow-hidden border-r`}
        style={{ borderColor: 'rgba(255,107,0,0.15)' }}>
        <CartPanel cart={cart} loading={cartLoading} token={token} />
      </div>

      {/* Main */}
      <div className="flex flex-col flex-1 min-w-0">
        {/* Header */}
        <header className="flex items-center gap-3 px-4 py-3 border-b flex-shrink-0"
          style={{ borderColor: 'rgba(255,107,0,0.15)', background: 'rgba(45,21,0,0.8)', backdropFilter: 'blur(10px)' }}>
          <button onClick={() => setSidebarOpen(o => !o)}
            className="text-orange-400/60 hover:text-orange-400 text-xl transition-colors">
            🛒
          </button>
          <div className="flex-1 min-w-0">
            <h1 className="font-black text-sm" style={{ background: 'linear-gradient(135deg,#FF6B00,#F59E0B)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
              Twiggy Genie 🧞
            </h1>
            {profile && (
              <p className="text-[11px] truncate" style={{ color: 'rgba(253,244,231,0.4)' }}>
                {DIET_EMOJI[profile.diet]} {profile.name} · 📍 {profile.city}
                {profile.allergens.length > 0 && ` · ⚠ ${profile.allergens.join(', ')}`}
              </p>
            )}
          </div>
          <button onClick={() => setShowProfileEditor(true)}
            className="text-xs px-2.5 py-1.5 rounded-lg transition-all flex-shrink-0"
            style={{ background: 'rgba(255,107,0,0.12)', color: 'rgba(255,107,0,0.8)', border: '1px solid rgba(255,107,0,0.2)' }}>
            ✏️ Profile
          </button>
          <button onClick={onLogout}
            className="text-xs px-2.5 py-1.5 rounded-lg transition-all flex-shrink-0"
            style={{ background: 'rgba(255,100,100,0.1)', color: 'rgba(253,244,231,0.4)', border: '1px solid rgba(255,100,100,0.15)' }}>
            Exit
          </button>
        </header>

        {/* Profile Editor Modal */}
        {showProfileEditor && profile && (
          <ProfileEditor
            profile={profile} token={token}
            onSave={(u) => { setProfile({ ...profile, ...u }); setShowProfileEditor(false); }}
            onClose={() => setShowProfileEditor(false)}
          />
        )}

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-5 space-y-5">
          {messages.length === 0 && (
            <div className="text-center py-10">
              <div className="text-6xl mb-3 float">{greeting.emoji}</div>
              <h2 className="text-xl font-black mb-1" style={{ color: '#fdf4e7' }}>{greeting.text}</h2>
              {profile && (
                <p className="text-sm mb-5" style={{ color: 'rgba(253,244,231,0.4)' }}>
                  {DIET_EMOJI[profile.diet]} {profile.diet} · 📍 {profile.city}
                </p>
              )}
              <div className="flex flex-wrap gap-2 justify-center max-w-lg mx-auto">
                {greeting.suggestions.map(s => (
                  <button key={s} onClick={() => setInput(s)}
                    className="text-sm px-4 py-2 rounded-full transition-all hover:scale-105"
                    style={{ background: 'rgba(255,107,0,0.1)', color: 'rgba(255,180,80,0.9)', border: '1px solid rgba(255,107,0,0.2)' }}>
                    {s}
                  </button>
                ))}
              </div>
              <div className="mt-8 flex justify-center gap-6 text-3xl opacity-20">
                {['🍛','🌶️','🫕','🍜','🧆'].map((e, i) => (
                  <span key={e} className="float" style={{ animationDelay: `${i * 0.5}s` }}>{e}</span>
                ))}
              </div>
            </div>
          )}

          {messages.map(msg => {
            // Skip empty assistant messages
            const hasContent = msg.content && msg.content.length > 0;
            const hasTools = msg.toolInvocations && msg.toolInvocations.length > 0;
            if (msg.role === 'assistant' && !hasContent && !hasTools) return null;

            return (
              <div key={msg.id} className={`flex gap-3 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {msg.role === 'assistant' && (
                  <div className="w-8 h-8 rounded-full flex items-center justify-center text-base flex-shrink-0 mt-1"
                    style={{ background: 'linear-gradient(135deg,#FF6B00,#F59E0B)', boxShadow: '0 2px 10px rgba(255,107,0,0.3)' }}>
                    🧞
                  </div>
                )}
                <div className={`max-w-[78%] ${msg.role === 'user' ? 'order-first' : ''}`}>
                  {msg.role === 'user' ? (
                    <div className="px-4 py-3 rounded-2xl rounded-tr-sm text-sm font-medium"
                      style={{ background: 'linear-gradient(135deg,#FF6B00,#F59E0B)', color: 'white', boxShadow: '0 2px 12px rgba(255,107,0,0.25)' }}>
                      {msg.content}
                    </div>
                  ) : (
                    <div className="px-4 py-3 rounded-2xl rounded-tl-sm text-sm space-y-2"
                      style={{ background: 'rgba(45,21,0,0.9)', border: '1px solid rgba(255,107,0,0.15)' }}>
                      {renderContent(msg)}
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {isLoading && messages[messages.length - 1]?.role === 'user' && (
            <div className="flex gap-3 justify-start">
              <div className="w-8 h-8 rounded-full flex items-center justify-center text-base flex-shrink-0"
                style={{ background: 'linear-gradient(135deg,#FF6B00,#F59E0B)' }}>🧞</div>
              <div className="px-4 py-3 rounded-2xl rounded-tl-sm"
                style={{ background: 'rgba(45,21,0,0.9)', border: '1px solid rgba(255,107,0,0.15)' }}>
                <div className="flex gap-1.5 items-center">
                  {[0, 150, 300].map(d => (
                    <div key={d} className="w-2 h-2 rounded-full animate-bounce"
                      style={{ background: '#FF6B00', animationDelay: `${d}ms` }} />
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* Live Order Tracker */}
          {activeOrderId && (
            <div className="flex gap-3 justify-start">
              <div className="w-8 h-8 rounded-full flex items-center justify-center text-base flex-shrink-0"
                style={{ background: 'linear-gradient(135deg,#FF6B00,#F59E0B)' }}>🧞</div>
              <div className="flex-1 max-w-[78%]">
                <OrderTracker orderId={activeOrderId} token={token} onDismiss={() => setActiveOrderId(null)} />
              </div>
            </div>
          )}

          <div ref={bottomRef} />
        </div>

        {/* Input */}
        <form onSubmit={handleSubmit}
          className="flex gap-3 px-4 py-4 border-t flex-shrink-0"
          style={{ borderColor: 'rgba(255,107,0,0.15)', background: 'rgba(45,21,0,0.8)', backdropFilter: 'blur(10px)' }}>
          <input value={input} onChange={handleInputChange}
            placeholder="🍽️ Order something spicy under ₹300…"
            disabled={isLoading}
            className="flex-1 rounded-xl px-4 py-3 text-sm placeholder-amber-200/25 focus:outline-none disabled:opacity-50 transition-all"
            style={{ background: 'rgba(255,107,0,0.08)', border: '1px solid rgba(255,107,0,0.2)', color: '#fdf4e7' }} />
          <button type="submit" disabled={isLoading || !input.trim()}
            className="px-5 py-3 rounded-xl font-bold text-sm text-white disabled:opacity-40 transition-all hover:scale-105 flex-shrink-0"
            style={{ background: 'linear-gradient(135deg,#FF6B00,#F59E0B)', boxShadow: '0 2px 12px rgba(255,107,0,0.3)' }}>
            🚀
          </button>
        </form>
      </div>
    </div>
  );
}
