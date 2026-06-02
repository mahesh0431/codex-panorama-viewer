# Contributing

Thanks for helping improve Codex Panorama Viewer.

This is an early-stage local Codex App Server project. Small, focused changes are preferred.

## Good Contributions

- Fix setup or documentation gaps.
- Improve local error handling and first-run diagnostics.
- Add useful sample images, prompt examples, or viewer workflows.
- Improve accessibility and keyboard behavior.
- Add tests for API routes, job persistence, or viewer behavior.

## Local Setup

```bash
npm install
npm run dev
```

Before opening a pull request, run:

```bash
npm run typecheck
npm run build
```

## Pull Requests

- Keep pull requests focused on one change.
- Explain the behavior change and how you tested it.
- Do not commit local runtime folders, generated images, credentials, or Codex auth data.
- If a change affects image generation or local persistence, include notes about the migration or compatibility impact.

## Project Boundaries

This app is intentionally local-first. Contributions should preserve local storage and local Codex App Server usage unless there is a clear maintainer discussion first.
