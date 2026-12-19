import { AstraPairs } from './AstraPairs'
import { AstraPanel, astraLive } from './AstraPanel'
import {
  SpeechReview,
  useSpeechReview,
  speechExport,
  speechSummary,
  liveSpeech,
} from './SpeechReview'
import { ChangeMeter, Method } from './ChangeMeter'
import { tr } from './i18n'
import { clockText } from './link'
import { FactPanel, useChecks, labels } from './Checks'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import {
  ArrowUpRight,
  AudioLines,
  Captions,
  ChevronLeft,
  ChevronRight,
  CircleHelp,
  Download,
  FileText,
  Focus,
  Maximize,
  Minimize,
  Pause,
  Play,
  RotateCcw,
  ScanFace,
  ScanLine,
  Upload as UploadIcon,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ExternalLink,
  Clapperboard,
} from 'lucide-react'
import { browDelta, atTime, clamp, pad, signed, stamp, type Review } from './metrics'
import { loadFace, track, drawCrop, drawOverlay, drawInset, type Face } from './face'
import { example } from './example'
import Timeline from './Timeline'
import { Upload } from './Upload'
import { ArchiveTest } from './ArchiveTest'
import './style.css'
import './scope.css'

declare const __SCOPE_RELEASE__: { version: string; build: string }

function AppTitle() {
  const { version, build } = __SCOPE_RELEASE__
  const label = tr(`Version ${version} (build ${build})`, `Έκδοση ${version} (build ${build})`)
  return (
    <h1>
      <img width="36" height="34" src="/scope.svg" alt="" /> Interview Scope
      <span className="appVersion" title={label}>
        v{version}
      </span>
    </h1>
  )
}

function Modal({
  children,
  close,
  wide = false,
}: {
  children: ReactNode
  close: () => void
  wide?: boolean
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current!.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      className={wide ? 'wide' : ''}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <div className="inner">
        <button className="dismiss icon" aria-label={tr('Close', 'Κλείσιμο')} onClick={close}>
          <X />
        </button>
        {children}
      </div>
    </dialog>
  )
}
function Gauge({ hz, base, db }: { hz: number; base: number; db: number }) {
  const max = Math.max(240, Math.ceil((base * 1.9) / 20) * 20)
  const percent = base ? Math.round(100 * (hz / base - 1)) : 0
  return (
    <div className="pitchRow">
      <div className="dial">
        <svg viewBox="0 0 160 108">
          {Array.from({ length: 57 }, (_, i) => (
            <line
              key={i}
              transform={`rotate(${-101 + (202 * i) / 56} 80 79)`}
              x1="80"
              y1="5"
              x2="80"
              y2={i % 7 === 0 ? 19 : 15}
              stroke={hz >= 60 + ((max - 60) * i) / 56 ? 'var(--lime)' : '#374549'}
              strokeWidth="2.75"
            />
          ))}
          <text x="13" y="106">
            60
          </text>
          <text x="126" y="106">
            {max}
          </text>
        </svg>
        <strong>
          {hz || '—'}
          <span>Hz</span>
        </strong>
      </div>
      <div className="pitchDetail">
        <strong>{base && hz ? signed(percent) + '%' : '—'}</strong>
        <div>
          {base
            ? tr('vs. ', 'διάμεσος ') + base + tr(' Hz median', ' Hz')
            : tr('No pitch baseline', 'Χωρίς αναφορά')}
        </div>
        <div className="level">
          {tr('Level', 'Ένταση')} <b>{db > -90 ? db : '—'} dBFS</b>
        </div>
        <div className="meter">
          <i style={{ width: clamp(((db + 60) * 100) / 60, 0, 100) + '%' }} />
        </div>
      </div>
    </div>
  )
}
type Panel = 'method' | 'upload' | 'help' | 'report' | 'inspect' | null
const exampleStart = 28.91
const source = 'https://x.com/innovationcncl/status/2131080373824049547'
const limit = tr(
  'Voice and face movements cannot establish whether someone is lying.',
  'Η φωνή και οι κινήσεις του προσώπου δεν αποδεικνύουν αν κάποιος λέει ψέματα.',
)
function App() {
  const [review, setReview] = useState<Review | undefined>(example)
  const [archive, setArchive] = useState(location.hash === '#archive')
  function showArchive(open: boolean) {
    const path = location.pathname + location.search
    history.replaceState(null, '', open ? path + '#archive' : path)
    setArchive(open)
  }
  if (archive) return <ArchiveTest close={() => showArchive(false)} />
  if (review) return <Player key={review.url} review={review} setReview={setReview} />

  return (
    <main className="welcome">
      <AppTitle />
      <section className="inner">
        <Upload done={setReview} welcome openArchive={() => showArchive(true)} />
      </section>
      <p>{limit}</p>
    </main>
  )
}

function Player({ review, setReview }: { review: Review; setReview: (r: Review) => void }) {
  const [time, setTime] = useState(review === example ? exampleStart : 0)
  const [panel, setPanel] = useState<Panel>(null)
  const [dropped, setDropped] = useState<File>()
  const [running, playState] = useState(false)
  const [muted, mute] = useState(false)
  const [showCC, cc] = useState(true)
  const [tracking, setTracking] = useState(true)
  const [speed, setSpeed] = useState(1)
  const [expanded, expand] = useState(false)
  const [face, setFace] = useState<Face | null>(null)
  const [trackingError, setTrackingError] = useState('')
  const [mediaError, setMediaError] = useState(false)
  const [inspection, setInspection] = useState(0)
  const [region, setRegion] = useState<'eyes' | 'mouth' | 'face'>('face')
  const player = useRef<HTMLDivElement>(null)
  const video = useRef<HTMLVideoElement>(null)
  const overlay = useRef<HTMLCanvasElement>(null)
  const inset = useRef<HTMLCanvasElement>(null)
  const eyes = useRef<HTMLCanvasElement>(null)
  const mouth = useRef<HTMLCanvasElement>(null)
  const closeup = useRef<HTMLCanvasElement>(null)
  const { cues, duration, audio, engine } = review
  const checks = useChecks(review)
  const { captions } = checks
  const astraEdited = captions !== review.captions
  const hasAstra = review.engine === 'Astra' && review.astraEstimates !== undefined
  const estimates = astraEdited ? [] : (review.astraEstimates ?? [])
  const activeEstimate = estimates.find((a) => time >= a.start && time < a.end)
  const localScores =
    review.engine === 'Local' && !!(review.localModels?.behavior || review.localModels?.ranking)
  const speechReview = useSpeechReview(review, captions)
  const replayEnd = useRef<number | null>(null)
  const { behavior } = speechReview
  const liveRank = behavior.enabled ? behavior.live(time) : liveSpeech(speechReview.state, time)
  async function revealAstra() {
    video.current?.pause()
    if (document.fullscreenElement) await document.exitFullscreen()
    expand(false)
    const target = activeEstimate ? 'astra-row-' + estimates.indexOf(activeEstimate) : 'astra-panel'
    requestAnimationFrame(() =>
      document.getElementById(target)?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
    )
  }
  async function revealSpeech() {
    video.current?.pause()
    if (document.fullscreenElement) await document.exitFullscreen()
    expand(false)
    if (liveRank.index >= 0) speechReview.set({ ...speechReview.state, index: liveRank.index })
    requestAnimationFrame(() =>
      document
        .getElementById('speech-review')
        ?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
    )
  }
  const claims = checks.result?.claims || []
  function jumpTo(t: number) {
    video.current?.pause()
    seek(t)
    player.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  const active = cues.length
    ? Math.max(
        0,
        cues.findLastIndex((c) => c.time <= time + 0.001),
      )
    : -1
  const cue = cues[active]
  const focus = cues[inspection]
  const sample = review === example
  const caption = captions.find((c) => c.start <= time && c.end > time)
  const liveClaim = claims.find((item) => captions[item.line] === caption)
  const browChange = browDelta(face?.stats.brow, review.browMedian)
  const current = atTime(audio, time)
  const [guided, guide] = useState(false)
  const [automatic, auto] = useState(false)
  const nextCue = useRef(0)
  const [wasPlaying, resume] = useState(false)
  const resumeTime = useRef(0)
  function open(p: Panel) {
    if (document.fullscreenElement) document.exitFullscreen()
    if (p !== 'inspect') guide(false)
    video.current?.pause()
    setPanel(p)
  }
  const replaySpeech = useCallback((start: number, end: number) => {
    const v = video.current!
    guide(false)
    v.currentTime = start
    replayEnd.current = end
    player.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    void v.play().catch(() => {
      replayEnd.current = null
    })
  }, [])
  function seek(t: number) {
    replayEnd.current = null
    const v = video.current!
    v.currentTime = clamp(t, 0, duration)
    setTime(v.currentTime)
  }
  function select(r: Review) {
    setFace(null)
    setPanel(null)
    setTime(r === example ? exampleStart : 0)
    setSpeed(1)
    cc(true)
    setTracking(true)
    setMediaError(false)
    if (review === r) seek(exampleStart)
    setReview(r)
  }
  function toggle() {
    const v = video.current!
    if (v.paused)
      v.play().catch((e) => {
        if (e.name !== 'AbortError') setMediaError(true)
      })
    else v.pause()
  }
  function inspect(i: number, part?: typeof region, scheduled = false) {
    auto(scheduled)
    if (!scheduled) guide(false)
    const item = cues[i]
    if (panel !== 'inspect') {
      resume(running)
      resumeTime.current = time
      open('inspect')
    }
    setInspection(part ? -1 : i)
    setRegion(part ?? (item?.kind === 'eyes' ? 'eyes' : item?.kind === 'mouth' ? 'mouth' : 'face'))
    const v = video.current!
    v.pause()
    seek(part ? time : item.time)
    v.muted = true
    v.playbackRate = 0.25
  }
  function close() {
    if (panel === 'inspect') {
      auto(false)
      const v = video.current!
      v.pause()
      v.muted = muted
      v.playbackRate = speed
      seek(resumeTime.current)
      if (wasPlaying) void v.play()
    }
    setDropped(undefined)
    setPanel(null)
  }
  function guidedPlay() {
    if (guided) {
      guide(false)
      return
    }
    nextCue.current = 0
    guide(true)
    seek(0)
    void video.current!.play()
  }
  useEffect(() => {
    if (!guided || !running || panel || video.current?.seeking) return
    const i = nextCue.current
    if (cues[i] && time >= cues[i].time) {
      nextCue.current++
      if (time - cues[i].time < 0.5) inspect(i, undefined, true)
    }
  }, [guided, time, running, panel])
  useEffect(() => {
    if (!automatic) return
    const start = window.setTimeout(slow, 550)
    const end = window.setTimeout(close, 7600)
    return () => {
      clearTimeout(start)
      clearTimeout(end)
    }
  }, [automatic])
  const [loopStart, loop] = useState(0)
  function slow() {
    const v = video.current!
    if (!v.paused) {
      v.pause()
      return
    }
    const t = Math.max(0, (focus?.time ?? resumeTime.current) - 0.34)
    loop(t)
    seek(t)
    void v.play()
  }
  useEffect(
    () => () => {
      if (review.url.startsWith('blob:')) URL.revokeObjectURL(review.url)
    },
    [review],
  )
  useEffect(() => {
    const v = video.current!
    let frame = 0,
      stop = false,
      last = -1
    loadFace()
      .then((detector) => {
        if (stop) return
        function draw() {
          if (stop) return
          if (
            !v.seeking &&
            v.readyState >= 2 &&
            Math.abs(last - v.currentTime) > (v.paused ? 0.0001 : 0.032)
          ) {
            last = v.currentTime
            const canvas = overlay.current!
            canvas.width = v.videoWidth
            canvas.height = v.videoHeight
            try {
              const face = track(detector, v)
              setFace(face)
              if (face) {
                drawOverlay(canvas, face)
                if (inset.current) drawInset(inset.current, face)
                drawCrop(eyes.current!, v, face, 'eyes')
                drawCrop(mouth.current!, v, face, 'mouth')
                if (closeup.current) drawCrop(closeup.current, v, face, region)
              } else if (closeup.current) {
                const c = closeup.current
                const scale = Math.min(c.width / v.videoWidth, c.height / v.videoHeight)
                c.getContext('2d')!.clearRect(0, 0, c.width, c.height)
                c.getContext('2d')!.drawImage(
                  v,
                  (c.width - v.videoWidth * scale) / 2,
                  (c.height - v.videoHeight * scale) / 2,
                  v.videoWidth * scale,
                  v.videoHeight * scale,
                )
              }
            } catch {
              setTrackingError(tr('Tracking unavailable', 'Μη διαθέσιμο'))
              setFace(null)
              return
            }
          }
          frame = requestAnimationFrame(draw)
        }
        draw()
      })
      .catch(() => setTrackingError(tr('Tracking unavailable', 'Μη διαθέσιμο')))
    return () => {
      stop = true
      cancelAnimationFrame(frame)
    }
  }, [review, panel, region, inspection])
  useEffect(() => {
    if (!running) return
    const v = video.current!
    let frame = 0
    function update() {
      if (!v.seeking) {
        const end = replayEnd.current
        if (end !== null && v.currentTime >= end - 0.045) {
          // Leave the replay on the selected segment, including at higher playback speeds.
          replayEnd.current = null
          v.pause()
          if (v.currentTime >= end) v.currentTime = end - 0.04
        }
        setTime(v.currentTime)
      }
      if (panel === 'inspect' && v.currentTime >= loopStart + 1.65) v.pause()
      frame = requestAnimationFrame(update)
    }
    update()
    return () => cancelAnimationFrame(frame)
  }, [running, panel, loopStart])
  useEffect(() => {
    function handle(e: KeyboardEvent) {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLSelectElement ||
        panel ||
        e.altKey ||
        e.metaKey ||
        e.ctrlKey
      )
        return
      if (e.code === 'Space' && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault()
        toggle()
      }
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault()
        seek(video.current!.currentTime + (e.key === 'ArrowRight' ? 1 : -1) * (e.shiftKey ? 5 : 1))
      }
      if (e.key === 'Escape') expand(false)
    }
    function full() {
      expand(!!document.fullscreenElement)
    }
    window.addEventListener('keydown', handle)
    document.addEventListener('fullscreenchange', full)
    return () => {
      window.removeEventListener('keydown', handle)
      document.removeEventListener('fullscreenchange', full)
    }
  })
  function full() {
    if (document.fullscreenElement) void document.exitFullscreen()
    else if (expanded) expand(false)
    else if (player.current?.requestFullscreen)
      player.current.requestFullscreen().catch(() => expand(true))
    else expand(true)
  }
  function exportReport() {
    const { url, astraEstimates, astraUsage, ...data } = review
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob(
        [
          JSON.stringify(
            {
              ...data,
              captions,
              appVersion: __SCOPE_RELEASE__,
              ...(hasAstra
                ? {
                    astraAssessment: {
                      model: astraUsage?.model ?? 'gpt-6.3-astra',
                      usage: astraUsage,
                      status: astraEdited
                        ? 'cleared_after_edit'
                        : estimates.some((a) => a.lyingConfidence !== null)
                          ? 'reviewed'
                          : 'no_matched_estimate',
                      statements: estimates,
                      interpretation:
                        'Uncalibrated Astra estimate of knowing falsehood. 50 means undecided. Null means no valid estimate. Statement uses the available dialogue. Linked cites a separate caption. Repeated marks the same wording at another time, without independent confirmation. No inference from V3 or source checks.',
                    },
                  }
                : {}),
              ...(localScores
                ? {
                    speechAnalysis: behavior.enabled
                      ? behavior.report
                      : speechExport(speechReview.state),
                  }
                : {}),
              factCheck: checks.result ?? null,
              captionsEdited: captions !== review.captions,
              truthfulness: 'Inconclusive',
              limitation: limit,
              sampleRateHz: 50,
            },
            null,
            2,
          ),
        ],
        { type: 'application/json' },
      ),
    )
    link.download = 'interview-scope.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  const advance = (i: number, delta: number) => (i + delta + cues.length) % cues.length
  return (
    <main
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault()
        if (!panel && e.dataTransfer.files[0]) {
          setDropped(e.dataTransfer.files[0])
          open('upload')
        }
      }}
    >
      <header>
        <AppTitle />
        <div className="subject" title={review.name}>
          {review.source ? (
            <a href={review.source.url} target="_blank" rel="noreferrer">
              {review.source.site} · {clockText(review.source.start)} · {review.name}{' '}
              <ExternalLink size={13} />
            </a>
          ) : (
            review.name
          )}
        </div>
        <div className="actions">
          <button
            className="checkLink"
            onClick={() => document.getElementById('facts')?.scrollIntoView({ behavior: 'smooth' })}
          >
            {checks.pending
              ? tr('Searching…', 'Αναζήτηση…')
              : tr('Claims', 'Ισχυρισμοί') + ' · ' + (checks.result?.claims.length ?? '—')}
          </button>
          <button
            className="verdict"
            onClick={() => open('report')}
            title={tr('View analysis report', 'Αναφορά ανάλυσης')}
          >
            <em>
              <i />
              {tr('Report', 'Αναφορά')}
              <ArrowUpRight size={15} />
            </em>
          </button>
          <button className="primary" onClick={() => open('upload')}>
            <UploadIcon size={17} />
            {tr('Upload video', 'Νέο βίντεο')}
          </button>
        </div>
      </header>
      <div className="layout">
        <div className={'player ' + (expanded ? 'expanded' : '')} ref={player}>
          <video
            ref={video}
            key={review.url}
            playsInline
            preload="auto"
            src={review.url}
            muted={muted}
            onLoadedMetadata={(e) => {
              e.currentTarget.currentTime = sample ? exampleStart : 0
            }}
            onPlay={() => playState(true)}
            onPause={(e) => {
              replayEnd.current = null
              playState(false)
              setTime(e.currentTarget.currentTime)
            }}
            onError={() => setMediaError(true)}
            onEnded={(e) => {
              if (panel !== 'inspect' && e.currentTarget.ended) {
                setTime(duration)
                open('report')
              }
            }}
          />
          <canvas ref={overlay} className={'overlay ' + (!tracking ? 'hide' : '')} />
          <canvas
            ref={inset}
            width="300"
            height="300"
            className={'inset ' + (face && tracking ? '' : 'hide')}
          />
          <button
            className="surface"
            aria-label={
              running ? tr('Pause video', 'Παύση βίντεο') : tr('Play video', 'Αναπαραγωγή βίντεο')
            }
            onClick={toggle}
            onDoubleClick={full}
          />
          {(hasAstra || localScores) && (
            <button
              className="sample liveRank"
              title={
                hasAstra
                  ? tr('Open Astra estimates', 'Εκτιμήσεις Astra')
                  : tr('Open statement comparison', 'Άνοιγμα σύγκρισης δηλώσεων')
              }
              onClick={hasAstra ? revealAstra : revealSpeech}
            >
              <i />
              {sample
                ? tr('Saved', 'Αποθήκευση')
                : engine === 'Local'
                  ? tr('Local', 'Τοπικά')
                  : 'Astra'}
              <span>
                {hasAstra
                  ? activeEstimate
                    ? astraLive(activeEstimate)
                    : tr('Estimates', 'Εκτιμήσεις')
                  : liveRank.text}
              </span>
              <ArrowUpRight size={13} />
            </button>
          )}
          {tracking && browChange !== undefined && (
            <span className="browChange">
              {tr('Brow height', 'Ύψος φρυδιών')} <b>{signed(browChange)}%</b>
              <small>{tr('vs. clip median', 'από τη διάμεσο')}</small>
            </span>
          )}
          {liveClaim && (
            <button
              className={'liveClaim ' + liveClaim.verdict}
              onClick={() => {
                video.current?.pause()
                if (document.fullscreenElement) void document.exitFullscreen()
                document
                  .getElementById('claim-' + liveClaim.line)
                  ?.scrollIntoView({ behavior: 'smooth', block: 'center' })
              }}
            >
              {tr('Claim · ', 'Ισχυρισμός · ')}
              {labels[liveClaim.verdict]} <ArrowUpRight size={14} />
            </button>
          )}
          {mediaError && (
            <p className="error">
              {tr(
                'Unable to play this clip. Try an H.264 MP4.',
                'Η αναπαραγωγή απέτυχε. Δοκιμάστε MP4 H.264.',
              )}
            </p>
          )}
          {showCC && caption && <p className="caption">{caption.text}</p>}
          <div className="controls">
            <button
              className="transport"
              title={running ? tr('Pause', 'Παύση') : tr('Play', 'Αναπαραγωγή')}
              onClick={toggle}
            >
              {running ? <Pause fill="currentColor" /> : <Play fill="currentColor" />}
            </button>
            <button
              title={muted ? tr('Unmute', 'Με ήχο') : tr('Mute', 'Σίγαση')}
              onClick={() => mute(!muted)}
            >
              {muted ? <VolumeX /> : <Volume2 />}
            </button>
            <span className="position">
              {stamp(time)} <span>/ {stamp(duration)}</span>
            </span>
            <div className="spacer" />
            <button
              className="speed"
              title={tr('Change playback speed', 'Ταχύτητα')}
              onClick={() => {
                const speeds = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2]
                const s = speeds[(speeds.indexOf(speed) + 1) % speeds.length]
                video.current!.playbackRate = s
                setSpeed(s)
              }}
            >
              {speed}×
            </button>
            <button
              aria-pressed={tracking}
              title={tr('Toggle face overlay', 'Πλέγμα προσώπου')}
              onClick={() => setTracking(!tracking)}
            >
              <ScanLine />
            </button>
            {!!captions.length && (
              <button
                aria-pressed={showCC}
                title={tr('Toggle captions', 'Υπότιτλοι')}
                onClick={() => cc(!showCC)}
              >
                <Captions />
              </button>
            )}
            <button
              title={
                expanded
                  ? tr('Exit fullscreen', 'Έξοδος από πλήρη οθόνη')
                  : tr('Fullscreen', 'Πλήρης οθόνη')
              }
              onClick={full}
            >
              {expanded ? <Minimize /> : <Maximize />}
            </button>
          </div>
        </div>
        <aside>
          <section className="cue">
            <div className="sectionTitle">
              <h3>
                <Focus />
                {cue && time < cue.time - 0.05
                  ? tr('Upcoming', 'Στη συνέχεια')
                  : tr('Observation', 'Παρατήρηση')}{' '}
                {cue && (
                  <span>
                    {pad(active + 1)} / {pad(cues.length)}
                  </span>
                )}
              </h3>
              {cues.length > 1 && (
                <div className="arrows">
                  {[-1, 1].map((n) => (
                    <button
                      key={n}
                      title={
                        n < 0
                          ? tr('Previous observation', 'Προηγούμενη ένδειξη')
                          : tr('Next observation', 'Επόμενη ένδειξη')
                      }
                      onClick={() => seek(cues[advance(active, n)].time)}
                    >
                      {n < 0 ? <ChevronLeft /> : <ChevronRight />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {cue ? (
              <>
                <button
                  className="cueName"
                  onClick={() => inspect(active)}
                  title={tr('Inspect in slow motion', 'Προβολή σε αργή κίνηση')}
                >
                  {cue.title}
                  <ZoomIn />
                </button>
                <p>{cue.detail}</p>
                <button className="timeLink" onClick={() => seek(cue.time)}>
                  <Play size={11} fill="currentColor" />
                  {stamp(cue.time, true)}
                </button>
              </>
            ) : (
              <>
                <strong>{tr('No distinct cues', 'Χωρίς ενδείξεις')}</strong>
                <p>
                  {tr(
                    'Try a clear recording with one visible speaker and minimal background noise.',
                    'Δοκιμάστε καθαρή λήψη με έναν ομιλητή και χωρίς θόρυβο.',
                  )}
                </p>
              </>
            )}
          </section>
          <section className="voice">
            <div className="sectionTitle">
              <h3>
                <AudioLines />
                {tr('Voice pitch', 'Τόνος φωνής')}
              </h3>
              <small>{tr('Clip baseline', 'Τιμή αναφοράς')}</small>
            </div>
            <Gauge hz={current.hz} db={current.db} base={audio.base} />
          </section>
          <section className="tracking">
            <div className="sectionTitle">
              <h3>
                <ScanFace />
                {tr('Face tracking', 'Πρόσωπο')}
              </h3>
              <small className={face ? 'found' : ''}>
                <i />
                {face
                  ? tr('Tracking', 'Ενεργή')
                  : trackingError || tr('No detection', 'Χωρίς ανίχνευση')}
              </small>
            </div>
            <div className="crops">
              {(['eyes', 'mouth'] as const).map((part) => (
                <button
                  key={part}
                  onClick={() => inspect(active, part)}
                  disabled={!face}
                  title={
                    part === 'eyes'
                      ? tr('Inspect eyes', 'Εξέταση ματιών')
                      : tr('Inspect mouth', 'Εξέταση στόματος')
                  }
                >
                  <div className={'crop ' + part}>
                    <canvas
                      width="480"
                      height="226"
                      ref={part === 'eyes' ? eyes : mouth}
                      className={face ? '' : 'hide'}
                    />
                    {!face && <Focus />}
                  </div>
                  <div className="cropLabel">
                    {part === 'eyes'
                      ? tr('Head tilt', 'Κλίση κεφαλιού')
                      : tr('Mouth open', 'Άνοιγμα στόματος')}
                    <b>
                      {face
                        ? part === 'eyes'
                          ? signed(Math.round(face.stats.tilt)) + '°'
                          : Math.round(face.stats.opening * 100) + '%'
                        : '—'}
                    </b>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </aside>
      </div>
      {hasAstra && (
        <AstraPanel
          usage={review.astraUsage}
          items={estimates}
          edited={astraEdited}
          active={activeEstimate}
          replay={replaySpeech}
        />
      )}
      {review.url.startsWith('blob:') && <AstraPairs key={review.url} review={review} replay={replaySpeech} />}
      {localScores && (
        <SpeechReview
          {...speechReview}
          replay={replaySpeech}
          active={liveRank.id}
          activeRound={liveRank.index}
        />
      )}
      {engine === 'Local' && (
        <ChangeMeter
          reference={review.changeReference}
          frame={face?.stats}
          hz={current.hz}
          help={() => open('method')}
        />
      )}
      <Timeline review={review} time={time} active={active} seek={seek} inspect={inspect} />
      <footer>
        {!!cues.length && (
          <button className="guided" onClick={guidedPlay} aria-pressed={guided}>
            <Clapperboard />
            {guided ? tr('Stop close-ups', 'Διακοπή') : tr('Play with close-ups', 'Με μεγεθύνσεις')}
          </button>
        )}
        <button onClick={() => open('help')}>
          <CircleHelp />
          {tr('How it works', 'Οδηγίες')}
        </button>
        <button onClick={() => open('report')}>
          <FileText />
          {tr('View report', 'Αναφορά')}
          <ArrowUpRight />
        </button>
      </footer>
      <FactPanel checks={checks} seek={jumpTo} time={time} language={review.language} />
      {panel && (
        <Modal key={panel} close={close} wide={panel === 'inspect'}>
          {panel === 'upload' && (
            <Upload
              done={select}
              initial={dropped}
              reset={example && !sample ? () => select(example!) : undefined}
            />
          )}
          {panel === 'method' && <Method />}
          {panel === 'help' && (
            <>
              <h2>{tr('How it works', 'Οδηγίες')}</h2>
              <p>
                {tr(
                  'Upload a short clip of one speaker. Play with close-ups restarts the video and pauses at each cue for a slow replay. Click a numbered marker to seek or a close-up to replay a moment at quarter speed. Use the arrow keys to move one second and Space to play or pause.',
                  'Δοκιμάστε ένα σύντομο βίντεο με έναν ομιλητή. Η αναπαραγωγή με μεγεθύνσεις σταματά σε κάθε ένδειξη για αργή επανάληψη. Επιλέξτε αριθμό για μετάβαση στο σημείο ή κοντινό πλάνο για προβολή σε ταχύτητα 0,25×. Μετακινηθείτε με τα βέλη ή πατήστε το διάστημα για έναρξη και παύση.',
                )}
              </p>
              <h4>{tr('Voice pitch', 'Τόνος φωνής')}</h4>
              <p>
                {tr(
                  'The gauge compares the current estimated pitch with the median of voiced frames. Colored intervals mark levels below −40 dBFS for at least 0.25 seconds. Music, noise and other voices can change these readings.',
                  'Η ένδειξη συγκρίνει τη συχνότητα της φωνής με τη διάμεση τιμή της στο βίντεο. Οι χρωματιστές περιοχές δείχνουν διαστήματα κάτω από −40 dBFS για τουλάχιστον 0,25 δευτερόλεπτα. Η μουσική, ο θόρυβος και άλλες φωνές επηρεάζουν τις μετρήσεις.',
                )}
              </p>
              <h4>{tr('Face tracking', 'Πρόσωπο')}</h4>
              <p>
                {tr(
                  'MediaPipe tracks one face. Head tilt is the eye-line angle. Mouth opening is the gap between the lips as a percentage of the distance between the eyes. Both change with camera angle.',
                  'Το MediaPipe παρακολουθεί ένα πρόσωπο. Η κλίση προκύπτει από τη γραμμή των ματιών. Το άνοιγμα των χειλιών μετριέται ως ποσοστό της απόστασης των ματιών. Η γωνία λήψης επηρεάζει και τις δύο μετρήσεις.',
                )}
              </p>
              <p>
                {tr(
                  'Brow height shows the change in eye-to-brow distance relative to the median in this clip. It uses eye spacing for scale. Camera angles, edits and changes of speaker can affect the comparison. It cannot measure honesty.',
                  'Το ύψος φρυδιών δείχνει την αλλαγή της απόστασης ματιού και φρυδιού από τη διάμεσο του αποσπάσματος, με κλίμακα την απόσταση μεταξύ των ματιών. Η γωνία, το μοντάζ και οι αλλαγές ομιλητή επηρεάζουν την τιμή. Δεν μετρά την ειλικρίνεια.',
                )}
              </p>
              <h4>{tr('Analysis', 'Ανάλυση')}</h4>
              <p>
                {tr(
                  'Local analysis uses Whisper on this Mac. Astra sends video and audio to OpenAI. Online checks use the transcript to search the web. Click Transcript to correct captions and run another check.',
                  'Το Whisper εκτελείται στον Mac. Το Astra στέλνει βίντεο και ήχο στην OpenAI. Ο έλεγχος ισχυρισμών χρησιμοποιεί τη μεταγραφή για αναζήτηση στο διαδίκτυο. Επιλέξτε «Μεταγραφή» για διορθώσεις και νέο έλεγχο.',
                )}
              </p>
              <p>{limit}</p>
              {hasAstra && (
                <button
                  className="checkLink"
                  onClick={() => {
                    close()
                    void revealAstra()
                  }}
                >
                  {tr('Astra · Lying confidence estimates', 'Astra · Εκτιμήσεις ψέματος')}{' '}
                  <ArrowUpRight size={15} />
                </button>
              )}
              {sample && (
                <a href={source} target="_blank" rel="noreferrer">
                  Sample interview · TIME Studios <ExternalLink size={14} />
                </a>
              )}
            </>
          )}
          {panel === 'report' && (
            <>
              <h3>
                {tr('Analysis report', 'Αναφορά ανάλυσης')} ·{' '}
                {sample
                  ? 'Saved Astra review'
                  : engine === 'Local'
                    ? tr('Local', 'Τοπικά')
                    : engine}
              </h3>
              <h2 className="result">
                {checks.pending
                  ? tr('Checking sources…', 'Αναζήτηση πηγών…')
                  : checks.result
                    ? tr('Claims reviewed', 'Έλεγχος ισχυρισμών') + ' · ' + claims.length
                    : tr('Video review', 'Ανάλυση βίντεο')}
              </h2>
              {claims.length > 0 && (
                <div className="outcomes">
                  {(Object.keys(labels) as (keyof typeof labels)[]).map((key) => {
                    const count = claims.filter((c) => c.verdict === key).length
                    return count > 0 ? (
                      <span key={key} className={key}>
                        {labels[key]} · {count}
                      </span>
                    ) : null
                  })}
                </div>
              )}
              <button
                className="checkLink"
                onClick={() => {
                  close()
                  document.getElementById('facts')?.scrollIntoView({ behavior: 'smooth' })
                }}
              >
                {tr('View checks & transcript', 'Πηγές και μεταγραφή')} <ArrowUpRight size={15} />
              </button>
              <p>{limit}</p>
              {hasAstra && (
                <button
                  className="checkLink"
                  onClick={() => {
                    close()
                    void revealAstra()
                  }}
                >
                  {tr('Astra · Lying confidence estimates', 'Astra · Εκτιμήσεις ψέματος')}{' '}
                  <ArrowUpRight size={15} />
                </button>
              )}
              {localScores && (
                <button
                  className="checkLink"
                  onClick={() => {
                    close()
                    document.getElementById('speech-review')?.scrollIntoView({ behavior: 'smooth' })
                  }}
                >
                  {behavior.enabled ? behavior.summary : speechSummary(speechReview.state)}{' '}
                  <ArrowUpRight size={15} />
                </button>
              )}
              <h4>{review.name}</h4>
              {review.source && (
                <p>
                  <a href={review.source.url} target="_blank" rel="noreferrer">
                    {review.source.site} · {clockText(review.source.start)} –{' '}
                    {clockText(review.source.start + Math.round(duration))}{' '}
                    <ExternalLink size={14} />
                  </a>
                  <br />
                  {tr(
                    'Times below are relative to this clip.',
                    'Οι χρόνοι μετρούν από την αρχή του αποσπάσματος.',
                  )}
                </p>
              )}
              <p>{review.summary}</p>
              {review.notes.map((n) => (
                <p key={n}>{n}</p>
              ))}
              {!!cues.length && (
                <div className="reportList">
                  {cues.map((c, i) => (
                    <button
                      key={i}
                      onClick={() => {
                        close()
                        seek(c.time)
                      }}
                    >
                      <b>{stamp(c.time, true)}</b>
                      {c.title}
                      <Play size={14} />
                    </button>
                  ))}
                </div>
              )}
              <div className="reportActions">
                <button
                  className="primary"
                  onClick={() => {
                    close()
                    seek(0)
                    void video.current!.play()
                  }}
                >
                  <RotateCcw size={16} />
                  {tr('Replay', 'Επανάληψη')}
                </button>
                <button
                  onClick={exportReport}
                  disabled={
                    checks.pending ||
                    (localScores &&
                      (behavior.enabled
                        ? behavior.pending
                        : speechReview.state.status === 'pending'))
                  }
                >
                  <Download size={17} />
                  {tr('Export JSON', 'Εξαγωγή JSON')}
                </button>
              </div>
            </>
          )}
          {panel === 'inspect' && (
            <>
              <h3>
                {tr('Close-up', 'Μεγέθυνση')}{' '}
                {focus && pad(inspection + 1) + ' / ' + pad(cues.length)}
              </h3>
              <h2>{focus?.title || tr('Frame inspection', 'Εξέταση καρέ')}</h2>
              <div className="detailVideo">
                {trackingError && (
                  <p className="error">
                    {tr(
                      'Face tracking is unavailable. Check WebGL support.',
                      'Δεν είναι δυνατή η ανίχνευση προσώπου. Ελέγξτε το WebGL.',
                    )}
                  </p>
                )}
                <canvas ref={closeup} width="1120" height="630" />
                <span>
                  {running ? '0.25×' : tr('Freeze frame', 'Πάγωμα καρέ')} · {stamp(time, true)}
                </span>
              </div>
              <div className="detailControls">
                <button
                  onClick={() => {
                    auto(false)
                    guide(false)
                    slow()
                  }}
                >
                  {running ? <Pause /> : <Play />}
                  {running ? tr('Pause', 'Παύση') : tr('Slow replay', 'Αργή επανάληψη')}
                </button>
                {(['face', 'eyes', 'mouth'] as const).map((r) => (
                  <button
                    key={r}
                    disabled={!face}
                    aria-pressed={r === region}
                    onClick={() => {
                      auto(false)
                      guide(false)
                      setRegion(r)
                    }}
                  >
                    {r === 'eyes'
                      ? tr('Eyes', 'Μάτια')
                      : r === 'mouth'
                        ? tr('Mouth', 'Στόμα')
                        : tr('Face', 'Πρόσωπο')}
                  </button>
                ))}
              </div>
              {focus && (
                <p>
                  {focus.quote && <strong>“{focus.quote}” </strong>}
                  {focus.detail}
                </p>
              )}
              <div className="reportActions">
                <button className="primary" onClick={close}>
                  {automatic
                    ? tr('Skip close-up', 'Παράλειψη')
                    : tr('Back to interview', 'Επιστροφή')}
                </button>
                {cues.length > 1 && (
                  <button onClick={() => inspect(advance(inspection < 0 ? active : inspection, 1))}>
                    {tr('Next cue', 'Επόμενο')}
                    <ChevronRight />
                  </button>
                )}
              </div>
            </>
          )}
        </Modal>
      )}
    </main>
  )
}

createRoot(document.getElementById('root')!).render(<App />)
