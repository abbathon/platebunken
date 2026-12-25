# syntax=docker/dockerfile:1
#
# platebunken-server. ARCHITECTURE.md §3.1.
#
#   docker compose up -d --build
#
# Two things make this image small and dull, and both are deliberate:
#
#   1. There are NO runtime dependencies. Not "few" — none. The store is `node:sqlite`, the
#      server is `node:http`, and the Music Assistant client is the global WebSocket. So the
#      runtime stage carries no node_modules at all, and there is no supply chain to audit or
#      to patch at 11pm. §5.1 made that choice for the database; it turned out to hold for the
#      whole server. (No npm dependencies, that is: the music-video worker needs two programs,
#      ffmpeg and a pinned, checksummed yt-dlp, installed near the end of this file.)
#
#   2. There is no compile step for the server. Node strips the types and runs the .ts files
#      directly, so what is deployed is what is in the repo — no dist/ of compiled server code
#      to drift out of step with its source. Only the PAGE is built, because a browser cannot
#      do the same.
#
# No credential is ever baked in. There is no ENV for a token and no COPY of .env: a layer is
# public the moment the image is, and `docker history` reads it back. Secrets arrive at run
# time through compose's `env_file:`. The test for this image is that it could be published
# without redacting anything.

# ── build the page ────────────────────────────────────────────────────────
FROM node:26-alpine AS build
WORKDIR /app

# Dependencies first, so editing a source file does not re-resolve the whole tree.
COPY package.json package-lock.json ./
RUN npm ci

COPY tsconfig.json ./
COPY src ./src
# A test measures the studio's sound sets with the script that made them, and the type check below
# reads the tests too. Only this stage has it.
COPY scripts/studio-banks.ts ./scripts/studio-banks.ts

# Fail the build on a type error rather than shipping it. This is the only place the check
# is enforced automatically, and the page is the half that cannot be fixed by restarting.
RUN npm run typecheck && npm run build


# ── run ───────────────────────────────────────────────────────────────────
FROM node:26-alpine AS runtime
WORKDIR /app

# OCI metadata, so the published package states its own provenance and licence rather than
# making someone go and look. The fonts under dist/public/fonts are NOT MIT — they are SIL
# OFL 1.1 and carry their own OFL.txt beside them, which is how that licence travels.
LABEL org.opencontainers.image.title="platebunken" \
      org.opencontainers.image.description="A record vault for a pre-reader" \
      org.opencontainers.image.source="https://github.com/abbathon/platebunken" \
      org.opencontainers.image.licenses="MIT"

ENV NODE_ENV=production \
    PORT=8080 \
    HOST=0.0.0.0 \
    PUBLIC_DIR=/app/dist/public \
    DATABASE_PATH=/data/platebunken.sqlite

# The server's own source, and the built page. No node_modules: see above.
#
# Only the directories that actually RUN here — an image should contain what it runs and
# nothing more. `src/ui` is the page's TypeScript, which Vite has already turned into
# dist/public in the build stage, and `src/theme` is compiled into that same bundle.
#
# `src/curate` and `src/cli.ts` are here because of what "runs" turned out to mean. They were
# left out on the reading that curation was a developer's task run from a checkout — and that
# was the bug: `scripts/` never shipped, so once the container WAS the deployment there was no
# reachable way to refill the review queue, and `npm run curate` on a laptop wrote to a stale
# copy of the store that is no longer the product. Curation is now scheduled in-process
# (src/server/curation.ts) and reachable as `pb curate`, so it runs here and belongs here.
# The MIT licence requires its notice to travel with every copy, and an image is a copy.
# The fonts' OFL ships separately, beside the fonts themselves in dist/public/fonts/.
COPY LICENSE ./
COPY package.json ./
COPY src/ma ./src/ma
COPY src/store ./src/store
COPY src/server ./src/server
COPY src/curate ./src/curate
COPY src/ukeplan ./src/ukeplan
COPY src/alarm ./src/alarm
# The learning games' words: the server says these and no others (app.ts /api/studio/word).
COPY src/ui/src/studio/games/learn/words.ts ./src/ui/src/studio/games/learn/words.ts
# Where the way back out of a game may go: one rule, for the play page and for the server.
COPY src/ui/src/games/hold.ts ./src/ui/src/games/hold.ts
COPY src/cli.ts ./src/cli.ts
COPY --from=build /app/dist/public ./dist/public

# `pb` on PATH, so the documented command is the command an operator types:
#
#   docker compose exec platebunken pb curate --write
#
# A shim rather than a bin entry in package.json, because there is no npm install step in this
# stage and there are no node_modules for npm to link into.
RUN printf '#!/bin/sh\nexec node /app/src/cli.ts "$@"\n' > /usr/local/bin/pb \
 && chmod +x /usr/local/bin/pb

# The store's directory, owned by the unprivileged user the process runs as. A named volume
# mounted here on first creation inherits this ownership, which is what stops the container
# coming up unable to write the one file that matters.
RUN mkdir -p /data && chown -R node:node /data
VOLUME ["/data"]

# His music videos (docs/plans/2026-12-13-music-videos.md): ffmpeg and a pinned yt-dlp. The only
# programs this image carries besides node, and only the server's video worker runs them, with
# argument arrays (src/server/proc.ts).
#
#   - ffmpeg from Alpine's own packages (this image is Alpine, not Debian): converts what the
#     kiosk cannot play, and merges yt-dlp's separate video and audio.
#   - yt-dlp as the official standalone musl build, pinned and checked against the release's
#     SHA2-256SUMS. Standalone because it bundles its own Python and yt-dlp-ejs (YouTube's
#     JavaScript challenges); node, already here, is the JS runtime it is told to use
#     (`--js-runtimes node`). No pip and no Python in the image. YouTube breaks yt-dlp now and
#     then: /admin → Videoer shows the version and the last failure, and a release bumps these
#     three ARGs (the version, and both sums from that release's SHA2-256SUMS).
ARG TARGETARCH
ARG YTDLP_VERSION=2026.12.06
ARG YTDLP_SHA256_AMD64=de21a46c4d117fcf3f5385772a25e906923718a0d9540a5826abb8c77eeead80
ARG YTDLP_SHA256_ARM64=cec99908fc61561d909a8b36fba78c089eb95594ffb23d58778378526e76ff47
RUN apk add --no-cache ffmpeg ca-certificates \
 && case "$TARGETARCH" in \
      amd64) f=yt-dlp_musllinux; sum="$YTDLP_SHA256_AMD64" ;; \
      arm64) f=yt-dlp_musllinux_aarch64; sum="$YTDLP_SHA256_ARM64" ;; \
      *) echo "no yt-dlp build for $TARGETARCH" >&2; exit 1 ;; \
    esac \
 && wget -q -O /usr/local/bin/yt-dlp "https://github.com/yt-dlp/yt-dlp/releases/download/$YTDLP_VERSION/$f" \
 && echo "$sum  /usr/local/bin/yt-dlp" | sha256sum -c - \
 && chmod 0755 /usr/local/bin/yt-dlp

USER node
EXPOSE 8080

# Ask the app, not the port. A container whose socket is open but whose store will not open
# is a container that must not be reported healthy: it serves an empty crate, which looks to
# a four-year-old exactly like all of his music being gone.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

# Exec form, so the process is PID 1 and receives SIGTERM directly — index.ts closes the
# store on it rather than being SIGKILLed mid-write ten seconds later.
CMD ["node", "src/server/index.ts"]
