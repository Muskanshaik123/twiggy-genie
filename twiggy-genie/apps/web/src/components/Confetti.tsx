'use client';

import { useEffect, useState } from 'react';

const EMOJIS = ['🎉','🍛','🌶️','⭐','🎊','✨','🛵','🎁'];
interface Particle { id: number; emoji: string; x: number; delay: number; duration: number; }

export function Confetti({ active }: { active: boolean }) {
  const [particles, setParticles] = useState<Particle[]>([]);

  useEffect(() => {
    if (!active) { setParticles([]); return; }
    const p: Particle[] = Array.from({ length: 24 }, (_, i) => ({
      id: i, emoji: EMOJIS[Math.floor(Math.random() * EMOJIS.length)],
      x: Math.random() * 100, delay: Math.random(), duration: 1.5 + Math.random() * 1.5,
    }));
    setParticles(p);
    const t = setTimeout(() => setParticles([]), 4000);
    return () => clearTimeout(t);
  }, [active]);

  if (!particles.length) return null;

  return (
    <div className="fixed inset-0 pointer-events-none z-50 overflow-hidden">
      {particles.map(p => (
        <div key={p.id} className="absolute text-2xl select-none"
          style={{ left:`${p.x}%`, top:'-5%', animation:`foodfall ${p.duration}s ease-in ${p.delay}s forwards` }}>
          {p.emoji}
        </div>
      ))}
      <style>{`@keyframes foodfall{0%{transform:translateY(0) rotate(0deg);opacity:1}100%{transform:translateY(110vh) rotate(720deg);opacity:0}}`}</style>
    </div>
  );
}
