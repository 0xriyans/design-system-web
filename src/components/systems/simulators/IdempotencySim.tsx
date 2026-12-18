import React, { useState } from 'react';
import { CheckCircle2, Database, Flame, KeyRound, Play, RotateCcw, ShieldAlert, ShieldCheck, Zap } from 'lucide-react';
import { TraceWaterfall, type RequestTrace } from './TraceWaterfall';

type GuardMode = 'naive' | 'redis_setnx' | 'two_layer';

interface RedisEntry {
  key: string;
  state: 'PROCESSING' | 'CACHED_200';
  ttlSec: number;
  hits: number;
}

interface LedgerRow {
  txId: string;
  idempotencyKey: string;
  amountIdr: number;
  duplicate: boolean;
  source: string;
}

const AMOUNT_IDR = 500_000;

export function IdempotencySim() {
  const [mode, setMode] = useState<GuardMode>('naive');
  const [activeKey, setActiveKey] = useState('idem_ord_8e03a1');
  const [redisStore, setRedisStore] = useState<RedisEntry[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [traces, setTraces] = useState<RequestTrace[]>([]);
  const [blockedCount, setBlockedCount] = useState(0);
  const [replayedCount, setReplayedCount] = useState(0);
  const [seq, setSeq] = useState(1);

  // Incident Stress Challenge state
  const [chalStore, setChalStore] = useState<'memory' | 'redis' | 'redis_pg'>('redis');
  const [chalTtl, setChalTtl] = useState<'60s' | '24h'>('60s');
  const [chalReplay, setChalReplay] = useState<'error' | 'cached_200'>('cached_200');
  const [chalResult, setChalResult] = useState<{ passed: boolean; title: string; detail: string } | null>(null);

  const duplicateCharges = ledger.filter((r) => r.duplicate).length;
  const totalBilledIdr = ledger.reduce((sum, r) => sum + r.amountIdr, 0);

  const executeAttempt = (
    key: string,
    opts: { source: string; dropResponse?: boolean; concurrent?: boolean },
    curRedis: RedisEntry[],
    curLedger: LedgerRow[],
    traceIdx: number,
  ): {
    nextRedis: RedisEntry[];
    nextLedger: LedgerRow[];
    trace: RequestTrace;
    replayed: boolean;
    blocked: boolean;
  } => {
    const nextRedis = curRedis.map((e) => ({ ...e }));
    const nextLedger = [...curLedger];
    const existingLedger = nextLedger.find((r) => r.idempotencyKey === key);
    const existingRedis = nextRedis.find((e) => e.key === `idempotency:${key}`);

    if (mode === 'naive') {
      const txId = `TX-${String(1000 + nextLedger.length + 1)}`;
      nextLedger.unshift({
        txId,
        idempotencyKey: key,
        amountIdr: AMOUNT_IDR,
        duplicate: Boolean(existingLedger),
        source: opts.source,
      });
      return {
        nextRedis,
        nextLedger,
        replayed: false,
        blocked: false,
        trace: {
          id: `tr-${traceIdx}`,
          method: 'POST',
          path: '/api/payments/charge',
          status: opts.dropResponse ? 504 : 200,
          statusLabel: opts.dropResponse ? 'TIMEOUT (COMMITTED!)' : existingLedger ? 'DOUBLE CHARGE!' : 'OK',
          totalMs: opts.dropResponse ? 480 : 54,
          tone: existingLedger || opts.dropResponse ? 'danger' : 'ok',
          headers: {
            'Idempotency-Key': 'IGNORED',
            'X-Tx-Id': txId,
          },
          spans: [
            { service: 'API', op: 'POST /charge', startMs: 0, durationMs: 12, tone: 'info' },
            {
              service: 'Postgres',
              op: 'INSERT ledger_charges',
              startMs: 12,
              durationMs: 36,
              tone: existingLedger ? 'danger' : 'ok',
            },
            {
              service: 'Network',
              op: opts.dropResponse ? 'packet dropped after commit!' : '200 response',
              startMs: 48,
              durationMs: opts.dropResponse ? 432 : 6,
              tone: opts.dropResponse ? 'danger' : 'ok',
            },
          ],
          note: existingLedger
            ? `INCIDENT: Customer billed AGAIN (${txId}) — total Rp ${(nextLedger.length * AMOUNT_IDR).toLocaleString('id-ID')}!`
            : opts.dropResponse
            ? `DB committed ${txId}, but response dropped — client will retry!`
            : `First payment ${txId} succeeded (unprotected).`,
        },
      };
    }

    // Protected modes: redis_setnx or two_layer
    if (existingRedis) {
      existingRedis.hits += 1;
      const isConflict = opts.concurrent && mode === 'redis_setnx';
      return {
        nextRedis,
        nextLedger,
        replayed: !isConflict,
        blocked: isConflict,
        trace: {
          id: `tr-${traceIdx}`,
          method: 'POST',
          path: '/api/payments/charge',
          status: isConflict ? 409 : 200,
          statusLabel: isConflict ? 'CONFLICT (IN FLIGHT)' : 'REPLAYED FROM CACHE',
          totalMs: 6,
          tone: isConflict ? 'warn' : 'ok',
          headers: {
            'Idempotency-Key': key,
            'X-Idempotency-Replayed': isConflict ? 'false' : 'true',
            'X-Guard': mode === 'two_layer' ? 'Redis+PG-UNIQUE' : 'Redis-SETNX',
          },
          spans: [
            { service: 'API', op: 'read Idempotency-Key', startMs: 0, durationMs: 2, tone: 'info' },
            {
              service: 'Redis',
              op: 'SETNX -> nil (HIT cached payload)',
              startMs: 2,
              durationMs: 3,
              tone: isConflict ? 'warn' : 'ok',
            },
            { service: 'Postgres', op: 'SKIPPED (0 writes)', startMs: 5, durationMs: 1, tone: 'ok' },
          ],
          note: isConflict
            ? `Concurrent duplicate blocked (409) by Redis SETNX lock — zero double debit.`
            : `Duplicate ${opts.source} short-circuited in 6ms! Returned cached 200 OK without touching Postgres.`,
        },
      };
    }

    // First-time guarded execution
    const txId = `TX-${String(1000 + nextLedger.length + 1)}`;
    nextRedis.unshift({
      key: `idempotency:${key}`,
      state: 'CACHED_200',
      ttlSec: 86400,
      hits: 1,
    });
    nextLedger.unshift({
      txId,
      idempotencyKey: key,
      amountIdr: AMOUNT_IDR,
      duplicate: false,
      source: opts.source,
    });

    return {
      nextRedis,
      nextLedger,
      replayed: false,
      blocked: false,
      trace: {
        id: `tr-${traceIdx}`,
        method: 'POST',
        path: '/api/payments/charge',
        status: opts.dropResponse ? 504 : 200,
        statusLabel: opts.dropResponse ? 'NET DROP (SAFE TO RETRY)' : 'CHARGED ONCE',
        totalMs: opts.dropResponse ? 210 : 42,
        tone: opts.dropResponse ? 'warn' : 'ok',
        headers: {
          'Idempotency-Key': key,
          'X-Idempotency-Replayed': 'false',
          'X-Tx-Id': txId,
        },
        spans: [
          { service: 'Redis', op: 'SETNX NX EX 120 -> OK', startMs: 0, durationMs: 4, tone: 'info' },
          {
            service: 'Postgres',
            op: mode === 'two_layer' ? 'TX + UNIQUE(idem_key)' : 'INSERT ledger_charges',
            startMs: 4,
            durationMs: 28,
            tone: 'ok',
          },
          { service: 'Redis', op: 'SET cached 200 EX 86400', startMs: 32, durationMs: 4, tone: 'ok' },
        ],
        note: opts.dropResponse
          ? `Committed ${txId} & cached in Redis. Response lost — retry will safely replay 200 OK!`
          : `Acquired SETNX lock, debited once (${txId}), cached response for 24h.`,
      },
    };
  };

  const fireSingle = () => {
    const res = executeAttempt(activeKey, { source: 'Checkout Click' }, redisStore, ledger, seq);
    setRedisStore(res.nextRedis);
    setLedger(res.nextLedger);
    setTraces((prev) => [res.trace, ...prev].slice(0, 12));
    if (res.replayed) setReplayedCount((c) => c + 1);
    if (res.blocked) setBlockedCount((c) => c + 1);
    setSeq((s) => s + 1);
  };

  const fireDoubleClickBurst = () => {
    let curR = redisStore;
    let curL = ledger;
    const added: RequestTrace[] = [];
    let addReplay = 0;
    let addBlock = 0;
    for (let i = 0; i < 3; i++) {
      const res = executeAttempt(
        activeKey,
        { source: i === 0 ? 'Click #1' : `Double-Click #${i + 1}`, concurrent: i === 1 },
        curR,
        curL,
        seq + i,
      );
      curR = res.nextRedis;
      curL = res.nextLedger;
      added.unshift(res.trace);
      if (res.replayed) addReplay += 1;
      if (res.blocked) addBlock += 1;
    }
    setRedisStore(curR);
    setLedger(curL);
    setTraces((prev) => [...added, ...prev].slice(0, 12));
    setReplayedCount((c) => c + addReplay);
    setBlockedCount((c) => c + addBlock);
    setSeq((s) => s + 3);
  };

  const fireDropAndRetry = () => {
    const step1 = executeAttempt(activeKey, { source: 'Initial Pay', dropResponse: true }, redisStore, ledger, seq);
    const step2 = executeAttempt(activeKey, { source: 'Auto-Retry After Timeout' }, step1.nextRedis, step1.nextLedger, seq + 1);
    setRedisStore(step2.nextRedis);
    setLedger(step2.nextLedger);
    setTraces((prev) => [step2.trace, step1.trace, ...prev].slice(0, 12));
    if (step2.replayed) setReplayedCount((c) => c + 1);
    if (step2.blocked) setBlockedCount((c) => c + 1);
    setSeq((s) => s + 2);
  };

  const newOrderKey = () => {
    const nextHex = Math.random().toString(16).slice(2, 8);
    setActiveKey(`idem_ord_${nextHex}`);
  };

  const resetAll = () => {
    setRedisStore([]);
    setLedger([]);
    setTraces([]);
    setBlockedCount(0);
    setReplayedCount(0);
    setSeq(1);
    setActiveKey('idem_ord_8e03a1');
  };

  const runChallenge = () => {
    if (chalStore === 'memory') {
      setChalResult({
        passed: false,
        title: 'INCIDENT FAILED — Double-Charge Across Pods',
        detail:
          'In-memory Map is not shared across replicas. Webhook #1 hits Pod A while Retry #2 hits Pod B — customer gets charged twice.',
      });
    } else if (chalStore === 'redis' && chalTtl === '60s') {
      setChalResult({
        passed: false,
        title: 'INCIDENT FAILED — Redis Eviction / Short TTL Breach',
        detail:
          'Midtrans retries delayed webhooks up to 24h, and Redis restarts wipe volatile keys. Without a 24h TTL + Postgres UNIQUE constraint, late retries debit twice.',
      });
    } else if (chalStore !== 'redis_pg') {
      setChalResult({
        passed: false,
        title: 'PARTIAL FAILURE — Single Point of Failure on Redis Restart',
        detail:
          'Redis SETNX handles fast bursts, but if Redis fails over mid-sale, you need a PostgreSQL UNIQUE(idempotency_key) constraint as the durable second layer.',
      });
    } else if (chalTtl !== '24h') {
      setChalResult({
        passed: false,
        title: 'PARTIAL FAILURE — TTL Too Short for Payment Gateway Retries',
        detail:
          'Payment gateways (Midtrans/Stripe) retry webhooks over hours. Keep idempotency records for at least 24 hours.',
      });
    } else if (chalReplay !== 'cached_200') {
      setChalResult({
        passed: false,
        title: 'RETRY STORM — Webhook Returning 500 Triggers Infinite Retries',
        detail:
          'Returning 500 on duplicate webhooks makes Midtrans keep retrying for 24h. Always return idempotent HTTP 200 with the cached settlement response.',
      });
    } else {
      setChalResult({
        passed: true,
        title: 'SURVIVED — Zero Double Charges Under 3x Flash Sale + Redis Failover',
        detail:
          'Two-layer guard (Redis SETNX fast-path + PostgreSQL UNIQUE durable safety net), 24h TTL, and idempotent HTTP 200 replay match production fintech best practice (used in Portal Bisnis Askrindo).',
      });
    }
  };

  return (
    <div className="space-y-4">
      {/* Mode Switcher + Controls */}
      <div className="rounded-2xl border border-[var(--sys-border)] bg-[var(--sys-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--sys-ok)]">
              <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Interactive Chaos Simulator · Payment Double-Charge Storm</span>
            </div>
            <h2 className="mt-0.5 text-base sm:text-lg font-semibold text-[var(--sys-ink)]">
              Break checkout with retries, then switch on Redis SETNX + Postgres UNIQUE
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-1">
            {(
              [
                { id: 'naive', label: 'Naive POST (OFF)' },
                { id: 'redis_setnx', label: 'Redis SETNX' },
                { id: 'two_layer', label: 'Two-Layer (Askrindo)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setMode(opt.id)}
                className={`h-8 rounded-lg px-2.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  mode === opt.id
                    ? opt.id === 'naive'
                      ? 'sys-badge-danger'
                      : 'sys-badge-ok'
                    : 'text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* Active Idempotency Key + Chaos Buttons */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
          <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
            <span className="text-[var(--sys-ink-subtle)]">Idempotency-Key:</span>
            <code className="rounded border border-[var(--sys-border-strong)] bg-[var(--sys-surface)] px-2 py-1 text-[11px] text-[var(--sys-info)]">
              {activeKey}
            </code>
            <button
              type="button"
              onClick={newOrderKey}
              className="h-7 rounded-md border border-[var(--sys-border)] bg-[var(--sys-surface)] px-2 text-[10px] text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)] cursor-pointer"
            >
              New Order UUID
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={fireSingle}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--sys-border-strong)] bg-[var(--sys-surface-elevated)] px-3 text-xs font-medium text-[var(--sys-ink)] hover:bg-[var(--sys-surface)] cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 text-[var(--sys-ok)]" aria-hidden="true" />
              Pay Rp 500k
            </button>
            <button
              type="button"
              onClick={fireDoubleClickBurst}
              className="sys-badge-danger inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold cursor-pointer"
            >
              <Flame className="h-3.5 w-3.5" aria-hidden="true" />
              Double-Click Burst (3×)
            </button>
            <button
              type="button"
              onClick={fireDropAndRetry}
              className="sys-badge-warn inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold cursor-pointer"
            >
              <Zap className="h-3.5 w-3.5" aria-hidden="true" />
              Drop Response + Retry
            </button>
            <button
              type="button"
              onClick={resetAll}
              aria-label="Reset idempotency simulation"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--sys-border)] bg-[var(--sys-surface)] text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Live Telemetry 2x2 / 4-col Strip */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
            <div className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">Total Billed</div>
            <div className="mt-1 font-mono text-base sm:text-lg font-bold text-[var(--sys-ink)] tabular-nums">
              Rp {totalBilledIdr.toLocaleString('id-ID')}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
            <div className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">Duplicate Charges</div>
            <div
              className={`mt-1 font-mono text-base sm:text-lg font-bold tabular-nums ${
                duplicateCharges > 0 ? 'text-[var(--sys-danger)]' : 'text-[var(--sys-ok)]'
              }`}
            >
              {duplicateCharges} {duplicateCharges > 0 ? 'INCIDENT!' : 'SAFE'}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
            <div className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">Cache Replays</div>
            <div className="mt-1 font-mono text-base sm:text-lg font-bold text-[var(--sys-info)] tabular-nums">
              {replayedCount}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
            <div className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">409 Locks Guarded</div>
            <div className="mt-1 font-mono text-base sm:text-lg font-bold text-[var(--sys-warn)] tabular-nums">
              {blockedCount}
            </div>
          </div>
        </div>

        {/* Live State Inspectors: Redis + Postgres */}
        <div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
          {/* Redis Inspector */}
          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase text-[var(--sys-info)]">
              <span className="inline-flex items-center gap-1.5">
                <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                Redis Idempotency Store
              </span>
              <span className="text-[10px] text-[var(--sys-ink-subtle)]">{redisStore.length} keys</span>
            </div>
            {redisStore.length === 0 ? (
              <div className="py-4 text-center font-mono text-[11px] text-[var(--sys-ink-subtle)]">
                {mode === 'naive' ? 'Bypassed in Naive mode (no SETNX guard)' : 'Empty — awaiting first request'}
              </div>
            ) : (
              <div className="max-h-36 space-y-1.5 overflow-y-auto">
                {redisStore.map((item) => (
                  <div
                    key={item.key}
                    className="flex items-center justify-between gap-2 rounded-lg border border-[var(--sys-border)] bg-[var(--sys-surface)] px-2.5 py-2 font-mono text-[10px]"
                  >
                    <span className="truncate text-[var(--sys-ink)]">{item.key}</span>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="sys-badge-ok rounded px-1.5 py-0.5 text-[9px] font-bold">
                        {item.state}
                      </span>
                      <span className="text-[var(--sys-ink-subtle)] tabular-nums">
                        hits:{item.hits} · TTL 24h
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Postgres Ledger Inspector */}
          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between font-mono text-[11px] font-bold uppercase text-[var(--sys-ok)]">
              <span className="inline-flex items-center gap-1.5">
                <Database className="h-3.5 w-3.5" aria-hidden="true" />
                PostgreSQL ledger_charges
              </span>
              <span className="text-[10px] text-[var(--sys-ink-subtle)]">{ledger.length} rows</span>
            </div>
            {ledger.length === 0 ? (
              <div className="py-4 text-center font-mono text-[11px] text-[var(--sys-ink-subtle)]">
                0 rows — fire a payment or burst to watch commits
              </div>
            ) : (
              <div className="max-h-36 space-y-1.5 overflow-y-auto">
                {ledger.map((row) => (
                  <div
                    key={row.txId}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 font-mono text-[10px] ${
                      row.duplicate
                        ? 'border-[var(--sys-danger-border)] bg-[var(--sys-danger-dim)]'
                        : 'border-[var(--sys-border)] bg-[var(--sys-surface)]'
                    }`}
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-bold text-[var(--sys-ink)]">{row.txId}</span>{' '}
                      <span className="text-[var(--sys-ink-muted)]">({row.source})</span>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span className="text-[var(--sys-ink)] tabular-nums">Rp 500k</span>
                      {row.duplicate && (
                        <span className="sys-badge-danger rounded px-1.5 py-0.5 text-[9px] font-bold">
                          DUP!
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* OpenTelemetry Trace Waterfall */}
        <TraceWaterfall traces={traces} />
      </div>

      {/* Incident Stress Challenge (Replaces Basic A/B/C/D Quiz) */}
      <div className="rounded-2xl border border-[var(--sys-border)] bg-[var(--sys-surface)] p-4 sm:p-5 space-y-4">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--sys-warn)]">
            Architecture Incident Challenge
          </span>
          <h3 className="mt-0.5 text-sm sm:text-base font-semibold text-[var(--sys-ink)]">
            Flash sale 3× load + Midtrans delivers duplicate webhook 40ms apart while Redis restarts. Pick the resilient config:
          </h3>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="space-y-1.5">
            <label className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">
              1. Lock &amp; Deduplication Store
            </label>
            <select
              value={chalStore}
              onChange={(e) => setChalStore(e.target.value as 'memory' | 'redis' | 'redis_pg')}
              className="h-10 w-full rounded-lg border border-[var(--sys-border)] bg-[var(--sys-bg)] px-3 text-xs text-[var(--sys-ink)]"
            >
              <option value="memory">In-Memory Map per Pod</option>
              <option value="redis">Redis SETNX Only</option>
              <option value="redis_pg">Redis SETNX + Postgres UNIQUE</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">
              2. Idempotency Key TTL
            </label>
            <select
              value={chalTtl}
              onChange={(e) => setChalTtl(e.target.value as '60s' | '24h')}
              className="h-10 w-full rounded-lg border border-[var(--sys-border)] bg-[var(--sys-bg)] px-3 text-xs text-[var(--sys-ink)]"
            >
              <option value="60s">60 Seconds</option>
              <option value="24h">24 Hours</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">
              3. Duplicate Webhook Status
            </label>
            <select
              value={chalReplay}
              onChange={(e) => setChalReplay(e.target.value as 'error' | 'cached_200')}
              className="h-10 w-full rounded-lg border border-[var(--sys-border)] bg-[var(--sys-bg)] px-3 text-xs text-[var(--sys-ink)]"
            >
              <option value="error">Return HTTP 500 Error</option>
              <option value="cached_200">Return Cached HTTP 200 OK</option>
            </select>
          </div>
        </div>

        <button
          type="button"
          onClick={runChallenge}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--sys-ink)] px-4 text-xs font-semibold text-[var(--sys-bg)] hover:opacity-90 cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Run 10s Flash-Sale Stress Test
        </button>

        {chalResult && (
          <div
            className={`rounded-xl border p-3.5 text-xs ${
              chalResult.passed
                ? 'border-[var(--sys-ok-border)] bg-[var(--sys-ok-dim)]'
                : 'border-[var(--sys-danger-border)] bg-[var(--sys-danger-dim)]'
            }`}
          >
            <div
              className={`flex items-center gap-1.5 font-mono text-[11px] font-bold ${
                chalResult.passed ? 'text-[var(--sys-ok)]' : 'text-[var(--sys-danger)]'
              }`}
            >
              {chalResult.passed ? (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              ) : (
                <ShieldAlert className="h-4 w-4" aria-hidden="true" />
              )}
              <span>{chalResult.title}</span>
            </div>
            <p className="mt-1 leading-relaxed text-[var(--sys-ink)]">{chalResult.detail}</p>
          </div>
        )}
      </div>
    </div>
  );
}
