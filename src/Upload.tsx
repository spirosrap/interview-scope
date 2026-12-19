import { useEffect, useRef, useState } from 'react'
import {
  AudioLines,
  UploadCloud,
  FileVideo,
  LoaderCircle,
  Cpu,
  Sparkles,
  Check,
  Globe2,
  Languages,
  Link2,
  Library,
  ChevronRight,
  X,
} from 'lucide-react'
import { getStatus, analyze, type Mode, type Language, type Status } from './analyze'
import { tr, greek } from './i18n'
import { parseLink, clockText } from './link'
import { importClip, linkErrors } from './importClip'
import { EffortPicker, useEffort } from './AstraControls'
import type { Review } from './metrics'

export function Upload({
  done,
  initial,
  reset,
  welcome,
  openArchive,
}: {
  openArchive?: () => void
  done: (r: Review) => void
  welcome?: boolean
  initial?: File
  reset?: () => void
}) {
  const [status, setStatus] = useState<Status>()
  const [effort, setEffort] = useEffort()
  const [v2, setV2] = useState(false)
  const [preferV3, setV3] = useState(true)
  const v3 = !!status?.behavior && preferV3
  const [choice, setMode] = useState<Mode>()
  const mode = choice ?? (status?.astra ? 'Astra' : 'Local')
  const action = useRef<HTMLButtonElement>(null)
  const [language, setLanguage] = useState<Language>('auto')
  const [check, setCheck] = useState(() => localStorage.getItem('scope-web') !== 'off')
  const [file, setFile] = useState(initial)
  const [url, setUrl] = useState('')
  const [offset, setOffset] = useState('00:00')
  const [length, setLength] = useState('05:00')
  const link = parseLink(url)
  const hasLink = !!url.trim()
  const input = useRef<HTMLInputElement>(null)
  function changeUrl(text: string) {
    const next = parseLink(text)
    if (text.trim()) setFile(undefined)
    setUrl(text)
    if (!text || next?.url !== link?.url || next?.start !== link?.start)
      setOffset(clockText(next?.start || 0))
    setError('')
  }
  const [question, setQuestion] = useState('')
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')
  const [drag, setDrag] = useState(false)
  const cancel = useRef<AbortController | null>(null)
  const willCheck = Boolean(check && status?.astra)
  useEffect(() => {
    getStatus()
      .then(setStatus)
      .catch(() =>
        setError(
          tr('Reopen Interview Scope to reconnect.', 'Ανοίξτε ξανά την εφαρμογή για σύνδεση.'),
        ),
      )
    return () => cancel.current?.abort()
  }, [])
  function select(f?: File) {
    if (f) {
      changeUrl('')
      setFile(f)
      setError('')
    }
  }
  async function start() {
    if ((!file && !hasLink) || !status || progress || cancel.current) return
    setError('')
    const job = (cancel.current = new AbortController())
    try {
      if (hasLink)
        setProgress(
          tr('Preparing clip from ', 'Προετοιμασία αποσπάσματος από ') +
            (link?.site || 'URL') +
            '…',
        )
      const imported = hasLink ? await importClip(url, offset, length, job.signal) : undefined
      job.signal.throwIfAborted()
      const result = await analyze(
        imported?.file || file!,
        question,
        mode,
        job.signal,
        setProgress,
        language,
        effort,
        v2,
      )
      if (job.signal.aborted) {
        URL.revokeObjectURL(result.url)
        return
      }
      if (imported) {
        result.source = imported.source
        if (!question.trim()) result.name = imported.source.title || result.name
      }
      done({
        ...result,
        autoCheck: willCheck,
        ...(mode === 'Local' && {
          startV3: v3,
          localModels: { behavior: status.behavior, ranking: !!status.ranking },
        }),
      })
    } catch (e) {
      if (!job.signal.aborted)
        setError(
          e instanceof Error ? e.message : tr('Could not read recording.', 'Σφάλμα ανάγνωσης.'),
        )
    } finally {
      cancel.current = null
      setProgress('')
    }
  }
  return (
    <>
      <div className="uploadTitle">
        <h2>{tr('Analyze a video', 'Ανάλυση βίντεο')}</h2>
        {welcome && (
          <button
            className="locale"
            disabled={!!progress}
            onClick={() => {
              localStorage.setItem('scope-ui', greek ? 'en' : 'el')
              location.reload()
            }}
          >
            <Languages size={16} />
            {tr('Ελληνικά', 'English')}
          </button>
        )}
      </div>
      {openArchive && !hasLink && !file && (
        <button className="archiveEntry" type="button" onClick={openArchive}>
          <Library size={18} />
          <span>{tr('Try the archive test', 'Δοκιμή με βίντεο αρχείου')}</span>
          <small>{tr('15 clips', '15 βίντεο')}</small>
          <ChevronRight size={16} />
        </button>
      )}
      <fieldset disabled={!status || !!progress}>
        <div className="sourceChoice">
          <div className={'linkEntry ' + (hasLink ? 'filled' : '')}>
            <Link2 size={19} />
            <input
              type="url"
              inputMode="url"
              ref={input}
              autoFocus={!initial}
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
              aria-label={tr('X or YouTube link', 'Σύνδεσμος X ή YouTube')}
              placeholder={tr('Paste an X or YouTube link', 'Επικολλήστε σύνδεσμο X ή YouTube')}
              value={url}
              maxLength={4096}
              onChange={(e) => changeUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && hasLink && !e.nativeEvent.isComposing) {
                  e.preventDefault()
                  // A link alone must not trigger a paid upload.
                  if (mode === 'Astra' || willCheck) action.current?.focus()
                  else void start()
                }
              }}
            />
            {hasLink && (
              <button
                className="clearLink"
                aria-label={tr('Clear link', 'Αφαίρεση συνδέσμου')}
                onClick={() => {
                  changeUrl('')
                  input.current?.focus()
                }}
              >
                <X size={16} />
              </button>
            )}
          </div>
          {hasLink && (
            <div className="clipRange">
              <label>
                {tr('Start', 'Έναρξη')}
                <input
                  type="text"
                  value={offset}
                  placeholder="00:00"
                  maxLength={10}
                  onChange={(e) => {
                    setOffset(e.target.value)
                    setError('')
                  }}
                />
              </label>
              <label>
                {tr('Length', 'Διάρκεια')}
                <input
                  type="text"
                  value={length}
                  placeholder="05:00"
                  maxLength={10}
                  onChange={(e) => {
                    setLength(e.target.value)
                    setError('')
                  }}
                />
              </label>
              <small>
                {link ? link.site + ' · ' : ''}
                {tr(
                  'Up to 5 min or the end of the video.',
                  'Έως 5 λεπτά ή μέχρι το τέλος του βίντεο.',
                )}
              </small>
            </div>
          )}
          {hasLink && status && !status.links && <p role="alert">{linkErrors.tools}</p>}
        </div>
        {!hasLink && (
          <>
            <label
              className={'drop ' + (drag ? 'drag' : '')}
              onDragOver={(e) => {
                e.preventDefault()
                setDrag(true)
              }}
              onDragLeave={() => setDrag(false)}
              onDrop={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setDrag(false)
                if (!progress) select(e.dataTransfer.files[0])
              }}
            >
              {file ? <FileVideo /> : <UploadCloud />}
              <strong>
                {file
                  ? file.name
                  : tr('Choose or drop a video file', 'Επιλέξτε ή σύρετε αρχείο βίντεο')}
              </strong>
              <small>
                {file
                  ? (file.size / 1048576).toFixed(1) +
                    tr(' MB · Click to change', ' MB · Αλλαγή αρχείου')
                  : mode === 'Astra'
                    ? tr('MP4 or WebM · 100 MB · 5 min max', 'MP4 ή WebM · Έως 100 MB και 5 λεπτά')
                    : tr(
                        'MP4, WebM or MOV · 100 MB · 5 min max',
                        'MP4, WebM ή MOV · Έως 100 MB και 5 λεπτά',
                      )}
              </small>
              <input
                aria-label={tr('Choose video', 'Επιλογή βίντεο')}
                type="file"
                accept=".mp4,.mov,.webm"
                onChange={(e) => select(e.target.files?.[0])}
              />
            </label>
          </>
        )}
        <div className="clipFields">
          <label className="field">
            {mode === 'Local' ? tr('Clip title', 'Τίτλος') : tr('Interview question', 'Ερώτηση')}{' '}
            <small>{tr('(optional)', '(προαιρετικό)')}</small>
            <input
              type="text"
              value={question}
              maxLength={160}
              onChange={(e) => setQuestion(e.target.value)}
              placeholder={
                mode === 'Local'
                  ? tr('Interview title', 'Τίτλος συνέντευξης')
                  : tr('What did they say?', 'Τι ειπώθηκε;')
              }
            />
          </label>
          {mode === 'Local' && (
            <label className="field">
              {tr('Spoken language', 'Γλώσσα ομιλίας')}
              <select value={language} onChange={(e) => setLanguage(e.target.value as Language)}>
                <option value="auto">{tr('Auto-detect', 'Αυτόματη')}</option>
                <option value="el">Ελληνικά</option>
                <option value="en">English</option>
              </select>
            </label>
          )}
        </div>
        <div className="modes">
          {(['Local', 'Astra'] as const).map((m) => (
            <button
              key={m}
              disabled={m === 'Astra' && !status?.astra}
              aria-pressed={m === mode}
              onClick={() => {
                setMode(m)
                setError('')
              }}
            >
              {m === 'Local' ? <Cpu /> : <Sparkles />}
              {m === 'Local' ? tr('On device', 'Στον Mac') : 'GPT-6.3 Astra'}
              {mode === m && <Check size={16} />}
            </button>
          ))}
        </div>
        {mode === 'Astra' && (
          <div className="effortPicker">
            <label>
              <Sparkles size={17} aria-hidden="true" />
              <span>{tr('Review method', 'Μέθοδος ανάλυσης')}</span>
              <select value={v2 ? 'v2' : 'standard'} onChange={e => setV2(e.target.value === 'v2')}>
                <option value="standard">{tr('Standard', 'Βασική')}</option>
                <option value="v2">{tr('Astra V2 · Experimental', 'Astra V2 · Πειραματική')}</option>
              </select>
            </label>
            {v2 && <small>{tr('One upload, up to four paid requests. Two independent readings and a final review may take several minutes.', 'Μία αποστολή, έως τέσσερα αιτήματα με χρέωση. Οι δύο ανεξάρτητες αναγνώσεις και η τελική αξιολόγηση μπορεί να χρειαστούν λίγα λεπτά.')}</small>}
          </div>
        )}
        {mode === 'Astra' && <EffortPicker value={effort} onChange={setEffort} />}
        <p>
          {mode === 'Astra'
            ? tr(
                'Sends video, audio and your question to OpenAI. API charges apply. The app requests file deletion after analysis.',
                'Το βίντεο, ο ήχος και η ερώτηση αποστέλλονται στην OpenAI με χρέωση API. Μετά την ανάλυση ζητείται διαγραφή του αρχείου.',
              )
            : tr(
                'Video and audio stay on this device. Captions are processed locally.',
                'Το βίντεο και ο ήχος μένουν στη συσκευή. Η μεταγραφή γίνεται τοπικά.',
              )}
        </p>
        {status && !status.whisper && mode === 'Local' && (
          <p role="alert">
            {tr(
              'Whisper unavailable. Choose English for local Vosk captions.',
              'Το Whisper δεν είναι διαθέσιμο. Επιλέξτε αγγλικά για υπότιτλους με Vosk.',
            )}
          </p>
        )}
        {mode === 'Astra' && (
          <div className="speechStatus astraStatus" role="status">
            <Sparkles size={18} />
            <div>
              <b>
                {v2 ? tr('Astra V2 · Evidence for and against', 'Astra V2 · Στοιχεία υπέρ και κατά') : tr(
                  'Astra · Lying confidence per statement',
                  'Astra · Εκτίμηση ψέματος ανά δήλωση',
                )}
              </b>
              <small>
                {tr(
                  'One clear answer is enough for a tentative estimate. Astra uses the words and context. A second quote is optional. 50% means undecided.',
                  'Αρκεί μία σαφής απάντηση για μια ενδεικτική εκτίμηση. Το Astra εξετάζει τα λόγια και τα συμφραζόμενα. Δεν απαιτείται δεύτερο απόσπασμα. Το 50% σημαίνει αβεβαιότητα.',
                )}
              </small>
            </div>
          </div>
        )}
        {mode === 'Local' && (status?.behavior || status?.ranking) && (
          <div className="speechStatus" role="status">
            <AudioLines size={18} />
            <div>
              <b>
                {v3
                  ? tr('V3 · Individual statements', 'V3 · Μεμονωμένες δηλώσεις')
                  : status?.ranking
                    ? tr('V7 · Duration and word count', 'V7 · Διάρκεια και αριθμός λέξεων')
                    : status
                      ? tr('Speech model unavailable', 'Το μοντέλο ομιλίας δεν είναι διαθέσιμο')
                      : tr('Loading speech model…', 'Φόρτωση μοντέλου ομιλίας…')}
              </b>
              {status?.ranking && !status.behavior && (
                <small>
                  {tr(
                    'V3 unavailable. Using the game model.',
                    'Το V3 δεν είναι διαθέσιμο. Χρησιμοποιείται το μοντέλο παιχνιδιού.',
                  )}
                </small>
              )}
              {(status?.behavior || status?.ranking) && (
                <small>
                  {v3
                    ? tr(
                        'Experimental. Uses voice, language, face and movement. Needs three earlier statements from the same person. Extra scan runs locally.',
                        'Πειραματικό. Φωνή, γλώσσα, πρόσωπο και κίνηση. Χρειάζονται τρεις προηγούμενες δηλώσεις του ίδιου ομιλητή. Η επιπλέον ανάλυση γίνεται στον Mac.',
                      )
                    : tr(
                        'Two truths and a lie. The first three statements establish the speaker’s typical length and word count. V7 ranks the next three.',
                        'Δύο αλήθειες κι ένα ψέμα. Το V7 χρησιμοποιεί τη διάρκεια και το πλήθος λέξεων των τριών πρώτων δηλώσεων ως αναφορά για τις τρεις επόμενες.',
                      )}
                </small>
              )}
              {status?.ranking && status.behavior && (
                <div className="modelSwitch">
                  <button type="button" aria-pressed={!v3} onClick={() => setV3(false)}>
                    {tr('V7 · Game', 'V7 · Παιχνίδι')}
                  </button>
                  <button
                    type="button"
                    disabled={!status.behavior}
                    aria-pressed={v3}
                    onClick={() => setV3(true)}
                  >
                    {tr('V3 · Behavior', 'V3 · Συμπεριφορά')}
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
        <label className={'switchCard ' + (willCheck ? 'enabled' : '')}>
          <Globe2 size={19} />
          <span>
            <b>{tr('Automatic fact-check', 'Αυτόματος έλεγχος ισχυρισμών')}</b>
            <small>
              {status && !status.astra
                ? tr(
                    'No API key. Online tools are unavailable.',
                    'Δεν βρέθηκε κλειδί API. Ο διαδικτυακός έλεγχος δεν είναι διαθέσιμος.',
                  )
                : tr(
                    'Sends the transcript to OpenAI for web searches. Up to 5 claims per clip. Uses API credits.',
                    'Η μεταγραφή αποστέλλεται στην OpenAI για αναζήτηση πηγών. Έως 5 ισχυρισμοί ανά βίντεο με χρέωση API.',
                  )}
            </small>
          </span>
          <input
            type="checkbox"
            role="switch"
            checked={willCheck}
            disabled={!status?.astra}
            onChange={(e) => {
              setCheck(e.target.checked)
              localStorage.setItem('scope-web', e.target.checked ? 'on' : 'off')
            }}
          />
        </label>
      </fieldset>
      {error && <p className="uploadError" role="alert">{error}</p>}
      <button
        ref={action}
        className="primary analyze"
        disabled={!status || (!file && !hasLink) || (hasLink && !status.links) || !!progress}
        onClick={start}
      >
        {progress ? (
          <>
            <LoaderCircle className="spin" />
            {progress}
          </>
        ) : mode === 'Astra' ? (
          v2 ? tr('Analyze with Astra V2 · Paid', 'Ανάλυση με Astra V2 · Με χρέωση') : tr('Analyze with Astra · Paid upload', 'Ανάλυση με Astra · Με χρέωση')
        ) : willCheck ? (
          tr('Analyze & fact-check', 'Ανάλυση και έλεγχος πηγών')
        ) : (
          tr('Analyze video', 'Ανάλυση βίντεο')
        )}
      </button>
      {progress ? (
        <button className="text" onClick={() => cancel.current?.abort()}>
          {tr('Cancel analysis', 'Ακύρωση')}
        </button>
      ) : (
        reset && (
          <button className="text" onClick={reset}>
            {tr('Load example interview', 'Φόρτωση παραδείγματος')}
          </button>
        )
      )}
    </>
  )
}
