'use client';

import { useState } from 'react';

const BACKEND = process.env.NEXT_PUBLIC_BACKEND_URL ?? 'http://localhost:3001';
type Diet = 'veg' | 'jain' | 'eggetarian' | 'nonveg';

interface Profile {
  name: string; diet: Diet; allergens: string[];
  city: string; address: string; default_budget?: number;
}
interface Props { profile: Profile; token: string; onSave: (u: Profile) => void; onClose: () => void; }

const inputStyle = {
  background: 'rgba(255,107,0,0.08)',
  border: '1px solid rgba(255,107,0,0.2)',
  color: '#fdf4e7',
};

export function ProfileEditor({ profile, token, onSave, onClose }: Props) {
  const [name, setName]       = useState(profile.name);
  const [diet, setDiet]       = useState<Diet>(profile.diet);
  const [allergens, setAllergens] = useState(profile.allergens.join(', '));
  const [city, setCity]       = useState(profile.city);
  const [address, setAddress] = useState(profile.address ?? '');
  const [budget, setBudget]   = useState(profile.default_budget?.toString() ?? '');
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true); setError('');
    try {
      const res = await fetch(`${BACKEND}/api/auth/profile`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          name, diet, city, address,
          allergens: allergens.split(',').map(a => a.trim()).filter(Boolean),
          ...(budget ? { default_budget: parseInt(budget) } : {}),
        }),
      });
      const data = await res.json() as Profile & { error?: string };
      if (!res.ok) throw new Error(data.error ?? 'Update failed');
      onSave(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally { setLoading(false); }
  }

  return (
    <div className="fixed inset-0 flex items-center justify-center z-50 px-4"
      style={{ background: 'rgba(10,5,0,0.85)', backdropFilter: 'blur(8px)' }}>
      <div className="w-full max-w-sm rounded-2xl p-6"
        style={{ background: '#2d1500', border: '1px solid rgba(255,107,0,0.25)', boxShadow: '0 20px 60px rgba(255,107,0,0.15)' }}>
        
        <div className="flex justify-between items-center mb-5">
          <h2 className="font-black text-lg" style={{ background: 'linear-gradient(135deg,#FF6B00,#F59E0B)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
            ✏️ Edit Profile
          </h2>
          <button onClick={onClose} className="text-2xl leading-none transition-opacity hover:opacity-70"
            style={{ color: 'rgba(253,244,231,0.4)' }}>×</button>
        </div>

        <form onSubmit={save} className="space-y-3">
          {[
            { placeholder: '👤 Name', value: name, onChange: setName, required: true },
            { placeholder: '🏠 Delivery address', value: address, onChange: setAddress },
            { placeholder: '💰 Budget (₹)', value: budget, onChange: setBudget, type: 'number' },
          ].map(({ placeholder, value, onChange, required, type }) => (
            <input key={placeholder} type={type ?? 'text'}
              className="w-full rounded-xl px-4 py-2.5 text-sm placeholder-amber-200/25 focus:outline-none"
              style={inputStyle} placeholder={placeholder} value={value}
              onChange={e => onChange(e.target.value)} required={required} />
          ))}

          <select className="w-full rounded-xl px-4 py-2.5 text-sm focus:outline-none"
            style={inputStyle} value={diet} onChange={e => setDiet(e.target.value as Diet)}>
            <option value="veg">🌿 Vegetarian</option>
            <option value="jain">🕊️ Jain</option>
            <option value="eggetarian">🥚 Eggetarian</option>
            <option value="nonveg">🍗 Non-Veg</option>
          </select>

          <select className="w-full rounded-xl px-4 py-2.5 text-sm focus:outline-none"
            style={inputStyle} value={city} onChange={e => setCity(e.target.value)}>
            {['Bengaluru','Mumbai','Delhi','Hyderabad','Chennai','Pune'].map(c => (
              <option key={c} value={c}>📍 {c}</option>
            ))}
          </select>

          <input className="w-full rounded-xl px-4 py-2.5 text-sm placeholder-amber-200/25 focus:outline-none"
            style={inputStyle} placeholder="⚠️ Allergens (peanut, dairy…)"
            value={allergens} onChange={e => setAllergens(e.target.value)} />

          {error && (
            <p className="text-red-400 text-xs rounded-lg px-3 py-2"
              style={{ background: 'rgba(220,38,38,0.1)', border: '1px solid rgba(220,38,38,0.2)' }}>
              ⚠️ {error}
            </p>
          )}

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={onClose}
              className="flex-1 py-2.5 rounded-xl text-sm font-semibold transition-all"
              style={{ background: 'rgba(255,107,0,0.08)', color: 'rgba(253,244,231,0.4)', border: '1px solid rgba(255,107,0,0.15)' }}>
              Cancel
            </button>
            <button type="submit" disabled={loading}
              className="flex-1 py-2.5 rounded-xl text-sm font-bold text-white disabled:opacity-50 transition-all"
              style={{ background: 'linear-gradient(135deg,#FF6B00,#F59E0B)', boxShadow: '0 4px 15px rgba(255,107,0,0.3)' }}>
              {loading ? '⏳ Saving…' : '💾 Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
