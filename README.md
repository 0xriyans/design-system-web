# Backend Systems & Chaos Lab (`design-system.riyans.tech`)

Interactive Backend System Design Workbench powered by all 20 runnable engineering labs from [`0xriyans/design-system`](https://github.com/0xriyans/design-system).

## Highlights

- **Interactive Unicorn Architecture Map (`/`)**: 20-node 4-layer distributed system topology blueprint with highlighted dependency paths and live failure-mode telemetry.
- **4 Live Chaos Simulators (`/[slug]`)**:
  - `01` **Race Condition & Locking** (`/race-condition`) — 8-buyer flash-sale concurrency storm (`Naive` vs `@Version` vs `SELECT ... FOR UPDATE`).
  - `04` **Idempotency Keys** (`/idempotency`) — Double-click webhook bursts with live Redis SETNX & PostgreSQL `ledger_charges` inspectors + OpenTelemetry trace waterfall.
  - `07` **Rate Limiter** (`/rate-limiter`) — Live Token Bucket refill engine, CPU saturation meter, and `429 Retry-After` enforcement.
  - `13` **Circuit Breaker** (`/circuit-breaker`) — Resilience4j 3-state FSM (`CLOSED` → `OPEN` → `HALF_OPEN`), kill switch, and fail-fast fallback monitoring.
- **3-Mode Engineering Workbench**: Chaos Simulator / Failure Explorer · Architecture Brief (auto-injected inline Glossary Tooltips, Pros/Cons & ELI5 analogies) · Build-Time Shiki Source Code Explorer (100 real Java 21, Spring Boot, Node.js, Protobuf, GraphQL, Docker & k6 files).

## Commands

```bash
npm install
npm run sync:systems   # Re-sync from local 0xriyans/design-system (optional, set DESIGN_SYSTEM_DIR)
npm run dev            # Local dev server
npm run build          # Static production build (21 pages + sitemap)
```

Built with **Astro**, **React 19**, **Tailwind CSS v4**, and **Shiki**. Part of [riyans.tech](https://riyans.tech).
