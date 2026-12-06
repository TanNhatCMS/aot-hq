# syntax=docker/dockerfile:1
# Multi-stage build: compile the single binary, then ship it alone.
# Views + public assets are embedded in the binary (laravel::embed!), so the
# runtime image needs no source tree beside the binary.
FROM rust:1.100-bookworm AS builder
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
# Pre-fetch dependencies before copying sources (better layer caching).
RUN mkdir -p src && echo 'fn main() {}' > src/main.rs && echo '' > src/lib.rs \
    && cargo build --release 2>/dev/null || true
COPY . .
# The dummy build above left `aot-hq`/`app` artifacts cargo still deems fresh:
# it only recompiles a source whose mtime is newer than the artifact, and COPY
# keeps the checkout's (older) mtimes. Touch the sources so the real crates are
# rebuilt instead of shipping the `fn main() {}` stub.
RUN find src -name '*.rs' -exec touch {} + && cargo build --release

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends wget ca-certificates \
    && rm -rf /var/lib/apt/lists/*
COPY --from=builder /app/target/release/aot-hq /usr/local/bin/aot-hq
# APP_URL and APP_KEY are REQUIRED at runtime — the framework validates the
# request Host against APP_URL and needs a full APP_KEY to render web pages:
#   - APP_URL missing, or not matching the request Host (e.g. the container
#     runs behind example.com but APP_URL is still 127.0.0.1:8000) ->
#     HTTP 400 on EVERY route except /up.
#   - APP_KEY missing, or truncated (e.g. losing the trailing `=` padding of
#     the base64 value) -> HTTP 500 on `/` (web pages need the key).
# Pass both at build time (--build-arg) or at run time (docker run -e /
# compose `environment:`). NEVER bake a real key into the image: use build
# args only for throwaway local images, and prefer runtime -e for deploys.
ARG APP_URL=http://127.0.0.1:8000
ARG APP_KEY=
ENV APP_ENV=production \
    APP_DEBUG=false \
    SERVER_HOST=0.0.0.0 \
    SERVER_PORT=8000 \
    APP_URL=${APP_URL} \
    APP_KEY=${APP_KEY}
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:8000/up || exit 1
CMD ["aot-hq"]
