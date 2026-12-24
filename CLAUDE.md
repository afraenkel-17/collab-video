# collab: brief for a new chat

Read this file before doing anything in this repo. The same overview sits in all nine collab repos; the
part at the end is specific to this repo.

## What collab is

A web app for creating real estate visual content: a 3D scene of each project (plot, buildings, garden,
context), captured views and reference sheets, image generation on several models at once, a video studio,
voice-overs, and an assistant that works inside each project. Owner and only user for now: Adrian
(user id `u_adrian`). App: https://collab-app.collab-tool.workers.dev

## System

Nine Workers on the Cloudflare account **collab-tool** (`b5f871dde8917f390a513a56285bef35`). Each Worker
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
| collab-library | Contributor CRM, reference projects and images, website import, test bench | service binding from collab-app (`/api/library/*`) |
| collab-content | Content packs: sets of images made step by step from recipes, checked by an AI judge | service binding from collab-app (`/api/content/*`) |
| collab-flows | Workflows: drawn graphs of steps, app actions and checks, templates, views of the playbook, packs and assistant turns | service binding from collab-app (`/api/flows/*`) |
| collab-roadmap | Roadmap and requests: bugs, features, ideas with status, lane and a thread; the channel between Adrian, the assistant and Claude build chats | service bindings from collab-app (`/api/roadmap/*`), collab-agent, collab-tool (MCP) |

Shared resources: D1 `collab-db` (`c6d5c352-3ad2-40c1-a165-3d8429359140`), D1 `collab-library-db`
(`5024ed8e-0069-4140-81f9-36d564475fec`, EU jurisdiction, used only by collab-library), D1 `collab-content-db`
(`565c76a7-3e3d-4bdd-a8ce-0098486551ba`, EU jurisdiction, used only by collab-content), D1 `collab-flows-db`
(`1e7811f1-b5e5-4a58-97cf-d9909ca80fe4`, EU jurisdiction, used only by collab-flows), D1 `collab-roadmap-db`
(`60ecf129-2cd1-42c5-99d9-c94da605da5c`, EU jurisdiction, used only by collab-roadmap), R2 `collab-assets`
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

## Architecture principles

Every addition follows these, so the system can grow without rebuilding:

1. **The project owns the data. Functions exist once. Modules only arrange them.** Plans, rooms, furniture, cameras,
   materials, images, texts, boards and workflows each exist once, in the project store (collab-tool, collab-db and R2)
   with versions. Every module, node and the assistant reads and changes them there. No module, node or view keeps
   its own copy: it stores ids, and otherwise only what it needs to run, such as the progress of a job. Merging or
   splitting modules must only change settings.
2. Workers are engines and interfaces, not owners of project content. They are reached through service bindings and
   never read another Worker's database. Things that belong to no project (contributors, roadmap, a user's settings,
   templates and own nodes) may have their own database. Links go by ids.
   Content that is not a file is an item with versions: `/projects/:p/items` (collab-tool `src/items.ts`). Studio and the
   boards of the new Playground are there; `of` in an item names the room or furniture set it belongs to.
   collab-flows and collab-content do not follow rule 1 yet. Do not add to that: new
   project content goes into the project store. They move there step by step (plan of 24 December 2026).
3. One file store with fixed folders per area (`projects/`, `library/`). Access always goes through the owning
   Worker or a signed link.
4. Long jobs run as durable jobs (Durable Objects, Workflows), never inside a single request.
5. Every record has an owner: `org_id` and `owner_id` (users are `u_...`, organisations `o_...`; one
   organisation per user until real accounts exist). Every query filters by organisation.
6. Database changes only add, never rename or drop. Each change is a numbered file in the repo's
   `migrations/` folder, and applied names are recorded in the `_migrations` table of that database.
7. Secrets stay in Cloudflare, never in code, the chat or repos.
8. **The Playground has no functions of its own** (Adrian's original idea, confirmed 24 December 2026). It is a sandbox:
   an empty space with a start screen (file, template, assistant, blank), board files, notes and connections. On it are
   two kinds of cards. *App cards* open the real module (Studio, 3D view, Sketch, Generate, Video and so on), the same
   screen, code and data, on the board. *Throwaway apps* are small things made on the spot by the user or the assistant.
   They run isolated from the app, may read project data, and are deleted or kept as an own node. Never rebuild on
   the board what a module already does. If a card needs something better, improve the module.
   Functions that exist twice confuse users: look in collab-agent `docs/catalog.json` before building anything.

## Working in parallel with other chats

Several chats may work on collab at once. Pushes deploy immediately, so:
- `git pull` before every change and again right before pushing.
- Keep to your area. collab-app is shared by every feature: keep its changes small and pull often.
- Backend API and database changes (collab-tool, collab-library, collab-content, collab-flows, collab-roadmap, D1 schemas) only by one chat at a time.
- Run `npm run check` (and `npm run build` in collab-app) before pushing, then confirm the build succeeded.

## Roadmap

Requests and plans live in collab-roadmap. A build chat reads them with the collab MCP tools (`roadmap_list`,
`roadmap_get`), marks what it works on (`roadmap_update` to in_progress, then in_review or done with a note naming the
commits) and answers in the thread (`roadmap_comment`). New work that comes up goes in as a new item.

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
- **Contributors** (collab-library): CRM of architects and interior designers who may contribute reference
  projects. Status sourced, tested, contacted, talking, contributor, declined; history in `contributor_log`;
  delete removes the person and their history (GDPR requests). `user_id` and `consent_at` stay empty until a
  contributor has an account.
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
- `container/src/blocks.tsx` explainer blocks (key figures, site plan, building options), drawn from data that collab-tool `src/blocks.ts`
  fills in. `StudyPage` draws a finished block as an A4 page. After a change run `node build-preview.mjs` in `container` and push collab-3d too.
- A new composition also needs the spec validator and guide in collab-tool and the app's video builder.
