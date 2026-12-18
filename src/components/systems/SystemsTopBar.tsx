import React from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Search, Terminal } from 'lucide-react';

interface SystemsTopBarProps {
  currentSlug?: string;
  currentNum?: string;
  currentTitle?: string;
  prevLab?: { slug: string; num: string; shortTitle: string } | null;
  nextLab?: { slug: string; num: string; shortTitle: string } | null;
}

export function SystemsTopBar({
  currentSlug,
  currentNum,
  currentTitle,
  prevLab,
  nextLab,
}: SystemsTopBarProps) {
  const openPalette = () => {
    window.dispatchEvent(new CustomEvent('open-command-palette'));
  };

  return (
    <header className="sys-sticky-header sticky top-0 z-40 w-full">
      <div className="mx-auto flex h-14 max-w-[1380px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Left: Breadcrumbs */}
        <div className="flex min-w-0 items-center gap-2 sm:gap-3">
          <a
            href="https://riyans.tech"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[var(--sys-border)] bg-[var(--sys-surface)] px-3 text-xs font-medium text-[var(--sys-ink-muted)] transition-colors hover:border-[var(--sys-border-strong)] hover:text-[var(--sys-ink)] shrink-0"
            aria-label="Back to riyans.tech portfolio"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">riyans.tech</span>
          </a>

          <span className="text-[var(--sys-ink-subtle)] select-none" aria-hidden="true">
            /
          </span>

          <a
            href="/"
            className={`inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold tracking-tight transition-colors shrink-0 ${
              currentSlug
                ? 'text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)]'
                : 'text-[var(--sys-ink)]'
            }`}
          >
            <Terminal className="h-3.5 w-3.5 text-[var(--sys-ok)]" aria-hidden="true" />
            <span>design-system</span>
          </a>

          {currentSlug && currentNum && (
            <>
              <span
                className="hidden sm:inline text-[var(--sys-ink-subtle)] select-none"
                aria-hidden="true"
              >
                /
              </span>
              <div className="hidden sm:flex min-w-0 items-center gap-2">
                <span className="rounded-md border border-[var(--sys-border-strong)] bg-[var(--sys-surface-elevated)] px-1.5 py-0.5 font-mono text-[11px] font-semibold text-[var(--sys-ink)]">
                  {currentNum}
                </span>
                <span className="truncate text-sm font-medium text-[var(--sys-ink)]">
                  {currentTitle}
                </span>
              </div>
            </>
          )}
        </div>

        {/* Right: Prev/Next & Cmd+K */}
        <div className="flex items-center gap-2 shrink-0">
          {currentSlug && (
            <div className="flex items-center gap-1">
              {prevLab ? (
                <a
                  href={`/${prevLab.slug}`}
                  title={`Previous: ${prevLab.num} ${prevLab.shortTitle}`}
                  aria-label={`Previous lab: ${prevLab.shortTitle}`}
                  className="inline-flex h-9 w-9 sm:w-auto sm:px-2.5 items-center justify-center gap-1 rounded-lg border border-[var(--sys-border)] bg-[var(--sys-surface)] text-xs text-[var(--sys-ink-muted)] transition-colors hover:border-[var(--sys-border-strong)] hover:text-[var(--sys-ink)]"
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  <span className="hidden md:inline font-mono text-[11px]">{prevLab.num}</span>
                </a>
              ) : (
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--sys-border)] bg-[var(--sys-surface)] text-[var(--sys-ink-subtle)] opacity-40">
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </span>
              )}

              {nextLab ? (
                <a
                  href={`/${nextLab.slug}`}
                  title={`Next: ${nextLab.num} ${nextLab.shortTitle}`}
                  aria-label={`Next lab: ${nextLab.shortTitle}`}
                  className="inline-flex h-9 w-9 sm:w-auto sm:px-2.5 items-center justify-center gap-1 rounded-lg border border-[var(--sys-border)] bg-[var(--sys-surface)] text-xs text-[var(--sys-ink-muted)] transition-colors hover:border-[var(--sys-border-strong)] hover:text-[var(--sys-ink)]"
                >
                  <span className="hidden md:inline font-mono text-[11px]">{nextLab.num}</span>
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </a>
              ) : (
                <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--sys-border)] bg-[var(--sys-surface)] text-[var(--sys-ink-subtle)] opacity-40">
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </span>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={openPalette}
            aria-label="Open Command Palette (Cmd+K)"
            className="inline-flex h-9 items-center gap-2 rounded-lg border border-[var(--sys-border)] bg-[var(--sys-surface)] px-3 text-xs text-[var(--sys-ink-muted)] transition-colors hover:border-[var(--sys-border-strong)] hover:text-[var(--sys-ink)] cursor-pointer"
          >
            <Search className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">Search 20 Labs</span>
            <kbd className="rounded border border-[var(--sys-border-strong)] bg-[var(--sys-surface-elevated)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--sys-ink-muted)]">
              ⌘K
            </kbd>
          </button>
        </div>
      </div>
    </header>
  );
}
