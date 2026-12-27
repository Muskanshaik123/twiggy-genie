'use client';

import { useState } from 'react';

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3001';
type Diet = 'veg' | 'jain' | 'eggetarian' | 'nonveg';

interface Props { onAuth: (token: string) => void; }

export function AuthForm({ onAuth }: Props) {
  const [mode, setMode] = useState<'login' | 'signup'>('login');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [diet, setDiet] = useState<Diet>('veg');
  const [allergens, setAllergens] = useState('');
  const [city, setCity] = useState('Bengaluru');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      const path = mode === 'login' ? '/api/auth/login' : '/api/auth/signup';
      const body = mode === 'login'
        ? { email, password }
        : { email, password, name, diet, allergens: allergens.split(',').map(a => a.trim()).filter(Boolean), city };
      const res = await fetch(`${BACKEND}${path}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
      });
      const data = await res.json() as { token?: string; error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Auth failed');
      onAuth(data.token!);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally { setLoading(false); }
  }

  return (
    <div className="min-h-screen flex items-center justify-center px-4"
      style={{ background: 'linear-gradient(135deg, #1a0a00 0%, #2d1200 50%, #1a0800 100%)' }}>
      
      {/* Floating food emojis background */}
      <div className="fixed inset-0 overflow-hidden pointer-events-none select-none opacity-10">
        {['🍛','🍜','🥘','🫓','🧆','🍱','🥗','🍲','🧁','🫕'].map((e, i) => (
          <div key={i} className="absolute text-4xl float"
            style={{ left: `${10 + i * 9}%`, top: `${20 + (i % 3) * 25}%`, animationDelay: `${i * 0.4}s` }}>
            {e}
          </div>
        ))}
      </div>

      <div className="w-full max-w-md relative z-10">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="text-6xl mb-3 float">🧞</div>
          <h1 className="text-4xl font-black" style={{ background: 'linear-gradient(135deg, #FF6B00, #F59E0B)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            Twiggy Genie
          </h1>
          <p className="text-amber-200/60 mt-1 text-sm">Your AI food ordering companion</p>
          <div className="flex justify-center gap-1 mt-2 text-lg">🍛🌶️🫕</div>
        </div>

        {/* Card */}
        <div className="rounded-2xl p-6 backdrop-blur-sm"
          style={{ background: 'rgba(45,21,0,0.8)', border: '1px solid rgba(255,107,0,0.2)', boxShadow: '0 20px 60px rgba(255,107,0,0.1)' }}>
          
          {/* Tabs */}
          <div className="flex rounded-xl p-1 mb-5" style={{ background: 'rgba(255,107,0,0.1)' }}>
            {(['login', 'signup'] as const).map(m => (
              <button key={m} onClick={() => setMode(m)}
                className="flex-1 py-2.5 rounded-lg text-sm font-semibold transition-all"
                style={mode === m ? { background: 'linear-gradient(135deg, #FF6B00, #F59E0B)', color: 'white' } : { color: 'rgba(253,244,231,0.5)' }}>
                {m === 'login' ? '🔑 Log In' : '✨ Sign Up'}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="space-y-3">
            {mode === 'signup' && (
              <input className="w-full rounded-xl px-4 py-3 text-sm placeholder-amber-200/30 focus:outline-none transition-all"
                style={{ background: 'rgba(255,107,0,0.08)', border: '1px solid rgba(255,107,0,0.2)', color: '#fdf4e7' }}
                placeholder="👤 Your name" value={name} onChange={e => setName(e.target.value)} required />
            )}
            <input type="email"
              className="w-full rounded-xl px-4 py-3 text-sm placeholder-amber-200/30 focus:outline-none"
              style={{ background: 'rgba(255,107,0,0.08)', border: '1px solid rgba(255,107,0,0.2)', color: '#fdf4e7' }}
              placeholder="📧 Email" value={email} onChange={e => setEmail(e.target.value)} required />
            <input type="password"
              className="w-full rounded-xl px-4 py-3 text-sm placeholder-amber-200/30 focus:outline-none"
              style={{ background: 'rgba(255,107,0,0.08)', border: '1px solid rgba(255,107,0,0.2)', color: '#fdf4e7' }}
              placeholder="🔒 Password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} />

            {mode === 'signup' && (
              <>
                <select className="w-full rounded-xl px-4 py-3 text-sm focus:outline-none"
                  style={{ background: 'rgba(255,107,0,0.08)', border: '1px solid rgba(255,107,0,0.2)', color: '#fdf4e7' }}
                  value={diet} onChange={e => setDiet(e.target.value as Diet)}>
                  <option value="veg">🌿 Vegetarian</option>
                  <option value="jain">🕊️ Jain</option>
                  <option value="eggetarian">🥚 Eggetarian</option>
                  <option value="nonveg">🍗 Non-Veg</option>
                </select>
                <select className="w-full rounded-xl px-4 py-3 text-sm focus:outline-none"
                  style={{ background: 'rgba(255,107,0,0.08)', border: '1px solid rgba(255,107,0,0.2)', color: '#fdf4e7' }}
                  value={city} onChange={e => setCity(e.target.value)}>
                  {['Bengaluru','Mumbai','Delhi','Hyderabad','Chennai','Pune'].map(c => (
                    <option key={c} value={c}>📍 {c}</option>
                  ))}
                </select>
                <input className="w-full rounded-xl px-4 py-3 text-sm placeholder-amber-200/30 focus:outline-none"
                  style={{ background: 'rgba(255,107,0,0.08)', border: '1px solid rgba(255,107,0,0.2)', color: '#fdf4e7' }}
                  placeholder="⚠️ Allergens (peanut, dairy, gluten…)" value={allergens} onChange={e => setAllergens(e.target.value)} />
              </>
            )}

            {error && (
              <p className="text-red-400 text-sm rounded-lg px-3 py-2" style={{ background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.2)' }}>
                ⚠️ {error}
              </p>
            )}

            <button type="submit" disabled={loading}
              className="w-full py-3 rounded-xl font-bold text-sm text-white transition-all disabled:opacity-50"
              style={{ background: 'linear-gradient(135deg, #FF6B00, #F59E0B)', boxShadow: '0 4px 15px rgba(255,107,0,0.3)' }}>
              {loading ? '⏳ Please wait…' : mode === 'login' ? '🚀 Let\'s Order!' : '🎉 Create Account'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
