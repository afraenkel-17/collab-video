# collab: brief for a new chat

Read this file before doing anything in this repo. The same overview sits in all five collab repos; the
part at the end is specific to this repo.

## What collab is

A web app for creating real estate visual content: a 3D scene of each project (plot, buildings, garden,
context), captured views and reference sheets, image generation on several models at once, a video studio,
voice-overs, and an assistant that works inside each project. Owner and only user for now: Adrian
(user id `u_adrian`). App: https://collab-app.collab-tool.workers.dev

## System

Five Workers on the Cloudflare account **collab-tool** (`b5f871dde8917f390a513a56285bef35`). Each Worker
has its own private GitHub repo `afraenkel-17/<name>`, and Workers Builds deploys every push to `main`
right away. Check a deploy through the API:
`GET /accounts/{account}/workers/services/{name}` (script_tag), then
`GET /accounts/{account}/builds/workers/{script_tag}/builds`.

| Worker | Role | Reached by |
|---|---|---|
| collab-app | Vite + Preact frontend, forwards `/api/*`, `/viewer/*`, `/api/agent/*` | public URL |
| collab-tool | Backend: `AppApi` entrypoint (private API), MCP server, image generation, capture, scenes, documents, videos, voice | service bindings; `/mcp` and signed links public |
| collab-3d | Static viewer pages, mainly `public/viewer/scene.html` (three.js r128 renderer) | service bindings only |
| collab-agent | The assistant, one Durable Object per project; reads through `AppApi`, actions need approval | service binding from collab-app |
| collab-video | Remotion renderer in a Cloudflare Container, `VideoApi` entrypoint | service binding from collab-tool |

Shared resources: D1 `collab-db` (`c6d5c352-3ad2-40c1-a165-3d8429359140`), R2 `collab-assets`
(files under `projects/<project>/...`), KV `collab-oauth`, AI Gateways `collab-images` and
`collab-agent` (Unified Billing), Browser Run for server side captures. Workers Paid is active.

## Rules (always)

- Never touch anything in the old Cloudflare account `546a3990bdf196bb87001458e98b4b52`. Always pass the
  collab-tool account id explicitly and check the account name before any change.
- Passcodes, keys and secrets never go into the chat or a repo. Secrets live as Worker Secrets
  (`OWNER_PASSCODE` set by Adrian, `FILE_SIGNING_SECRET`, `SESSION_SECRET`). If a new random secret is
  needed, generate it inside Cloudflare API code and never print it.
- Do not author project scene data yourself (buildings, plots, elements of real projects). The app and the
  assistant must be able to do it without help. Throwaway local test data is fine.
- Do not change existing resources you were not asked to change ("we don't touch existing stuff").
- Writing style for anything Adrian reads: plain words, no dashes as sentence punctuation, and only what was
  asked for (no extra sections or features).

## Working in parallel with other chats

Several chats may work on collab at once. Pushes deploy immediately, so:
- `git pull` before every change and again right before pushing.
- Keep to your area. collab-app is shared by every feature: keep its changes small and pull often.
- Backend API and database changes (collab-tool, D1 schema) only by one chat at a time. Database changes
  only add (new tables or columns), never rename or drop.
- Run `npm run check` (and `npm run build` in collab-app) before pushing, then confirm the build succeeded.

## Key concepts

- **Scene** (`collab-tool/src/scene.ts`, guide `sceneguide.ts`): JSON format `collab-scene` v1, metres,
  x east, z south, y up. Changed by ops (`set`, `add`, `remove`, `replace`), validated, stored as numbered
  versions in `scene_versions`. Includes `site` (plot, limits, `location`), `buildings`, `trees`, `items`
  (pins with a height or block stand-ins), `measurements`, `dimensions`, `sun` (date, time), `elements`
  (codes like AR1 with name, description, reference photo).
- **Project location**: `projects.address` (an address or at least town and country) with approximate
  `lat`/`lon` looked up on create or edit (OpenStreetMap). Used for the sun when the scene has no location.
- **Renderer** (`collab-3d/public/viewer/scene.html`): builds any scene; every mesh is tagged
  (`userData.t`, e.g. `buildings.house.windows`). Coded view, reference sheet (`?sheet=1`), sun and
  shadows, dimension lines, compass with coordinates, notes (`window.collabNotes()`), embedding API by
  same-origin calls (`collabCapture`, `collabState`, `collabSetScene`, `collabCoded`, `collabPick`, ...).
- **Captures and notes**: captures are stored as project inputs in R2; their notes (light direction relative
  to the camera, scale, measurements, item heights) are kept in customMetadata and added to the prompt on
  the Generate page.
- **Assistant**: read tools run directly, action tools are proposals the user approves; all logged in
  `agent_actions`.
- **Videos**: spec validated in collab-tool (`videospec.ts`, guide `videoguide.ts`), rendered by
  collab-video, stored under `projects/<p>/videos/`, also shown in the Gallery.

## Testing

Test locally with puppeteer (`/usr/bin/google-chrome`, swiftshader) against throwaway data: for the app,
serve `collab-app/dist` plus `collab-3d/public/viewer` with a small mock of `/api`; for the renderer, open
`scene.html?src=<local json>`. Look at screenshots before pushing UI changes.

## This repo: collab-video (renderer)

- `src/index.ts` `VideoApi`, `RenderJob` Durable Object with the container, `AssetProxy`.
- `container/` the Remotion project (`src/Root.tsx` compositions, `src/spec.ts`), `server.mjs`, Dockerfile;
  `container/preview/` the browser preview, built into collab-3d.
- A new composition also needs the spec validator and guide in collab-tool and the app's video builder.
