# collab-video

Renders videos for the collab tool with Remotion inside a Cloudflare Container. Private: no public URL, reached only by
`collab-tool` through the `VideoApi` entrypoint.

## Parts

- `container/`: the render image. `src/` holds the Remotion compositions (currently `Montage`), driven by a JSON spec
  (`src/spec.ts`). `server.mjs` is a small HTTP server on port 8080: `/health`, `POST /render`, `/status`, `/output`,
  `/poster`, `POST /cancel`. The bundle and Chrome Headless Shell are prepared at image build time.
- `src/index.ts`: the Worker.
  - `VideoApi.start(id)` / `cancel(id)`: called by collab-tool after it validated the spec and created the
    `video_renders` row.
  - `RenderJob`: one Durable Object per render. Alarms drive it: wait for a free slot (`MAX_CONCURRENT`), start the
    container (`INSTANCE`, no internet), post the job, poll progress into D1, copy MP4 and poster to R2
    (`projects/<p>/videos/<id>.mp4|jpg`), record cost, stop the container.
  - `AssetProxy`: the container reads project files at `http://assets.internal/<key>`; the proxy serves them from R2,
    limited to the render's own project, with byte ranges.

## Adding a composition

Add a component and a `<Composition>` in `container/src/Root.tsx`, extend the spec, and teach the backend validator and
the assistant's guide in collab-tool about it.

## Deploy

Workers Builds runs `npx wrangler deploy`, which builds the Dockerfile and pushes the image. Requires Workers Paid.

## Preview in the app

`container/preview/` is a Remotion Player page that previews a spec in the browser without rendering. Build it into the
viewer repo with `cd container && npm run preview` (writes `../../collab-3d/public/viewer/video/`), then commit collab-3d.
Rebuild it whenever a composition changes.
