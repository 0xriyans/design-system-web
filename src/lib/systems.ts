import { createHighlighter, type Highlighter } from 'shiki';
import rawDataset from '../data/systems-generated.json';
import type { LabSourceFile, SystemLab, SystemsDataset } from './systems-types';

const dataset = rawDataset as unknown as SystemsDataset;

export function getSystemsDataset(): SystemsDataset {
  return dataset;
}

export function getAllLabs(): SystemLab[] {
  return dataset.labs;
}

export function getLabBySlug(slug: string): SystemLab | undefined {
  return dataset.labs.find((l) => l.slug === slug);
}

export function getAdjacentLabs(slug: string): {
  prev: SystemLab | null;
  next: SystemLab | null;
} {
  const idx = dataset.labs.findIndex((l) => l.slug === slug);
  if (idx === -1) return { prev: null, next: null };
  return {
    prev: idx > 0 ? dataset.labs[idx - 1] : null,
    next: idx < dataset.labs.length - 1 ? dataset.labs[idx + 1] : null,
  };
}

let highlighterPromise: Promise<Highlighter> | null = null;

function getHighlighter() {
  if (!highlighterPromise) {
    highlighterPromise = createHighlighter({
      themes: ['vitesse-dark'],
      langs: [
        'java',
        'javascript',
        'typescript',
        'yaml',
        'json',
        'sql',
        'xml',
        'dockerfile',
        'graphql',
        'proto',
        'properties',
        'html',
        'bash',
      ],
    });
  }
  return highlighterPromise;
}

const SHIKI_LANG_MAP: Record<string, string> = {
  protobuf: 'proto',
  text: 'bash',
};

export interface HighlightedSourceFile extends LabSourceFile {
  html: string;
}

export async function highlightSourceFiles(
  files: LabSourceFile[],
): Promise<HighlightedSourceFile[]> {
  const hl = await getHighlighter();
  const loaded = new Set(hl.getLoadedLanguages());

  return files.map((file) => {
    const mapped = SHIKI_LANG_MAP[file.language] || file.language;
    const lang = loaded.has(mapped) ? mapped : 'text';
    try {
      const html = hl.codeToHtml(file.code, {
        lang,
        theme: 'vitesse-dark',
      });
      return { ...file, html };
    } catch {
      const escaped = file.code
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      return {
        ...file,
        html: `<pre><code>${escaped}</code></pre>`,
      };
    }
  });
}
