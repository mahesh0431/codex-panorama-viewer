export type ViewerMode = 'normal' | 'panorama';
export type GenerationRoute = 'codex';

export type ImageItem = {
  id: string;
  title: string;
  url: string;
  mode: ViewerMode;
  source: 'sample' | 'upload' | 'generated';
  prompt?: string;
  provider?: string;
};

export type HealthResponse = {
  ok: boolean;
  codexAvailable: boolean;
  codexEnabled: boolean;
  defaultImageModel: string;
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
