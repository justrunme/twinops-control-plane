# Changelog

All notable TwinOps changes are listed here. Dates are UTC.

## Unreleased

### Fixed
- Live UI and timeline round telemetry values instead of printing raw floats
- Live UI links are readable on the dark background
- A second reconcile in one live session no longer reports a false Scanner01 revision drift
- The reconcile overlay is added to `root.usda` with the comma OpenUSD requires, so the stage opens in USD tools after a reconcile

## [1.5.1] - 2026-11-22

PyPI publication release:

### Added
- PyPI Trusted Publishing workflow for package distribution
- Enhanced project metadata with comprehensive URLs and classifiers

## [1.5.0] - 2026-10-11

PLM REST reliability, MQTT sensor reliability, and operator trust hardening since 1.4.4:

### Added
- REST PLM reliability: mock HTTP server (ETag/304, 409, 5xx, timeout, auth), `PlmSyncSession` with exponential backoff + jitter and idempotent outage resync
- DigitalTwin `spec.plm` / `status.plm` + `PlmSynced` / `PlmConflict` conditions; kind E2E `make operator-plm-e2e`
- MQTT ingest reliability: per-sensor sequence/timestamp ordering, dedupe window, session resume, TTL STALE/UNKNOWN, bounded clock skew; drift treats STALE as not-synced
- `make mqtt-reliability-e2e` (Mosquitto replay asserts)
- EVIDENCE claims for mock PLM reliability, SSRF allowlist, and MQTT reliability

### Security
- PLM SSRF hardening: operator `--plm-host-allowlist` / `--plm-allow-private`, DNS+redirect private IP blocking, https required when token set (unless lab private), capped response bodies
- Remove `spec.twinopsctl` — binary path is operator-only (`--twinopsctl` / env)
- Restrict `manifestPath` / `desiredPath` / `observedPath` to `--manifest-base-dir` allowlist
- Validate `liveAPIURL` (http/https, SSRF guard; optional host allowlist)
- Secrets RBAC is namespaced Role(s) / RoleBindings in `secretNamespaces` only
- 401/403 → permanent AuthFailed (no infinite retry); bump_revision requires item ETag for If-Match

### Reliability
- Per-generation build dirs under managed workspace (`…/<uid>/g<generation>`)
- Transient errors return to the workqueue (exponential RateLimiter); `Stalled` for permanent InvalidSpec
- Omitted PLM revision/lifecycle treated as track-latest (explicit fail-closed only when required fields are present but invalid)

### Tests
- envtest controller suite; CI coverage gate ≥ 60% for `./controllers`
- PLM REST contract/reliability unit tests; MQTT reliability unit + broker E2E

## [1.4.4] - 2026-10-10

Maintenance and hardening since 1.4.3:

### Changed
- CI and Security workflows keep `push` to `main` and `pull_request` (publish/GPU remain tag/manual)
- Drift SARIF CI step and `scripts/e2e_demo.sh` no longer mask non-zero exits; only expected drift codes (0/1/3) pass
- Security SBOM steps fail closed (`continue-on-error` removed)
- GPU validate copies NVENC smoke artifacts without `|| true`
- Dependabot updates are grouped per ecosystem (pip, npm, gomod, github-actions, docker)
- Go toolchain **1.26.9**; `golang.org/x/net` **v0.60.0** (govulncheck / HTTP/2 fixes)
- Operator image builds with `golang:1.26.9-bookworm`; oras deps bumped (`x/crypto` ≥ 0.55, `x/net` ≥ 0.60)
- Runtime Docker bases run `apt-get upgrade` before install
- Helm/image tags aligned to **1.4.4**

### Fixed
- README / demo docs: incident replay paths use `desired.yaml` and `telemetry.json`
- README repository layout: removed non-existent `usd/` tree

## 1.4.3 — 2026-08-02

Small correctness pass (no new product surface):

- Inline publish idempotency uses **`(contentDigest, publishFingerprint)`** — changing OCI repo / S3 bucket re-publishes even if the bundle is unchanged
- Job respects **`outputPublish.enabled: false`** and **`mode: none`** (no Job-side OCI/S3 push); `enabled` is part of the publish fingerprint
- Job mode updates **`twinops_drift_findings`**
- Dockerfile builds ORAS without `|| true` (fail closed on dep issues)

## 1.4.2 — 2026-08-02

Remote isolated Job path correctness (no new product surface):

- **Structured Job drift** in `result.json` → `status.drift` (Synced/Detected); fatal drift tool errors abort **before** publish
- **Execution key** = hash(input digest + publish-spec): changing mode/repository/bucket/secrets creates a new Job
- E2E: Job+S3 direct publish + publish-spec re-key; assert Job drift status is not Unknown
- Docs: operator install tags → 1.4.2; Job exec-key / ConfigMap-input limits documented

## 1.4.1 — 2026-08-02

Correctness release so ConfigMap/OCI/S3 + Job isolation are production-lean (not preview):

- **Jobs keyed by input digest** (`{twin}-build-{digest12}`), not CR generation — input ConfigMap updates always create a new Job
- **Fail-closed OCI/S3** by default; ConfigMap lab fallback only with `allowLabFallback: true` / `TWINOPS_ALLOW_LAB_FALLBACK=1`
- Operator image includes **oras + AWS CLI**; `DOCKER_CONFIG` wired for `registrySecretRef`
- OCI URI is immutable **`oci://repo@sha256:<manifest-digest>`** (content digest stays in status)
- **Job-side OCI/S3 publish** — large bundles never bridge through a result ConfigMap
- Result ConfigMaps get OwnerReference + finalizer cleanup
- Namespaced mode: **build ServiceAccount per watched namespace**
- CR no longer accepts arbitrary `build.image` / `build.serviceAccountName` (Helm/env only)
- CRD: single `outputPublish` schema (duplicate key removed)
- Tests: buildjob digest keying, fail-closed publish; E2E: job input-update, local registry + MinIO

## 1.4.0 — 2026-08-02

Production-lean single-twin control plane:

- **Immutable output revisions** (ADR-0024): ConfigMap `{name}-output-r{N}` (`immutable: true`), history on status; modes `configmap|oci|s3`
- **Isolated builds** (ADR-0023): `spec.build.mode=job` runs `twinops-job` in a sandboxed Kubernetes Job (resources, deadline, non-root)
- OCI/S3 publish with Secret refs (preview quality in 1.4.0; hardened in 1.4.1)
- Helm: build SA + Job RBAC; `TWINOPS_BUILD_IMAGE` / `TWINOPS_OPERATOR_IMAGE`
- Keep last `keepRevisions` (default 5); same content digest does not mint a new revision

## 1.3.1 — 2026-08-02

Pilot correctness (no new product surface beyond durable output completeness):

- Deterministic `bundle.tar.gz` output with recursive `assets/` (ADR-0022); excludes volatile reports
- Stable content digest/revision across rebuild + operator restart
- E2E extracts bundle and runs `Usd.Stage.Open` (pxr) when available
- Controller-owned workspace `/tmp/twinops/<ns>/<uid>` only; safe finalizer cleanup
- Helm: `artifactRequireURLDigest`, pod/container `securityContext`, `leaderElect`
- Events only on phase transition; condition `LastTransitionTime` only when changed
- Security: Trivy streaming-sidecar; prior govulncheck/`x/net`+`x/text` bumps included

## 1.3.0 — 2026-08-01

**Single-twin pilot ready** control plane:

- Durable output publish: `status.output.{uri,digest,revision}` → ConfigMap `{name}-output` (ADR-0021)
- `status.inputDigest` (+ keep `artifactDigest` alias); build idempotency on generation+inputDigest
- Reconcile `--build-timeout` / `--max-concurrent-reconciles`; Prometheus metrics; K8s Events
- Operator out-of-cluster E2E asserts published output ConfigMap digest
- Helm `rbac.mode=cluster|namespaced` + `--watch-namespaces`
- In-cluster Helm kind E2E: image load → helm install → digest change → Pod restart recovery
- Supply-chain: govulncheck, npm audit, Trivy image scan, Syft SBOM (security workflow)
- Includes 1.2.1 correctness (Helm sample `outputDir`, finalizer cleanup, artifact size/DNS fail-closed)

## 1.2.1 — 2026-08-01

Correctness patch (no new product surface):

- Honest streaming encoder fields: `ingestEncoder` / `webrtcEncoder` / `mediaPath=nvenc-mpegts-aiortc`
- Software WebRTC test receives frames; NVENC smoke + GPU workflow use real offer/`track.recv()`
- Atomic artifact materialize (staging rename, stale-file cleanup, `expectedDigest`, SSRF policy)
- Kind operator ConfigMap artifact E2E in CI (`scripts/operator_artifact_e2e.sh`)
- Operator watches artifact ConfigMaps and re-reconciles on change; E2E uses `kubectl replace`
- Helm sample `outputDir` defaults to `/tmp/twinops/...` (writable emptyDir mount)
- Finalizer cleans workspace (and best-effort `{name}-output` ConfigMap) on CR delete
- Artifact download limits fail closed with explicit size errors; max files; duplicate basename reject
- DNS SSRF fail-closed on lookup failure; optional `TWINOPS_ARTIFACT_REQUIRE_URL_DIGEST=1`

## 1.2.0 — 2026-08-01

- Production hardening: Helm live ENTRYPOINT/args fix, synced image tags, deploy smoke CI
- Host NVENC bridge (`ffmpeg h264_nvenc` → MPEG-TS → **aiortc** WebRTC encoder; not end-to-end NVENC RTP)
- Publish `twinops-streaming-sidecar` image on release
- DigitalTwin `artifactSource` (ConfigMap / HTTP bundle) with `status.artifactDigest`
- Optional pxr OpenUSD validation (`twinops[usd]`, CI job)
- Manual GPU validation workflow; README lifecycle visual; drop unmeasured “70%” claim

## 1.1.0 — 2026-08-01

- Real Kit GPU encoder path (ADR-0020): `auto|mock|software|nvenc` probe
- Optional `twinops[streaming]` (`aiortc`/`av`) for real WebRTC video track
- `kit-file` frame source + browser input bridge (`/input`, datachannel, JSONL mirror)
- Stream metrics: startupTimeMs, FPS, bitrate, disconnects (status + Prometheus)
- GPU-free lab-echo fallback remains default without streaming extras
- Docs: `docs/gpu-streaming.md`, updated streaming sidecar guide

## 1.0.0 — 2026-07-31

- Stable **reference architecture** release (see `docs/ops-checklist-1.0.md`)
- SQLite `twinopsctl state backup|restore` + backup/restore docs
- Compatibility matrix, upgrade notes (0.10 → 0.11 → 1.0)
- On-demand security scan (`make security-scan`, release-only Actions workflow)
- NVENC/Kit App Streaming encoder deferred to 1.1

## 0.11.0 — 2026-07-31

- Rename `make portfolio-demo` → `make e2e-demo`
- Single-session Kit streaming sidecar (`twinopsctl streaming-sidecar`) — ADR-0019
- Session create/delete, idle timeout, health/ready, GPU metrics, mock frames
- Live API `kit-sidecar` mode via `TWINOPS_STREAMING_SIDECAR_URL`
- Ops checklist toward 1.0 (`docs/ops-checklist-1.0.md`)

## 0.10.0 — 2026-07-31

- Productization: `make e2e-demo` canonical E2E lifecycle (ADR-0018)
- SQLite persistence for timeline / proposals / audit (`serve --db`)
- `incident replay --verify` with expectedFinalState / expectedCriticalDrifts
- PLM File/REST contract tests; Kit session-layer highlight state machine

## 0.9.0 — 2026-07-31

- Generic File + REST PLM adapters (`FilePlmAdapter`, `RestPlmAdapter`) — ADR-0017
- `twinopsctl plm get` and `--catalog` / `--url` sources
- Adapter SDK docs (`docs/plm-adapters.md`)

## 0.8.0 — 2026-07-31

- TwinIncident export/replay (`twinopsctl incident export|replay`) — ADR-0016
- Sample heat-spike incident fixture for offline narrative replay

## 0.7.0 — 2026-07-31

- Kit scene runtime: plan / USD overlay / Kit apply backends (ADR-0015)
- `TwinOpsSceneRuntime` poll loop; Kit extension starts live highlighting
- Roadmap reframed: control plane first; v0.8 history/replay, v0.9 generic PLM

## 0.6.0 — 2026-07-31

- Lab WebRTC: `serve --webrtc`, signaling API, browser MediaStream UI (ADR-0014)
- HTTPS + mTLS for live API (`--tls-*`, `scripts/gen_live_tls_certs.sh`)
- Demo SSO JWT (`TWINOPS_SSO_JWT_SECRET`, `twinopsctl sso issue`) + oauth2-proxy compose stub (ADR-0013)

## 0.5.9 — 2026-07-31

- Kit streaming session mock exposes `spec.webrtc` placeholder (ADR-0012)
- Docs: mock → future Kit App Streaming / WebRTC contract

## 0.5.8 — 2026-07-31

- `make mqtt-tls-smoke` / `scripts/mqtt_tls_smoke.sh` end-to-end lab TLS pub/sub

## 0.5.7 — 2026-07-31

- `twinopsctl serve --mqtt-tls` / `--mqtt-ca` / `--mqtt-tls-insecure` for lab TLS brokers
- MQTT endpoint status exposes `tls` flag

## 0.5.6 — 2026-07-31

- GitHub Actions publish workflow for `twinops-live` / `twinops-operator` to GHCR on `v*` tags
- `docs/images.md` pull/build notes

## 0.5.5 — 2026-07-31

- Helm umbrella `Chart.lock` + `make helm-deps` / `make helm-template`
- Doctor check for Chart.lock; charts/ packages gitignored

## 0.5.4 — 2026-07-31

- Operator `spec.liveAPITokenSecretRef` (Secret-backed live API token)
- RBAC: controller can get/list/watch Secrets for token resolve

## 0.5.3 — 2026-07-31

- `make demo-gitops` / `scripts/demo_gitops.sh` offline apply+verify walkthrough
- `twinopsctl apply --no-branch` copies artifacts without switching git branches
- Lab MQTT TLS compose stub (`:8883`, self-signed certs gitignored)
- Helm umbrella live API token via Secret (`twinops-live-api`)
- Doctor checks for MQTT TLS profile + demo-gitops script
- Roadmap Next focus updated (0.5.x → 0.6)

## 0.5.2 — 2026-07-31

- `twinopsctl doctor` checks MQTT ACL profile + Helm umbrella presence

## 0.5.1 — 2026-07-31

- Helm umbrella optional twinops-live Deployment/Service stub
- Demo script documents apply --verify close-out
- ADR-0010 apply verification loop

## 0.5.0 — 2026-07-31

- `twinopsctl apply --verify` rebuilds stage with overlay and re-runs drift
- Mosquitto ACL demo compose profile (password file, lab-only)
- Helm umbrella chart skeleton (`deploy/helm/twinops`)
- Kit highlight client `--ws` for /ws/events scene frames
- Roadmap Next focus (0.5.x) + Milestone 9 status corrected
- Docker image tags aligned to current release line

## 0.4.9 — 2026-07-31

- DigitalTwin kubectl printcolumn for status.live.ready

## 0.4.8 — 2026-07-31

- Helm optional sampleTwin CR with liveAPIURL wiring

## 0.4.7 — 2026-07-31

- Kit highlight client: `--session` / `--watch` / `--token`

## 0.4.6 — 2026-07-31

- Web UI passes `VITE_TWINOPS_API_TOKEN`; WS accepts `?token=` for demos

## 0.4.5 — 2026-07-31

- Prometheus Operator ServiceMonitor stub for twinops-live
- Sequence diagrams for live apply + operator live probe

## 0.4.4 — 2026-07-31

- Optional MQTT ingest schema gate via `TWINOPS_MQTT_STRICT_SCHEMA`
- README clarifies TwinOps vs Grafana+USD dashboards

## 0.4.3 — 2026-07-31

- `twinopsctl apply --print-pr` suggests a manual gh pr create command
- Prometheus scrape snippet + `make apply-live`

## 0.4.2 — 2026-07-31

- `GET /api/proposal/latest/bundle` + `twinopsctl apply --from-url`
- ADR-0009 MQTT payload schema + observability scrape notes

## 0.4.1 — 2026-07-31

- `twinopsctl mqtt validate` for `twinops.mqtt.payload.v1` JSON files
- MQTT payload validator helpers + example payload
- Teamcenter/Windchill PLM stub adapters (NotImplemented surface)
- CRD/sample fields for `spec.liveAPIURL` / `status.live`

## 0.4.0 — 2026-07-31

- Milestone 0.4 foundations: local GitOps apply, live API token auth, operator live status sync
- `twinopsctl apply` copies proposal artifacts onto a local branch (no push)
- Optional `TWINOPS_API_TOKEN` / `--api-token` for live API + CLI live helpers
- `GET /api/streaming/session` mock Kit streaming descriptor
- Operator `spec.liveAPIURL` probes live ready/metrics into `status.live`
- `PlmAdapter` protocol + MQTT payload schema `twinops.mqtt.payload.v1`
- Grafana overview dashboard stub + Helm umbrella notes
- ADR-0007/0008 + demo script for portfolio walkthroughs
- `twinopsctl completion zsh` (from 0.3.10)

## 0.3.10 — 2026-07-31

- `twinopsctl completion zsh` shell completion script

## 0.3.9 — 2026-07-31

- `twinopsctl doctor --json` emits JSON-only stdout
- `twinopsctl reconcile --json` emits JSON-only stdout

## 0.3.8 — 2026-07-31

- CONTRIBUTING documents the CLI `--json` stdout contract
- `twinopsctl build --json` emits JSON-only stdout

## 0.3.7 — 2026-07-31

- `twinopsctl plm show|compare --json` emits JSON-only stdout
- `twinopsctl drift --json` emits JSON-only stdout for scripts

## 0.3.6 — 2026-07-31

- CONTRIBUTING documents `scene-live` in the docker-live path
- `.gitattributes` + CODEOWNERS for schemas/scene/telemetry
- Docs mention `/tmp` artifacts from `make scene-live`
- `make scene-live` also writes /tmp scene JSON + HTML
- README documents `scene-live` / `live-status` DX path

## 0.3.5 — 2026-07-31

- `twinopsctl scene --json` emits JSON-only stdout for scripts
- Live-demo smoke tolerates scene CLI drift exit code after spike
- Live-demo smoke fetches scene via `twinopsctl scene --from-url --strict`
- Makefile help lists `scene-live`
- `make scene-live` + docs for `scene --from-url`
- `twinopsctl scene --from-url` fetch/validate live highlight snapshots

## 0.3.4 — 2026-07-31

- Live demo / docs use `twinopsctl live status`
- `twinopsctl live status` / `make live-status`
- `make mqtt-topics-check` + web link to `/api/ready`
- `twinopsctl doctor` checks MQTT topic catalog sync
- `RELEASING.md` checklist
- Live API asserts highlight schema on every `/api/scene` snapshot
- Live-demo smoke validates `/api/scene` against twinops.highlight.v1
- `scripts/wait_ready.sh` / `make wait-ready` for compose/demo boots
- CONTRIBUTING notes for `docker-live-up`

## 0.3.3 — 2026-07-31

- Architecture docs refresh for delivered live API / MQTT / highlight surface
- Web UI shows twinopsctl/API version from `/api/health`
- README release badge; live-demo uses `twinopsctl ready`
- `twinopsctl ready` / `make ready`
- Compose live stack (`deploy/demo/docker-compose.live.yml`) + `make live-spike|live-reconcile`
- `twinopsctl metrics` / `make metrics`
- Live demo smoke uses `twinopsctl live spike|reconcile`
- `twinopsctl live spike|reconcile` against a running live API

## 0.3.2 — 2026-07-31

- `schemas/twinops.highlight.v1.json` + `twinopsctl scene --strict` (also `make scene`)
- `twinopsctl proposal` / `make proposal` + README DX refresh
- `twinopsctl timeline` / `make timeline`
- `Dockerfile.live` + Go 1.26 operator image base; UI hotkeys 1/2
- `twinopsctl serve --open` + `scripts/sync_mqtt_topics.py` / CI catalog check
- ADR-0006 MQTT topic catalog + `make version`
- Drift CSV export (`drift-report.csv`, `--csv`, `GET /api/drift/csv`)
- `make mqtt-topics`
- CI Go toolchain 1.26.x (matches go.mod after controller-runtime bump)
- Dependabot ignores isolated major bumps for k8s.io/* / controller-runtime
- Live-demo smoke asserts `/api/ready` + `/api/scene/report`
- `workflow_dispatch` for CI

## 0.3.1 — 2026-07-31

- Live `GET /api/ready` readiness probe
- `twinopsctl mqtt topics` catalog helper
- Live `GET /api/scene/report` + `GET /api/mqtt/topics` (+ example catalog JSON)
- Offline scene HTML report (`twinopsctl scene --html`)
- Bash completion (`eval "$(twinopsctl completion bash)"`)
- `.editorconfig`
- CI uploads sample drift SARIF artifact; web links to Swagger/OpenAPI
- `twinopsctl openapi` offline schema dump
- Drift SARIF export (`drift-report.sarif`, `--sarif`, ADR-0005)
- Optional pre-commit config (ruff + basic hooks)
- Helm chart README under `deploy/helm/twinops-operator/`
- Docs index (`docs/README.md`) + root `SECURITY.md`
- `twinopsctl health` / `make health` for live API probes
- `make mqtt-up` / `make mqtt-down` Mosquitto shortcuts
- Dependabot + CODEOWNERS + issue/PR templates

## 2026-07-31

- Live control plane: spike → reconcile → SYNCED demo (`make live-demo`)
- Bidirectional MQTT publish + ingest (`make mqtt-smoke`)
- Scene highlight protocol `twinops.highlight.v1` (`GET /api/scene`, `twinopsctl scene`)
- Mock Kit streaming viewport in the web UI
- Mock PLM adapter CLI (`twinopsctl plm …`, `make plm-demo`)
- k3d/kind DigitalTwin operator demo (`make operator-demo`)
- Live metrics JSON + Prometheus (`/api/metrics`, `/metrics`)
- Live HTML drift report (`GET /api/drift/report`)
- `twinopsctl doctor` local prerequisite checks
- Local gate `make verify-all`
- ADRs for highlight protocol and MQTT bridge
- CONTRIBUTING + security notes refresh
- CHANGELOG
