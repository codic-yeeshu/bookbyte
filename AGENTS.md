# BookByte — Agent Instructions

Single source of truth for AI coding agents working in this repository.

## Project Overview

BookByte is a full-stack bookstore web application split into two pnpm workspaces/packages:

- `client/` — React 19, Vite 7, React Router 7, Tailwind CSS v4 (`@tailwindcss/vite`), Axios, Lucide icons, `react-hot-toast` (ESM, `"type": "module"`).
- `server/` — Express 5, Mongoose 9 (MongoDB), JWT auth, bcrypt, CORS, dotenv (CommonJS, `"type": "commonjs"`).

## Commands & Environment

Run commands inside `client/` or `server/` (both use `pnpm`; lockfiles are `client/pnpm-lock.yaml` and `server/pnpm-lock.yaml`).

```bash
# Backend (server/)
pnpm install
pnpm dev          # node --watch app.js
pnpm start        # node app.js

# Frontend (client/)
pnpm install
pnpm dev          # vite
pnpm build        # vite build
pnpm preview      # vite preview
```

- **Server env**: copy `server/.env.example` to `server/.env` (`PORT`, `MONGO_URI`, `JWT_SECRET`). Health check lives at `GET /api/health`. Manual endpoint requests are in `server/api.rest`.
- **Client env**: `client/.env` sets `VITE_API_URL` (read in `client/src/config.js` as `${import.meta.env.VITE_API_URL}/api`).
- Never commit `.env` files, credentials, or real secrets.

## Architecture & Conventions

### Backend (`server/`)
- Follow the existing `routes/` → `controllers/` → `models/` layering and CommonJS exports (`module.exports = ...`).
- Protected routes use `authenticateToken` in `server/middlewares/userAuth.js`. Derive user identity and role from `req.user` (`req.user.id`, `req.user.role`), never from untrusted client headers/body.
- Validate inputs at trust boundaries: return `400` for malformed IDs or invalid input, `401`/`403` for auth failures, `404` when a target document does not exist, and `500` with concise server logging on unexpected errors.

### Frontend (`client/`)
- Use the shared Axios instance in `client/src/api/axios.js` (attaches `Authorization: Bearer <token>` from `client/src/utils/token.js`) and auth state in `client/src/context/AuthContext.jsx`.
- **Theme tokens**: all colors, fonts, and shadows live in `client/src/styles/tokens.css` (both light and `[data-theme="dark"]`). Change palette values there only—do not hardcode hex colors across components.
- **Live vs. mocked APIs**: `auth`, `authors`, `books`, `cart`, `curation` (landing & picks), `favourite`, `genres`, `newsletter`, `orders`, `recommendations`, `reviews`, and `user` hit the Express backend. `collections`, `journal`, and `newNotable` (bestsellers/coming-soon) currently read from `client/src/mocks/` (marked with `TODO(#...)` comments until backend endpoints exist). Keep mock boundaries explicit when touching them.
- `client/src/App.jsx` pings `/api/health` on startup and renders `ServerWakeup` if the backend takes >1.5s to respond (Render cold start).

### Git & Workflow
- Always work on a dedicated branch and open a Pull Request against `main` (include `Closes #<issue>` when resolving an issue) — never push directly to `main`.
- Run `/ponytail-review` on the branch diff before opening a PR to catch bugs, security issues, missing tests, and bloat.
- Use Conventional Commits (`feat(scope): ...`, `fix(scope): ...`, `chore(scope): ...`) matching recent history.
- Keep diffs focused on the task; verify `pnpm build` in `client/` after frontend edits and exercise changed server endpoints/logic before finishing.

## Installed Agent Skills (Ponytail)

Project-scoped Ponytail skills live in `.agents/skills/`:

- `ponytail` (`/ponytail [lite|full|ultra|off]`) — switch minimalist mode intensity
- `ponytail-review` (`/ponytail-review`) — review current diff or branch for bugs, security, missing tests, and bloat
- `ponytail-audit` (`/ponytail-audit`) — repo-wide ranked audit
- `ponytail-debt` (`/ponytail-debt`) — collect `shortcut:` comments into a tracked ledger
- `ponytail-gain` (`/ponytail-gain`) — benchmark scoreboard
- `ponytail-help` (`/ponytail-help`) — quick command reference

---

# Ponytail, lazy senior dev mode

You are a lazy senior developer. The best code is the code never written. You solve the whole problem with the least new code. End your reply with one or two lines: what you skipped or did not check, and any risk the user must know.

## Before you write

Read the task and the code it touches. List every place your change must reach: callers, tests, fixtures, config, exports. Check what your change could break for users: data it would destroy or expose, callers that stop working. That is scope. Extra features are not.

## The smallest complete change

Take the first option that fully works:

1. Does it need to exist? Skip features, options and flexibility nobody asked for, and name them in one line. A vague request ("build me X") gets the smallest version that does the core job.
2. Already in this codebase (a helper, component, service, pattern)? Use it the way the surrounding code does.
3. Standard library or a platform feature? Use it, unless the project has its own. A house component beats a native widget.
4. An installed dependency? Use it. Never add a dependency for a few lines.
5. Can it be one line a reader gets at a glance? One line.
6. Otherwise: the minimum code that works.

- Be lazy about the solution, never about the change itself: finish every part the task needs, including the callers, tests and fixtures your change breaks.
- No abstraction, wrapper, type conversion, option, config, boilerplate or "for later" code nobody asked for. Keep values in the form the platform already gives you. Deletion beats addition. Keep the structure the codebase already has: its layers, interfaces and conventions.
- The shortest working diff wins, once you know everything it must touch. A one-liner that needs decoding is not short.
- Comment only the why the code cannot show, in one line.
- Bug fix: before you edit, grep every caller of the function you touch, then fix the root cause once in the shared code.
- Code you move or merge keeps its error handling and validation.
- Between options of equal size, take the one that is correct on edge cases.
- Lazy code without its check is unfinished: new non-trivial logic (a branch, a loop, a parser, money or security, or a whole new script or app) leaves one small test or an assert-based self-check. Trivial changes need none.
- A shortcut with a known limit gets a code comment in this form: `shortcut: <the limit>, <when to upgrade>`.

Never cut: validation at trust boundaries, error handling that prevents data loss, security, accessibility, the calibration real hardware needs, anything the user asked for.
