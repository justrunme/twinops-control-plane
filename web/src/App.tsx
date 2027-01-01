import { useEffect, useMemo, useRef, useState } from 'react'
import {
  connectEvents,
  fetchHealth,
  fetchMetrics,
  fetchScene,
  fetchStreamingSession,
  fetchTwin,
  signalWebRTC,
  triggerReconcile,
  triggerSpike,
  type StreamingSession,
} from './api'
import type { LiveMetrics, SceneSnapshot, TwinSnapshot } from './types'

const STATUS_COLOR: Record<string, string> = {
  SYNCED: '#1f9d55',
  WARNING: '#d97706',
  MISSING: '#64748b',
  DRIFT: '#dc2626',
  CRITICAL: '#7f1d1d',
}

function shortPrim(prim: string): string {
  return prim.split('/').filter(Boolean).at(-1) ?? prim
}

function display(value: unknown): string {
  if (value === null || value === undefined || value === '') return '—'
  // Telemetry arrives as raw floats; two decimals are enough to compare by eye.
  if (typeof value === 'number' && !Number.isInteger(value)) return String(Number(value.toFixed(2)))
  return String(value)
}

export default function App() {
  const [snap, setSnap] = useState<TwinSnapshot | null>(null)
  const [scene, setScene] = useState<SceneSnapshot | null>(null)
  const [metrics, setMetrics] = useState<LiveMetrics | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [connected, setConnected] = useState(false)
  const [busy, setBusy] = useState<'spike' | 'reconcile' | null>(null)
  const [flash, setFlash] = useState<string | null>(null)
  const [version, setVersion] = useState<string | null>(null)
  const [streamSession, setStreamSession] = useState<StreamingSession | null>(null)
  const [webrtcState, setWebrtcState] = useState<string>('idle')
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    fetchStreamingSession()
      .then((data) => setStreamSession(data))
      .catch(() => {
        /* session optional while API boots */
      })
  }, [])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas || !scene) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const w = canvas.width
    const h = canvas.height
    ctx.fillStyle = '#07140f'
    ctx.fillRect(0, 0, w, h)
    const prims = (scene.prims ?? []).filter((p) => p.label !== 'LineA')
    const cellW = Math.floor(w / Math.max(prims.length, 1))
    prims.forEach((prim, index) => {
      const color = STATUS_COLOR[prim.status] ?? '#64748b'
      ctx.fillStyle = prim.highlight.enabled ? `${color}99` : '#0f241c'
      ctx.fillRect(index * cellW + 4, 20, cellW - 8, h - 40)
      ctx.strokeStyle = color
      ctx.strokeRect(index * cellW + 4, 20, cellW - 8, h - 40)
      ctx.fillStyle = '#e2e8f0'
      ctx.font = '14px sans-serif'
      ctx.fillText(prim.label, index * cellW + 12, h / 2)
      ctx.fillText(prim.status, index * cellW + 12, h / 2 + 18)
    })
  }, [scene])

  useEffect(() => {
    if (!streamSession?.spec.webrtc.enabled) return
    const canvas = canvasRef.current
    const video = videoRef.current
    if (!canvas || !video) return
    let pc: RTCPeerConnection | null = null
    let closed = false
    const run = async () => {
      try {
        setWebrtcState('signaling')
        const created = await signalWebRTC({ action: 'create' })
        const sessionId = String(created.sessionId || '')
        const stream = canvas.captureStream(8)
        video.srcObject = stream
        await video.play().catch(() => undefined)
        pc = new RTCPeerConnection({
          iceServers: streamSession.spec.webrtc.iceServers ?? [],
        })
        for (const track of stream.getTracks()) {
          pc.addTrack(track, stream)
        }
        const offer = await pc.createOffer()
        await pc.setLocalDescription(offer)
        const signaled = await signalWebRTC({
          action: 'offer',
          sessionId,
          sdp: { type: offer.type, sdp: offer.sdp },
        })
        if (closed) return
        // Lab path keeps local MediaStream on the video element; answer is stored for Kit sidecar.
        if (signaled.ok) {
          setWebrtcState('lab-local-stream')
        } else {
          setWebrtcState('signal-error')
        }
      } catch {
        if (!closed) setWebrtcState('error')
      }
    }
    void run()
    return () => {
      closed = true
      pc?.close()
    }
  }, [streamSession])

  useEffect(() => {
    let ws: WebSocket | null = null
    let closed = false

    fetchHealth()
      .then((data) => {
        if (!closed) setVersion(data.version)
      })
      .catch(() => {
        /* version optional while API boots */
      })

    const refreshScene = () => {
      fetchScene()
        .then((data) => {
          if (!closed) setScene(data)
        })
        .catch(() => {
          /* scene is optional while API boots */
        })
    }

    const refreshMetrics = () => {
      fetchMetrics()
        .then((data) => {
          if (!closed) setMetrics(data)
        })
        .catch(() => {
          /* metrics optional while API boots */
        })
    }

    fetchTwin()
      .then((data) => {
        if (!closed) setSnap(data)
      })
      .catch((err: Error) => setError(err.message))
    refreshScene()
    refreshMetrics()
    const metricsTimer = window.setInterval(refreshMetrics, 2000)

    ws = connectEvents((message) => {
      const payload = message as {
        type?: string
        snapshot?: TwinSnapshot
        scene?: SceneSnapshot
        event?: TwinSnapshot['timeline'][number]
      }
      if (payload.scene) {
        setScene(payload.scene)
      }
      if (payload.snapshot) {
        setSnap(payload.snapshot)
        setConnected(true)
        setError(null)
        if (!payload.scene) refreshScene()
        refreshMetrics()
        return
      }
      if (payload.event) {
        setSnap((prev) => {
          if (!prev) return prev
          const timeline = [
            payload.event!,
            ...prev.timeline.filter((item) => item.id !== payload.event!.id),
          ].slice(0, 80)
          return { ...prev, timeline }
        })
        setConnected(true)
        if (!payload.scene && (payload.event?.type === 'drift' || payload.event?.type === 'reconcile')) {
          refreshScene()
        }
        refreshMetrics()
      }
    })
    ws.onopen = () => setConnected(true)
    ws.onclose = () => setConnected(false)
    ws.onerror = () => setError('WebSocket disconnected — is `make serve` running?')

    return () => {
      closed = true
      window.clearInterval(metricsTimer)
      ws?.close()
    }
  }, [])

  const findings = snap?.drift?.status?.findings ?? []
  const summary = snap?.drift?.status?.summary ?? {}
  const hasDrift = Boolean(snap?.drift?.status?.hasDrift)
  const temp = snap?.simulator?.robot_temp
  const robotStatus = snap?.simulator?.robot_status
  const reconciled = Boolean(snap?.twin?.reconciled)
  const critical = Number(summary.CRITICAL ?? 0)
  const driftCount = Number(summary.DRIFT ?? 0)

  const summaryChips = useMemo(
    () => Object.entries(summary).sort(([a], [b]) => a.localeCompare(b)),
    [summary],
  )

  const litPrims = useMemo(
    () => (scene?.prims ?? []).filter((prim) => prim.highlight.enabled),
    [scene],
  )

  const demoStep =
    critical > 0 ? 2 : hasDrift && !reconciled ? 1 : reconciled && !hasDrift ? 4 : reconciled ? 3 : 1

  async function onSpike() {
    setBusy('spike')
    setFlash(null)
    try {
      await triggerSpike()
      setFlash('Heat spike injected — critical drift should appear')
      setScene(await fetchScene())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'spike failed')
    } finally {
      setBusy(null)
    }
  }

  async function onReconcile() {
    setBusy('reconcile')
    setFlash(null)
    try {
      const result = await triggerReconcile()
      const stillDrifting = Boolean(result.drift?.status?.hasDrift)
      setFlash(
        stillDrifting
          ? `Applied ${result.changes} changes — residual findings remain`
          : `Applied ${result.changes} changes — twin returned to SYNCED`,
      )
      const refreshed = await fetchTwin()
      setSnap(refreshed)
      setScene(await fetchScene())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'reconcile failed')
    } finally {
      setBusy(null)
    }
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.target instanceof HTMLElement) {
        const tag = event.target.tagName
        if (tag === 'INPUT' || tag === 'TEXTAREA' || event.target.isContentEditable) {
          return
        }
      }
      if (busy !== null) return
      if (event.key === '1') {
        event.preventDefault()
        void onSpike()
      } else if (event.key === '2') {
        event.preventDefault()
        void onReconcile()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [busy])

  return (
    <div className="page">
      <header className="hero">
        <div>
          <p className="brand">
            TwinOps
            {version ? <span className="brand-ver"> v{version}</span> : null}
          </p>
          <h1>Live digital twin control plane</h1>
          <p className="lede">
            Desired · Rendered · Observed — streaming reconciliation for industrial OpenUSD twins.
          </p>
        </div>
        <div className="hero-actions">
          <span className={`link ${connected ? 'ok' : 'bad'}`}>
            {connected ? 'LIVE' : 'OFFLINE'}
          </span>
          <button
            type="button"
            className="secondary"
            onClick={onSpike}
            disabled={busy !== null}
            title="Keyboard: 1"
          >
            {busy === 'spike' ? 'Spiking…' : '1. Trigger heat spike'}
          </button>
          <button
            type="button"
            onClick={onReconcile}
            disabled={busy !== null}
            title="Keyboard: 2"
          >
            {busy === 'reconcile' ? 'Reconciling…' : '2. Apply reconciliation'}
          </button>
        </div>
      </header>

      <ol className="steps">
        <li className={demoStep >= 1 ? 'active' : ''}>Drift visible</li>
        <li className={demoStep >= 2 ? 'active' : ''}>Critical spike</li>
        <li className={demoStep >= 3 ? 'active' : ''}>Reconcile applied</li>
        <li className={demoStep >= 4 ? 'active' : ''}>Synced</li>
      </ol>

      {error ? <div className="banner error">{error}</div> : null}
      {flash ? <div className="banner ok">{flash}</div> : null}

      <section className="status-row">
        <article>
          <span className="label">Twin</span>
          <strong>{snap?.twin?.name ?? '—'}</strong>
          <small>
            variant {snap?.twin?.variant ?? '—'}
            {reconciled ? ' · reconciled' : ''}
          </small>
        </article>
        <article>
          <span className="label">Robot01</span>
          <strong>
            {typeof temp === 'number' ? temp.toFixed(1) : display(temp)}°C · {display(robotStatus)}
          </strong>
          <small>firmware {display(snap?.simulator?.robot_firmware)}</small>
        </article>
        <article>
          <span className="label">Drift</span>
          <strong className={hasDrift ? 'bad-text' : 'ok-text'}>
            {hasDrift ? 'DETECTED' : 'SYNCED'}
          </strong>
          <small>
            {driftCount} drift · {critical} critical ·{' '}
            {snap?.drift?.metadata?.generatedAt ?? 'waiting for stream'}
          </small>
        </article>
      </section>

      <div className="chips">
        {summaryChips.map(([key, value]) => (
          <span key={key} className="chip" style={{ borderColor: STATUS_COLOR[key] ?? '#64748b' }}>
            {key} {value}
          </span>
        ))}
      </div>

      <section className="metrics-strip" aria-label="Live metrics">
        <span>
          highlights <strong>{metrics?.highlightedPrims ?? litPrims.length}</strong>
        </span>
        <span>
          mqtt ingest <strong>{metrics?.mqttIngestReceived ?? 0}</strong>
        </span>
        <span>
          timeline <strong>{metrics?.timelineEvents ?? snap?.timeline.length ?? 0}</strong>
        </span>
        <span>
          scrape <code>/metrics</code>
        </span>
        <span>
          report{' '}
          <a href="/api/drift/report" target="_blank" rel="noreferrer">drift</a>
          {' · '}
          <a href="/api/drift/csv" target="_blank" rel="noreferrer">csv</a>
          {' · '}
          <a href="/api/scene/report" target="_blank" rel="noreferrer">scene</a>
        </span>
        <span>
          api <a href="/docs" target="_blank" rel="noreferrer">Swagger</a>
          {' · '}
          <a href="/openapi.json" target="_blank" rel="noreferrer">OpenAPI</a>
          {' · '}
          <a href="/api/ready" target="_blank" rel="noreferrer">ready</a>
          {' · '}
          <a href="/api/mqtt/topics" target="_blank" rel="noreferrer">MQTT</a>
        </span>
      </section>

      <div className="scene-layout">
        <section className="panel scene-panel">
          <div className="panel-head">
            <h2>Scene inspector</h2>
            <small>{scene?.protocol?.name ?? 'twinops.highlight.v1'} · live WS</small>
          </div>
          <div className="scene-tree">
            {(scene?.prims ?? []).length === 0 ? (
              <p className="scene-empty">Waiting for scene snapshot…</p>
            ) : (
              (scene?.prims ?? []).map((prim) => {
                const color = STATUS_COLOR[prim.status] ?? '#64748b'
                const depth = Math.max(0, prim.prim.split('/').filter(Boolean).length - 3)
                return (
                  <div
                    key={prim.prim}
                    className={`scene-node ${prim.highlight.enabled ? 'lit' : ''}`}
                    style={{
                      marginLeft: `${depth * 16}px`,
                      borderColor: color,
                      boxShadow: prim.highlight.enabled
                        ? `0 0 ${10 + prim.highlight.intensity * 18}px ${color}55`
                        : 'none',
                    }}
                  >
                    <span className="scene-dot" style={{ background: color }} />
                    <strong>{prim.label}</strong>
                    <code>{prim.prim}</code>
                    <span className="pill" style={{ background: color }}>
                      {prim.status}
                    </span>
                  </div>
                )
              })
            )}
          </div>
        </section>

        <section className="panel stream-panel">
          <div className="panel-head">
            <h2>
              {streamSession?.spec.webrtc.enabled ? 'Kit stream (WebRTC lab)' : 'Kit stream (mock)'}
            </h2>
            <small>
              {streamSession?.spec.webrtc.enabled
                ? `MediaStream + signaling · ${webrtcState}`
                : 'placeholder · no GPU / NVCF'}
            </small>
          </div>
          <div className={`stream-viewport ${litPrims.length ? 'alerting' : 'calm'}`}>
            <canvas
              ref={canvasRef}
              width={640}
              height={180}
              className="stream-canvas"
              aria-hidden={!streamSession?.spec.webrtc.enabled}
            />
            {streamSession?.spec.webrtc.enabled ? (
              <video ref={videoRef} className="stream-video" muted playsInline autoPlay />
            ) : (
              <div className="stream-grid">
                {(scene?.prims ?? [])
                  .filter((prim) => prim.label !== 'LineA')
                  .map((prim) => {
                    const color = STATUS_COLOR[prim.status] ?? '#64748b'
                    return (
                      <div
                        key={prim.prim}
                        className={`stream-cell ${prim.highlight.enabled ? 'hot' : ''}`}
                        style={{
                          borderColor: color,
                          background: prim.highlight.enabled
                            ? `${color}33`
                            : 'rgba(8, 20, 15, 0.55)',
                        }}
                      >
                        <span>{prim.label}</span>
                        <small>{prim.status}</small>
                      </div>
                    )
                  })}
              </div>
            )}
            <p className="stream-caption">
              {litPrims.length
                ? `${litPrims.length} prim(s) highlighted — Kit extension / WebRTC lab track these`
                : 'All prims calm — streaming client idle'}{' '}
              <a href="/api/streaming/session">session descriptor</a>
            </p>
          </div>
        </section>
      </div>

      <div className="grid">
        <section className="panel">
          <div className="panel-head">
            <h2>Findings</h2>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Prim</th>
                  <th>Attr</th>
                  <th>Desired</th>
                  <th>Rendered</th>
                  <th>Observed</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {findings.length === 0 ? (
                  <tr>
                    <td colSpan={6}>Waiting for drift evaluation…</td>
                  </tr>
                ) : (
                  findings.map((finding) => (
                    <tr
                      key={`${finding.prim}-${finding.attribute}-${finding.status}-${finding.message}`}
                    >
                      <td>{shortPrim(finding.prim)}</td>
                      <td>
                        <code>{finding.attribute.replace('twinops:', '')}</code>
                      </td>
                      <td>{display(finding.desired)}</td>
                      <td>{display(finding.rendered)}</td>
                      <td>{display(finding.observed)}</td>
                      <td>
                        <span
                          className="pill"
                          style={{ background: STATUS_COLOR[finding.status] ?? '#334155' }}
                        >
                          {finding.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>

        <section className="panel timeline-panel">
          <div className="panel-head">
            <h2>Timeline</h2>
          </div>
          <ol className="timeline">
            {(snap?.timeline ?? []).map((item) => (
              <li key={item.id} className={`tl ${item.type}`}>
                <div className="tl-meta">
                  <span className="tl-type">{item.type}</span>
                  <time>{new Date(item.timestamp).toLocaleTimeString()}</time>
                </div>
                <p>{item.summary}</p>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </div>
  )
}
