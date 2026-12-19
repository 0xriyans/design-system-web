import React, { useState } from 'react';
import { Activity, AlertTriangle, CheckCircle2, Play, RefreshCw, RotateCcw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { TraceWaterfall, type RequestTrace } from './TraceWaterfall';

type BreakerState = 'CLOSED' | 'OPEN' | 'HALF_OPEN';
type DownstreamHealth = 'healthy' | 'outage';

export function CircuitBreakerSim() {
  const [breakerEnabled, setBreakerEnabled] = useState(false);
  const [downstream, setDownstream] = useState<DownstreamHealth>('outage');
  const [fsmState, setFsmState] = useState<BreakerState>('CLOSED');
  const [recentOutcomes, setRecentOutcomes] = useState<boolean[]>([]);
  const [threadsBlocked, setThreadsBlocked] = useState(4);
  const [fastFallbacks, setFastFallbacks] = useState(0);
  const [timeouts, setTimeouts] = useState(0);
  const [traces, setTraces] = useState<RequestTrace[]>([]);
  const [seq, setSeq] = useState(1);

  // Challenge
  const [chalTrip, setChalTrip] = useState<'none' | '50pct'>('50pct');
  const [chalFallback, setChalFallback] = useState<'hang' | 'cached_fallback'>('cached_fallback');
  const [chalVerdict, setChalVerdict] = useState<{ passed: boolean; title: string; detail: string } | null>(null);

  const failureRatePct =
    recentOutcomes.length === 0
      ? 0
      : Math.round((recentOutcomes.filter((ok) => !ok).length / recentOutcomes.length) * 100);

  const sendWave = (count: number) => {
    let curFsm = fsmState;
    let curWindow = [...recentOutcomes];
    let curThreads = threadsBlocked;
    let addFallback = 0;
    let addTimeout = 0;
    const newTraces: RequestTrace[] = [];

    for (let i = 0; i < count; i++) {
      const id = `cb-${seq + i}`;
      if (!breakerEnabled) {
        if (downstream === 'outage') {
          addTimeout += 1;
          curThreads = Math.min(200, curThreads + 24);
          curWindow = [...curWindow, false].slice(-6);
          if (i === count - 1) {
            newTraces.unshift({
              id,
              method: 'POST',
              path: '/api/checkout/shipping-quote',
              status: 504,
              statusLabel: 'CASCADING TIMEOUT',
              totalMs: 5000,
              tone: 'danger',
              headers: { 'X-Circuit-Breaker': 'OFF', 'X-Threads-Blocked': `${curThreads}/200` },
              spans: [
                { service: 'Checkout', op: 'waiting on thread pool...', startMs: 0, durationMs: 400, tone: 'warn' },
                { service: '3rd-Party API', op: 'TCP hang -> 5000ms timeout!', startMs: 400, durationMs: 4600, tone: 'danger' },
              ],
              note: `CASCADING FAILURE: ${curThreads}/200 Tomcat threads stuck waiting 5s on dead partner API!`,
            });
          }
        } else {
          curThreads = Math.max(4, curThreads - 15);
          curWindow = [...curWindow, true].slice(-6);
          if (i === count - 1) {
            newTraces.unshift({
              id,
              method: 'POST',
              path: '/api/checkout/shipping-quote',
              status: 200,
              statusLabel: 'OK',
              totalMs: 48,
              tone: 'ok',
              headers: { 'X-Circuit-Breaker': 'OFF' },
              spans: [{ service: '3rd-Party API', op: 'healthy quote', startMs: 0, durationMs: 48, tone: 'ok' }],
              note: 'Downstream healthy (48ms).',
            });
          }
        }
        continue;
      }

      // Resilience4j Breaker ON
      if (curFsm === 'OPEN') {
        addFallback += 1;
        curThreads = Math.max(4, curThreads - 10);
        if (i === count - 1) {
          newTraces.unshift({
            id,
            method: 'POST',
            path: '/api/checkout/shipping-quote',
            status: 200,
            statusLabel: 'FAIL-FAST FALLBACK',
            totalMs: 2,
            tone: 'warn',
            headers: { 'X-Circuit-State': 'OPEN', 'X-Fallback': 'flat-rate-cache' },
            spans: [
              { service: 'Resilience4j', op: 'state=OPEN -> short-circuit!', startMs: 0, durationMs: 1, tone: 'warn' },
              { service: 'Fallback', op: 'return cached flat-rate quote', startMs: 1, durationMs: 1, tone: 'ok' },
            ],
            note: `Fail-fast in 2ms! Zero threads blocked, checkout stays alive with fallback quote.`,
          });
        }
      } else if (curFsm === 'HALF_OPEN') {
        if (downstream === 'healthy') {
          curFsm = 'CLOSED';
          curWindow = [true];
          curThreads = 4;
          newTraces.unshift({
            id,
            method: 'POST',
            path: '/api/checkout/shipping-quote',
            status: 200,
            statusLabel: 'PROBE PASSED -> CLOSED',
            totalMs: 44,
            tone: 'ok',
            headers: { 'X-Circuit-State': 'HALF_OPEN -> CLOSED' },
            spans: [
              { service: 'Resilience4j', op: 'canary probe allowed', startMs: 0, durationMs: 2, tone: 'info' },
              { service: '3rd-Party API', op: '200 OK -> circuit healed!', startMs: 2, durationMs: 42, tone: 'ok' },
            ],
            note: 'Canary probe succeeded! Circuit automatically closed and resumed full traffic.',
          });
        } else {
          curFsm = 'OPEN';
          addFallback += 1;
          newTraces.unshift({
            id,
            method: 'POST',
            path: '/api/checkout/shipping-quote',
            status: 200,
            statusLabel: 'PROBE FAILED -> RE-OPEN',
            totalMs: 250,
            tone: 'danger',
            headers: { 'X-Circuit-State': 'HALF_OPEN -> OPEN' },
            spans: [
              { service: 'Resilience4j', op: 'canary probe failed', startMs: 0, durationMs: 248, tone: 'danger' },
              { service: 'Fallback', op: 'trip back to OPEN', startMs: 248, durationMs: 2, tone: 'warn' },
            ],
            note: 'Downstream still dead — canary probe tripped breaker straight back to OPEN.',
          });
        }
      } else {
        // CLOSED state
        if (downstream === 'outage') {
          addTimeout += 1;
          curWindow = [...curWindow, false].slice(-6);
          const fails = curWindow.filter((ok) => !ok).length;
          if (curWindow.length >= 4 && fails / curWindow.length >= 0.5) {
            curFsm = 'OPEN';
          }
          if (i === count - 1) {
            newTraces.unshift({
              id,
              method: 'POST',
              path: '/api/checkout/shipping-quote',
              status: curFsm === 'OPEN' ? 200 : 504,
              statusLabel: curFsm === 'OPEN' ? 'TRIPPED -> OPEN!' : 'FAILURE RECORDED',
              totalMs: 320,
              tone: 'danger',
              headers: { 'X-Circuit-State': curFsm, 'X-Fail-Window': `${fails}/${curWindow.length}` },
              spans: [
                { service: '3rd-Party API', op: 'timeout error recorded', startMs: 0, durationMs: 318, tone: 'danger' },
                { service: 'Resilience4j', op: curFsm === 'OPEN' ? 'THRESHOLD >=50% -> OPEN' : 'count failure', startMs: 318, durationMs: 2, tone: 'warn' },
              ],
              note:
                curFsm === 'OPEN'
                  ? 'Failure threshold (>=50%) breached! Circuit TRIPPED to OPEN — future calls fail-fast in 2ms.'
                  : `Recorded failure (${fails}/${curWindow.length} window).`,
            });
          }
        } else {
          curWindow = [...curWindow, true].slice(-6);
          curThreads = 4;
          if (i === count - 1) {
            newTraces.unshift({
              id,
              method: 'POST',
              path: '/api/checkout/shipping-quote',
              status: 200,
              statusLabel: 'CLOSED OK',
              totalMs: 42,
              tone: 'ok',
              headers: { 'X-Circuit-State': 'CLOSED' },
              spans: [{ service: '3rd-Party API', op: 'healthy response', startMs: 0, durationMs: 42, tone: 'ok' }],
              note: 'Healthy response through CLOSED circuit (42ms).',
            });
          }
        }
      }
    }

    setFsmState(curFsm);
    setRecentOutcomes(curWindow);
    setThreadsBlocked(curThreads);
    setFastFallbacks((f) => f + addFallback);
    setTimeouts((t) => t + addTimeout);
    setTraces((prev) => [...newTraces, ...prev].slice(0, 10));
    setSeq((s) => s + count);
  };

  const triggerHalfOpen = () => {
    if (fsmState === 'OPEN') setFsmState('HALF_OPEN');
  };

  const reset = () => {
    setFsmState('CLOSED');
    setRecentOutcomes([]);
    setThreadsBlocked(4);
    setFastFallbacks(0);
    setTimeouts(0);
    setTraces([]);
    setSeq(1);
  };

  const runChallenge = () => {
    if (chalTrip === 'none') {
      setChalVerdict({
        passed: false,
        title: 'OUTAGE SPREAD — Entire Checkout Cluster Down',
        detail:
          'When RajaOngkir / partner API hangs for 5s without a circuit breaker, all 200 servlet threads block and unrelated endpoints (login, catalog) die too.',
      });
    } else if (chalFallback === 'hang') {
      setChalVerdict({
        passed: false,
        title: 'DEGRADED UX — Checkout Hard-Fails Despite Open Circuit',
        detail:
          'Tripping the breaker saves your thread pool, but returning raw 503 drops conversion. Pair OPEN state with a graceful cached / flat-rate fallback.',
      });
    } else {
      setChalVerdict({
        passed: true,
        title: 'SURVIVED — Blast Radius Contained + Graceful Checkout UX',
        detail:
          'Resilience4j trips at >=50% failure rate, returns cached fallback in 2ms while OPEN, and probes recovery safely via HALF_OPEN.',
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--sys-border)] bg-[var(--sys-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--sys-warn)]">
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Interactive Chaos Simulator · Resilience4j Circuit Breaker</span>
            </div>
            <h2 className="mt-0.5 text-base sm:text-lg font-semibold text-[var(--sys-ink)]">
              Kill the 3rd-party shipping API — watch threads exhaust vs Circuit Breaker fail-fast in 2ms
            </h2>
          </div>

          <div className="flex items-center gap-1.5 rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-1">
            <button
              type="button"
              onClick={() => {
                setBreakerEnabled(false);
                reset();
              }}
              className={`h-8 rounded-lg px-3 font-mono text-[11px] font-semibold cursor-pointer ${
                !breakerEnabled ? 'sys-badge-danger' : 'text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)]'
              }`}
            >
              No Breaker (OFF)
            </button>
            <button
              type="button"
              onClick={() => {
                setBreakerEnabled(true);
                reset();
              }}
              className={`h-8 rounded-lg px-3 font-mono text-[11px] font-semibold cursor-pointer ${
                breakerEnabled ? 'sys-badge-ok' : 'text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)]'
              }`}
            >
              Resilience4j (ON)
            </button>
          </div>
        </div>

        {/* 3-State FSM Visualizer */}
        <div className="grid grid-cols-3 gap-2 rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3 font-mono text-xs">
          {(
            [
              { state: 'CLOSED', desc: 'Normal traffic · monitoring failure window', cls: 'sys-badge-ok' },
              { state: 'OPEN', desc: 'Tripped! Fail-fast 2ms fallback', cls: 'sys-badge-danger' },
              { state: 'HALF_OPEN', desc: 'Canary probe testing recovery', cls: 'sys-badge-warn' },
            ] as const
          ).map((item) => {
            const active = breakerEnabled && fsmState === item.state;
            return (
              <div
                key={item.state}
                className={`rounded-lg border p-2.5 transition-all ${
                  active
                    ? item.cls
                    : 'border-[var(--sys-border)] bg-[var(--sys-surface)] text-[var(--sys-ink-subtle)] opacity-60'
                }`}
              >
                <div className="text-[11px] font-bold">{item.state}</div>
                <div className="mt-0.5 text-[10px] leading-snug opacity-90 hidden sm:block">{item.desc}</div>
              </div>
            );
          })}
        </div>

        {/* Downstream Control + Actions */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
          <div className="flex items-center gap-2">
            <span className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">3rd-Party API:</span>
            <button
              type="button"
              onClick={() => setDownstream(downstream === 'outage' ? 'healthy' : 'outage')}
              className={`h-8 rounded-lg px-2.5 font-mono text-[11px] font-bold cursor-pointer ${
                downstream === 'outage' ? 'sys-badge-danger' : 'sys-badge-ok'
              }`}
            >
              {downstream === 'outage' ? 'DEAD (5000ms Timeout)' : 'HEALTHY (42ms)'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => sendWave(1)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--sys-border-strong)] bg-[var(--sys-surface-elevated)] px-3 text-xs font-medium text-[var(--sys-ink)] cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 text-[var(--sys-ok)]" aria-hidden="true" />
              1 Call
            </button>
            <button
              type="button"
              onClick={() => sendWave(6)}
              className="sys-badge-danger inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold cursor-pointer"
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Send 6-Req Wave
            </button>
            {breakerEnabled && fsmState === 'OPEN' && (
              <button
                type="button"
                onClick={triggerHalfOpen}
                className="sys-badge-warn inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold cursor-pointer"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                Wait Cooldown → Half-Open
              </button>
            )}
            <button
              type="button"
              onClick={reset}
              aria-label="Reset circuit breaker simulation"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--sys-border)] bg-[var(--sys-surface)] text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Live Telemetry */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
            <div className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">Threads Blocked</div>
            <div
              className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                threadsBlocked >= 100 ? 'text-[var(--sys-danger)]' : 'text-[var(--sys-ok)]'
              }`}
            >
              {threadsBlocked}/200
            </div>
          </div>
          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
            <div className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">Window Fail Rate</div>
            <div
              className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                failureRatePct >= 50 ? 'text-[var(--sys-danger)]' : 'text-[var(--sys-ink)]'
              }`}
            >
              {failureRatePct}%
            </div>
          </div>
          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
            <div className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">2ms Fallbacks</div>
            <div className="mt-1 font-mono text-xl font-bold text-[var(--sys-warn)] tabular-nums">
              {fastFallbacks}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
            <div className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">5s Timeouts Hit</div>
            <div className="mt-1 font-mono text-xl font-bold text-[var(--sys-danger)] tabular-nums">
              {timeouts}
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
            A courier pricing partner starts hanging for 5s per call during checkout peak. Prevent cascading cluster failure:
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">
              Circuit Breaker Policy
            </label>
            <select
              value={chalTrip}
              onChange={(e) => setChalTrip(e.target.value as 'none' | '50pct')}
              className="h-10 w-full rounded-lg border border-[var(--sys-border)] bg-[var(--sys-bg)] px-3 text-xs text-[var(--sys-ink)]"
            >
              <option value="none">No Breaker (Default HTTP Client)</option>
              <option value="50pct">Trip OPEN at 50% Failure + Half-Open Probe</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">
              When OPEN Behavior
            </label>
            <select
              value={chalFallback}
              onChange={(e) => setChalFallback(e.target.value as 'hang' | 'cached_fallback')}
              className="h-10 w-full rounded-lg border border-[var(--sys-border)] bg-[var(--sys-bg)] px-3 text-xs text-[var(--sys-ink)]"
            >
              <option value="hang">Return Raw HTTP 503 Error</option>
              <option value="cached_fallback">Serve Cached Flat-Rate Fallback in 2ms</option>
            </select>
          </div>
        </div>
        <button
          type="button"
          onClick={runChallenge}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--sys-ink)] px-4 text-xs font-semibold text-[var(--sys-bg)] hover:opacity-90 cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Run Cascading Failure Test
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
