# QuantX Frontend New

`quantx_frontend_new` is the active production UI for QuantX. `render.yaml` deploys this workspace, so user-facing UI work should land here unless deployment is being changed at the same time.

## Local Run

From `quantx_frontend_new`:

```powershell
npm install
Copy-Item .env.example .env
npm run dev
```

Default local assumptions:

- Vite serves the app on `http://localhost:5173`
- `VITE_API_BASE_URL=/api`
- `VITE_BACKEND_PROXY_TARGET=http://localhost:8080`
- `/api` requests proxy to the Spring Boot backend

## Validation

Run these before handing UI work back:

```powershell
npm run lint
npm run build
```

## Current App Areas

Important production components live in:

- `src/components/Overview.tsx`
- `src/components/CloudStack.tsx`
- `src/components/ReviewQueue.tsx`
- `src/components/TaxFlow.tsx`
- `src/components/AdminModules.tsx`
- `src/api.ts`
- `src/types.ts`

The current TaxFlow and review experience includes:

- Form 4A preview and official PDF download
- Business GCT profile editing
- Form 4A draft editing and validation
- line-level provenance and source-record drilldown
- review-queue tax metadata correction for GCT semantics

## Workspace Boundary

`quantx_frontend` still exists as a parallel workspace with older files and extra tests, but it is not the deployed target. If the request is specifically about the shipped UI, change `quantx_frontend_new`.
