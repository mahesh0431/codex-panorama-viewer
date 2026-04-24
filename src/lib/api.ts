import type {
  GeneratedImageRecord,
  GenerationJob,
  HealthResponse,
  ViewerMode
} from './types';

export async function fetchHealth(): Promise<HealthResponse> {
  const response = await fetch('/api/health');
  if (!response.ok) {
    throw new Error('Could not reach the local app server.');
  }
  return (await response.json()) as HealthResponse;
}

export async function fetchGeneratedImages(): Promise<GeneratedImageRecord[]> {
  const response = await fetch('/api/images');
  if (!response.ok) {
    throw new Error('Could not load generated images.');
  }
  return (await response.json()) as GeneratedImageRecord[];
}

export async function fetchGenerationJobs(): Promise<GenerationJob[]> {
  const response = await fetch('/api/images/jobs');
  if (!response.ok) {
    throw new Error('Could not load generation jobs.');
  }
  return (await response.json()) as GenerationJob[];
}

export async function startGenerationJob(args: {
  prompt: string;
  mode: ViewerMode;
}): Promise<GenerationJob> {
  const response = await fetch('/api/images/jobs', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(args)
  });
  const json = (await response.json()) as GenerationJob | { error?: string };
  if (!response.ok) {
    throw new Error('error' in json && json.error ? json.error : 'Could not start image generation.');
  }
  return json as GenerationJob;
}
