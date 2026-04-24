import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import readline from 'node:readline';
import crypto from 'node:crypto';

type JsonRpcMessage = {
  id?: number;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { message?: string };
};

type PendingRequest = {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
};

export type CodexImageResult = {
  id: string;
  path: string;
  revisedPrompt: string | null;
  provider: string;
};

export type CodexImageGenerationHandle = {
  threadId: string;
  turnId: string;
  result: Promise<CodexImageResult>;
};

type ActiveTurn = {
  text: string;
  imageBase64: string | null;
  savedPath: string | null;
  revisedPrompt: string | null;
  outputDir?: string;
  resolveText?: (text: string) => void;
  resolveImage?: (image: CodexImageResult) => void;
  reject: (error: Error) => void;
  onProgress?: (message: string) => void;
};

export class CodexBridge {
  private child: ChildProcessWithoutNullStreams | null = null;
  private nextId = 1;
  private pending = new Map<number, PendingRequest>();
  private readyPromise: Promise<void> | null = null;
  private activeTurns = new Map<string, ActiveTurn>();

  constructor(private readonly cwd: string) {}

  async refinePrompt(prompt: string, mode: 'normal' | 'panorama'): Promise<string> {
    await this.ensureReady();
    const thread = await this.request<{ thread: { id: string } }>('thread/start', {
      cwd: this.cwd,
      approvalPolicy: 'never',
      sandbox: 'read-only',
      model: getCodexImageModel(),
      serviceName: 'panorama-studio',
      persistExtendedHistory: false,
      experimentalRawEvents: false,
      developerInstructions:
        'You refine image-generation prompts. Return only one polished prompt. Do not include markdown, explanation, or alternate options.'
    });

    const response = await this.request<{ turn: { id: string } }>('turn/start', {
      threadId: thread.thread.id,
      effort: 'low',
      input: [
        {
          type: 'text',
          text: buildRefinePrompt(prompt, mode),
          text_elements: []
        }
      ]
    });

    return await this.waitForTurn(thread.thread.id, response.turn.id);
  }

  async generateImage(args: {
    prompt: string;
    mode: 'normal' | 'panorama';
    outputDir: string;
  }): Promise<CodexImageResult> {
    const handle = await this.startImageGeneration(args);
    return await handle.result;
  }

  async startImageGeneration(args: {
    prompt: string;
    mode: 'normal' | 'panorama';
    outputDir: string;
    onProgress?: (message: string) => void;
  }): Promise<CodexImageGenerationHandle> {
    await this.ensureReady();
    const thread = await this.request<{ thread: { id: string } }>('thread/start', {
      cwd: this.cwd,
      approvalPolicy: 'never',
      sandbox: 'read-only',
      model: getCodexImageModel(),
      serviceName: 'panorama-studio-image-generation',
      persistExtendedHistory: false,
      experimentalRawEvents: false,
      developerInstructions: [
        'You are an image generation backend for Panorama Studio.',
        'When the user asks for an image, generate exactly one image using the built-in image generation capability.',
        'Do not write code or call shell commands.',
        'Do not ask follow-up questions.',
        'After the image is generated, keep the final text short.'
      ].join('\n')
    });

    const response = await this.request<{ turn: { id: string } }>('turn/start', {
      threadId: thread.thread.id,
      effort: 'low',
      input: [
        {
          type: 'text',
          text: buildImagePrompt(args.prompt, args.mode),
          text_elements: []
        }
      ]
    });

    return {
      threadId: thread.thread.id,
      turnId: response.turn.id,
      result: this.waitForImageTurn(thread.thread.id, response.turn.id, args.outputDir, args.onProgress)
    };
  }

  private async ensureReady(): Promise<void> {
    if (this.readyPromise) {
      return this.readyPromise;
    }

    this.readyPromise = this.start();
    return this.readyPromise;
  }

  private async start(): Promise<void> {
    const home = join(this.cwd, '.panorama-codex-home');
    const runtime = join(home, 'runtime');
    mkdirSync(runtime, { recursive: true });
    rmSync(join(runtime, 'AGENTS.md'), { force: true });
    writeFileSync(
      join(home, 'config.toml'),
      [
        'hide_agent_reasoning = true',
        'model_reasoning_effort = "low"',
        'model_reasoning_summary = "none"',
        'web_search = "disabled"',
        '',
        '[features]',
        'image_generation = true',
        'responses_websockets = true',
        'responses_websockets_v2 = true',
        ''
      ].join('\n')
    );

    const authSource = join(homedir(), '.codex', 'auth.json');
    const authTarget = join(home, 'auth.json');
    if (existsSync(authSource) && !existsSync(authTarget)) {
      copyFileSync(authSource, authTarget);
    }

    const env: NodeJS.ProcessEnv = { ...process.env, CODEX_HOME: home };
    delete env.CODEX_INTERNAL_ORIGINATOR_OVERRIDE;
    delete env.CODEX_SHELL;
    delete env.CODEX_THREAD_ID;

    this.child = spawn('codex', ['app-server'], {
      cwd: runtime,
      env,
      stdio: ['pipe', 'pipe', 'pipe']
    });

    this.child.once('exit', (code, signal) => {
      const message = `Codex app-server exited (${signal || code || 'unknown'}).`;
      for (const pending of this.pending.values()) {
        pending.reject(new Error(message));
      }
      for (const active of this.activeTurns.values()) {
        active.reject(new Error(message));
      }
      this.pending.clear();
      this.activeTurns.clear();
      this.readyPromise = null;
      this.child = null;
    });

    this.child.stderr.on('data', (data: Buffer) => {
      const text = data.toString().trim();
      if (text) {
        console.warn(`[codex app-server] ${text}`);
      }
    });

    readline.createInterface({ input: this.child.stdout }).on('line', (line) => {
      this.handleMessage(line);
    });

    await this.request('initialize', {
      capabilities: null,
      clientInfo: {
        name: 'panorama-studio',
        version: '0.1.0'
      }
    });
    this.notify('initialized', {});
  }

  private request<TResult>(method: string, params: unknown): Promise<TResult> {
    const child = this.child;
    if (!child) {
      return Promise.reject(new Error('Codex app-server is not running.'));
    }

    const id = this.nextId++;
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    return new Promise<TResult>((resolve, reject) => {
      this.pending.set(id, {
        resolve: (value) => resolve(value as TResult),
        reject
      });
      setTimeout(() => {
        if (this.pending.delete(id)) {
          reject(new Error(`Timed out waiting for ${method}.`));
        }
      }, 120_000);
    });
  }

  private notify(method: string, params: unknown): void {
    this.child?.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
  }

  private waitForTurn(threadId: string, turnId: string): Promise<string> {
    const key = `${threadId}:${turnId}`;
    return new Promise((resolve, reject) => {
      this.activeTurns.set(key, {
        text: '',
        imageBase64: null,
        savedPath: null,
        revisedPrompt: null,
        resolveText: resolve,
        reject
      });
      setTimeout(() => {
        if (this.activeTurns.delete(key)) {
          reject(new Error('Timed out waiting for Codex prompt refinement.'));
        }
      }, 180_000);
    });
  }

  private waitForImageTurn(
    threadId: string,
    turnId: string,
    outputDir: string,
    onProgress?: (message: string) => void
  ): Promise<CodexImageResult> {
    const key = `${threadId}:${turnId}`;
    return new Promise((resolve, reject) => {
      this.activeTurns.set(key, {
        text: '',
        imageBase64: null,
        savedPath: null,
        revisedPrompt: null,
        outputDir,
        resolveImage: resolve,
        reject,
        onProgress
      });
      onProgress?.('Codex thread started');
      setTimeout(() => {
        if (this.activeTurns.delete(key)) {
          reject(new Error('Timed out waiting for Codex image generation.'));
        }
      }, 300_000);
    });
  }

  private handleMessage(line: string): void {
    let message: JsonRpcMessage;
    try {
      message = JSON.parse(line) as JsonRpcMessage;
    } catch {
      return;
    }

    if (typeof message.id === 'number') {
      const pending = this.pending.get(message.id);
      if (!pending) return;
      this.pending.delete(message.id);
      if (message.error) {
        pending.reject(new Error(message.error.message || 'Codex app-server request failed.'));
      } else {
        pending.resolve(message.result);
      }
      return;
    }

    if (!message.method) return;
    const params = message.params as {
      threadId?: string;
      turnId?: string;
      delta?: string;
      item?: {
        type?: string;
        result?: string;
        savedPath?: string;
        revisedPrompt?: string | null;
        revised_prompt?: string | null;
        text?: string;
        agentMessage?: { text?: string };
      };
      turn?: { id?: string; status?: string; error?: { message?: string } };
    };

    const key = `${params.threadId || ''}:${params.turnId || params.turn?.id || ''}`;
    const active = this.activeTurns.get(key);
    if (!active) return;

    if (message.method === 'item/agentMessage/delta' && params.delta) {
      active.text += params.delta;
      active.onProgress?.(compactProgress(active.text));
      return;
    }

    if (message.method === 'item/completed' && params.item?.type === 'agentMessage' && params.item.text) {
      active.text = params.item.text;
      active.onProgress?.(compactProgress(active.text));
      return;
    }

    if (message.method === 'item/completed' && params.item?.agentMessage?.text) {
      active.text = params.item.agentMessage.text;
      active.onProgress?.(compactProgress(active.text));
      return;
    }

    if (
      (message.method === 'item/completed' || message.method === 'rawResponseItem/completed') &&
      params.item?.type === 'imageGeneration'
    ) {
      active.imageBase64 = params.item.result || active.imageBase64;
      active.savedPath = params.item.savedPath || active.savedPath;
      active.revisedPrompt = params.item.revisedPrompt ?? active.revisedPrompt;
      active.onProgress?.('Image received. Finalizing file');
      return;
    }

    if (message.method === 'rawResponseItem/completed' && params.item?.type === 'image_generation_call') {
      active.imageBase64 = params.item.result || active.imageBase64;
      active.revisedPrompt = params.item.revised_prompt ?? params.item.revisedPrompt ?? active.revisedPrompt;
      active.onProgress?.('Image received. Finalizing file');
      return;
    }

    if (message.method === 'turn/completed') {
      this.activeTurns.delete(key);
      if (params.turn?.status === 'failed') {
        active.reject(new Error(params.turn.error?.message || 'Codex turn failed.'));
      } else if (active.resolveImage) {
        try {
          active.onProgress?.('Generation complete');
          active.resolveImage(this.persistGeneratedImage(active));
        } catch (error) {
          active.reject(error instanceof Error ? error : new Error('Codex image generation failed.'));
        }
      } else {
        active.resolveText?.(active.text.trim());
      }
    }
  }

  private persistGeneratedImage(active: ActiveTurn): CodexImageResult {
    if (!active.outputDir) {
      throw new Error('Missing image output directory.');
    }
    mkdirSync(active.outputDir, { recursive: true });
    const id = crypto.randomUUID();

    if (active.savedPath) {
      const extension = normalizeImageExtension(extname(active.savedPath));
      const target = join(active.outputDir, `${id}${extension}`);
      copyFileSync(active.savedPath, target);
      return {
        id,
        path: target,
        revisedPrompt: active.revisedPrompt,
        provider: getCodexImageModel()
      };
    }

    if (active.imageBase64) {
      const target = join(active.outputDir, `${id}.png`);
      writeFileSync(target, Buffer.from(stripDataUrlPrefix(active.imageBase64), 'base64'));
      return {
        id,
        path: target,
        revisedPrompt: active.revisedPrompt,
        provider: getCodexImageModel()
      };
    }

    throw new Error('Codex completed the turn without returning an imageGeneration item.');
  }
}

export function getProjectRoot(): string {
  return dirname(fileURLToPath(new URL('../package.json', import.meta.url)));
}

function buildRefinePrompt(prompt: string, mode: 'normal' | 'panorama'): string {
  if (mode === 'panorama') {
    return `Refine this into a single image-generation prompt for a seamless equirectangular panoramic image. Require 360 degree environment coverage, centered horizon, no text, no watermark, and seamless left/right edges.\n\nUser prompt: ${prompt}`;
  }

  return `Refine this into a single high-quality image-generation prompt. Keep the user's intent, add composition and visual clarity, and require no text, no watermark.\n\nUser prompt: ${prompt}`;
}

function buildImagePrompt(prompt: string, mode: 'normal' | 'panorama'): string {
  if (mode === 'panorama') {
    return [
      'Generate one image for a panorama viewer.',
      'The output must be a seamless 360 degree equirectangular panorama texture with a centered horizon and natural left/right edge continuity.',
      'Avoid text, logos, watermarks, and strong objects at the poles.',
      `User prompt: ${prompt}`
    ].join('\n');
  }

  return [
    'Generate one high-quality image for a normal image viewer.',
    'Avoid text, logos, and watermarks.',
    `User prompt: ${prompt}`
  ].join('\n');
}

function getCodexImageModel(): string {
  return process.env.CODEX_IMAGE_MODEL || 'gpt-5.4';
}

function stripDataUrlPrefix(value: string): string {
  const marker = ';base64,';
  const markerIndex = value.indexOf(marker);
  return markerIndex >= 0 ? value.slice(markerIndex + marker.length) : value;
}

function normalizeImageExtension(extension: string): string {
  const lower = extension.toLowerCase();
  return lower === '.jpg' || lower === '.jpeg' || lower === '.webp' || lower === '.png' ? lower : '.png';
}

function compactProgress(text: string): string {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return 'Generating image';
  }
  return normalized.length > 120 ? `${normalized.slice(0, 117)}...` : normalized;
}
