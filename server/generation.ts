import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import type { CodexImageResult } from './codexBridge.js';

export type ViewerMode = 'normal' | 'panorama';
export type GenerationRoute = 'codex';

export type GenerateRequest = {
  prompt?: string;
  mode?: ViewerMode;
};

export type GenerateResponse = {
  id: string;
  title: string;
  url: string;
  mode: ViewerMode;
  prompt: string;
  route: GenerationRoute;
  provider: string;
};

export type GeneratedImageRecord = GenerateResponse & {
  createdAt: string;
};

export function buildCodexGenerateResponse(args: {
  image: CodexImageResult;
  mode: ViewerMode;
  prompt: string;
}): GenerateResponse {
  return {
    id: args.image.id,
    title: titleFromPrompt(args.prompt),
    url: `/generated/${basename(args.image.path)}`,
    mode: args.mode,
    prompt: args.image.revisedPrompt || args.prompt,
    route: 'codex',
    provider: args.image.provider
  };
}

export function listGeneratedImages(outputDir: string): GeneratedImageRecord[] {
  const records = readManifest(outputDir);
  const knownUrls = new Set(records.map((record) => record.url));
  const recovered = recoverGeneratedFiles(outputDir, knownUrls);
  const allRecords = [...records, ...recovered].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  if (recovered.length > 0) {
    writeManifest(outputDir, allRecords);
  }
  return allRecords;
}

export function saveGeneratedImage(outputDir: string, image: GenerateResponse): GeneratedImageRecord {
  const record: GeneratedImageRecord = {
    ...image,
    createdAt: new Date().toISOString()
  };
  const records = readManifest(outputDir).filter((existing) => existing.id !== record.id && existing.url !== record.url);
  writeManifest(outputDir, [record, ...records]);
  return record;
}

function titleFromPrompt(prompt: string): string {
  const words = prompt
    .replace(/[^\w\s-]/g, '')
    .trim()
    .split(/\s+/)
    .slice(0, 5)
    .join(' ');
  return words || 'Generated image';
}

function readManifest(outputDir: string): GeneratedImageRecord[] {
  const manifestPath = getManifestPath(outputDir);
  if (!existsSync(manifestPath)) {
    return [];
  }

  try {
    const parsed = JSON.parse(readFileSync(manifestPath, 'utf8')) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isGeneratedImageRecord);
  } catch {
    return [];
  }
}

function writeManifest(outputDir: string, records: GeneratedImageRecord[]): void {
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(getManifestPath(outputDir), JSON.stringify(records, null, 2));
}

function recoverGeneratedFiles(outputDir: string, knownUrls: Set<string>): GeneratedImageRecord[] {
  if (!existsSync(outputDir)) {
    return [];
  }

  const records: GeneratedImageRecord[] = [];
  for (const entry of readdirSync(outputDir, { withFileTypes: true })) {
    const extension = extname(entry.name).toLowerCase();
    const url = `/generated/${entry.name}`;
    if (!entry.isFile() || !['.png', '.jpg', '.jpeg', '.webp', '.svg'].includes(extension) || knownUrls.has(url)) {
      continue;
    }
    const fileStats = statSync(join(outputDir, entry.name));
    records.push({
      id: entry.name.replace(/\.[^.]+$/, ''),
      title: 'Generated image',
      url,
      mode: 'normal',
      prompt: '',
      route: 'codex',
      provider: 'recovered',
      createdAt: fileStats.mtime.toISOString()
    });
  }
  return records;
}

function getManifestPath(outputDir: string): string {
  return join(outputDir, 'manifest.json');
}

function isGeneratedImageRecord(value: unknown): value is GeneratedImageRecord {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<GeneratedImageRecord>;
  return (
    typeof candidate.id === 'string' &&
    typeof candidate.title === 'string' &&
    typeof candidate.url === 'string' &&
    (candidate.mode === 'normal' || candidate.mode === 'panorama') &&
    candidate.route === 'codex' &&
    typeof candidate.provider === 'string' &&
    typeof candidate.createdAt === 'string'
  );
}
