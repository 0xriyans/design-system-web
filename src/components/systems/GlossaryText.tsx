import React, { useMemo, useState } from 'react';
import type { GlossaryEntry } from '../../lib/systems-types';

interface GlossaryTextProps {
  text: string;
  glossary: GlossaryEntry[];
}

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function GlossaryText({ text, glossary }: GlossaryTextProps) {
  const [openKey, setOpenKey] = useState<string | null>(null);

  const { regex, byLower } = useMemo(() => {
    const entries = [...glossary]
      .filter((g) => g.term.length >= 3)
      .sort((a, b) => b.term.length - a.term.length);
    const map = new Map<string, GlossaryEntry>();
    const patterns: string[] = [];
    for (const g of entries) {
      const cleanTerm = g.term.replace(/\s*\([^)]*\)\s*/g, '').trim();
      if (cleanTerm.length >= 3) {
        map.set(cleanTerm.toLowerCase(), g);
        patterns.push(escapeRegex(cleanTerm));
      }
    }
    if (patterns.length === 0) {
      return { regex: null, byLower: map };
    }
    return {
      regex: new RegExp(`\\b(${patterns.join('|')})\\b`, 'gi'),
      byLower: map,
    };
  }, [glossary]);

  if (!text) return null;

  // Render inline bold (**...**) and code (`...`) cleanly alongside glossary tooltips
  const paragraphs = text.split(/\n{2,}/).filter((p) => p.trim().length > 0);

  return (
    <div className="space-y-3">
      {paragraphs.map((para, pIdx) => {
        const cleaned = para.replace(/\*\*/g, '');
        if (!regex) {
          return (
            <p key={pIdx} className="text-sm leading-relaxed text-[var(--sys-ink-muted)]">
              {cleaned}
            </p>
          );
        }

        const parts = cleaned.split(regex);
        const seenInPara = new Set<string>();

        return (
          <p key={pIdx} className="text-sm leading-relaxed text-[var(--sys-ink-muted)]">
            {parts.map((part, idx) => {
              const lower = part.toLowerCase();
              const entry = byLower.get(lower);
              if (!entry || seenInPara.has(lower)) {
                return <React.Fragment key={idx}>{part}</React.Fragment>;
              }
              seenInPara.add(lower);
              const k = `${pIdx}-${idx}`;
              const isOpen = openKey === k;

              return (
                <span key={k} className="relative inline-block">
                  <button
                    type="button"
                    onClick={() => setOpenKey(isOpen ? null : k)}
                    onMouseEnter={() => setOpenKey(k)}
                    onMouseLeave={() => setOpenKey((cur) => (cur === k ? null : cur))}
                    className="inline cursor-help border-b border-dashed border-[var(--sys-info)] font-medium text-[var(--sys-ink)] transition-colors hover:text-[var(--sys-info)]"
                  >
                    {part}
                  </button>
                  {isOpen && (
                    <span
                      role="tooltip"
                      className="absolute bottom-full left-1/2 z-30 mb-2 w-64 -translate-x-1/2 rounded-xl border border-[var(--sys-border-strong)] bg-[var(--sys-surface-elevated)] p-3 text-left text-xs shadow-2xl"
                    >
                      <span className="block font-mono text-[10px] font-bold uppercase text-[var(--sys-info)]">
                        {entry.term} · {entry.category}
                      </span>
                      <span className="mt-1 block leading-relaxed text-[var(--sys-ink-muted)]">
                        {entry.definition}
                      </span>
                    </span>
                  )}
                </span>
              );
            })}
          </p>
        );
      })}
    </div>
  );
}
