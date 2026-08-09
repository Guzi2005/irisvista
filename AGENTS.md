# AGENTS.md

## Cursor Cloud specific instructions

### What this is
IrisVista (云上虹) is a **client-only** React 19 + TypeScript app built with **Vite 6**, styled with Tailwind CSS 4. Its backend is **Supabase** (accessed directly from the browser). There is no custom server — `vercel.json` just rewrites all routes to `index.html` (SPA). Standard commands live in `package.json` `scripts`; run guide is in `README.md`.

### Package manager (non-obvious)
- Use **npm** with **`--legacy-peer-deps`**. `react-simple-maps@3` declares a peer of React 16/17/18 but the project uses React 19, so a plain `npm install` fails with `ERESOLVE`. The startup update script already runs `npm install --legacy-peer-deps`.

### Run / build / lint
- Dev server: `npm run dev` → Vite on `http://localhost:3000` (bound to `0.0.0.0`).
- Build: `npm run build` (Vite/esbuild). Succeeds today.
- Lint: `npm run lint` is `tsc --noEmit`. It currently reports **pre-existing TypeScript errors** and exits non-zero. This is the repo's known state and does **not** gate dev or build (Vite bundles with esbuild, which ignores type errors). Don't assume you broke something if `npm run lint` fails on untouched code.
- Vite env vars are `import.meta.env.VITE_*`; changing `.env` requires a dev-server restart to take effect.

### Supabase configuration — important gotcha
The app reads `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_SUPABASE_SERVICE_ROLE_KEY` from `.env` (gitignored; template in `.env.example`). `src/lib/supabase.ts` decides behavior from these values:

- **Real credentials set** → a real Supabase client is created; the whole app (homepage, data pages, auth) works against your project.
- **No credentials (unset)** → `realClient` is `null` and only a *mock auth* shim is active. In this mode, data pages that call `supabase.from(...).then(...)` **synchronously inside a `useEffect`** (e.g. `src/pages/Home/ArticlesSection.tsx`) throw `TypeError: supabase.from is not a function`, which — with no React error boundary — **unmounts the whole tree and blanks the homepage** (`/`). Fully client-side pages such as **`/color-spectrum`** still render and are fully interactive.
- **Do NOT copy `.env.example` verbatim.** Its placeholders (`https://your-project.supabase.co`, `your-anon-key`) do **not** contain the literal word `placeholder`, so the code treats the app as "configured" and issues real network calls that fail (`ERR_NAME_NOT_RESOLVED` / `Failed to fetch`), breaking auth and data. Either provide real Supabase credentials or leave the vars unset.

Bottom line: to develop/preview the **full** experience (homepage, auth, uploads, comments, palette/dye/gallery data) you need a real Supabase project's URL + anon key (+ service role key for storage/admin writes). Client-side-only features (color spectrum wheel, palette maker canvas) work without any backend.

### Admin console
`admin.html` / `public/admin.html` is a standalone static admin page served by Vite at `/admin.html`; it also requires real Supabase credentials.
