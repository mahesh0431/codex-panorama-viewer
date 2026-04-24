import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import crypto from 'node:crypto';
import type { GeneratedImageRecord, GenerationRoute, ViewerMode } from './generation.js';

export type GenerationJobStatus = 'queued' | 'running' | 'completed' | 'failed';

export type GenerationJob = {
  id: string;
  threadId: string | null;
  turnId: string | null;
  status: GenerationJobStatus;
  prompt: string;
  mode: ViewerMode;
  route: GenerationRoute;
  provider: string | null;
  progress: string;
  image: GeneratedImageRecord | null;
  error: string | null;
  createdAt: string;
  updatedAt: string;
};

export function createGenerationJob(
  outputDir: string,
  args: {
    prompt: string;
    mode: ViewerMode;
    route: GenerationRoute;
    provider: string | null;
  }
): GenerationJob {
  const now = new Date().toISOString();
  const job: GenerationJob = {
    id: crypto.randomUUID(),
    threadId: null,
    turnId: null,
    status: 'queued',
    prompt: args.prompt,
    mode: args.mode,
    route: args.route,
    provider: args.provider,
    progress: 'Waiting to start',
    image: null,
    error: null,
    createdAt: now,
    updatedAt: now
  };

  writeJobs(outputDir, [job, ...listGenerationJobs(outputDir)]);
  return job;
}

export function listGenerationJobs(outputDir: string): GenerationJob[] {
  const jobsPath = getJobsPath(outputDir);
  if (!existsSync(jobsPath)) {
    return [];
  }

  try {
    const parsed = JSON.parse(readFileSync(jobsPath, 'utf8')) as unknown;
    if (!Array.isArray(parsed)) {
      return [];
    }
    return parsed.filter(isGenerationJob).sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
  } catch {
    return [];
  }
}

export function updateGenerationJob(
  outputDir: string,
  jobId: string,
  patch: Partial<Omit<GenerationJob, 'id' | 'createdAt'>>
): GenerationJob | null {
  const jobs = listGenerationJobs(outputDir);
  const index = jobs.findIndex((job) => job.id === jobId);
  if (index === -1) {
    return null;
  }

  const updated: GenerationJob = {
    ...jobs[index],
    ...patch,
    updatedAt: new Date().toISOString()
  };
  jobs[index] = updated;
  writeJobs(outputDir, jobs);
  return updated;
}

export function markInterruptedJobs(outputDir: string): void {
  const jobs = listGenerationJobs(outputDir);
  let changed = false;
  const updated = jobs.map((job) => {
    if (job.status !== 'queued' && job.status !== 'running') {
      return job;
    }
    changed = true;
    return {
      ...job,
      status: 'failed' as const,
      progress: 'Stopped before completion',
      error: 'The local server restarted before this generation completed.',
      updatedAt: new Date().toISOString()
    };
  });

  if (changed) {
    writeJobs(outputDir, updated);
  }
}

function writeJobs(outputDir: string, jobs: GenerationJob[]): void {
  mkdirSync(outputDir, { recursive: true });
  writeFileSync(getJobsPath(outputDir), JSON.stringify(jobs, null, 2));
}

function getJobsPath(outputDir: string): string {
  return join(outputDir, 'jobs.json');
}

function isGenerationJob(value: unknown): value is GenerationJob {
  if (!value || typeof value !== 'object') {
    return false;
  }
  const candidate = value as Partial<GenerationJob>;
  return (
    typeof candidate.id === 'string' &&
    (typeof candidate.threadId === 'string' || candidate.threadId === null) &&
    (typeof candidate.turnId === 'string' || candidate.turnId === null) &&
    (candidate.status === 'queued' ||
      candidate.status === 'running' ||
      candidate.status === 'completed' ||
      candidate.status === 'failed') &&
    typeof candidate.prompt === 'string' &&
    (candidate.mode === 'normal' || candidate.mode === 'panorama') &&
    candidate.route === 'codex' &&
    (typeof candidate.provider === 'string' || candidate.provider === null) &&
    typeof candidate.progress === 'string' &&
    (typeof candidate.error === 'string' || candidate.error === null) &&
    typeof candidate.createdAt === 'string' &&
    typeof candidate.updatedAt === 'string'
  );
}
