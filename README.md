# Codex Panorama Viewer

A local image and panorama studio for viewing normal images, exploring equirectangular panoramas, and generating new images through `codex app-server`.

This project is a public, early-stage open-source tool for experimenting with local Codex-powered creative workflows. It is intentionally local-first: generated files and job history stay on your machine.

## Demo

![Codex Panorama Viewer demo](docs/images/demo-panorama-viewer.png)

Demo source: [public X post](https://x.com/mahesh_palavali/status/2047585323266539778).

## Status

This repository is an active prototype. It is usable locally, but the API and UI are still expected to change.

Current focus:

- Normal image viewing with pan and zoom.
- Equirectangular panorama viewing through Three.js.
- Codex-backed image generation through a local server bridge.
- Background generation jobs with persisted local status.
- A local generated-image library under `.runtime/generated`.

## What It Does

- View normal images with pan and zoom controls.
- View panoramic images in an interactive Three.js sphere viewer.
- Generate new images through Codex App Server.
- Track each generation as a background job with its own Codex thread and turn.
- Keep generated images, job status, and image history local under `.runtime/generated`.

## Requirements

- Node.js 20+
- npm
- Codex CLI installed and authenticated on the machine

```bash
codex login
codex app-server --help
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

## Development

Useful commands:

```bash
npm run typecheck
npm run build
```

## Roadmap

- Improve first-run diagnostics for missing Codex CLI/auth setup.
- Add export/import support for generated image libraries.
- Add more sample panoramas and prompt examples.
- Improve job retry and failure recovery.
- Add automated tests for API routes and generation job persistence.

## Contributing

Issues and pull requests are welcome. Good first contributions include documentation fixes, setup improvements, viewer bugs, UI accessibility improvements, and small examples that make local Codex image workflows easier to understand.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the contribution workflow.

## Security and Privacy

This app runs locally and uses your locally authenticated Codex CLI for image generation. Prompts may be sent through Codex App Server as part of the generation workflow. Generated files and job metadata are stored under `.runtime/generated`.

Do not enter secrets, passwords, API keys, personal data, or proprietary content into prompts unless you are comfortable sending that content through your configured Codex account.

Security issues should be reported privately. See [SECURITY.md](SECURITY.md).

## License

MIT. See [LICENSE](LICENSE).
