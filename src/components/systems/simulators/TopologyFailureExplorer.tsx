import React, { useState } from 'react';
import { AlertTriangle, ArrowRight, Check, Copy, ShieldCheck, Terminal } from 'lucide-react';
import type { SystemLab } from '../../../lib/systems-types';

interface TopologyFailureExplorerProps {
  lab: SystemLab;
}

export function TopologyFailureExplorer({ lab }: TopologyFailureExplorerProps) {
  const [scenario, setScenario] = useState<'failure' | 'fixed'>('failure');
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);

  const handleCopy = (cmd: string, idx: number) => {
    navigator.clipboard.writeText(cmd);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 1800);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--sys-border)] bg-[var(--sys-surface)] p-4 sm:p-5 space-y-5">
        {/* Header + Toggle */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--sys-info)]">
              Interactive Failure vs Production Guard Topology
            </div>
            <h2 className="mt-0.5 text-base sm:text-lg font-semibold text-[var(--sys-ink)]">
              Inspect how {lab.shortTitle} behaves under failure vs production mitigation
            </h2>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-1 self-start">
            <button
              type="button"
              onClick={() => setScenario('failure')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-mono text-[11px] font-semibold cursor-pointer ${
                scenario === 'failure'
                  ? 'sys-badge-danger'
                  : 'text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)]'
              }`}
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Failure Mode
            </button>
            <button
              type="button"
              onClick={() => setScenario('fixed')}
              className={`inline-flex h-8 items-center gap-1.5 rounded-lg px-3 font-mono text-[11px] font-semibold cursor-pointer ${
                scenario === 'fixed'
                  ? 'sys-badge-ok'
                  : 'text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)]'
              }`}
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Production Fix
            </button>
          </div>
        </div>

        {/* Visual Topology Strip */}
        <div className="sys-dot-grid rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-4 sm:p-6">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-4 sm:items-center">
            {lab.topologyNodes.map((node, idx) => {
              const isGuardNode = idx === 2;
              const toneBorder =
                scenario === 'failure'
                  ? idx >= 2
                    ? 'border-[var(--sys-danger-border)] bg-[var(--sys-danger-dim)]'
                    : 'border-[var(--sys-border-strong)] bg-[var(--sys-surface)]'
                  : isGuardNode
                  ? 'border-[var(--sys-ok-border)] bg-[var(--sys-ok-dim)]'
                  : 'border-[var(--sys-border-strong)] bg-[var(--sys-surface)]';
              return (
                <div key={node} className="relative flex items-center gap-2">
                  <div className={`w-full rounded-xl border p-3.5 transition-all ${toneBorder}`}>
                    <div className="font-mono text-[10px] text-[var(--sys-ink-subtle)]">
                      HOP 0{idx + 1}
                    </div>
                    <div className="mt-1 text-xs font-semibold text-[var(--sys-ink)]">{node}</div>
                    <div className="mt-1.5 font-mono text-[10px]">
                      {scenario === 'failure' ? (
                        idx >= 2 ? (
                          <span className="text-[var(--sys-danger)]">Degraded / Vulnerable</span>
                        ) : (
                          <span className="text-[var(--sys-warn)]">Unbounded load</span>
                        )
                      ) : isGuardNode ? (
                        <span className="text-[var(--sys-ok)]">Pattern Active</span>
                      ) : (
                        <span className="text-[var(--sys-ink-muted)]">Healthy</span>
                      )}
                    </div>
                  </div>
                  {idx < lab.topologyNodes.length - 1 && (
                    <ArrowRight
                      className="hidden h-4 w-4 shrink-0 text-[var(--sys-ink-subtle)] sm:block"
                      aria-hidden="true"
                    />
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Scenario Detail Card */}
        <div
          className={`rounded-xl border p-4 text-xs leading-relaxed ${
            scenario === 'failure'
              ? 'border-[var(--sys-danger-border)] bg-[var(--sys-danger-dim)]'
              : 'border-[var(--sys-ok-border)] bg-[var(--sys-ok-dim)]'
          }`}
        >
          <div
            className={`font-mono text-[10px] font-bold uppercase tracking-wider ${
              scenario === 'failure' ? 'text-[var(--sys-danger)]' : 'text-[var(--sys-ok)]'
            }`}
          >
            {scenario === 'failure' ? 'Observed Failure Mode' : 'Verified Production Fix'}
          </div>
          <p className="mt-1.5 text-sm text-[var(--sys-ink)]">
            {scenario === 'failure'
              ? lab.failureMode || lab.why
              : lab.productionFix || lab.concept}
          </p>
        </div>

        {/* Local Docker / k6 Reproduction Commands */}
        {lab.reproCommands.length > 0 && (
          <div className="space-y-2.5 border-t border-[var(--sys-border)] pt-4">
            <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--sys-ink-muted)]">
              <Terminal className="h-3.5 w-3.5 text-[var(--sys-ok)]" aria-hidden="true" />
              <span>Reproduce Locally with Docker Compose &amp; k6</span>
            </div>
            <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
              {lab.reproCommands.slice(0, 2).map((cmd, idx) => (
                <div
                  key={idx}
                  className="relative rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3 font-mono text-[11px] text-[var(--sys-ink)]"
                >
                  <button
                    type="button"
                    onClick={() => handleCopy(cmd, idx)}
                    aria-label="Copy shell command"
                    className="absolute top-2 right-2 inline-flex h-7 items-center gap-1 rounded-md border border-[var(--sys-border)] bg-[var(--sys-surface)] px-2 text-[10px] text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)] cursor-pointer"
                  >
                    {copiedIdx === idx ? (
                      <>
                        <Check className="h-3 w-3 text-[var(--sys-ok)]" aria-hidden="true" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" aria-hidden="true" />
                        <span>Copy</span>
                      </>
                    )}
                  </button>
                  <pre className="overflow-x-auto pr-16 whitespace-pre-wrap break-all text-[var(--sys-ink-muted)]">
                    {cmd}
                  </pre>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
