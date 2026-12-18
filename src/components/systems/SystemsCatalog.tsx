import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  Code2,
  Flame,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  PILLAR_META,
  type GlossaryEntry,
  type PillarId,
  type SystemLab,
} from '../../lib/systems-types';

interface SystemsCatalogProps {
  labs: SystemLab[];
  glossary: GlossaryEntry[];
}

const STORAGE_KEY = 'riyans-systems-visited-v1';

export function SystemsCatalog({ labs, glossary }: SystemsCatalogProps) {
  const [pillar, setPillar] = useState<'all' | PillarId>('all');
  const [onlyChaos, setOnlyChaos] = useState(false);
  const [query, setQuery] = useState('');
  const [visited, setVisited] = useState<string[]>([]);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) setVisited(parsed);
      }
    } catch {
      // ignore storage errors
    }
  }, []);

  const filteredLabs = useMemo(() => {
    const q = query.trim().toLowerCase();
    return labs.filter((lab) => {
      if (pillar !== 'all' && lab.pillar !== pillar) return false;
      if (onlyChaos && !lab.hasChaosSim) return false;
      if (!q) return true;
      const hay = `${lab.num} ${lab.title} ${lab.shortTitle} ${lab.tags.join(' ')} ${lab.stack.join(' ')} ${lab.why}`.toLowerCase();
      return hay.includes(q);
    });
  }, [labs, pillar, onlyChaos, query]);

  const glossaryByCategory = useMemo(() => {
    const map = new Map<string, GlossaryEntry[]>();
    for (const g of glossary) {
      const list = map.get(g.category) || [];
      list.push(g);
      map.set(g.category, list);
    }
    return Array.from(map.entries());
  }, [glossary]);

  return (
    <div className="space-y-12">
      {/* Filter & Progress Controls */}
      <section aria-label="Systems Lab Directory" className="space-y-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div>
            <h2 className="text-lg sm:text-xl font-semibold tracking-tight text-[var(--sys-ink)]">
              20 Production Architecture Labs
            </h2>
            <p className="text-xs text-[var(--sys-ink-muted)]">
              Synced directly from <span className="font-mono">0xriyans/design-system</span> · Explored{' '}
              <span className="font-mono font-semibold text-[var(--sys-ok)] tabular-nums">
                {visited.length}/{labs.length}
              </span>{' '}
              modules
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sys-ink-subtle)]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter pattern, Redis, Kafka, k6…"
              aria-label="Filter system design labs"
              className="h-10 w-full rounded-xl border border-[var(--sys-border)] bg-[var(--sys-surface)] pl-9 pr-3 text-xs text-[var(--sys-ink)] placeholder:text-[var(--sys-ink-subtle)] focus:border-[var(--sys-border-strong)] focus:outline-none"
            />
          </div>
        </div>

        {/* Horizontal Scrollable Pillar Pills (Mobile-Friendly) */}
        <div className="no-scrollbar flex items-center gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setPillar('all')}
            className={`h-9 shrink-0 rounded-full px-3.5 text-xs font-medium transition-colors cursor-pointer ${
              pillar === 'all'
                ? 'bg-[var(--sys-ink)] text-[var(--sys-bg)]'
                : 'border border-[var(--sys-border)] bg-[var(--sys-surface)] text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)]'
            }`}
          >
            All ({labs.length})
          </button>

          {(Object.keys(PILLAR_META) as PillarId[]).map((pid) => {
            const count = labs.filter((l) => l.pillar === pid).length;
            const active = pillar === pid;
            return (
              <button
                key={pid}
                type="button"
                onClick={() => setPillar(pid)}
                className={`h-9 shrink-0 rounded-full px-3.5 text-xs font-medium transition-colors cursor-pointer ${
                  active
                    ? 'bg-[var(--sys-ink)] text-[var(--sys-bg)]'
                    : 'border border-[var(--sys-border)] bg-[var(--sys-surface)] text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)]'
                }`}
              >
                {PILLAR_META[pid].shortLabel} ({count})
              </button>
            );
          })}

          <button
            type="button"
            onClick={() => setOnlyChaos((v) => !v)}
            className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
              onlyChaos
                ? 'sys-badge-ok'
                : 'border border-[var(--sys-border)] bg-[var(--sys-surface)] text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)]'
            }`}
          >
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Interactive Chaos Sims ({labs.filter((l) => l.hasChaosSim).length})</span>
          </button>
        </div>

        {/* Lab Cards Grid */}
        {filteredLabs.length === 0 ? (
          <div className="rounded-2xl border border-[var(--sys-border)] bg-[var(--sys-surface)] p-8 text-center text-xs text-[var(--sys-ink-muted)]">
            No matching system design labs for &ldquo;{query}&rdquo;.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
            {filteredLabs.map((lab) => {
              const isVisited = visited.includes(lab.slug);
              return (
                <a
                  key={lab.slug}
                  href={`/${lab.slug}`}
                  className="group flex flex-col justify-between gap-4 rounded-2xl border border-[var(--sys-border)] bg-[var(--sys-surface)] p-4 sm:p-5 transition-all hover:border-[var(--sys-border-strong)] hover:bg-[var(--sys-surface-elevated)]"
                >
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold ${PILLAR_META[lab.pillar].tokenClass}`}
                        >
                          {lab.num} · {PILLAR_META[lab.pillar].shortLabel}
                        </span>
                        {lab.hasChaosSim && (
                          <span className="sys-badge-ok inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold">
                            <Flame className="h-2.5 w-2.5" aria-hidden="true" />
                            SIM
                          </span>
                        )}
                        {lab.productionProof && (
                          <span
                            className="sys-badge-info inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold"
                            title={`Production Proof: ${lab.productionProof.company}`}
                          >
                            <ShieldCheck className="h-2.5 w-2.5" aria-hidden="true" />
                            PROOF
                          </span>
                        )}
                      </div>

                      {isVisited ? (
                        <CheckCircle2
                          className="h-4 w-4 shrink-0 text-[var(--sys-ok)]"
                          aria-label="Explored"
                        />
                      ) : (
                        <ArrowUpRight
                          className="h-4 w-4 shrink-0 text-[var(--sys-ink-subtle)] transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-[var(--sys-ink)]"
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    <div>
                      <h3 className="text-base font-semibold tracking-tight text-[var(--sys-ink)]">
                        {lab.shortTitle}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-[var(--sys-ink-muted)] line-clamp-2">
                        {lab.why || lab.concept}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5 border-t border-[var(--sys-border)] pt-3">
                    <div className="flex flex-wrap gap-1.5">
                      {lab.stack.slice(0, 4).map((tech) => (
                        <span
                          key={tech}
                          className="rounded border border-[var(--sys-border)] bg-[var(--sys-bg)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--sys-ink-muted)]"
                        >
                          {tech}
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center justify-between font-mono text-[10px] text-[var(--sys-ink-subtle)]">
                      <span className="inline-flex items-center gap-1">
                        <Code2 className="h-3 w-3" aria-hidden="true" />
                        {lab.sourceFiles.length} source files
                      </span>
                      <span className="text-[var(--sys-ink-muted)] group-hover:text-[var(--sys-ink)]">
                        Open workbench →
                      </span>
                    </div>
                  </div>
                </a>
              );
            })}
          </div>
        )}
      </section>

      {/* Auto-Synced System Design Glossary */}
      <section
        id="glossary"
        aria-label="System Design Glossary"
        className="space-y-5 border-t border-[var(--sys-border)] pt-10"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[var(--sys-border-strong)] bg-[var(--sys-surface)] text-[var(--sys-info)]">
              <BookOpen className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <h2 className="text-lg font-semibold tracking-tight text-[var(--sys-ink)]">
                Engineering Glossary ({glossary.length} Terms)
              </h2>
              <p className="text-xs text-[var(--sys-ink-muted)]">
                Auto-linked as inline hover/tap tooltips across every architecture brief
              </p>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {glossaryByCategory.map(([category, entries]) => (
            <div
              key={category}
              className="rounded-2xl border border-[var(--sys-border)] bg-[var(--sys-surface)] p-4 sm:p-5 space-y-3"
            >
              <h3 className="font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--sys-ink-muted)]">
                {category}
              </h3>
              <dl className="space-y-3">
                {entries.map((entry) => (
                  <div
                    key={entry.term}
                    className="border-t border-[var(--sys-border)] pt-2.5 first:border-t-0 first:pt-0"
                  >
                    <dt className="flex items-center justify-between gap-2 text-xs font-semibold text-[var(--sys-ink)]">
                      <span>{entry.term}</span>
                      {entry.relatedSlug && (
                        <a
                          href={`/${entry.relatedSlug}`}
                          className="font-mono text-[10px] font-normal text-[var(--sys-info)] hover:underline shrink-0"
                        >
                          Lab →
                        </a>
                      )}
                    </dt>
                    <dd className="mt-1 text-xs leading-relaxed text-[var(--sys-ink-muted)]">
                      {entry.definition}
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
