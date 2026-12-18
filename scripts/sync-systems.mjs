import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const SOURCE_REPO =
  process.env.DESIGN_SYSTEM_DIR || 'd:\\PLAYGROUND\\Coding\\design system';
const SECOND_BRAIN_DIR = path.join(SOURCE_REPO, '00-second-brain');
const OUT_FILE = path.join(ROOT, 'src', 'data', 'systems-generated.json');
const GITHUB_BASE = 'https://github.com/0xriyans/design-system';

const LAB_CATALOG = [
  {
    num: '01',
    slug: 'race-condition',
    folder: '01-race-condition',
    pillar: 'concurrency',
    shortTitle: 'Race Condition & Locking',
    mapNode: { x: 640, y: 292, layer: 'Core Domain & Locks', tag: 'SELECT FOR UPDATE' },
    hasChaosSim: true,
    productionProof: {
      company: 'PT Asuransi Kredit Indonesia (Askrindo)',
      project: 'Portal Bisnis Askrindo',
      impact: 'Zero double-booking & payment race conditions across 6 general insurance lines',
      detail:
        'Combined Redis distributed mutex (SET lock:pay:{order_id} NX EX 30) with PostgreSQL pessimistic row locking (SELECT ... FOR UPDATE) to serialize concurrent Midtrans callbacks safely.',
    },
    topologyNodes: ['Flash Buyers (10x)', 'Spring Boot API', 'Pessimistic Row Lock', 'PostgreSQL Stock'],
  },
  {
    num: '02',
    slug: 'virtual-waiting-room',
    folder: '02-virtual-waiting-room',
    pillar: 'resilience',
    shortTitle: 'Virtual Waiting Room',
    mapNode: { x: 250, y: 118, layer: 'Edge & Traffic', tag: 'Redis FIFO Queue' },
    hasChaosSim: false,
    topologyNodes: ['100k Flash Users', 'Node.js Edge Gate', 'Redis Sorted Queue', 'Origin Checkout'],
  },
  {
    num: '03',
    slug: 'saga-pattern',
    folder: '03-saga-pattern',
    pillar: 'distributed',
    shortTitle: 'Saga Pattern',
    mapNode: { x: 455, y: 214, layer: 'Core Domain & Locks', tag: 'Compensating TX' },
    hasChaosSim: false,
    topologyNodes: ['Order Orchestrator', 'Payment Service', 'Inventory Service', 'Compensating Rollback'],
  },
  {
    num: '04',
    slug: 'idempotency',
    folder: '04-idempotency',
    pillar: 'concurrency',
    shortTitle: 'Idempotency Keys',
    mapNode: { x: 640, y: 214, layer: 'Core Domain & Locks', tag: 'Redis SETNX' },
    hasChaosSim: true,
    productionProof: {
      company: 'PT Asuransi Kredit Indonesia (Askrindo)',
      project: 'Portal Bisnis Askrindo — Midtrans Webhooks',
      impact: 'Idempotent HTTP 200 reconciliation with zero duplicate ledger debits',
      detail:
        'Guarded Midtrans settlement notifications using Redis atomic SETNX lock plus state-transition idempotency checks so network retries and duplicate webhooks never double-charge or double-issue policies.',
    },
    topologyNodes: ['Client (Retry Burst)', 'Payment API', 'Redis SETNX Store', 'PostgreSQL Ledger'],
  },
  {
    num: '05',
    slug: 'cqrs-pattern',
    folder: '05-cqrs-pattern',
    pillar: 'distributed',
    shortTitle: 'CQRS Pattern',
    mapNode: { x: 260, y: 378, layer: 'Event Mesh & Data', tag: 'Write PG / Read Redis' },
    hasChaosSim: false,
    topologyNodes: ['Command / Query API', 'PostgreSQL Write Model', 'Async Sync Projector', 'Redis Read Model'],
  },
  {
    num: '06',
    slug: 'async-worker',
    folder: '06-async-worker',
    pillar: 'distributed',
    shortTitle: 'Async Workers & RabbitMQ',
    mapNode: { x: 455, y: 378, layer: 'Event Mesh & Data', tag: 'RabbitMQ Broker' },
    hasChaosSim: false,
    productionProof: {
      company: 'Prudential Indonesia',
      project: 'Pruhub Real-Time Withdrawals',
      impact: '2 business days -> real-time execution with zero-loss Kafka manual offset commit',
      detail:
        'Decoupled heavy policy settlement & notification workflows from synchronous HTTP paths using zero-loss message broker commits and resilient background workers.',
    },
    topologyNodes: ['API Producer (202)', 'RabbitMQ Exchange', 'Worker Pool', 'Retry / DLQ'],
  },
  {
    num: '07',
    slug: 'rate-limiter',
    folder: '07-rate-limiter',
    pillar: 'resilience',
    shortTitle: 'Rate Limiter (Token Bucket)',
    mapNode: { x: 80, y: 118, layer: 'Edge & Traffic', tag: 'Bucket4j / 429' },
    hasChaosSim: true,
    productionProof: {
      company: 'PT XL Axiata',
      project: 'High-Throughput Telecom APIs',
      impact: 'Protected core subscriber APIs under burst loads profiled with k6',
      detail:
        'Enforced burst-tolerant traffic shaping and exponential backoff retry policies on subscriber quota & package APIs serving millions of mobile users.',
    },
    topologyNodes: ['Traffic Burst / Bots', 'API Gateway', 'Token Bucket Store', 'Protected Origin'],
  },
  {
    num: '08',
    slug: 'caching-strategies',
    folder: '08-caching-strategies',
    pillar: 'resilience',
    shortTitle: 'Caching & Stampede Guard',
    mapNode: { x: 455, y: 118, layer: 'Edge & Traffic', tag: 'Cache-Aside + Mutex' },
    hasChaosSim: false,
    productionProof: {
      company: 'PT XL Axiata',
      project: 'Info Quota Live Stream Caching',
      impact: 'Prevented hot-key DB exhaustion during peak quota check bursts',
      detail:
        'Applied cache-aside with per-key mutex recomputation so expired popular keys trigger a single origin fetch instead of a 1,000-query database stampede.',
    },
    topologyNodes: ['Concurrent Readers', 'Cache-Aside Layer', 'Redis Singleflight Lock', 'PostgreSQL Origin'],
  },
  {
    num: '09',
    slug: 'database-sharding',
    folder: '09-database-sharding',
    pillar: 'concurrency',
    shortTitle: 'Database Sharding',
    mapNode: { x: 825, y: 378, layer: 'Event Mesh & Data', tag: 'Horizontal Partitions' },
    hasChaosSim: false,
    topologyNodes: ['Shard Router (Hash)', 'Shard 0 (Postgres A)', 'Shard 1 (Postgres B)', 'Rebalance Strategy'],
  },
  {
    num: '10',
    slug: 'event-sourcing',
    folder: '10-event-sourcing',
    pillar: 'distributed',
    shortTitle: 'Event Sourcing',
    mapNode: { x: 640, y: 378, layer: 'Event Mesh & Data', tag: 'Immutable Event Log' },
    hasChaosSim: false,
    productionProof: {
      company: 'Prudential Indonesia',
      project: 'Pruhub ACID Audit Ledger',
      impact: 'Deterministic replayable financial withdrawal ledger with zero silent overwrites',
      detail:
        'Persisted every state mutation as an append-only ledger entry enabling full regulatory audit trails and exact point-in-time balance reconstruction.',
    },
    topologyNodes: ['Domain Command', 'Append-Only Event Store', 'Event Replay Engine', 'Materialized State'],
  },
  {
    num: '11',
    slug: 'realtime-websockets',
    folder: '11-realtime-websockets',
    pillar: 'realtime',
    shortTitle: 'WebSockets + Redis Pub/Sub',
    mapNode: { x: 260, y: 468, layer: 'Realtime Push', tag: 'Horizontal Fan-Out' },
    hasChaosSim: false,
    topologyNodes: ['WS Node A & B', 'Redis Pub/Sub Bus', 'Presence Registry', 'Connected Clients'],
  },
  {
    num: '12',
    slug: 'jwt-oauth2',
    folder: '12-jwt-oauth2',
    pillar: 'realtime',
    shortTitle: 'JWT & OAuth2 Auth Server',
    mapNode: { x: 250, y: 214, layer: 'API & Auth', tag: 'Stateless RSA JWT' },
    hasChaosSim: false,
    productionProof: {
      company: 'PT MSIG Life Indonesia',
      project: 'Fortify & Andromeda Gateway Auth',
      impact: 'Centralized OAuth2/JWT verification across Spring Cloud Eureka & Zuul services',
      detail:
        'Issued short-lived asymmetric JWT tokens validated locally at the edge gateway without hammering an auth database on every microservice hop.',
    },
    topologyNodes: ['Client Login', 'Central Auth Server', 'Signed JWT Claims', 'Resource Microservices'],
  },
  {
    num: '13',
    slug: 'circuit-breaker',
    folder: '13-circuit-breaker',
    pillar: 'resilience',
    shortTitle: 'Circuit Breaker',
    mapNode: { x: 825, y: 214, layer: 'Core Domain & Locks', tag: 'Resilience4j FSM' },
    hasChaosSim: true,
    productionProof: {
      company: 'PT XL Axiata',
      project: 'Microservices Modernization (SOAR -> Spring Cloud)',
      impact: 'Contained downstream telco partner timeouts without thread-pool exhaustion',
      detail:
        'Wrapped brittle legacy partner integrations in fail-fast circuit breakers with controlled half-open recovery probes and graceful fallback responses.',
    },
    topologyNodes: ['Checkout Service', 'Resilience4j Breaker', 'Fallback Handler', 'Slow 3rd-Party API'],
  },
  {
    num: '14',
    slug: 'grpc-microservices',
    folder: '14-grpc-microservices',
    pillar: 'distributed',
    shortTitle: 'gRPC & Protobuf Mesh',
    mapNode: { x: 455, y: 292, layer: 'Core Domain & Locks', tag: 'HTTP/2 Binary RPC' },
    hasChaosSim: false,
    topologyNodes: ['Order Service', 'Protobuf Contract', 'HTTP/2 gRPC Channel', 'Payment & Inventory'],
  },
  {
    num: '15',
    slug: 'graphql-bff',
    folder: '15-graphql-bff',
    pillar: 'realtime',
    shortTitle: 'GraphQL BFF',
    mapNode: { x: 80, y: 214, layer: 'API & Auth', tag: 'Schema Aggregation' },
    hasChaosSim: false,
    topologyNodes: ['Web & Mobile Clients', 'GraphQL BFF Layer', 'DataLoader Batching', 'Downstream REST APIs'],
  },
  {
    num: '16',
    slug: 'distributed-lock',
    folder: '16-distributed-lock',
    pillar: 'concurrency',
    shortTitle: 'Distributed Lock (Redlock)',
    mapNode: { x: 825, y: 292, layer: 'Core Domain & Locks', tag: 'Multi-Node Mutex' },
    hasChaosSim: false,
    topologyNodes: ['Cron Replicas (3x)', 'Redis Quorum Lock', 'Fencing Token', 'Single-Run Job'],
  },
  {
    num: '17',
    slug: 'geospatial-search',
    folder: '17-geospatial-search',
    pillar: 'realtime',
    shortTitle: 'Geospatial Search (Redis GEO)',
    mapNode: { x: 80, y: 378, layer: 'Event Mesh & Data', tag: 'Geohash Radius' },
    hasChaosSim: false,
    topologyNodes: ['Rider GPS Ping', 'GEOADD Index', 'GEOSEARCH 5km', 'Nearest Driver Match'],
  },
  {
    num: '18',
    slug: 'outbox-pattern',
    folder: '18-outbox-pattern',
    pillar: 'concurrency',
    shortTitle: 'Transactional Outbox',
    mapNode: { x: 80, y: 292, layer: 'Core Domain & Locks', tag: 'Atomic DB + Kafka' },
    hasChaosSim: false,
    productionProof: {
      company: 'Prudential Indonesia',
      project: 'Pruhub Zero-Loss Event Dispatch',
      impact: 'Eliminated dual-write drift between PostgreSQL ledger and Kafka event stream',
      detail:
        'Persisted domain state and outbound event records inside one ACID transaction before relay publication, preventing lost events on broker hiccups.',
    },
    topologyNodes: ['Single ACID TX', 'Domain + Outbox Table', 'Outbox Relay Poller', 'Kafka Topic'],
  },
  {
    num: '19',
    slug: 'server-sent-events',
    folder: '19-server-sent-events',
    pillar: 'realtime',
    shortTitle: 'Server-Sent Events (SSE)',
    mapNode: { x: 540, y: 468, layer: 'Realtime Push', tag: 'HTTP/1.1+ Stream' },
    hasChaosSim: false,
    topologyNodes: ['Event Producer', 'SSE Stream Endpoint', 'Last-Event-ID Replay', 'Browser EventSource'],
  },
  {
    num: '20',
    slug: 'bloom-filters',
    folder: '20-bloom-filters',
    pillar: 'resilience',
    shortTitle: 'Bloom Filters',
    mapNode: { x: 640, y: 118, layer: 'Edge & Traffic', tag: 'Anti-Penetration' },
    hasChaosSim: false,
    topologyNodes: ['Non-Existent Key Flood', 'RedisBloom Bitset', 'Fast Reject (0 DB Hit)', 'Cache + Postgres'],
  },
];

const BY_NUM = Object.fromEntries(LAB_CATALOG.map((l) => [l.num, l]));

function stripEmojis(str) {
  return str
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanObsidianText(md) {
  let out = md.replace(/\r\n/g, '\n');

  // Remove local file:/// links with parenthetical label: · ([Local Code](file:///...))
  out = out.replace(/\s*·?\s*\(\[[^\]]*\]\(file:\/\/\/[^)]+\)\)/gi, '');
  // Remove standalone local workspace path bullets
  out = out.replace(/^- \*\*[^*]*Local Workspace Path:\*\*.*$/gim, '');
  out = out.replace(/^- \*\*Codebase Repository:\*\*.*$/gim, '');
  // Replace local Windows paths inside cd commands with repo-relative paths
  out = out.replace(/cd\s+"?d:\\PLAYGROUND\\Coding\\design system\\([^"\n]+)"?/gi, 'cd $1');

  // Convert Obsidian [[WikiLinks]] to web routes
  out = out.replace(/\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g, (_, target, alias) => {
    const label = (alias || target).trim();
    const numMatch = target.match(/^(\d{2})_/);
    if (numMatch && BY_NUM[numMatch[1]]) {
      const lab = BY_NUM[numMatch[1]];
      return `[${stripEmojis(label)}](/systems/${lab.slug})`;
    }
    if (/glossary/i.test(target)) return `[System Design Glossary](/systems#glossary)`;
    if (/moc|roadmap/i.test(target)) return `[Architecture Map](/systems)`;
    return label;
  });

  // Clean remaining file:/// markdown links to plain text
  out = out.replace(/\[([^\]]+)\]\(file:\/\/\/[^)]+\)/gi, '$1');

  return out.trim();
}

function parseFrontmatter(raw) {
  const m = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!m) return { tags: [], aliases: [], body: raw };
  const fm = m[1];
  const body = m[2];
  const tags = [];
  const aliases = [];

  const tagsInline = fm.match(/^tags:\s*\[([^\]]+)\]/m);
  if (tagsInline) {
    tags.push(...tagsInline[1].split(',').map((s) => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean));
  } else {
    const tagsBlock = fm.match(/^tags:\s*\n((?:\s+-\s+.+\n?)+)/m);
    if (tagsBlock) {
      for (const line of tagsBlock[1].split('\n')) {
        const lm = line.match(/^\s+-\s+(.+)$/);
        if (lm) tags.push(lm[1].trim().replace(/^["']|["']$/g, ''));
      }
    }
  }

  const aliasesBlock = fm.match(/^aliases:\s*\n((?:\s+-\s+.+\n?)+)/m);
  if (aliasesBlock) {
    for (const line of aliasesBlock[1].split('\n')) {
      const lm = line.match(/^\s+-\s+(.+)$/);
      if (lm) aliases.push(lm[1].trim().replace(/^["']|["']$/g, ''));
    }
  }

  return { tags, aliases, body };
}

function extractSection(body, headingRegex) {
  const lines = body.split('\n');
  let start = -1;
  let startLevel = 2;
  for (let i = 0; i < lines.length; i++) {
    const hm = lines[i].match(/^(#{2,3})\s+(.+)$/);
    if (hm && headingRegex.test(hm[2])) {
      start = i + 1;
      startLevel = hm[1].length;
      break;
    }
  }
  if (start === -1) return '';
  const collected = [];
  for (let i = start; i < lines.length; i++) {
    const hm = lines[i].match(/^(#{1,3})\s+/);
    if (hm && hm[1].length <= startLevel) break;
    collected.push(lines[i]);
  }
  return collected.join('\n').trim();
}

function extractBullets(section) {
  const out = [];
  for (const line of section.split('\n')) {
    const m = line.match(/^\s*[-*]\s+(.+)$/);
    if (m) out.push(cleanObsidianText(m[1]));
  }
  return out;
}

function stripInlineMarkdown(str) {
  return String(str || '')
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/(^|\s)\*([^*\n]+)\*(?=\s|[.,;:!?)]|$)/g, '$1$2')
    .replace(/^>\s?(\[!\w+\]\s*)?/gm, '')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function parseLabMarkdown(filePath, meta) {
  const raw = fs.readFileSync(filePath, 'utf8');
  const { tags, aliases, body } = parseFrontmatter(raw);
  const cleaned = cleanObsidianText(body);

  // Extract H1
  const h1Match = cleaned.match(/^#\s+(.+)$/m);
  const rawTitle = h1Match ? stripEmojis(h1Match[1]).replace(/^\d{2}\s*:\s*/, '') : meta.shortTitle;

  const whyRaw = extractSection(
    cleaned,
    /why do we need it|the problem|the\s+["“]?why["”]?|context\s*&\s*problem|performance bottleneck/i
  );
  const conceptRaw = extractSection(
    cleaned,
    /what is it|the concept|the\s+["“]?what["”]?|the solution/i
  );

  // Split analogy callout from concept
  let analogy = '';
  let conceptText = conceptRaw;
  const tipMatch = conceptRaw.match(/(?:^.*Simple Analogy.*\n)?((?:>\s?.*(?:\n|$))+)/im);
  if (tipMatch) {
    analogy = stripInlineMarkdown(
      tipMatch[1]
        .split('\n')
        .map((l) => l.replace(/^>\s?/, '').replace(/^\[!\w+\]\s*/, '').trim())
        .filter(Boolean)
        .join(' ')
    );
    conceptText = conceptRaw.replace(tipMatch[0], '').replace(/^.*Simple Analogy.*$/im, '').trim();
  }

  // Extract mermaid blocks
  const mermaidBlocks = [];
  for (const m of cleaned.matchAll(/```mermaid\n([\s\S]*?)```/g)) {
    mermaidBlocks.push(m[1].trim());
  }

  // Extract tech stack line
  const stackMatch = cleaned.match(/\*\*Technology Stack:\*\*\s*(.+)$/im);
  const stack = stackMatch
    ? stackMatch[1]
        .split(/[,/·]/)
        .map((s) => stripInlineMarkdown(s))
        .filter(Boolean)
    : tags.filter((t) => !['system-design', 'backend'].includes(t));

  // Extract Failure Mode & Production Fix
  const failMatch = cleaned.match(/\*\*Observed Failure Mode:\*\*\s*(.+)$/im);
  const fixMatch = cleaned.match(/\*\*Production Fix Verification:\*\*\s*(.+)$/im);

  // Extract Pros & Cons
  const tradeoffsRaw = extractSection(cleaned, /trade-offs|the verdict/i);
  const prosBlock =
    tradeoffsRaw.match(/(?:Pros:|The Good\s*\(Pros\):)[\s\S]*?(?=###|Cons:|The Bad\s*\(Cons\):|$)/i)?.[0] || '';
  const consBlock = tradeoffsRaw.match(/(?:Cons:|The Bad\s*\(Cons\):)[\s\S]*$/i)?.[0] || '';
  const pros = extractBullets(prosBlock).map(stripInlineMarkdown);
  const cons = extractBullets(consBlock).map(stripInlineMarkdown);

  // Extract repro commands
  const reproSection = extractSection(cleaned, /local lab reproduction/i);
  const reproCommands = [];
  for (const m of reproSection.matchAll(/```(?:bash|sh|powershell|zsh)?\n([\s\S]*?)```/g)) {
    reproCommands.push(m[1].trim());
  }

  // Extract GitHub links from references
  const refsSection = extractSection(cleaned, /references/i);
  const githubArtifacts = [];
  for (const m of refsSection.matchAll(/\[([^\]]+)\]\((https:\/\/github\.com\/0xriyans\/design-system\/[^)]+)\)/g)) {
    githubArtifacts.push({ label: m[1], url: m[2] });
  }

  // Extract Prose paragraphs from "How it works" (excluding mermaid/code/subheadings)
  const howSection = extractSection(cleaned, /how it works|the\s+["“]?how["”]?|deep dive/i);
  const howSummaryLines = howSection
    .replace(/```[\s\S]*?```/g, '')
    .split('\n')
    .filter((l) => !l.startsWith('###') && !l.startsWith('**Codebase') && l.trim().length > 0)
    .map(stripInlineMarkdown)
    .filter(Boolean)
    .slice(0, 8);

  const cleanBlock = (txt) =>
    txt
      .replace(/```[\s\S]*?```/g, '')
      .split('\n')
      .map((line) => stripInlineMarkdown(line))
      .filter(Boolean)
      .join('\n')
      .trim();

  return {
    ...meta,
    title: stripInlineMarkdown(rawTitle),
    tags: [...new Set(tags)],
    aliases,
    stack: [...new Set(stack)].slice(0, 7),
    why: cleanBlock(whyRaw),
    concept: cleanBlock(conceptText),
    analogy,
    howSummary: howSummaryLines.join('\n').trim(),
    mermaidBlocks,
    failureMode: failMatch ? stripInlineMarkdown(failMatch[1]) : '',
    productionFix: fixMatch ? stripInlineMarkdown(fixMatch[1]) : '',
    pros,
    cons,
    reproCommands,
    githubArtifacts,
    githubFolderUrl: `${GITHUB_BASE}/tree/main/${meta.folder}`,
  };
}

function detectLang(fileName) {
  const ext = path.extname(fileName).toLowerCase();
  if (fileName.toLowerCase() === 'dockerfile') return 'dockerfile';
  const map = {
    '.java': 'java',
    '.js': 'javascript',
    '.mjs': 'javascript',
    '.ts': 'typescript',
    '.yml': 'yaml',
    '.yaml': 'yaml',
    '.proto': 'protobuf',
    '.graphql': 'graphql',
    '.gql': 'graphql',
    '.sql': 'sql',
    '.xml': 'xml',
    '.json': 'json',
    '.properties': 'properties',
    '.html': 'html',
  };
  return map[ext] || 'text';
}

function scoreSourceFile(relPath) {
  const lower = relPath.toLowerCase();
  if (lower.includes('test') && !lower.includes('k6')) return 5;
  if (lower.includes('k6')) return 95;
  if (lower.endsWith('docker-compose.yml') || lower.endsWith('docker-compose.yaml')) return 90;
  if (lower.endsWith('.proto') || lower.endsWith('.graphql')) return 98;
  if (lower.includes('aspect') || lower.includes('lock') || lower.includes('limiter') || lower.includes('breaker') || lower.includes('outbox') || lower.includes('bloom') || lower.includes('shard') || lower.includes('saga') || lower.includes('idempot')) return 100;
  if (lower.includes('service') || lower.includes('controller') || lower.includes('consumer') || lower.includes('worker') || lower.includes('gateway') || lower.includes('server') || lower.includes('resolver')) return 92;
  if (lower.endsWith('application.yml') || lower.endsWith('application.properties')) return 75;
  if (lower.endsWith('.java') || lower.endsWith('.js') || lower.endsWith('.ts')) return 70;
  return 20;
}

function collectLabSourceFiles(folderName) {
  const dir = path.join(SOURCE_REPO, folderName);
  if (!fs.existsSync(dir)) return [];

  const found = [];
  const IGNORE_DIRS = new Set(['node_modules', 'target', 'build', '.git', '.mvn', '.gradle', 'dist', '__pycache__']);
  const ALLOWED_EXT = new Set(['.java', '.js', '.mjs', '.ts', '.yml', '.yaml', '.proto', '.graphql', '.gql', '.sql', '.properties']);

  function walk(cur, depth = 0) {
    if (depth > 8) return;
    for (const entry of fs.readdirSync(cur, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (!IGNORE_DIRS.has(entry.name)) walk(path.join(cur, entry.name), depth + 1);
      } else {
        const ext = path.extname(entry.name).toLowerCase();
        if (!ALLOWED_EXT.has(ext) && entry.name !== 'Dockerfile') continue;
        if (entry.name === 'package-lock.json' || entry.name === 'mvnw' || entry.name === 'mvnw.cmd') continue;
        const full = path.join(cur, entry.name);
        const stat = fs.statSync(full);
        if (stat.size > 48 * 1024 || stat.size === 0) continue;
        const rel = path.relative(dir, full).replace(/\\/g, '/');
        found.push({ full, rel, name: entry.name, score: scoreSourceFile(rel) });
      }
    }
  }

  walk(dir);
  found.sort((a, b) => b.score - a.score || a.rel.localeCompare(b.rel));

  const picked = [];
  const seenBase = new Set();
  for (const f of found) {
    if (picked.length >= 5) break;
    if (seenBase.has(f.name) && f.score < 95) continue;
    seenBase.add(f.name);
    const raw = fs.readFileSync(f.full, 'utf8').replace(/\r\n/g, '\n');
    const lines = raw.split('\n');
    const truncated = lines.length > 180;
    const code = truncated ? lines.slice(0, 180).join('\n') + '\n// ... truncated (view full file on GitHub)' : raw;
    picked.push({
      name: f.name,
      path: f.rel,
      language: detectLang(f.name),
      lines: lines.length,
      truncated,
      code: code.trimEnd(),
      githubUrl: `${GITHUB_BASE}/blob/main/${folderName}/${f.rel}`,
    });
  }
  return picked;
}

function parseGlossary() {
  const gPath = path.join(SECOND_BRAIN_DIR, '00_System Design Glossary.md');
  if (!fs.existsSync(gPath)) return [];
  const raw = fs.readFileSync(gPath, 'utf8').replace(/\r\n/g, '\n');
  const { body } = parseFrontmatter(raw);
  const items = [];
  let currentCategory = 'General';

  for (const line of body.split('\n')) {
    const hm = line.match(/^##\s+(.+)$/);
    if (hm) {
      const cat = stripEmojis(hm[1]);
      if (!/see also/i.test(cat)) currentCategory = cat;
      continue;
    }
    const bm = line.match(/^-\s+\*\*([^*]+)\*\*:\s+(.+)$/);
    if (bm) {
      const term = bm[1].trim();
      let def = bm[2].trim();
      let relatedSlug = null;
      const linkMatch = def.match(/\[\[(\d{2})_[^\]]+\]\]/);
      if (linkMatch && BY_NUM[linkMatch[1]]) {
        relatedSlug = BY_NUM[linkMatch[1]].slug;
      }
      def = def.replace(/\s*See\s+\[\[[^\]]+\]\]\.?/gi, '').replace(/\s*Prevented by\s+\[\[[^\]]+\]\]\.?/gi, '').trim();
      items.push({ term, category: currentCategory, definition: def, relatedSlug });
    }
  }
  return items;
}

function main() {
  if (!fs.existsSync(SECOND_BRAIN_DIR)) {
    if (fs.existsSync(OUT_FILE)) {
      console.log(
        `SKIP: Source directory not found (${SECOND_BRAIN_DIR}); keeping committed systems-generated.json.`
      );
      process.exit(0);
    }
    console.error(`ERROR: Source directory not found: ${SECOND_BRAIN_DIR}`);
    process.exit(1);
  }

  const mdFiles = fs.readdirSync(SECOND_BRAIN_DIR).filter((f) => /^\d{2}_.+\.md$/.test(f));
  const labs = [];

  for (const meta of LAB_CATALOG) {
    const file = mdFiles.find((f) => f.startsWith(`${meta.num}_`));
    if (!file) {
      console.warn(`WARN: Missing second-brain file for ${meta.num} (${meta.slug})`);
      continue;
    }
    const parsed = parseLabMarkdown(path.join(SECOND_BRAIN_DIR, file), meta);
    const sourceFiles = collectLabSourceFiles(meta.folder);
    labs.push({ ...parsed, sourceFiles });
  }

  const glossary = parseGlossary();
  const payload = {
    generatedAt: new Date().toISOString(),
    sourceRepo: GITHUB_BASE,
    totalLabs: labs.length,
    chaosSimCount: labs.filter((l) => l.hasChaosSim).length,
    glossary,
    labs,
  };

  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify(payload, null, 2), 'utf8');

  // Also emit a tiny client-safe search index (<5 KB) for CommandPalette & Home Teaser
  const INDEX_FILE = path.join(path.dirname(OUT_FILE), 'systems-index.json');
  const slimIndex = labs.map((l) => ({
    num: l.num,
    slug: l.slug,
    shortTitle: l.shortTitle,
    title: l.title,
    pillar: l.pillar,
    hasChaosSim: l.hasChaosSim,
    stack: l.stack.slice(0, 4),
    tags: l.tags,
    aliases: l.aliases,
    productionCompany: l.productionProof?.company ?? null,
    productionImpact: l.productionProof?.impact ?? null,
  }));
  fs.writeFileSync(INDEX_FILE, JSON.stringify(slimIndex, null, 2), 'utf8');

  const sizeKb = Math.round(fs.statSync(OUT_FILE).size / 1024);
  const idxKb = Math.max(1, Math.round(fs.statSync(INDEX_FILE).size / 1024));
  const totalSrc = labs.reduce((acc, l) => acc + l.sourceFiles.length, 0);
  console.log(
    `SYNCED: ${labs.length} labs, ${totalSrc} real source files, ${glossary.length} glossary terms -> systems-generated.json (${sizeKb} KB) + systems-index.json (${idxKb} KB)`
  );
}

main();
