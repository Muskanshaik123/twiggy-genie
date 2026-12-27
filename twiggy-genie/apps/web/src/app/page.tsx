'use client';

import { useState, useEffect } from 'react';
import { AuthForm } from '@/components/AuthForm';
import { ChatInterface } from '@/components/ChatInterface';

export default function Home() {
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    const stored = localStorage.getItem('twiggy_token');
    if (stored) setToken(stored);
  }, []);

  function handleAuth(tok: string) {
    localStorage.setItem('twiggy_token', tok);
    setToken(tok);
  }

  function handleLogout() {
    localStorage.removeItem('twiggy_token');
    setToken(null);
  }

  if (!token) return <AuthForm onAuth={handleAuth} />;
  return <ChatInterface token={token} onLogout={handleLogout} />;
}
