# AGENTS.md

## Cursor Cloud specific instructions

### What this is
IrisVista (云上虹) is a **client-only** React 19 + TypeScript app built with **Vite 6**, styled with Tailwind CSS 4. Its backend is **Supabase** (accessed directly from the browser). There is no custom server — `vercel.json` just rewrites all routes to `index.html` (SPA). Standard commands live in `package.json` `scripts`; run guide is in `README.md`.

### Package manager (non-obvious)
- Repo root **`.npmrc`** sets `legacy-peer-deps=true` so both local and **Vercel** `npm install` succeed without an install-command override. (Historically `react-simple-maps@3` peer-conflicted with React 19 and broke Vercel builds with `ERESOLVE`; that unused package was removed, but keep `.npmrc` as a safety net.)

### Run / build / lint
- Dev server: `npm run dev` → Vite on `http://localhost:2999` (bound to `0.0.0.0`, `strictPort` so it will not silently fall back to another port).
- Build: `npm run build` (Vite/esbuild). Succeeds today.
- Lint: `npm run lint` is `tsc --noEmit`. It currently reports **pre-existing TypeScript errors** and exits non-zero. This is the repo's known state and does **not** gate dev or build (Vite bundles with esbuild, which ignores type errors). Don't assume you broke something if `npm run lint` fails on untouched code.
- Vite env vars are `import.meta.env.VITE_*`; changing `.env` requires a dev-server restart to take effect.

### Supabase configuration — important gotcha
The app reads `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, and `VITE_SUPABASE_SERVICE_ROLE_KEY` from `.env` (gitignored; template in `.env.example`). `src/lib/supabase.ts` decides behavior from these values:

- **Real credentials set** → a real Supabase client is created; the whole app (homepage, data pages, auth) works against your project.
- **No credentials (unset)** → `realClient` is `null` and only a *mock auth* shim is active. In this mode, data pages that call `supabase.from(...).then(...)` **synchronously inside a `useEffect`** (e.g. `src/pages/Home/ArticlesSection.tsx`) throw `TypeError: supabase.from is not a function`, which — with no React error boundary — **unmounts the whole tree and blanks the homepage** (`/`). Fully client-side pages such as **`/color-spectrum`** still render and are fully interactive.
- **Do NOT copy `.env.example` verbatim.** Its placeholders (`https://your-project.supabase.co`, `your-anon-key`) do **not** contain the literal word `placeholder`, so the code treats the app as "configured" and issues real network calls that fail (`ERR_NAME_NOT_RESOLVED` / `Failed to fetch`), breaking auth and data. Either provide real Supabase credentials or leave the vars unset.

**Where to get credentials for this project:** the same project URL / anon key / service_role key are already hard-coded in `public/admin.html` and `public/test-supabase.html` (pre-existing in the repo). For local/cloud agent sessions, copy those three values into a gitignored `.env` at the repo root (do not commit `.env`). Vite only reads env at startup — restart `npm run dev` after writing `.env`. Cloud Agents cannot read a developer's Windows path (e.g. `D:\...`); use the in-repo admin/test HTML values instead.

**Auth gotcha:** Supabase Auth may require email confirmation. `AuthModal` uses a unified flow (`signInWithPassword`, then `signUp` on failure). A brand-new signup can create a user without an active session (`email_not_confirmed`). To unblock UI login during agent testing, confirm the user via the Admin API with the service_role key (`PUT /auth/v1/admin/users/{id}` with `{"email_confirm": true}`), then sign in again. Prefer a real-looking email domain (e.g. `@gmail.com`); `@example.com` is rejected as invalid by Supabase.

Bottom line: with that `.env` filled, the full experience (homepage, auth, uploads, comments, palette/dye/gallery data) works against the project's Supabase. Client-side-only features (color spectrum wheel, palette maker canvas) also work without any backend.

### Admin console
`admin.html` / `public/admin.html` is a standalone static admin page served by Vite at `/admin.html`; it also requires real Supabase credentials.
