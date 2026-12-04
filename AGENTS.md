# Agent instructions

- Treat files under `src/` as the source of truth. The root `index.html` is a generated, self-contained single-file build.
- Whenever a task changes application source, assets, build configuration, or other build inputs, run `npm run build` before finishing. This regenerates the root `index.html` with the latest bundled content; do not copy code into it manually.
- If the build cannot complete, report that the root `index.html` was not regenerated.
