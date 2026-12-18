import React from 'react';
import { Activity } from 'lucide-react';

export interface TraceSpan {
  service: string;
  op: string;
  startMs: number;
  durationMs: number;
  tone: 'ok' | 'warn' | 'danger' | 'info';
}

export interface RequestTrace {
  id: string;
  method: string;
  path: string;
  status: number;
  statusLabel: string;
  totalMs: number;
  tone: 'ok' | 'warn' | 'danger' | 'info';
  headers: Record<string, string>;
  spans: TraceSpan[];
  note: string;
}

const TONE_BAR: Record<TraceSpan['tone'], string> = {
  ok: 'bg-[var(--sys-ok)]',
  warn: 'bg-[var(--sys-warn)]',
  danger: 'bg-[var(--sys-danger)]',
  info: 'bg-[var(--sys-info)]',
};

const TONE_BADGE: Record<RequestTrace['tone'], string> = {
  ok: 'sys-badge-ok',
  warn: 'sys-badge-warn',
  danger: 'sys-badge-danger',
  info: 'sys-badge-info',
};

export function TraceWaterfall({ traces }: { traces: RequestTrace[] }) {
  const latest = traces[0];

  return (
    <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3.5 space-y-3">
      <div className="flex items-center justify-between gap-2 border-b border-[var(--sys-border)] pb-2">
        <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--sys-ink)]">
          <Activity className="h-3.5 w-3.5 text-[var(--sys-info)]" aria-hidden="true" />
          <span>Request Trace Waterfall &amp; Headers</span>
        </div>
        <span className="font-mono text-[10px] text-[var(--sys-ink-subtle)] tabular-nums">
          {traces.length} recent traces
        </span>
      </div>

      {!latest ? (
        <div className="py-5 text-center font-mono text-xs text-[var(--sys-ink-subtle)]">
          Trigger a request or chaos burst above to inspect live hop-by-hop spans &amp; HTTP headers.
        </div>
      ) : (
        <div className="space-y-3">
          {/* Latest Trace Detailed Waterfall */}
          <div className="space-y-2 rounded-lg border border-[var(--sys-border)] bg-[var(--sys-surface)] p-3">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px]">
              <div className="flex items-center gap-2">
                <span className={`rounded px-1.5 py-0.5 text-[10px] font-bold ${TONE_BADGE[latest.tone]}`}>
                  {latest.status} {latest.statusLabel}
                </span>
                <span className="font-semibold text-[var(--sys-ink)]">
                  {latest.method} {latest.path}
                </span>
              </div>
              <span className="text-[var(--sys-ink-muted)] tabular-nums">{latest.totalMs} ms</span>
            </div>

            <p className="text-[11px] text-[var(--sys-ink-muted)]">{latest.note}</p>

            {/* Headers */}
            <div className="flex flex-wrap gap-1.5">
              {Object.entries(latest.headers).map(([k, v]) => (
                <span
                  key={k}
                  className="rounded border border-[var(--sys-border)] bg-[var(--sys-bg)] px-2 py-0.5 font-mono text-[10px] text-[var(--sys-ink-muted)]"
                >
                  <span className="text-[var(--sys-ink-subtle)]">{k}:</span>{' '}
                  <span className="text-[var(--sys-ink)]">{v}</span>
                </span>
              ))}
            </div>

            {/* Spans */}
            <div className="space-y-1.5 pt-1">
              {latest.spans.map((sp, i) => {
                const denom = Math.max(latest.totalMs, 1);
                const leftPct = Math.min(92, (sp.startMs / denom) * 100);
                const widthPct = Math.max(6, Math.min(100 - leftPct, (sp.durationMs / denom) * 100));
                return (
                  <div key={`${sp.service}-${i}`} className="grid grid-cols-12 items-center gap-2 font-mono text-[10px]">
                    <div className="col-span-5 truncate text-[var(--sys-ink-muted)]">
                      <span className="font-semibold text-[var(--sys-ink)]">{sp.service}</span>{' '}
                      <span className="text-[var(--sys-ink-subtle)]">{sp.op}</span>
                    </div>
                    <div className="col-span-5 relative h-2 rounded-full bg-[var(--sys-bg)] overflow-hidden">
                      <div
                        className={`absolute top-0 bottom-0 rounded-full ${TONE_BAR[sp.tone]}`}
                        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
                      />
                    </div>
                    <div className="col-span-2 text-right text-[var(--sys-ink-muted)] tabular-nums">
                      {sp.durationMs}ms
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Compact Recent Trace Log */}
          {traces.length > 1 && (
            <div className="max-h-28 space-y-1 overflow-y-auto pr-1">
              {traces.slice(1, 6).map((tr) => (
                <div
                  key={tr.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-[var(--sys-border)] bg-[var(--sys-surface)] px-2.5 py-1.5 font-mono text-[10px]"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[9px] font-bold ${TONE_BADGE[tr.tone]}`}>
                      {tr.status}
                    </span>
                    <span className="truncate text-[var(--sys-ink-muted)]">{tr.note}</span>
                  </div>
                  <span className="shrink-0 text-[var(--sys-ink-subtle)] tabular-nums">
                    {tr.totalMs}ms
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
