import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Flame, Layers, ShieldCheck, Sparkles } from 'lucide-react';
import { PILLAR_META, type PillarId, type SystemLab } from '../../lib/systems-types';

interface UnicornArchitectureMapProps {
  labs: SystemLab[];
}

const EDGES: Array<[string, string]> = [
  ['rate-limiter', 'virtual-waiting-room'],
  ['virtual-waiting-room', 'graphql-bff'],
  ['rate-limiter', 'graphql-bff'],
  ['graphql-bff', 'jwt-oauth2'],
  ['graphql-bff', 'caching-strategies'],
  ['caching-strategies', 'bloom-filters'],
  ['jwt-oauth2', 'saga-pattern'],
  ['saga-pattern', 'idempotency'],
  ['saga-pattern', 'grpc-microservices'],
  ['saga-pattern', 'circuit-breaker'],
  ['grpc-microservices', 'race-condition'],
  ['idempotency', 'race-condition'],
  ['idempotency', 'distributed-lock'],
  ['saga-pattern', 'outbox-pattern'],
  ['outbox-pattern', 'async-worker'],
  ['outbox-pattern', 'event-sourcing'],
  ['async-worker', 'cqrs-pattern'],
  ['race-condition', 'database-sharding'],
  ['event-sourcing', 'database-sharding'],
  ['cqrs-pattern', 'realtime-websockets'],
  ['async-worker', 'server-sent-events'],
  ['graphql-bff', 'geospatial-search'],
];

const LAYER_BANDS = [
  { label: '01 EDGE & TRAFFIC SHAPING', y: 80, h: 78 },
  { label: '02 API GATEWAY, AUTH & CORE ORCHESTRATION', y: 174, h: 158 },
  { label: '03 EVENT MESH, STORAGE & SHARDING', y: 348, h: 76 },
  { label: '04 REALTIME PUSH & FAN-OUT', y: 438, h: 66 },
];

const PILLAR_STROKE: Record<PillarId, string> = {
  concurrency: 'var(--sys-ok)',
  resilience: 'var(--sys-warn)',
  distributed: 'var(--sys-info)',
  realtime: 'var(--sys-ink)',
};

export function UnicornArchitectureMap({ labs }: UnicornArchitectureMapProps) {
  const [selectedSlug, setSelectedSlug] = useState<string>('idempotency');
  const [hoveredSlug, setHoveredSlug] = useState<string | null>(null);

  const bySlug = useMemo(() => {
    const m = new Map<string, SystemLab>();
    for (const l of labs) m.set(l.slug, l);
    return m;
  }, [labs]);

  const activeSlug = hoveredSlug || selectedSlug;
  const activeLab = bySlug.get(activeSlug) || labs[0];

  const connectedSet = useMemo(() => {
    const s = new Set<string>([activeSlug]);
    for (const [a, b] of EDGES) {
      if (a === activeSlug) s.add(b);
      if (b === activeSlug) s.add(a);
    }
    return s;
  }, [activeSlug]);

  return (
    <section
      aria-label="Interactive Unicorn System Architecture Map"
      className="overflow-hidden rounded-2xl border border-[var(--sys-border)] bg-[var(--sys-surface)]"
    >
      {/* Top Blueprint Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sys-border)] px-4 py-3 sm:px-5">
        <div className="flex items-center gap-2.5">
          <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-[var(--sys-border-strong)] bg-[var(--sys-surface-elevated)] text-[var(--sys-ok)]">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-xs sm:text-sm font-semibold tracking-tight text-[var(--sys-ink)]">
              Interactive System Topology Blueprint
            </h2>
            <p className="text-[11px] text-[var(--sys-ink-muted)]">
              Click or hover any architectural node to inspect failure modes &amp; jump directly into its lab
            </p>
          </div>
        </div>

        {/* Legend */}
        <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] text-[var(--sys-ink-muted)]">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--sys-ok)]" />
            Concurrency
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--sys-warn)]" />
            Resilience
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--sys-info)]" />
            Distributed
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2 w-2 rounded-full bg-[var(--sys-ink)]" />
            Realtime
          </span>
        </div>
      </div>

      {/* Main Split: Blueprint Canvas (Left) + Live Inspector Card (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12">
        {/* SVG Blueprint Canvas */}
        <div className="sys-dot-grid relative overflow-x-auto border-b border-[var(--sys-border)] p-3 sm:p-4 lg:col-span-8 lg:border-r lg:border-b-0">
          <svg
            viewBox="0 0 1000 520"
            className="h-auto min-w-[680px] w-full select-none"
            role="img"
            aria-label="Interactive blueprint showing 20 backend system design patterns connected across edge, core, data, and realtime layers"
          >
            {/* Layer Band Guides */}
            {LAYER_BANDS.map((band) => (
              <g key={band.label}>
                <rect
                  x={18}
                  y={band.y}
                  width={964}
                  height={band.h}
                  rx={12}
                  fill="var(--sys-bg)"
                  fillOpacity={0.55}
                  stroke="var(--sys-border)"
                  strokeDasharray="4 4"
                />
                <text
                  x={32}
                  y={band.y + 18}
                  fill="var(--sys-ink-subtle)"
                  fontSize="9.5"
                  fontFamily="var(--font-mono)"
                  letterSpacing="0.08em"
                >
                  {band.label}
                </text>
              </g>
            ))}

            {/* Connection Edges */}
            {EDGES.map(([fromSlug, toSlug]) => {
              const a = bySlug.get(fromSlug);
              const b = bySlug.get(toSlug);
              if (!a || !b) return null;
              const isHighlighted = fromSlug === activeSlug || toSlug === activeSlug;
              const x1 = a.mapNode.x + 76;
              const y1 = a.mapNode.y + 20;
              const x2 = b.mapNode.x + 76;
              const y2 = b.mapNode.y + 20;
              const midX = (x1 + x2) / 2;
              const d = `M ${x1} ${y1} C ${midX} ${y1}, ${midX} ${y2}, ${x2} ${y2}`;
              return (
                <path
                  key={`${fromSlug}-${toSlug}`}
                  d={d}
                  fill="none"
                  stroke={isHighlighted ? PILLAR_STROKE[activeLab.pillar] : 'var(--sys-border-strong)'}
                  strokeWidth={isHighlighted ? 2 : 1}
                  strokeOpacity={isHighlighted ? 0.92 : 0.48}
                  strokeDasharray={isHighlighted ? '5 4' : undefined}
                />
              );
            })}

            {/* 20 Architecture Nodes */}
            {labs.map((lab) => {
              const isActive = lab.slug === activeSlug;
              const isConnected = connectedSet.has(lab.slug);
              const strokeColor = PILLAR_STROKE[lab.pillar];
              return (
                <g
                  key={lab.slug}
                  transform={`translate(${lab.mapNode.x}, ${lab.mapNode.y})`}
                  onMouseEnter={() => setHoveredSlug(lab.slug)}
                  onMouseLeave={() => setHoveredSlug(null)}
                  onClick={() => setSelectedSlug(lab.slug)}
                  className="cursor-pointer"
                  opacity={isConnected ? 1 : 0.62}
                >
                  <rect
                    width={154}
                    height={44}
                    rx={9}
                    fill={isActive ? 'var(--sys-surface-elevated)' : 'var(--sys-surface)'}
                    stroke={isActive ? strokeColor : 'var(--sys-border-strong)'}
                    strokeWidth={isActive ? 1.8 : 1}
                  />
                  {/* Pillar Accent Bar */}
                  <rect x={0} y={8} width={3} height={28} rx={1.5} fill={strokeColor} />

                  {/* Number + Chaos Badge */}
                  <text
                    x={11}
                    y={17}
                    fill={strokeColor}
                    fontSize="9.5"
                    fontFamily="var(--font-mono)"
                    fontWeight="700"
                  >
                    {lab.num}
                  </text>
                  {lab.hasChaosSim && (
                    <g transform="translate(106, 6)">
                      <rect
                        width={42}
                        height={14}
                        rx={4}
                        fill="var(--sys-ok-dim)"
                        stroke="var(--sys-ok-border)"
                        strokeWidth={0.8}
                      />
                      <text
                        x={21}
                        y={10}
                        textAnchor="middle"
                        fill="var(--sys-ok)"
                        fontSize="7.5"
                        fontFamily="var(--font-mono)"
                        fontWeight="700"
                      >
                        SIM
                      </text>
                    </g>
                  )}

                  {/* Short Title */}
                  <text
                    x={11}
                    y={32}
                    fill="var(--sys-ink)"
                    fontSize="10.5"
                    fontWeight="600"
                    fontFamily="var(--font-sans)"
                  >
                    {lab.shortTitle.length > 21
                      ? `${lab.shortTitle.slice(0, 20)}…`
                      : lab.shortTitle}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {/* Selected Node Telemetry Inspector */}
        {activeLab && (
          <div className="flex flex-col justify-between gap-4 p-4 sm:p-5 lg:col-span-4">
            <div className="space-y-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`rounded-md px-2 py-0.5 font-mono text-[10px] font-bold uppercase ${PILLAR_META[activeLab.pillar].tokenClass}`}
                >
                  LAB {activeLab.num} · {PILLAR_META[activeLab.pillar].shortLabel}
                </span>
                {activeLab.hasChaosSim && (
                  <span className="sys-badge-ok inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono text-[10px] font-bold">
                    <Flame className="h-3 w-3" aria-hidden="true" />
                    CHAOS SIM
                  </span>
                )}
              </div>

              <div>
                <h3 className="text-lg font-semibold tracking-tight text-[var(--sys-ink)]">
                  {activeLab.title}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--sys-ink-muted)] line-clamp-3">
                  {activeLab.why || activeLab.concept}
                </p>
              </div>

              {/* Failure -> Fix Preview */}
              {activeLab.failureMode && (
                <div className="space-y-2 rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3 text-[11px]">
                  <div>
                    <span className="font-mono text-[10px] font-bold uppercase text-[var(--sys-danger)]">
                      Failure Mode
                    </span>
                    <p className="mt-0.5 leading-relaxed text-[var(--sys-ink-muted)] line-clamp-2">
                      {activeLab.failureMode}
                    </p>
                  </div>
                  <div className="border-t border-[var(--sys-border)] pt-2">
                    <span className="font-mono text-[10px] font-bold uppercase text-[var(--sys-ok)]">
                      Production Guard
                    </span>
                    <p className="mt-0.5 leading-relaxed text-[var(--sys-ink-muted)] line-clamp-2">
                      {activeLab.productionFix}
                    </p>
                  </div>
                </div>
              )}

              {/* Production Proof Tag if present */}
              {activeLab.productionProof && (
                <div className="rounded-xl border border-[var(--sys-ok-border)] bg-[var(--sys-ok-dim)] p-3">
                  <div className="flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase text-[var(--sys-ok)]">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Production Proof · {activeLab.productionProof.company.split('(')[0].trim()}
                  </div>
                  <p className="mt-1 text-[11px] leading-relaxed text-[var(--sys-ink)]">
                    {activeLab.productionProof.impact}
                  </p>
                </div>
              )}

              {/* Stack Chips */}
              <div className="flex flex-wrap gap-1.5">
                {activeLab.stack.slice(0, 5).map((item) => (
                  <span
                    key={item}
                    className="rounded-md border border-[var(--sys-border)] bg-[var(--sys-surface-elevated)] px-2 py-0.5 font-mono text-[10px] text-[var(--sys-ink-muted)]"
                  >
                    {item}
                  </span>
                ))}
              </div>
            </div>

            {/* Primary CTA */}
            <div className="space-y-2 border-t border-[var(--sys-border)] pt-3">
              <a
                href={`/${activeLab.slug}`}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--sys-ink)] px-4 text-xs font-semibold tracking-wide text-[var(--sys-bg)] transition-opacity hover:opacity-90"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>
                  {activeLab.hasChaosSim
                    ? `Launch Chaos Lab ${activeLab.num}`
                    : `Open Architecture Lab ${activeLab.num}`}
                </span>
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </a>
              <div className="flex items-center justify-between font-mono text-[10px] text-[var(--sys-ink-subtle)]">
                <span>{activeLab.sourceFiles.length} runnable source files</span>
                <span>{connectedSet.size - 1} linked patterns</span>
              </div>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
