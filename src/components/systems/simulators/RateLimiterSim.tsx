import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, FastForward, Gauge, Play, RotateCcw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { TraceWaterfall, type RequestTrace } from './TraceWaterfall';

export function RateLimiterSim() {
  const [enabled, setEnabled] = useState(false);
  const [capacity, setCapacity] = useState(10);
  const [refillRate, setRefillRate] = useState(2);
  const [tokens, setTokens] = useState(10);
  const [allowed, setAllowed] = useState(0);
  const [throttled, setThrottled] = useState(0);
  const [dbCpu, setDbCpu] = useState(14);
  const [traces, setTraces] = useState<RequestTrace[]>([]);
  const [seq, setSeq] = useState(1);

  // Challenge
  const [chalAlgo, setChalAlgo] = useState<'none' | 'fixed_window' | 'token_bucket'>('fixed_window');
  const [chalHeaders, setChalHeaders] = useState<'none' | 'retry_after'>('retry_after');
  const [chalVerdict, setChalVerdict] = useState<{ passed: boolean; title: string; detail: string } | null>(null);

  // Live background token refill & CPU decay
  useEffect(() => {
    const t = setInterval(() => {
      setTokens((prev) => Math.min(capacity, +(prev + refillRate * 0.5).toFixed(1)));
      setDbCpu((prev) => Math.max(12, Math.round(prev * 0.85)));
    }, 500);
    return () => clearInterval(t);
  }, [capacity, refillRate]);

  const sendRequests = (count: number, label: string) => {
    let curTokens = tokens;
    let curCpu = dbCpu;
    let addOk = 0;
    let add429 = 0;
    const newTraces: RequestTrace[] = [];

    for (let i = 0; i < count; i++) {
      const id = `rl-${seq + i}`;
      if (!enabled) {
        addOk += 1;
        curCpu = Math.min(100, curCpu + 5);
        if (i === count - 1) {
          const melted = curCpu >= 85;
          newTraces.unshift({
            id,
            method: 'GET',
            path: '/api/v1/quota',
            status: melted ? 503 : 200,
            statusLabel: melted ? 'DB OVERLOADED!' : 'OK (UNPROTECTED)',
            totalMs: melted ? 1850 : 95 + curCpu * 4,
            tone: melted ? 'danger' : 'warn',
            headers: { 'X-RateLimit': 'DISABLED', 'X-Origin-CPU': `${curCpu}%` },
            spans: [
              { service: 'Gateway', op: 'pass-through (no limiter)', startMs: 0, durationMs: 3, tone: 'warn' },
              {
                service: 'Postgres',
                op: melted ? 'connection pool exhausted!' : 'heavy query scan',
                startMs: 3,
                durationMs: melted ? 1847 : 92 + curCpu * 4,
                tone: melted ? 'danger' : 'warn',
              },
            ],
            note: melted
              ? `INCIDENT: ${label} (${count} reqs) drove DB CPU to ${curCpu}% — legitimate users timed out with 503!`
              : `${count} requests passed straight to DB (CPU now ${curCpu}%).`,
          });
        }
      } else if (curTokens >= 1) {
        curTokens -= 1;
        addOk += 1;
        curCpu = Math.min(48, curCpu + 2);
        if (i === count - 1) {
          newTraces.unshift({
            id,
            method: 'GET',
            path: '/api/v1/quota',
            status: 200,
            statusLabel: 'TOKEN CONSUMED',
            totalMs: 26,
            tone: 'ok',
            headers: {
              'X-RateLimit-Limit': String(capacity),
              'X-RateLimit-Remaining': String(Math.floor(curTokens)),
            },
            spans: [
              { service: 'Bucket4j', op: `consume 1 token (${Math.floor(curTokens)} left)`, startMs: 0, durationMs: 2, tone: 'info' },
              { service: 'Origin', op: 'serve healthy 200 OK', startMs: 2, durationMs: 24, tone: 'ok' },
            ],
            note: `Allowed ${addOk}/${count} requests cleanly; origin DB CPU stayed safe at ${curCpu}%.`,
          });
        }
      } else {
        add429 += 1;
        if (i === count - 1) {
          const retryAfter = Math.max(1, Math.ceil(1 / Math.max(refillRate, 1)));
          newTraces.unshift({
            id,
            method: 'GET',
            path: '/api/v1/quota',
            status: 429,
            statusLabel: 'TOO MANY REQUESTS',
            totalMs: 2,
            tone: 'warn',
            headers: {
              'X-RateLimit-Limit': String(capacity),
              'X-RateLimit-Remaining': '0',
              'Retry-After': `${retryAfter}s`,
            },
            spans: [
              { service: 'Bucket4j', op: '0 tokens -> fast reject 429', startMs: 0, durationMs: 2, tone: 'warn' },
              { service: 'Origin', op: 'PROTECTED (0 DB hits)', startMs: 2, durationMs: 0, tone: 'ok' },
            ],
            note: `Traffic spike absorbed at edge! ${addOk} allowed, ${add429} shed in 2ms with Retry-After: ${retryAfter}s.`,
          });
        }
      }
    }

    setTokens(curTokens);
    setDbCpu(curCpu);
    setAllowed((a) => a + addOk);
    setThrottled((th) => th + add429);
    setTraces((prev) => [...newTraces, ...prev].slice(0, 10));
    setSeq((s) => s + count);
  };

  const reset = () => {
    setTokens(capacity);
    setAllowed(0);
    setThrottled(0);
    setDbCpu(14);
    setTraces([]);
    setSeq(1);
  };

  const runChallenge = () => {
    if (chalAlgo === 'none') {
      setChalVerdict({
        passed: false,
        title: 'FAILED — Origin Exhausted Under Bot Burst',
        detail: 'Without edge throttling, a single scraping script saturates Postgres connections in under 3 seconds.',
      });
    } else if (chalAlgo === 'fixed_window') {
      setChalVerdict({
        passed: false,
        title: 'EDGE-OF-WINDOW SPIKE — 2× Burst Slipped Through',
        detail:
          'Fixed Window counters allow 2× your limit right at the minute boundary (e.g. 00:59 + 01:00). Token Bucket or Sliding Window smoothly bounds bursts.',
      });
    } else if (chalHeaders !== 'retry_after') {
      setChalVerdict({
        passed: false,
        title: 'PARTIAL — Clients Blindly Hammer Retry Loops',
        detail:
          'Returning 429 without Retry-After + X-RateLimit-Remaining causes mobile SDKs to retry immediately in a tight loop.',
      });
    } else {
      setChalVerdict({
        passed: true,
        title: 'SURVIVED — Smooth Burst Absorption & Zero DB Meltdown',
        detail:
          'Token Bucket (Bucket4j / Redis Lua) permits legitimate short bursts up to bucket capacity while shedding abusive floods in ~2ms with standard Retry-After headers.',
      });
    }
  };

  const bucketPct = Math.round((tokens / Math.max(capacity, 1)) * 100);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--sys-border)] bg-[var(--sys-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--sys-warn)]">
              <Gauge className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Interactive Chaos Simulator · Token Bucket Traffic Shaping</span>
            </div>
            <h2 className="mt-0.5 text-base sm:text-lg font-semibold text-[var(--sys-ink)]">
              Flood the API with 35 requests — watch DB CPU melt vs Token Bucket shedding in 2ms
            </h2>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-1">
            <button
              type="button"
              onClick={() => setEnabled(false)}
              className={`h-8 rounded-lg px-3 font-mono text-[11px] font-semibold cursor-pointer ${
                !enabled ? 'sys-badge-danger' : 'text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)]'
              }`}
            >
              Unprotected (OFF)
            </button>
            <button
              type="button"
              onClick={() => setEnabled(true)}
              className={`h-8 rounded-lg px-3 font-mono text-[11px] font-semibold cursor-pointer ${
                enabled ? 'sys-badge-ok' : 'text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)]'
              }`}
            >
              Token Bucket (ON)
            </button>
          </div>
        </div>

        {/* Sliders + Burst Buttons */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3.5 lg:grid-cols-12 lg:items-center">
          <div className="grid grid-cols-2 gap-3 lg:col-span-5">
            <div>
              <div className="flex justify-between font-mono text-[10px] text-[var(--sys-ink-muted)]">
                <span>Capacity</span>
                <span className="font-bold text-[var(--sys-ink)] tabular-nums">{capacity} tok</span>
              </div>
              <input
                type="range"
                min={5}
                max={25}
                value={capacity}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setCapacity(v);
                  setTokens((t) => Math.min(t, v));
                }}
                aria-label="Token bucket capacity"
                className="mt-1.5 w-full accent-[var(--sys-ok)]"
              />
            </div>
            <div>
              <div className="flex justify-between font-mono text-[10px] text-[var(--sys-ink-muted)]">
                <span>Refill / sec</span>
                <span className="font-bold text-[var(--sys-ink)] tabular-nums">{refillRate} /s</span>
              </div>
              <input
                type="range"
                min={1}
                max={8}
                value={refillRate}
                onChange={(e) => setRefillRate(Number(e.target.value))}
                aria-label="Token refill rate per second"
                className="mt-1.5 w-full accent-[var(--sys-info)]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 lg:col-span-7 lg:justify-end">
            <button
              type="button"
              onClick={() => sendRequests(1, 'Single Req')}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--sys-border-strong)] bg-[var(--sys-surface-elevated)] px-3 text-xs font-medium text-[var(--sys-ink)] cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 text-[var(--sys-ok)]" aria-hidden="true" />
              1 Req
            </button>
            <button
              type="button"
              onClick={() => sendRequests(15, 'Spike Burst')}
              className="sys-badge-warn inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold cursor-pointer"
            >
              <FastForward className="h-3.5 w-3.5" aria-hidden="true" />
              Burst (15 Req)
            </button>
            <button
              type="button"
              onClick={() => sendRequests(35, 'DDoS Flood')}
              className="sys-badge-danger inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold cursor-pointer"
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              DDoS Flood (35 Req)
            </button>
            <button
              type="button"
              onClick={reset}
              aria-label="Reset rate limiter simulation"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--sys-border)] bg-[var(--sys-surface)] text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Visual Gauges + Counters */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
            <div className="flex justify-between font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">
              <span>Token Bucket</span>
              <span className="tabular-nums text-[var(--sys-info)]">
                {Math.floor(tokens)}/{capacity}
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--sys-surface-elevated)]">
              <div
                className="h-full rounded-full bg-[var(--sys-info)] transition-all duration-300"
                style={{ width: `${bucketPct}%` }}
              />
            </div>
            <div className="mt-1.5 font-mono text-[10px] text-[var(--sys-ink-muted)]">
              +{refillRate} tokens/sec live
            </div>
          </div>

          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
            <div className="flex justify-between font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">
              <span>Origin DB CPU</span>
              <span
                className={`font-bold tabular-nums ${
                  dbCpu >= 80
                    ? 'text-[var(--sys-danger)]'
                    : dbCpu >= 50
                    ? 'text-[var(--sys-warn)]'
                    : 'text-[var(--sys-ok)]'
                }`}
              >
                {dbCpu}%
              </span>
            </div>
            <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[var(--sys-surface-elevated)]">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  dbCpu >= 80
                    ? 'bg-[var(--sys-danger)]'
                    : dbCpu >= 50
                    ? 'bg-[var(--sys-warn)]'
                    : 'bg-[var(--sys-ok)]'
                }`}
                style={{ width: `${dbCpu}%` }}
              />
            </div>
            <div className="mt-1.5 font-mono text-[10px] text-[var(--sys-ink-muted)]">
              {dbCpu >= 80 ? 'SATURATED!' : 'Healthy headroom'}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
            <div className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">200 Allowed</div>
            <div className="mt-1 font-mono text-xl font-bold text-[var(--sys-ok)] tabular-nums">
              {allowed}
            </div>
          </div>

          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
            <div className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">429 Shed at Edge</div>
            <div className="mt-1 font-mono text-xl font-bold text-[var(--sys-warn)] tabular-nums">
              {throttled}
            </div>
          </div>
        </div>

        <TraceWaterfall traces={traces} />
      </div>

      {/* Challenge */}
      <div className="rounded-2xl border border-[var(--sys-border)] bg-[var(--sys-surface)] p-4 sm:p-5 space-y-4">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--sys-warn)]">
            Architecture Incident Challenge
          </span>
          <h3 className="mt-0.5 text-sm sm:text-base font-semibold text-[var(--sys-ink)]">
            Stop scraper bots hitting right at the 00:59 / 01:00 minute boundary without breaking legitimate mobile bursts:
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">
              Rate-Limiting Algorithm
            </label>
            <select
              value={chalAlgo}
              onChange={(e) => setChalAlgo(e.target.value as 'none' | 'fixed_window' | 'token_bucket')}
              className="h-10 w-full rounded-lg border border-[var(--sys-border)] bg-[var(--sys-bg)] px-3 text-xs text-[var(--sys-ink)]"
            >
              <option value="none">No Rate Limit</option>
              <option value="fixed_window">Naive Fixed Window Counter</option>
              <option value="token_bucket">Token Bucket (Bucket4j / Redis)</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">
              Client Backoff Signaling
            </label>
            <select
              value={chalHeaders}
              onChange={(e) => setChalHeaders(e.target.value as 'none' | 'retry_after')}
              className="h-10 w-full rounded-lg border border-[var(--sys-border)] bg-[var(--sys-bg)] px-3 text-xs text-[var(--sys-ink)]"
            >
              <option value="none">Generic 500 / No Headers</option>
              <option value="retry_after">HTTP 429 + Retry-After + Remaining</option>
            </select>
          </div>
        </div>
        <button
          type="button"
          onClick={runChallenge}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--sys-ink)] px-4 text-xs font-semibold text-[var(--sys-bg)] hover:opacity-90 cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Run Boundary Spike Test
        </button>

        {chalVerdict && (
          <div
            className={`rounded-xl border p-3.5 text-xs ${
              chalVerdict.passed
                ? 'border-[var(--sys-ok-border)] bg-[var(--sys-ok-dim)]'
                : 'border-[var(--sys-danger-border)] bg-[var(--sys-danger-dim)]'
            }`}
          >
            <div
              className={`flex items-center gap-1.5 font-mono text-[11px] font-bold ${
                chalVerdict.passed ? 'text-[var(--sys-ok)]' : 'text-[var(--sys-danger)]'
              }`}
            >
              {chalVerdict.passed ? (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{chalVerdict.title}</span>
            </div>
            <p className="mt-1 leading-relaxed text-[var(--sys-ink)]">{chalVerdict.detail}</p>
          </div>
        )}
      </div>
    </div>
  );
}
