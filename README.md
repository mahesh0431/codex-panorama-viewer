# Codex Panorama Viewer

A local image viewer for normal images and equirectangular panoramas, with image generation powered by `codex app-server`.

## What It Does

- View normal images with pan and zoom controls.
- View panoramic images in an interactive Three.js sphere viewer.
- Generate new images through Codex App Server.
- Track each generation as a background job with its own Codex thread and turn.
- Keep generated images, job status, and image history local under `.runtime/generated`.

## Requirements

- Node.js 20+
- npm
- Codex CLI authenticated on the machine

```bash
codex login
```

The app checks for `~/.codex/auth.json` and starts `codex app-server` locally when generation is requested.

## Run Locally

```bash
npm install
npm run dev
```

Open:

```text
http://127.0.0.1:5173
```

## Optional Configuration

```bash
cp .env.example .env
```

`.env.example`:

```bash
CODEX_IMAGE_MODEL=gpt-5.4
```

## How Generation Works

1. The browser starts a generation job through the local Express server.
2. The server starts a Codex App Server thread and turn.
3. Progress is persisted in `.runtime/generated/jobs.json`.
4. The generated image is saved under `.runtime/generated`.
5. Completed generation threads disappear from the progress rail, while the generated image remains in the library.

Runtime files, generated images, auth copies, builds, and local environment files are intentionally ignored by git.
