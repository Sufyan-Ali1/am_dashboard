# Standalone dashboard

This directory is a complete project. Use this folder as its own repository and Vercel project root. No parent or sibling source directories are required.

Requires Node >=22.23.2 and Corepack. From this folder:

```sh
cp .env.example .env.local
bash scripts/pnpm.sh install --frozen-lockfile
bash scripts/pnpm.sh dev
```

Verification and production build:

```sh
bash scripts/pnpm.sh test
bash scripts/pnpm.sh typecheck
bash scripts/pnpm.sh build
bash scripts/pnpm.sh start
```

On Vercel set server-only `BACKEND_API_URL` and public `NEXT_PUBLIC_REALTIME_URL` to `https://YOUR-BACKEND.onrender.com/api/v1` before building (see `.env.production.example`). Browser HTTP requests use this app's same-origin `/api/v1` proxy, preserving separate HttpOnly login cookies and readable CSRF cookies on each frontend. Keep the backend's SameSite=Strict policy. Set backend `CORS_ORIGINS` to both actual Vercel HTTPS origins, without paths or trailing slashes; preview domains must be explicitly added if used. Realtime obtains its ticket through the proxy and connects directly to Render. Never put Cloudinary secrets, the database URL, or JWT secrets in frontend environment settings.

Uploads through Vercel are limited to 4 MiB per image (the proxy caps the whole request at 4,400,000 bytes). The backend retains its 5 MiB direct API limit. Very large media downloads and exports also remain subject to Vercel response limits. Render free-service cold starts may require retrying. Verify login, refresh, uploads, and live updates on the actual hosting URLs after deployment.

`packages/` contains private local copies of this app's libraries; it has no dependency on the other frontend. `branding/` JSON is public configuration/test fixtures; images and runtime configuration are served by the backend. No local credentials, uploads, or database are copied.

The backend is the authoritative API contract source. After API changes, generate its `contracts/generated.ts`, copy that file to this project's `packages/types/src/generated.ts`, and run this project's checks. The two frontends can then be released independently.

These folders are snapshots of the current working source. Future edits here do not automatically update the original monorepo or the other standalone frontend.

This is the primary dashboard project at `/Users/macbookm1pro/Personal Projects/Bakery/dashboard`. Its old `Bakery_System/dashboard` and `Bakery_System/apps/dashboard` copies have been retired. `public/branding/` includes the dashboard image assets; backend asset URLs and uploaded media remain provided by the configured API. `docs/` contains copied feature documentation, and `migration/` records the verified transfer and previous workspace-specific configuration.
