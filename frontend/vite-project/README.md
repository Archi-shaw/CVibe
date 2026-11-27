# CVibe frontend

React 19 + Vite 7 + Tailwind CSS 4 single-page app. See the [root README](../../README.md) for
setup, and [ARCHITECTURE.md](../../ARCHITECTURE.md) for frontend conventions.

Start the dev server. It proxies `/api` to `http://localhost:8000`:

```bash
npm start
```

Lint and build:

```bash
npm run lint
npm run build
```

`@shared/*` imports resolve to `../../shared`, the scoring, matching and writing engines shared
with the backend.
