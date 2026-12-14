# TwinOps

GitOps control plane for industrial digital twins (OpenUSD + Omniverse).

[![CI](https://github.com/justrunme/twinops-control-plane/actions/workflows/ci.yml/badge.svg)](https://github.com/justrunme/twinops-control-plane/actions/workflows/ci.yml)
[![Release](https://img.shields.io/github/v/release/justrunme/twinops-control-plane?display_name=tag)](https://github.com/justrunme/twinops-control-plane/releases/latest)
[![License](https://img.shields.io/badge/license-Apache%202.0-blue.svg)](https://github.com/justrunme/twinops-control-plane/blob/main/LICENSE)
[![OpenUSD](https://img.shields.io/badge/OpenUSD-compiler-brightgreen.svg)](#2-minute-live-demo)
[![Go](https://img.shields.io/badge/Go-operator-brightgreen.svg)](https://github.com/justrunme/twinops-control-plane/blob/main/docs/operator.md)
[![Kubernetes](https://img.shields.io/badge/Kubernetes-CRD-brightgreen.svg)](https://github.com/justrunme/twinops-control-plane/blob/main/docs/operator.md)
[![Omniverse](https://img.shields.io/badge/NVIDIA%20Omniverse-optional-orange.svg)](#roadmap-summary)
[![Case study](https://img.shields.io/badge/case-justrunme.com-111111)](https://justrunme.com/cases/twinops-control-plane/)
[![OpenSSF Scorecard](https://api.securityscorecards.dev/projects/github.com/justrunme/twinops-control-plane/badge)](https://securityscorecards.dev/viewer/?uri=github.com/justrunme/twinops-control-plane)

Evidence: [docs/EVIDENCE.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/EVIDENCE.md)

## Install

```bash
pip install twinops
```

<p align="center">
  <img src="https://raw.githubusercontent.com/justrunme/twinops-control-plane/main/docs/assets/twinops-lifecycle.gif" alt="TwinOps lifecycle: PLM → GitOps manifest → control plane → OpenUSD → telemetry/drift → reconcile → SYNCED" width="800" />
</p>

<p align="center"><em>TwinOps lifecycle — Desired PLM/Git → Rendered OpenUSD → Observed telemetry → Drift → Reconcile → SYNCED<br/>
(<a href="https://github.com/justrunme/twinops-control-plane/raw/main/docs/assets/twinops-lifecycle.mp4">MP4</a> for smoother local playback)</em></p>

Case study: [TwinOps Control Plane](https://justrunme.com/cases/twinops-control-plane/) · [Andrey Lesnikov](https://justrunme.com/)

## What it does

- Reconciles PLM metadata, OpenUSD scene composition, and live telemetry into a versioned digital-twin runtime
- Runs a Kubernetes operator over `DigitalTwin` CRs with immutable output revisions (ConfigMap / OCI / S3)
- Detects three-way drift (desired vs rendered vs observed) and drives reconcile toward SYNCED

## Why

- Digital-twin pipelines need GitOps-style desired state, not one-off scene exports
- Operators need observable drift and deterministic builds without treating Omniverse Kit as mandatory

## Quickstart

```bash
git clone https://github.com/justrunme/twinops-control-plane.git
cd twinops-control-plane
make install
make live-demo
make live-demo-smoke
```

`make live-demo` serves the UI at http://127.0.0.1:8080/ (see [2-minute live demo](#2-minute-live-demo)). `make live-demo-smoke` starts the same server, runs the spike → reconcile flow without a browser, prints the result and stops. Trimmed output from a real smoke run:

```text
==> Building web control plane
...
==> Starting TwinOps live API on http://127.0.0.1:8080
==> Waiting for health.. OK
health:  ok version=1.5.1
ready:   ready twin=assembly-line-a hasDriftReport=True
metrics: hasDrift=True highlights=2 timeline=3
==> Demo flow: spike → scene highlight → reconcile → SYNCED
    spike: hasDrift=True summary={'CRITICAL': 1, 'DRIFT': 5, 'SYNCED': 6}
    scene: protocol=twinops.highlight.v1 lit=2
    scene: Robot01 status=CRITICAL (schema OK)
    scene: HTML report OK
    reconcile: changes=4 hasDrift=False summary={'SYNCED': 9} lit=0
    result: SYNCED
...
==> Smoke demo passed
```

## Architecture

<p align="center">
  <img src="https://raw.githubusercontent.com/justrunme/twinops-control-plane/main/docs/assets/twinops-architecture.svg" alt="TwinOps architecture: sources, control plane, three-way drift, immutable outputs, optional runtimes" width="100%" />
</p>

<p align="center"><em>Control plane first: materialize → compose (inline or Job) → three-way drift → immutable output revisions. Kit / WebRTC are optional runtimes.</em></p>

```mermaid
flowchart LR
  subgraph Sources
    PLM[PLM / ERP]
    Git[Git twin.yaml + USD]
    MQTT[MQTT / IoT]
  end

  subgraph ControlPlane["Control plane (the product)"]
    CR[DigitalTwin CR]
    Mat[Materialize + digest]
    Build["Build: inline | Job"]
    USD[OpenUSD compose]
    Drift[Three-way drift]
    Out[Immutable publish]
  end

  subgraph Durable
    CM["ConfigMap rN"]
    OCI[OCI registry]
    S3[S3 / MinIO]
  end

  subgraph Optional["Optional runtimes"]
    Web[Web UI / live API]
    Kit[Omniverse Kit]
    RTC[WebRTC sidecar]
  end

  PLM --> Git
  Git --> CR
  CR --> Mat --> Build --> USD --> Drift --> Out
  MQTT --> Drift
  Out --> CM
  Out --> OCI
  Out --> S3
  Drift --> Web
  Out --> Kit
  Out --> RTC
```

Full one-pager: [docs/architecture-one-pager.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/architecture-one-pager.md) · operator: [docs/operator.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/operator.md) · release: [docs/release-1.4.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/release-1.4.md)

---

## Why this exists

Most Omniverse demos show a beautiful 3D scene.  
Most Kubernetes demos show Helm, Terraform, and autoscaling.

TwinOps is **not** “Omniverse in Kubernetes” and **not** “USD files + Grafana”.
It is a **control plane**: reconcile desired PLM / rendered OpenUSD / observed
telemetry into GitOps artifacts, then drive optional runtimes (Kit, web UI,
lab WebRTC) through a stable highlight contract — including on a laptop without a GPU.

TwinOps connects both worlds:

| DevOps                | TwinOps                   |
| --------------------- | ------------------------- |
| Kubernetes manifest   | DigitalTwin manifest      |
| container image       | USD asset                 |
| configuration overlay | USD layer                 |
| environment           | scene variant             |
| GitOps reconciliation | stage composition         |
| deployment rollout    | twin revision rollout     |
| runtime metrics       | telemetry and scene state |
| drift detection       | PLM / scene / IoT drift   |
| rollback              | previous USD composition  |

The distinctive feature is **three-way drift detection** (see diagram above):

| Plane | Source | Role |
| ----- | ------ | ---- |
| **Desired** | Git + PLM mappings | Engineering intent |
| **Rendered** | Composed OpenUSD | What the twin scene encodes |
| **Observed** | MQTT / IoT | Live factory signal |

Frozen contracts: [docs/stability.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/stability.md).

---

## 2-minute live demo

No GPU required.

```bash
git clone https://github.com/justrunme/twinops-control-plane.git
cd twinops-control-plane
make install
make live-demo
```

Open **http://127.0.0.1:8080/**

```text
1. Trigger heat spike      → CRITICAL / DRIFT + scene highlight
2. Apply reconciliation    → USD overlay + healed telemetry
3. Twin returns to SYNCED  → timeline + mock Kit viewport calm
```

Smoke check without a browser:

```bash
make live-demo-smoke
```

Canonical productization scenario (persist + replay + artifacts):

```bash
make e2e-demo
make streaming-sidecar-smoke
```

Full walkthrough: [docs/demo.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/demo.md) · [docs/e2e-demo.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/e2e-demo.md) · [docs/streaming-sidecar.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/streaming-sidecar.md)

---

## Demo

Terminal capture of the CI end-to-end flow (`scripts/e2e_demo.sh`): heat spike → CRITICAL → reconcile → SYNCED → incident replay.

<p align="center">
  <img src="https://raw.githubusercontent.com/justrunme/twinops-control-plane/main/docs/assets/e2e-demo.svg" alt="TwinOps e2e demo terminal: spike to SYNCED with incident replay" width="100%" />
</p>

Offline self-healing compose demo:

```bash
make demo
```

<p align="center">
  <img src="https://raw.githubusercontent.com/justrunme/twinops-control-plane/main/docs/assets/demo-self-healing.svg" alt="TwinOps offline self-healing demo terminal" width="100%" />
</p>

Live UI demo: [docs/demo.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/demo.md) · E2E walkthrough: [docs/e2e-demo.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/e2e-demo.md)

## Results

Measured numbers from CI (not estimates). Full table: [docs/results.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/results.md) · machine-readable: [docs/results.json](https://github.com/justrunme/twinops-control-plane/blob/main/docs/results.json).

| Metric | Value | Source run |
| --- | ---: | --- |
| Smoke: spike → SYNCED | 0.43 s | [38066458460](https://github.com/justrunme/twinops-control-plane/actions/runs/38066458460) (Python 3.12) |
| E2E: spike → replay → persistence | 1.90 s | same run |
| Reconcile changes to SYNCED | 3 | same run (`reconcile.json`) |
| Incident replay verified | true (`stepsPlayed=6`) | same run (`replay-verify.json`) |

---

## Quickstart extras

### Offline CLI demo

```bash
make demo
```

Produces composed USDA layers, a drift HTML report, and a GitOps reconciliation proposal.

### MQTT publish + ingest

```bash
make mqtt-smoke
twinopsctl mqtt topics
```

Starts Mosquitto, publishes simulator telemetry, injects an external PLC heat spike, and asserts CRITICAL drift.
Topic catalog: `examples/assembly-line/mqtt-topics.json` / `GET /api/mqtt/topics`.

### Mock PLM adapter

```bash
twinopsctl plm show
twinopsctl plm get 1004711 --catalog examples/assembly-line/plm-catalog.json
twinopsctl plm compare
```

See [docs/plm-adapter.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/plm-adapter.md).

### Omniverse highlight contract (no GPU)

```bash
make serve
# other terminal:
make scene-live      # fetch + validate /api/scene
make scene-highlight # Kit stub client
make scene           # offline JSON + HTML highlight report
```

See [docs/omniverse.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/omniverse.md).

### Local DX probes

```bash
make doctor
make live-status
make timeline
twinopsctl proposal
twinopsctl live spike
twinopsctl live reconcile
twinopsctl incident export --from-url http://127.0.0.1:8080 --out /tmp/incident.json
twinopsctl incident replay examples/assembly-line/incident-heat-spike.json \
  --desired examples/assembly-line/desired.yaml \
  --stage examples/assembly-line/generated/root.usda \
  --observed examples/assembly-line/telemetry.json --json
make scene-live
twinopsctl openapi --out /tmp/twinops-openapi.json
make verify-all
```

Docs index: [docs/README.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/README.md). Security: [SECURITY.md](https://github.com/justrunme/twinops-control-plane/blob/main/SECURITY.md).

### Dev UI (Vite hot reload)

```bash
make serve      # terminal 1 — API :8080
make web-dev    # terminal 2 — UI  :5173
```

### Kubernetes operator

```bash
make operator-demo              # out-of-cluster manager (k3d/kind)
make operator-incluster-e2e     # docker build → kind load → Helm → restart recovery
make operator-demo-cleanup
```

In-cluster path publishes a durable `bundle.tar.gz` on the twin (`status.output.uri`).
See [docs/operator.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/operator.md), [docs/images.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/images.md).

### Tests

```bash
make test
make go-test
make verify-all
```

See [CONTRIBUTING.md](https://github.com/justrunme/twinops-control-plane/blob/main/CONTRIBUTING.md).

---

## Two documents, two roles

TwinOps uses the same `apiVersion` family for two **different** documents. Do not mix them up.

### 1) Twin **manifest** (compiler input — lives *inside* the artifact)

Stored as `twin.yaml` in a ConfigMap / tarball. Consumed by `twinopsctl build`.

```yaml
# twin.yaml — what to compose (OpenUSD + PLM + telemetry mappings)
apiVersion: twinops.io/v1alpha1
kind: TwinManifest   # conceptual name; file may say DigitalTwin historically
metadata:
  name: assembly-line-a
spec:
  source:
    baseStage: assets/root.usda   # nested paths preserved in URL/tar artifacts
  configuration:
    variant: high-throughput
  telemetry:
    provider: mqtt
    endpoint: mqtt://factory-broker
    mappings:
      - topic: factory/robot-01/temperature
        prim: /World/Factory/LineA/Robot01
        attribute: twinops:temperature
  plm:
    provider: mock
    mappings:
      - itemId: "1004711"
        revision: "C"
        prim: /World/Factory/LineA/Robot01
```

### 2) DigitalTwin **CR** (Kubernetes — tells the operator *where* the artifact is)

```yaml
# DigitalTwin CR — operator control loop, not the scene itself
apiVersion: twinops.io/v1alpha1
kind: DigitalTwin
metadata:
  name: assembly-line-a
  namespace: twinops-system
spec:
  artifactSource:
    configMapName: assembly-line-inputs   # or url: https://…/bundle.tar.gz
    # expectedDigest: sha256:…
  intervalSeconds: 30
  # outputPublish.enabled defaults true → status.output.uri = configmap://…/assembly-line-a-output
```

The compiler turns the **manifest** into OpenUSD overlay layers with `twinops:*` attributes.  
The **CR** drives materialize → build → drift → durable `bundle.tar.gz` publish.

---

## Repository layout

```text
twinops-control-plane/
├── python/twinops/          # Compiler, drift, live API, PLM mock, CLI
├── examples/assembly-line/  # Demo factory line + sample USDA + PLM/MQTT catalogs
├── scripts/                 # live-demo / mqtt-smoke / operator-demo / sync helpers
├── docs/                    # Architecture, USD model, ADRs, roadmap
├── api/                     # DigitalTwin CRD types (Go)
├── controllers/             # Kubernetes operator controllers
├── cmd/manager/             # Operator manager entrypoint
├── deploy/helm/             # Helm chart for the operator
├── Dockerfile.live          # Demo live API + web UI image
├── Dockerfile.operator      # Operator manager image
├── extensions/              # Omniverse Kit highlight stub
└── web/                     # Live control-plane UI + mock Kit viewport
```

Compiler, drift engine, operator, GitOps, observability, and mock adapters run **without an NVIDIA GPU**. A GPU is required only for Kit rendering and the host NVENC streaming bridge.

---

## Demo story: Self-Healing Production Line

```text
Robot → Conveyor → Scanner → Packaging
```

1. Change desired robot revision in Git  
2. TwinOps compiles a new USD overlay layer  
3. Drift engine compares desired / rendered / observed state  
4. Scene metadata highlights revision or telemetry drift  
5. A reconciliation proposal restores the desired composition  

Milestones 1–2 deliver composition, drift detection, HTML report, and a reconciliation proposal. The Kubernetes operator reconciles `DigitalTwin` CRs via `twinopsctl`.

---

## Roadmap (summary)

| Track | Focus | Status |
| ----- | ----- | ------ |
| 0–5 | Compiler, drift, live API, web demo | **done** |
| Operator | CRD, Helm, durable ConfigMap/OCI/S3 output, Job isolation, in-cluster E2E | **done (1.4.3)** |
| Kit / media | Highlight contract, lab WebRTC, single-session NVENC ingest | **lab / optional** |
| Next | Multi-site fleet, large non-ConfigMap Job inputs | not claimed |

See full [docs/roadmap.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/roadmap.md) and [docs/architecture.md](https://github.com/justrunme/twinops-control-plane/blob/main/docs/architecture.md).

---

## What we will not claim yet

Honest positioning: **single-twin pilot / reference control plane**, not a plant platform.

This project does **not** claim:

- multi-site / multi-tenant enterprise readiness
- NVCF or production Omniverse App Streaming
- vendor-specific PLM product SDKs (generic File/REST adapters only)
- multi-user GPU streaming farm

PLM integration ships as **mock + File/REST adapters**.

---

## Author

**Andrey Lesnikov** — Senior DevOps & AI Platform Engineer  
ORCID: [https://orcid.org/0009-0004-7583-4314](https://orcid.org/0009-0004-7583-4314)

## License

Apache License 2.0 — see [LICENSE](https://github.com/justrunme/twinops-control-plane/blob/main/LICENSE).
