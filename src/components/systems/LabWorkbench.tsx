import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  BookOpen,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  FileCode2,
  Flame,
  Lightbulb,
  ShieldAlert,
  ShieldCheck,
  Terminal,
} from 'lucide-react';
import type { HighlightedSourceFile } from '../../lib/systems';
import type { GlossaryEntry, SystemLab } from '../../lib/systems-types';
import { GlossaryText } from './GlossaryText';
import { CircuitBreakerSim } from './simulators/CircuitBreakerSim';
import { IdempotencySim } from './simulators/IdempotencySim';
import { RaceConditionSim } from './simulators/RaceConditionSim';
import { RateLimiterSim } from './simulators/RateLimiterSim';
import { TopologyFailureExplorer } from './simulators/TopologyFailureExplorer';

interface LabWorkbenchProps {
  lab: SystemLab;
  highlightedFiles: HighlightedSourceFile[];
  glossary: GlossaryEntry[];
}

type WorkbenchTab = 'sim' | 'brief' | 'code';

const STORAGE_KEY = 'riyans-systems-visited-v1';

export function LabWorkbench({ lab, highlightedFiles, glossary }: LabWorkbenchProps) {
  const [activeTab, setActiveTab] = useState<WorkbenchTab>('sim');
  const [selectedFileIdx, setSelectedFileIdx] = useState(0);
  const [copiedCode, setCopiedCode] = useState(false);

  // Persist lab exploration progress in localStorage
  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      const list: string[] = raw ? JSON.parse(raw) : [];
      if (!list.includes(lab.slug)) {
        localStorage.setItem(STORAGE_KEY, JSON.stringify([...list, lab.slug]));
      }
    } catch {
      // ignore storage errors
    }
  }, [lab.slug]);

  const activeFile = highlightedFiles[selectedFileIdx] || highlightedFiles[0];

  const handleCopyCode = () => {
    if (!activeFile) return;
    navigator.clipboard.writeText(activeFile.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const renderSimulator = () => {
    switch (lab.slug) {
      case 'idempotency':
        return <IdempotencySim />;
      case 'race-condition':
        return <RaceConditionSim />;
      case 'rate-limiter':
        return <RateLimiterSim />;
      case 'circuit-breaker':
        return <CircuitBreakerSim />;
      default:
        return <TopologyFailureExplorer lab={lab} />;
    }
  };

  return (
    <div className="space-y-6">
      {/* Real Enterprise Production Proof Banner (if linked) */}
      {lab.productionProof && (
        <div className="rounded-2xl border border-[var(--sys-ok-border)] bg-[var(--sys-ok-dim)] p-4 sm:p-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--sys-ok)]">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                Production Proof · {lab.productionProof.company} ({lab.productionProof.project})
              </span>
            </div>
            <span className="font-mono text-[10px] font-semibold text-[var(--sys-ok)]">
              {lab.productionProof.impact}
            </span>
          </div>
          <p className="mt-2 text-xs sm:text-sm leading-relaxed text-[var(--sys-ink)]">
            {lab.productionProof.detail}
          </p>
        </div>
      )}

      {/* 3-Mode Workbench Tab Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sys-border)] pb-3">
        <div
          role="tablist"
          aria-label="Engineering Workbench Modes"
          className="grid w-full grid-cols-3 gap-1 rounded-xl border border-[var(--sys-border)] bg-[var(--sys-surface)] p-1 sm:inline-flex sm:w-auto sm:items-center sm:gap-1.5"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'sim'}
            onClick={() => setActiveTab('sim')}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors cursor-pointer sm:px-3.5 ${
              activeTab === 'sim'
                ? 'bg-[var(--sys-ink)] text-[var(--sys-bg)]'
                : 'text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)]'
            }`}
          >
            <Flame className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">{lab.hasChaosSim ? 'Chaos Sim' : 'Explorer'}</span>
            <span className="hidden sm:inline">
              {lab.hasChaosSim ? 'Chaos Simulator' : 'Failure Explorer'}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'brief'}
            onClick={() => setActiveTab('brief')}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors cursor-pointer sm:px-3.5 ${
              activeTab === 'brief'
                ? 'bg-[var(--sys-ink)] text-[var(--sys-bg)]'
                : 'text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)]'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Brief</span>
            <span className="hidden sm:inline">Architecture Brief</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'code'}
            onClick={() => setActiveTab('code')}
            className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors cursor-pointer sm:px-3.5 ${
              activeTab === 'code'
                ? 'bg-[var(--sys-ink)] text-[var(--sys-bg)]'
                : 'text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)]'
            }`}
          >
            <Code2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Code ({highlightedFiles.length})</span>
            <span className="hidden sm:inline">Source Code ({highlightedFiles.length})</span>
          </button>
        </div>

        <a
          href={lab.githubFolderUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--sys-border)] bg-[var(--sys-surface)] px-3 font-mono text-[11px] text-[var(--sys-ink-muted)] transition-colors hover:border-[var(--sys-border-strong)] hover:text-[var(--sys-ink)]"
        >
          <span>GitHub: {lab.folder}</span>
          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
        </a>
      </div>

      {/* MODE 1: INTERACTIVE CHAOS SIMULATOR / FAILURE EXPLORER */}
      {activeTab === 'sim' && <div>{renderSimulator()}</div>}

      {/* MODE 2: ARCHITECTURE BRIEF (AUTO-RENDERED FROM OBSIDIAN SECOND BRAIN + INLINE GLOSSARY) */}
      {activeTab === 'brief' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <article className="rounded-2xl border border-[var(--sys-border)] bg-[var(--sys-surface)] p-5 space-y-3">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--sys-danger)]">
                01 · Why This Pattern Exists
              </div>
              <h2 className="text-base font-semibold text-[var(--sys-ink)]">The Problem</h2>
              <GlossaryText text={lab.why} glossary={glossary} />
            </article>

            <article className="rounded-2xl border border-[var(--sys-border)] bg-[var(--sys-surface)] p-5 space-y-3">
              <div className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--sys-info)]">
                02 · Core Engineering Concept
              </div>
              <h2 className="text-base font-semibold text-[var(--sys-ink)]">What It Actually Is</h2>
              <GlossaryText text={lab.concept} glossary={glossary} />
            </article>
          </div>

          {lab.analogy && (
            <div className="rounded-2xl border border-[var(--sys-warn-border)] bg-[var(--sys-warn-dim)] p-5">
              <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--sys-warn)]">
                <Lightbulb className="h-4 w-4" aria-hidden="true" />
                <span>Mental Model (ELI5 Analogy)</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-[var(--sys-ink)]">{lab.analogy}</p>
            </div>
          )}

          {/* Pros & Cons Trade-offs */}
          {(lab.pros.length > 0 || lab.cons.length > 0) && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div className="rounded-2xl border border-[var(--sys-ok-border)] bg-[var(--sys-surface)] p-5 space-y-3">
                <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase text-[var(--sys-ok)]">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Architectural Strengths (Pros)</span>
                </div>
                <ul className="space-y-2 text-xs sm:text-sm leading-relaxed text-[var(--sys-ink-muted)]">
                  {lab.pros.map((p, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sys-ok)]" />
                      <span>{p.replace(/\*\*/g, '')}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="rounded-2xl border border-[var(--sys-warn-border)] bg-[var(--sys-surface)] p-5 space-y-3">
                <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase text-[var(--sys-warn)]">
                  <ShieldAlert className="h-4 w-4" aria-hidden="true" />
                  <span>Production Trade-Offs (Cons)</span>
                </div>
                <ul className="space-y-2 text-xs sm:text-sm leading-relaxed text-[var(--sys-ink-muted)]">
                  {lab.cons.map((c, i) => (
                    <li key={i} className="flex items-start gap-2">
                      <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[var(--sys-warn)]" />
                      <span>{c.replace(/\*\*/g, '')}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* Local Lab Reproduction & Artifact Links */}
          {lab.reproCommands.length > 0 && (
            <div className="rounded-2xl border border-[var(--sys-border)] bg-[var(--sys-surface)] p-5 space-y-3">
              <div className="flex items-center gap-2 font-mono text-[11px] font-bold uppercase tracking-wider text-[var(--sys-ink)]">
                <Terminal className="h-4 w-4 text-[var(--sys-ok)]" aria-hidden="true" />
                <span>Local Lab Reproduction</span>
              </div>
              <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {lab.reproCommands.map((cmd, idx) => (
                  <pre
                    key={idx}
                    className="overflow-x-auto rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3.5 font-mono text-xs text-[var(--sys-ink-muted)]"
                  >
                    <code>{cmd}</code>
                  </pre>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* MODE 3: REAL RUNNABLE SOURCE CODE EXPLORER (BUILD-TIME SHIKI) */}
      {activeTab === 'code' && (
        <div className="overflow-hidden rounded-2xl border border-[var(--sys-border)] bg-[var(--sys-surface)]">
          <div className="grid grid-cols-1 lg:grid-cols-12">
            {/* File Tree / Mobile Horizontal Picker */}
            <div className="border-b border-[var(--sys-border)] bg-[var(--sys-bg)] p-3 lg:col-span-3 lg:border-r lg:border-b-0">
              <div className="mb-2 px-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--sys-ink-subtle)]">
                {lab.folder}
              </div>
              <div className="no-scrollbar flex gap-1.5 overflow-x-auto lg:flex-col">
                {highlightedFiles.map((file, idx) => {
                  const selected = idx === selectedFileIdx;
                  return (
                    <button
                      key={file.path}
                      type="button"
                      onClick={() => setSelectedFileIdx(idx)}
                      className={`flex shrink-0 items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-left font-mono text-[11px] transition-colors cursor-pointer ${
                        selected
                          ? 'border-[var(--sys-border-strong)] bg-[var(--sys-surface-elevated)] text-[var(--sys-ink)]'
                          : 'border-transparent text-[var(--sys-ink-muted)] hover:bg-[var(--sys-surface)] hover:text-[var(--sys-ink)]'
                      }`}
                    >
                      <span className="inline-flex min-w-0 items-center gap-1.5">
                        <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[var(--sys-info)]" aria-hidden="true" />
                        <span className="truncate">{file.name}</span>
                      </span>
                      <span className="hidden lg:inline text-[10px] text-[var(--sys-ink-subtle)] tabular-nums">
                        {file.lines}L
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Highlighted Code Pane */}
            <div className="lg:col-span-9">
              {activeFile ? (
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sys-border)] bg-[var(--sys-surface)] px-4 py-2.5">
                    <div className="min-w-0 font-mono text-xs text-[var(--sys-ink-muted)] truncate">
                      {activeFile.path}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[var(--sys-border)] bg-[var(--sys-bg)] px-2.5 font-mono text-[11px] text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)] cursor-pointer"
                      >
                        {copiedCode ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-[var(--sys-ok)]" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                      <a
                        href={activeFile.githubUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex h-8 items-center gap-1 rounded-lg border border-[var(--sys-border-strong)] bg-[var(--sys-surface-elevated)] px-2.5 font-mono text-[11px] text-[var(--sys-ink)] hover:opacity-90"
                      >
                        <span>GitHub</span>
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                  <div
                    className="sys-shiki max-h-[600px] overflow-auto"
                    dangerouslySetInnerHTML={{ __html: activeFile.html }}
                  />
                </div>
              ) : (
                <div className="p-8 text-center font-mono text-xs text-[var(--sys-ink-subtle)]">
                  No source files synced for this module.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
