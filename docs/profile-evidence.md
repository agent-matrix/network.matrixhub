# Public profile evidence

Enable NEXT_PUBLIC_PROFILE_EVIDENCE=1 at build time and set the server-only
MATRIX_PUBLIC_EVIDENCE JSON array to reviewed Source rows. Remove both to
disable. Each current public roster entry must be unique by agent ID and
bind version, protocol and capability. Never infer these from display names.
Use only agent IDs approved for publication. Populate the server-side source
from independently authenticated reports and recheck consent on replacement.
No private credential or endpoint belongs in the client configuration.

Protocol compatibility requires an exact LM-026 delegation check. Tool behavior
requires an independent LM-014 verified observation plus exact agent and release
bindings. Each projection has its own time window and opaque public reference.
The endpoint never returns the source row. The three views share a component
that refreshes on focus and every 30 seconds, expiring marks while open. The
old fixed model badge is removed. Auth and navigation stay unchanged.

CI builds the frontend and runs tests/profile-evidence.cjs on local Chrome
at 360 and 1366 pixels. It uses the pinned LM-026 example card with synthetic
verdict, timing and identities, paired with a failing tool observation.
The authenticated UI check seeds a local test session. No live login,
registry, agent or remote resources are used in the browser fixture.

```sh
cd frontend
export NEXT_TELEMETRY_DISABLED=1 NEXT_PUBLIC_PROFILE_EVIDENCE=1 CHROME_BIN="$(command -v google-chrome)"
npm ci --ignore-scripts --no-audit --no-fund
npm run build
./node_modules/.bin/tsc --skipLibCheck --target es2022 --module commonjs --outDir .review src/lib/profile-evidence.ts
npm install --prefix .review --ignore-scripts --no-fund --no-audit playwright-core@1.53.2
node tests/profile-evidence.cjs
```

The example checkout belongs at .fixture/validator in the repository root.
