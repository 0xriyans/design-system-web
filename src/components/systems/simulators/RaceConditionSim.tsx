import React, { useState } from 'react';
import { AlertTriangle, CheckCircle2, Database, Lock, Play, RotateCcw, ShieldAlert, ShieldCheck } from 'lucide-react';
import { TraceWaterfall, type RequestTrace } from './TraceWaterfall';

type LockStrategy = 'naive' | 'optimistic' | 'pessimistic';

interface BuyerAttempt {
  buyer: string;
  outcome: 'CONFIRMED' | 'CONFLICT_409' | 'SOLD_OUT_410';
  stockRead: number;
  stockWritten: number | null;
  waitMs: number;
}

export function RaceConditionSim() {
  const [strategy, setStrategy] = useState<LockStrategy>('naive');
  const [stock, setStock] = useState(1);
  const [version, setVersion] = useState(1);
  const [confirmed, setConfirmed] = useState(0);
  const [rejected, setRejected] = useState(0);
  const [attempts, setAttempts] = useState<BuyerAttempt[]>([]);
  const [traces, setTraces] = useState<RequestTrace[]>([]);
  const [seq, setSeq] = useState(1);

  // Challenge
  const [chalLock, setChalLock] = useState<'none' | 'optimistic' | 'pessimistic'>('optimistic');
  const [chalContention, setChalContention] = useState<'low' | 'extreme'>('extreme');
  const [chalVerdict, setChalVerdict] = useState<{ passed: boolean; title: string; detail: string } | null>(null);

  const oversold = stock < 0 ? Math.abs(stock) : 0;

  const runBurst = (buyerCount: number) => {
    let curStock = stock;
    let curVersion = version;
    const newAttempts: BuyerAttempt[] = [];
    const newTraces: RequestTrace[] = [];
    let addOk = 0;
    let addRej = 0;

    if (strategy === 'naive') {
      // All concurrent threads read the SAME stale stock before any commit!
      const staleStock = curStock;
      for (let i = 0; i < buyerCount; i++) {
        const buyer = `Buyer #${seq + i}`;
        if (staleStock > 0) {
          curStock -= 1;
          addOk += 1;
          newAttempts.push({
            buyer,
            outcome: 'CONFIRMED',
            stockRead: staleStock,
            stockWritten: curStock,
            waitMs: 18 + i * 2,
          });
          newTraces.unshift({
            id: `rc-${seq + i}`,
            method: 'POST',
            path: '/api/flash-sale/buy',
            status: 200,
            statusLabel: curStock < 0 ? 'OVERSOLD!' : 'OK',
            totalMs: 28 + i * 3,
            tone: curStock < 0 ? 'danger' : 'ok',
            headers: { 'X-Lock': 'NONE', 'X-Stale-Read': `stock=${staleStock}` },
            spans: [
              { service: 'Postgres', op: `SELECT stock -> ${staleStock}`, startMs: 0, durationMs: 8, tone: 'warn' },
              {
                service: 'Postgres',
                op: `UPDATE stock = ${curStock}`,
                startMs: 10,
                durationMs: 18,
                tone: curStock < 0 ? 'danger' : 'ok',
              },
            ],
            note:
              curStock < 0
                ? `RACE CONDITION: ${buyer} read stale stock=${staleStock} and drove DB stock to ${curStock}!`
                : `${buyer} purchased last item (stock=${curStock}).`,
          });
        } else {
          addRej += 1;
          newAttempts.push({ buyer, outcome: 'SOLD_OUT_410', stockRead: staleStock, stockWritten: null, waitMs: 9 });
        }
      }
    } else if (strategy === 'optimistic') {
      const readVer = curVersion;
      const readStock = curStock;
      for (let i = 0; i < buyerCount; i++) {
        const buyer = `Buyer #${seq + i}`;
        if (readStock <= 0) {
          addRej += 1;
          newAttempts.push({ buyer, outcome: 'SOLD_OUT_410', stockRead: readStock, stockWritten: null, waitMs: 8 });
        } else if (i === 0) {
          curStock -= 1;
          curVersion += 1;
          addOk += 1;
          newAttempts.push({
            buyer,
            outcome: 'CONFIRMED',
            stockRead: readStock,
            stockWritten: curStock,
            waitMs: 22,
          });
          newTraces.unshift({
            id: `rc-${seq + i}`,
            method: 'POST',
            path: '/api/flash-sale/buy',
            status: 200,
            statusLabel: 'COMMITTED (v+1)',
            totalMs: 22,
            tone: 'ok',
            headers: { 'X-Lock': 'Optimistic @Version', 'X-Version': `${readVer} -> ${curVersion}` },
            spans: [
              { service: 'Postgres', op: `SELECT stock, version=${readVer}`, startMs: 0, durationMs: 6, tone: 'info' },
              { service: 'Postgres', op: `UPDATE ... WHERE version=${readVer} (1 row)`, startMs: 6, durationMs: 16, tone: 'ok' },
            ],
            note: `${buyer} won CAS update (version ${readVer} -> ${curVersion}).`,
          });
        } else {
          addRej += 1;
          newAttempts.push({ buyer, outcome: 'CONFLICT_409', stockRead: readStock, stockWritten: null, waitMs: 14 });
          if (i === buyerCount - 1) {
            newTraces.unshift({
              id: `rc-${seq + i}`,
              method: 'POST',
              path: '/api/flash-sale/buy',
              status: 409,
              statusLabel: 'OPTIMISTIC LOCK FAIL',
              totalMs: 14,
              tone: 'warn',
              headers: { 'X-Lock': 'Optimistic @Version', 'X-Rows-Updated': '0' },
              spans: [
                { service: 'Postgres', op: `SELECT version=${readVer}`, startMs: 0, durationMs: 5, tone: 'info' },
                { service: 'Postgres', op: `UPDATE ... WHERE version=${readVer} (0 rows!)`, startMs: 5, durationMs: 9, tone: 'warn' },
              ],
              note: `${buyer} rejected safely (409 OptimisticLockException) — 0 oversold.`,
            });
          }
        }
      }
    } else {
      // Pessimistic SELECT ... FOR UPDATE serializes every buyer cleanly
      for (let i = 0; i < buyerCount; i++) {
        const buyer = `Buyer #${seq + i}`;
        const queueWait = i * 18;
        if (curStock > 0) {
          curStock -= 1;
          curVersion += 1;
          addOk += 1;
          newAttempts.push({
            buyer,
            outcome: 'CONFIRMED',
            stockRead: curStock + 1,
            stockWritten: curStock,
            waitMs: queueWait + 20,
          });
          newTraces.unshift({
            id: `rc-${seq + i}`,
            method: 'POST',
            path: '/api/flash-sale/buy',
            status: 200,
            statusLabel: 'SERIALIZED OK',
            totalMs: queueWait + 20,
            tone: 'ok',
            headers: { 'X-Lock': 'SELECT ... FOR UPDATE', 'X-Stock-After': String(curStock) },
            spans: [
              { service: 'Postgres', op: 'SELECT ... FOR UPDATE (row lock)', startMs: 0, durationMs: 8, tone: 'info' },
              { service: 'Postgres', op: `UPDATE stock = ${curStock} + COMMIT`, startMs: 8, durationMs: 12, tone: 'ok' },
            ],
            note: `${buyer} acquired exclusive row lock, decremented stock to ${curStock}, released lock.`,
          });
        } else {
          addRej += 1;
          newAttempts.push({
            buyer,
            outcome: 'SOLD_OUT_410',
            stockRead: 0,
            stockWritten: null,
            waitMs: queueWait + 10,
          });
          if (i === buyerCount - 1) {
            newTraces.unshift({
              id: `rc-${seq + i}`,
              method: 'POST',
              path: '/api/flash-sale/buy',
              status: 410,
              statusLabel: 'SOLD OUT (SAFE)',
              totalMs: queueWait + 10,
              tone: 'ok',
              headers: { 'X-Lock': 'SELECT ... FOR UPDATE', 'X-Stock-After': '0' },
              spans: [
                { service: 'Lock Queue', op: 'waited for TX commit', startMs: 0, durationMs: queueWait, tone: 'warn' },
                { service: 'Postgres', op: 'FOR UPDATE -> stock=0 -> ROLLBACK', startMs: queueWait, durationMs: 10, tone: 'ok' },
              ],
              note: `${buyer} read fresh stock=0 after lock release — cleanly returned 410 Sold Out.`,
            });
          }
        }
      }
    }

    setStock(curStock);
    setVersion(curVersion);
    setConfirmed((c) => c + addOk);
    setRejected((r) => r + addRej);
    setAttempts((prev) => [...newAttempts.reverse(), ...prev].slice(0, 12));
    setTraces((prev) => [...newTraces, ...prev].slice(0, 10));
    setSeq((s) => s + buyerCount);
  };

  const reset = (initialStock = 1) => {
    setStock(initialStock);
    setVersion(1);
    setConfirmed(0);
    setRejected(0);
    setAttempts([]);
    setTraces([]);
    setSeq(1);
  };

  const runChallenge = () => {
    if (chalLock === 'none') {
      setChalVerdict({
        passed: false,
        title: 'FAILED — Negative Inventory (-47 Oversold)',
        detail:
          'Without database locking, 50 concurrent k6 VUs all read stock > 0 simultaneously and oversell your warehouse.',
      });
    } else if (chalContention === 'extreme' && chalLock === 'optimistic') {
      setChalVerdict({
        passed: false,
        title: 'DEGRADED — 94% Retry Storm Under Extreme Contention',
        detail:
          'Optimistic locking (@Version) shines on low contention, but during a hot-row flash sale (1000 VUs on 1 SKU) 94% of requests throw OptimisticLockException and burn CPU retrying. Use Pessimistic Locking (SELECT ... FOR UPDATE) or Redis atomic DECR.',
      });
    } else {
      setChalVerdict({
        passed: true,
        title: 'SURVIVED — Zero Overselling with Optimal Throughput',
        detail:
          chalLock === 'pessimistic'
            ? 'Pessimistic row locking (SELECT ... FOR UPDATE) guarantees strict serialization on hot SKUs with zero wasted retries.'
            : 'Optimistic locking (@Version) achieves zero lock wait on low-contention edits while guaranteeing ACID integrity.',
      });
    }
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-[var(--sys-border)] bg-[var(--sys-surface)] p-4 sm:p-5 space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--sys-ok)]">
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Interactive Chaos Simulator · Flash Sale Race Condition</span>
            </div>
            <h2 className="mt-0.5 text-base sm:text-lg font-semibold text-[var(--sys-ink)]">
              Fire 8 simultaneous buyers at 1 remaining item — compare Naive vs @Version vs FOR UPDATE
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-1">
            {(
              [
                { id: 'naive', label: 'Naive (No Lock)' },
                { id: 'optimistic', label: 'Optimistic (@Version)' },
                { id: 'pessimistic', label: 'Pessimistic (FOR UPDATE)' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => {
                  setStrategy(opt.id);
                  reset(1);
                }}
                className={`h-8 rounded-lg px-2.5 font-mono text-[11px] font-semibold transition-colors cursor-pointer ${
                  strategy === opt.id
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

        {/* Action Bar */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
          <div className="flex items-center gap-2 font-mono text-xs">
            <Database className="h-4 w-4 text-[var(--sys-info)]" aria-hidden="true" />
            <span className="text-[var(--sys-ink-muted)]">SKU:</span>
            <span className="font-bold text-[var(--sys-ink)]">LIMITED-DROP-01</span>
            <span className="rounded border border-[var(--sys-border)] bg-[var(--sys-surface)] px-2 py-0.5 text-[10px] text-[var(--sys-ink-muted)]">
              version={version}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => runBurst(1)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--sys-border-strong)] bg-[var(--sys-surface-elevated)] px-3 text-xs font-medium text-[var(--sys-ink)] cursor-pointer"
            >
              <Play className="h-3.5 w-3.5 text-[var(--sys-ok)]" aria-hidden="true" />
              1 Buyer
            </button>
            <button
              type="button"
              onClick={() => runBurst(8)}
              className="sys-badge-danger inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold cursor-pointer"
            >
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              Flash Sale Burst (8 Concurrent)
            </button>
            <button
              type="button"
              onClick={() => reset(1)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[var(--sys-border)] bg-[var(--sys-surface)] px-3 text-xs text-[var(--sys-ink-muted)] hover:text-[var(--sys-ink)] cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Restock (1)
            </button>
          </div>
        </div>

        {/* Live Telemetry */}
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
            <div className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">Postgres Stock</div>
            <div
              className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                stock < 0 ? 'text-[var(--sys-danger)]' : 'text-[var(--sys-ink)]'
              }`}
            >
              {stock}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
            <div className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">Oversold Corruption</div>
            <div
              className={`mt-1 font-mono text-xl font-bold tabular-nums ${
                oversold > 0 ? 'text-[var(--sys-danger)]' : 'text-[var(--sys-ok)]'
              }`}
            >
              {oversold > 0 ? `-${oversold} BREACH` : '0 SAFE'}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
            <div className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">Orders Confirmed</div>
            <div className="mt-1 font-mono text-xl font-bold text-[var(--sys-info)] tabular-nums">
              {confirmed}
            </div>
          </div>
          <div className="rounded-xl border border-[var(--sys-border)] bg-[var(--sys-bg)] p-3">
            <div className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">Safely Rejected</div>
            <div className="mt-1 font-mono text-xl font-bold text-[var(--sys-warn)] tabular-nums">
              {rejected}
            </div>
          </div>
        </div>

        {/* Live Buyer Outcome Grid */}
        {attempts.length > 0 && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {attempts.slice(0, 8).map((a) => (
              <div
                key={a.buyer}
                className={`rounded-lg border p-2.5 font-mono text-[10px] ${
                  a.outcome === 'CONFIRMED' && (a.stockWritten ?? 0) < 0
                    ? 'border-[var(--sys-danger-border)] bg-[var(--sys-danger-dim)]'
                    : a.outcome === 'CONFIRMED'
                    ? 'border-[var(--sys-ok-border)] bg-[var(--sys-ok-dim)]'
                    : 'border-[var(--sys-border)] bg-[var(--sys-bg)]'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[var(--sys-ink)]">{a.buyer}</span>
                  <span className="text-[var(--sys-ink-subtle)] tabular-nums">{a.waitMs}ms</span>
                </div>
                <div className="mt-1 text-[var(--sys-ink-muted)]">
                  {a.outcome === 'CONFIRMED'
                    ? `wrote stock=${a.stockWritten}`
                    : a.outcome === 'CONFLICT_409'
                    ? '409 @Version conflict'
                    : '410 Sold Out'}
                </div>
              </div>
            ))}
          </div>
        )}

        <TraceWaterfall traces={traces} />
      </div>

      {/* Challenge */}
      <div className="rounded-2xl border border-[var(--sys-border)] bg-[var(--sys-surface)] p-4 sm:p-5 space-y-4">
        <div>
          <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-[var(--sys-warn)]">
            Architecture Incident Challenge
          </span>
          <h3 className="mt-0.5 text-sm sm:text-base font-semibold text-[var(--sys-ink)]">
            Choose the right locking strategy for your workload contention level:
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">
              Traffic Contention Profile
            </label>
            <select
              value={chalContention}
              onChange={(e) => setChalContention(e.target.value as 'low' | 'extreme')}
              className="h-10 w-full rounded-lg border border-[var(--sys-border)] bg-[var(--sys-bg)] px-3 text-xs text-[var(--sys-ink)]"
            >
              <option value="extreme">Extreme Hot-Row Flash Sale (1000 VUs on 1 SKU)</option>
              <option value="low">Low-Contention Profile / Document Edits</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <label className="font-mono text-[10px] uppercase text-[var(--sys-ink-subtle)]">
              Database Locking Strategy
            </label>
            <select
              value={chalLock}
              onChange={(e) => setChalLock(e.target.value as 'none' | 'optimistic' | 'pessimistic')}
              className="h-10 w-full rounded-lg border border-[var(--sys-border)] bg-[var(--sys-bg)] px-3 text-xs text-[var(--sys-ink)]"
            >
              <option value="none">No Lock (Standard JPA save)</option>
              <option value="optimistic">Optimistic Lock (@Version CAS)</option>
              <option value="pessimistic">Pessimistic Lock (SELECT ... FOR UPDATE)</option>
            </select>
          </div>
        </div>
        <button
          type="button"
          onClick={runChallenge}
          className="inline-flex h-10 items-center gap-2 rounded-xl bg-[var(--sys-ink)] px-4 text-xs font-semibold text-[var(--sys-bg)] hover:opacity-90 cursor-pointer"
        >
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
          Run k6 Concurrency Test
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
