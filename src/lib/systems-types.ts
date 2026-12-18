export type PillarId = 'concurrency' | 'resilience' | 'distributed' | 'realtime';

export interface GlossaryEntry {
  term: string;
  category: string;
  definition: string;
  relatedSlug: string | null;
}

export interface LabSourceFile {
  name: string;
  path: string;
  language: string;
  lines: number;
  truncated: boolean;
  code: string;
  githubUrl: string;
}

export interface ProductionProof {
  company: string;
  project: string;
  impact: string;
  detail: string;
}

export interface SystemLab {
  num: string;
  slug: string;
  folder: string;
  pillar: PillarId;
  shortTitle: string;
  title: string;
  mapNode: {
    x: number;
    y: number;
    layer: string;
    tag: string;
  };
  hasChaosSim: boolean;
  productionProof?: ProductionProof;
  topologyNodes: string[];
  tags: string[];
  aliases: string[];
  stack: string[];
  why: string;
  concept: string;
  analogy: string;
  howSummary: string;
  mermaidBlocks: string[];
  failureMode: string;
  productionFix: string;
  pros: string[];
  cons: string[];
  reproCommands: string[];
  githubArtifacts: { label: string; url: string }[];
  githubFolderUrl: string;
  sourceFiles: LabSourceFile[];
}

export interface SystemsDataset {
  generatedAt: string;
  sourceRepo: string;
  totalLabs: number;
  chaosSimCount: number;
  glossary: GlossaryEntry[];
  labs: SystemLab[];
}

export const PILLAR_META: Record<
  PillarId,
  { label: string; shortLabel: string; summary: string; tokenClass: string }
> = {
  concurrency: {
    label: 'Concurrency & Data Integrity',
    shortLabel: 'Concurrency',
    summary: 'Locks, idempotency, transactional outbox, and horizontal sharding.',
    tokenClass: 'sys-badge-ok',
  },
  resilience: {
    label: 'Traffic & Resilience',
    shortLabel: 'Resilience',
    summary: 'Rate limiting, circuit breakers, cache stampede guards, and bloom filters.',
    tokenClass: 'sys-badge-warn',
  },
  distributed: {
    label: 'Event-Driven & Distributed',
    shortLabel: 'Distributed',
    summary: 'Sagas, CQRS, async brokers, event sourcing, and gRPC meshes.',
    tokenClass: 'sys-badge-info',
  },
  realtime: {
    label: 'Realtime & Edge APIs',
    shortLabel: 'Realtime & Edge',
    summary: 'WebSockets Pub/Sub, SSE, GraphQL BFF, JWT/OAuth2, and Redis GEO.',
    tokenClass: 'sys-badge-neutral',
  },
};
