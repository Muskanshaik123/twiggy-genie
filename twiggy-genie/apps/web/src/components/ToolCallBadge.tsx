'use client';

import { useState } from 'react';

interface Props {
  toolName: string;
  input:    unknown;
  output?:  unknown;
  state:    'call' | 'result' | 'partial-call';
}

const TOOL_CONFIG: Record<string, { icon: string; label: string; color: string }> = {
  search_restaurants: { icon: '🔍', label: 'Searching restaurants', color: '#FF6B00' },
  get_menu:           { icon: '📋', label: 'Getting menu',          color: '#F59E0B' },
  add_to_cart:        { icon: '🛒', label: 'Adding to cart',        color: '#10B981' },
  view_cart:          { icon: '👁️',  label: 'Viewing cart',          color: '#6B7280' },
  preview_order:      { icon: '👀', label: 'Previewing order',      color: '#8B5CF6' },
  place_order:        { icon: '✅', label: 'Placing order',         color: '#10B981' },
  track_order:        { icon: '🛵', label: 'Tracking order',        color: '#FF6B00' },
  cancel_order:       { icon: '❌', label: 'Cancelling order',      color: '#EF4444' },
  update_cart_item:   { icon: '✏️',  label: 'Updating cart',         color: '#F59E0B' },
  clear_cart:         { icon: '🗑️',  label: 'Clearing cart',         color: '#6B7280' },
};

export function ToolCallBadge({ toolName, input, output, state }: Props) {
  const [expanded, setExpanded] = useState(false);
  const cfg = TOOL_CONFIG[toolName] ?? { icon: '🔧', label: toolName, color: '#FF6B00' };
  const done = state === 'result';
  const running = state === 'partial-call';

  return (
    <div className="my-1.5 font-mono text-xs">
      <button onClick={() => setExpanded(e => !e)}
        className="flex items-center gap-2 px-3 py-2 rounded-xl w-full text-left transition-all hover:opacity-90"
        style={{ background: `${cfg.color}15`, border: `1px solid ${cfg.color}30` }}>
        
        <span className="text-base flex-shrink-0">{cfg.icon}</span>
        <span className="font-semibold flex-1 truncate" style={{ color: cfg.color }}>{cfg.label}</span>
        
        {running && (
          <div className="flex gap-0.5 flex-shrink-0">
            {[0,1,2].map(i => (
              <div key={i} className="w-1 h-1 rounded-full animate-bounce"
                style={{ background: cfg.color, animationDelay: `${i*150}ms` }} />
            ))}
          </div>
        )}
        {done && (
          <span className="text-green-400 text-[10px] flex-shrink-0 font-semibold">✓ done</span>
        )}
        <span style={{ color: `${cfg.color}60` }} className="flex-shrink-0">{expanded ? '▲' : '▼'}</span>
      </button>

      {expanded && (
        <div className="mt-1 ml-2 rounded-xl overflow-hidden"
          style={{ background: 'rgba(45,21,0,0.8)', border: `1px solid ${cfg.color}20` }}>
          <div className="px-3 py-2">
            <p className="text-[10px] mb-1" style={{ color: 'rgba(253,244,231,0.4)' }}>INPUT</p>
            <pre className="text-[10px] overflow-x-auto whitespace-pre-wrap break-all"
              style={{ color: 'rgba(253,244,231,0.6)' }}>
              {JSON.stringify(input, null, 2)}
            </pre>
          </div>
          {output !== undefined && (
            <div className="px-3 py-2 border-t" style={{ borderColor: `${cfg.color}15` }}>
              <p className="text-[10px] mb-1" style={{ color: 'rgba(253,244,231,0.4)' }}>OUTPUT</p>
              <pre className="text-[10px] overflow-x-auto whitespace-pre-wrap break-all"
                style={{ color: '#FFB347' }}>
                {typeof output === 'string'
                  ? output.slice(0, 600) + (output.length > 600 ? '\n…' : '')
                  : JSON.stringify(output).slice(0, 600)}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
