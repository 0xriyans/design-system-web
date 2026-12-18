import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUpRight, BookOpen, Flame, Layers, Search, Terminal } from 'lucide-react';
import systemsIndex from '../../data/systems-index.json';
import type { GlossaryEntry, PillarId } from '../../lib/systems-types';

interface SlimLab {
  num: string;
  slug: string;
  shortTitle: string;
  title: string;
  pillar: PillarId;
  hasChaosSim: boolean;
  stack: string[];
  tags: string[];
  aliases: string[];
  productionCompany: string | null;
}

interface SystemsCommandPaletteProps {
  glossary?: GlossaryEntry[];
}

interface PaletteItem {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  badgeVariant: 'ok' | 'info' | 'neutral';
  keywords: string[];
  icon: 'map' | 'sim' | 'lab' | 'glossary' | 'external';
  onSelect: () => void;
}

const LABS = systemsIndex as SlimLab[];

export function SystemsCommandPalette({ glossary = [] }: SystemsCommandPaletteProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const items = useMemo<PaletteItem[]>(() => {
    const go = (href: string, external = false) => {
      setIsOpen(false);
      if (external) {
        window.open(href, '_blank', 'noopener,noreferrer');
      } else {
        window.location.href = href;
      }
    };

    const base: PaletteItem[] = [
      {
        id: 'hub-map',
        title: 'Unicorn Architecture Map & 20-Lab Directory',
        subtitle: 'Interactive 4-layer system topology blueprint (Home)',
        badge: 'HOME',
        badgeVariant: 'neutral',
        keywords: ['home', 'map', 'architecture', 'topology', 'overview', 'all'],
        icon: 'map',
        onSelect: () => go('/'),
      },
      ...LABS.map((lab) => ({
        id: `lab-${lab.slug}`,
        title: `Lab ${lab.num}: ${lab.shortTitle}`,
        subtitle: `${lab.stack.slice(0, 3).join(' · ')}${lab.productionCompany ? ` · Prod: ${lab.productionCompany}` : ''}`,
        badge: lab.hasChaosSim ? 'LIVE SIM' : `LAB ${lab.num}`,
        badgeVariant: lab.hasChaosSim ? ('ok' as const) : ('neutral' as const),
        keywords: [
          lab.num,
          lab.slug,
          lab.shortTitle.toLowerCase(),
          lab.title.toLowerCase(),
          lab.pillar,
          ...(lab.hasChaosSim ? ['chaos', 'sim', 'simulator', 'interactive'] : []),
          ...lab.stack.map((s) => s.toLowerCase()),
          ...lab.tags.map((t) => t.toLowerCase()),
          ...lab.aliases.map((a) => a.toLowerCase()),
        ],
        icon: lab.hasChaosSim ? ('sim' as const) : ('lab' as const),
        onSelect: () => go(`/${lab.slug}`),
      })),
      ...glossary.map((g) => ({
        id: `gloss-${g.term}`,
        title: g.term,
        subtitle: g.definition,
        badge: g.category,
        badgeVariant: 'info' as const,
        keywords: [g.term.toLowerCase(), g.category.toLowerCase(), 'glossary', 'definition'],
        icon: 'glossary' as const,
        onSelect: () => go(g.relatedSlug ? `/${g.relatedSlug}` : '/#glossary'),
      })),
      {
        id: 'ext-portfolio',
        title: 'Back to Riyan Sugiarto Portfolio',
        subtitle: 'riyans.tech — Bio, Enterprise Projects, Stack & Contact',
        badge: 'riyans.tech',
        badgeVariant: 'neutral',
        keywords: ['portfolio', 'riyans', 'home', 'about', 'contact', 'hire'],
        icon: 'external',
        onSelect: () => go('https://riyans.tech'),
      },
      {
        id: 'ext-github',
        title: 'Open 0xriyans/design-system Source Repository',
        subtitle: 'Clone & run all 20 Java / Spring Boot / Docker / k6 labs locally',
        badge: 'GitHub',
        badgeVariant: 'neutral',
        keywords: ['github', 'repo', 'source', 'docker', 'java', 'code'],
        icon: 'external',
        onSelect: () => go('https://github.com/0xriyans/design-system', true),
      },
    ];

    return base;
  }, [glossary]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        item.keywords.some((k) => k.includes(q))
    );
  }, [items, query]);

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
        return;
      }
      if (!isOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        setIsOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev + 1 < filtered.length ? prev + 1 : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (prev - 1 >= 0 ? prev - 1 : Math.max(0, filtered.length - 1)));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        filtered[selectedIndex]?.onSelect();
      }
    };
    const onCustomOpen = () => setIsOpen(true);

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('open-command-palette', onCustomOpen);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('open-command-palette', onCustomOpen);
    };
  }, [isOpen, filtered, selectedIndex]);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !listRef.current) return;
    const el = listRef.current.querySelector<HTMLElement>(`[data-idx="${selectedIndex}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex, isOpen]);

  if (!isOpen) return null;

  const renderIcon = (kind: PaletteItem['icon']) => {
    if (kind === 'sim') return <Flame className="h-4 w-4 text-[var(--sys-ok)]" aria-hidden="true" />;
    if (kind === 'map') return <Layers className="h-4 w-4 text-[var(--sys-ink)]" aria-hidden="true" />;
    if (kind === 'glossary') return <BookOpen className="h-4 w-4 text-[var(--sys-info)]" aria-hidden="true" />;
    if (kind === 'external') return <ArrowUpRight className="h-4 w-4 text-[var(--sys-ink-muted)]" aria-hidden="true" />;
    return <Terminal className="h-4 w-4 text-[var(--sys-ink-muted)]" aria-hidden="true" />;
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-16 sm:pt-24">
      <div
        onClick={() => setIsOpen(false)}
        aria-hidden="true"
        className="fixed inset-0 bg-[var(--sys-bg)]/80 backdrop-blur-md"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Search 20 Architecture Labs"
        className="relative z-10 flex w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-[var(--sys-border-strong)] bg-[var(--sys-surface)] shadow-2xl"
      >
        {/* Search Input */}
        <div className="flex items-center border-b border-[var(--sys-border)] px-4 py-3.5">
          <Search className="h-4 w-4 shrink-0 text-[var(--sys-ink-subtle)]" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search 20 labs, chaos sims, Redis, Kafka, or glossary..."
            className="ml-3 flex-1 bg-transparent text-sm text-[var(--sys-ink)] placeholder-[var(--sys-ink-subtle)] outline-none"
          />
          <kbd className="rounded border border-[var(--sys-border-strong)] bg-[var(--sys-surface-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--sys-ink-muted)]">
            ESC
          </kbd>
        </div>

        {/* Results */}
        <div ref={listRef} className="max-h-[380px] overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--sys-ink-subtle)]">
              No matching labs or glossary terms for &quot;{query}&quot;.
            </div>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === selectedIndex;
              const badgeCls =
                item.badgeVariant === 'ok'
                  ? 'sys-badge-ok'
                  : item.badgeVariant === 'info'
                    ? 'sys-badge-info'
                    : 'sys-badge-neutral';

              return (
                <button
                  key={item.id}
                  type="button"
                  data-idx={idx}
                  onClick={item.onSelect}
                  onMouseEnter={() => setSelectedIndex(idx)}
                  className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                    active
                      ? 'bg-[var(--sys-surface-elevated)] text-[var(--sys-ink)]'
                      : 'text-[var(--sys-ink-muted)] hover:bg-[var(--sys-surface-elevated)]/60'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[var(--sys-border)] bg-[var(--sys-bg)]">
                      {renderIcon(item.icon)}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[var(--sys-ink)]">
                        {item.title}
                      </div>
                      <div className="truncate text-[11px] text-[var(--sys-ink-subtle)]">
                        {item.subtitle}
                      </div>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[9.5px] font-semibold ${badgeCls}`}
                  >
                    {item.badge}
                  </span>
                </button>
              );
            })
          )}
        </div>

        {/* Footer Hints */}
        <div className="flex items-center justify-between border-t border-[var(--sys-border)] bg-[var(--sys-bg)] px-4 py-2 font-mono text-[10px] text-[var(--sys-ink-subtle)]">
          <span>↑↓ navigate · ↵ launch</span>
          <span>design-system.riyans.tech</span>
        </div>
      </div>
    </div>
  );
}
