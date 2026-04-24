import 'dotenv/config';
import express from 'express';
import { existsSync, mkdirSync } from 'node:fs';
import { join as joinPath } from 'node:path';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { createServer as createViteServer } from 'vite';
import { CodexBridge, getProjectRoot } from './codexBridge.js';
import {
  buildCodexGenerateResponse,
  listGeneratedImages,
  saveGeneratedImage,
  type GenerateRequest,
  type ViewerMode
} from './generation.js';
import {
  createGenerationJob,
  listGenerationJobs,
  markInterruptedJobs,
  updateGenerationJob,
  type GenerationJob
} from './jobs.js';

const root = getProjectRoot();
const generatedDir = join(root, '.runtime', 'generated');
const port = Number(process.env.PORT || 5173);

mkdirSync(generatedDir, { recursive: true });
markInterruptedJobs(generatedDir);

const app = express();
const codexBridge = new CodexBridge(root);

app.use(express.json({ limit: '2mb' }));
app.use('/generated', express.static(generatedDir));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    codexAvailable: existsSync(joinPath(homedir(), '.codex', 'auth.json')),
    codexEnabled: true,
    defaultImageModel: process.env.CODEX_IMAGE_MODEL || 'gpt-5.4'
  });
});

app.get('/api/images', (_req, res) => {
  res.json(listGeneratedImages(generatedDir));
});

app.get('/api/images/jobs', (_req, res) => {
  res.json(listGenerationJobs(generatedDir));
});

app.get('/api/images/jobs/:id', (req, res) => {
  const job = listGenerationJobs(generatedDir).find((candidate) => candidate.id === req.params.id);
  if (!job) {
    res.status(404).json({ error: 'Generation job was not found.' });
    return;
  }
  res.json(job);
});

app.post('/api/images/jobs', (req, res) => {
  try {
    const body = req.body as GenerateRequest;
    const prompt = body.prompt?.trim();
    const mode = normalizeMode(body.mode);

    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const job = createGenerationJob(generatedDir, {
      prompt,
      mode,
      route: 'codex',
      provider: process.env.CODEX_IMAGE_MODEL || 'gpt-5.4'
    });
    void runGenerationJob(job);
    res.status(202).json(job);
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Could not start image generation.'
    });
  }
});

app.post('/api/images/generate', async (req, res) => {
  try {
    const body = req.body as GenerateRequest;
    const prompt = body.prompt?.trim();
    const mode = normalizeMode(body.mode);

    if (!prompt) {
      res.status(400).json({ error: 'Prompt is required.' });
      return;
    }

    const codexImage = await codexBridge.generateImage({
      prompt,
      mode,
      outputDir: generatedDir
    });
    const image = buildCodexGenerateResponse({ image: codexImage, mode, prompt });
    res.json(saveGeneratedImage(generatedDir, image));
  } catch (error) {
    res.status(500).json({
      error: error instanceof Error ? error.message : 'Image generation failed.'
    });
  }
});

async function runGenerationJob(job: GenerationJob): Promise<void> {
  try {
    updateGenerationJob(generatedDir, job.id, {
      status: 'running',
      progress: 'Starting Codex thread'
    });
    const handle = await codexBridge.startImageGeneration({
      prompt: job.prompt,
      mode: job.mode,
      outputDir: generatedDir,
      onProgress: (progress) => {
        updateGenerationJob(generatedDir, job.id, {
          status: 'running',
          progress
        });
      }
    });
    updateGenerationJob(generatedDir, job.id, {
      threadId: handle.threadId,
      turnId: handle.turnId,
      status: 'running',
      progress: 'Codex image generation in progress'
    });

    const codexImage = await handle.result;
    const image = buildCodexGenerateResponse({ image: codexImage, mode: job.mode, prompt: job.prompt });
    const record = saveGeneratedImage(generatedDir, image);
    updateGenerationJob(generatedDir, job.id, {
      status: 'completed',
      provider: record.provider,
      progress: 'Done',
      image: record,
      error: null
    });
  } catch (error) {
    updateGenerationJob(generatedDir, job.id, {
      status: 'failed',
      progress: 'Failed',
      error: error instanceof Error ? error.message : 'Image generation failed.'
    });
  }
}

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(join(root, 'dist')));
  app.get('*', (_req, res) => {
    res.sendFile(join(root, 'dist', 'index.html'));
  });
} else {
  const vite = await createViteServer({
    root,
    server: { middlewareMode: true },
    appType: 'spa'
  });
  app.use(vite.middlewares);
}

app.listen(port, '127.0.0.1', () => {
  console.log(`Panorama Studio running at http://127.0.0.1:${port}`);
});

function normalizeMode(mode: GenerateRequest['mode']): ViewerMode {
  return mode === 'panorama' ? 'panorama' : 'normal';
}
