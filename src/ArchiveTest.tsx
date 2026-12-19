import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ChevronRight, Download, ExternalLink, Film, Sparkles } from 'lucide-react'
import { basisLabel } from './AstraPanel'
import { getStatus, serverReview, type Status } from './analyze'
import { alignEstimates, type AstraEstimate } from './astraEstimates'
import { importArchiveClip } from './importClip'
import { tr } from './i18n'
import { stamp } from './metrics'
import {
  trials,
  extras,
  original,
  restoreSheet,
  score,
  sheetCsv,
  type Call,
  type Clip,
  type Entry,
  type Sheet,
} from './archive'
import { EffortPicker, UsageSummary, useEffort } from './AstraControls'
import type { AstraUsage } from './astraUsage'
import './archive.css'

const key = 'scope-archive-v1'
const labels = {
  supported: tr('Supported', 'Επιβεβαιώνεται'),
  contradicted: tr('Contradicted', 'Διαψεύδεται'),
  unsure: tr('Unsure', 'Αβέβαιο'),
}
const noScore = tr('No score', 'Χωρίς εκτίμηση')
const topic = (c: Clip) => tr(c.topic, c.topicEl)
function read() {
  try {
    return restoreSheet(localStorage.getItem(key))
  } catch {
    return restoreSheet(null)
  }
}

function Source({ clip }: { clip: Clip }) {
  return (
    <a href={original(clip)} target="_blank" rel="noreferrer">
      YouTube <ExternalLink size={13} />
    </a>
  )
}

function Evidence({ clip }: { clip: Clip }) {
  return (
    <div className="arcEvidence">
      <strong>{clip.label === 'supported' ? labels.supported : labels.contradicted}</strong>
      <p>{tr(clip.explanation, clip.explanationEl)}</p>
      <div className="arcRow">
        <Source clip={clip} />
        <a href={clip.evidence} target="_blank" rel="noreferrer">
          {clip.source} <ExternalLink size={13} />
        </a>
      </div>
    </div>
  )
}

function Results({
  sheet,
  reset,
  go,
}: {
  sheet: Sheet
  reset: () => void
  go: (i: number) => void
}) {
  const [revealed, reveal] = useState(false)
  const { user, astra, common } = score(sheet)
  function exportResults() {
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob(['\uFEFF', sheetCsv(sheet, revealed)], { type: 'text/csv;charset=utf-8' }),
    )
    link.download = 'Interview-Scope-Archive.csv'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10000)
  }
  return (
    <>
      <div className="arcGrid">
        {[user, astra].map((s, n) => (
          <article key={n} className="arcCard">
            <h2>{n ? 'Astra' : tr('You', 'Εσείς')}</h2>
            <b className="arcStat">
              {s.calls ? Math.round((s.correct / s.calls) * 1000) / 10 + '%' : '—'}
            </b>
            <p>
              {s.correct}/{s.calls} {tr('correct decisions', 'σωστές αποφάσεις')} ·{' '}
              {s.tested - s.calls} {tr('undecided', 'χωρίς απόφαση')} · {trials.length - s.tested}{' '}
              {tr('untested', 'χωρίς δοκιμή')}
            </p>
            <small>
              {s.falseAlarms} {tr('false alarms', 'λανθασμένες ενδείξεις')} · {s.missed}{' '}
              {tr('missed contradictions', 'διαψεύσεις που δεν εντοπίστηκαν')}
            </small>
          </article>
        ))}
      </div>
      <section className="arcCard">
        <h2>{tr('Decisions on the same clips', 'Αποφάσεις στα ίδια βίντεο')}</h2>
        <p>
          {common.count
            ? tr(
                `You got ${common.user}/${common.count} right. Astra got ${common.astra}/${common.count} right.`,
                `Εσείς απαντήσατε σωστά σε ${common.user}/${common.count}. Το Astra σε ${common.astra}/${common.count}.`,
              )
            : tr('No clip has two decisions yet.', 'Δεν υπάρχουν ακόμη βίντεο με δύο αποφάσεις.')}
        </p>
        <p>
          {tr(
            'For this exercise, above 50% counts as contradicted and below 50% as supported. Ties, unsure and no score do not count toward accuracy. A low percentage cannot prove a statement true.',
            'Για τη δοκιμή, πάνω από 50% σημαίνει διάψευση και κάτω από 50% επιβεβαίωση. Το 50%, η αβεβαιότητα και η απουσία εκτίμησης εξαιρούνται από την ακρίβεια. Ένα χαμηλό ποσοστό δεν αποδεικνύει ότι η δήλωση είναι αληθής.',
          )}
        </p>
        <div className="arcRow">
          <button onClick={exportResults}>
            <Download size={15} />
            CSV
          </button>
          <button onClick={reset}>{tr('Reset results', 'Διαγραφή αποτελεσμάτων')}</button>
          <button className="arcPrimary" aria-pressed={revealed} onClick={() => reveal(!revealed)}>
            {revealed
              ? tr('Hide answers', 'Απόκρυψη απαντήσεων')
              : tr('Reveal answers & sources', 'Απαντήσεις και πηγές')}
          </button>
        </div>
      </section>
      {revealed &&
        trials.map((c, i) => {
          const e = sheet[c.id] ?? {}
          return (
            <article className="arcCard arcAnswer" key={c.id}>
              <div className="arcRow">
                <h3>
                  {i + 1} · {c.person} · {topic(c)}
                </h3>
                <button onClick={() => go(i)}>{tr('Replay', 'Προβολή')}</button>
              </div>
              <small>
                {tr('You', 'Εσείς')} · {e.user ? labels[e.user] : '—'} / Astra ·{' '}
                {e.astra === 'none' ? noScore : e.astra === undefined ? '—' : e.astra + '%'}
              </small>
              <Evidence clip={c} />
            </article>
          )
        })}
    </>
  )
}

function Excerpt({
  clip,
  usage,
  chosen,
  status,
  record,
}: {
  clip: Clip
  usage?: AstraUsage
  chosen?: Entry['astra']
  status?: Status
  record?: (e: Entry) => void
}) {
  const [effort, setEffort] = useEffort()
  const [file, setFile] = useState<File>()
  const [url, setUrl] = useState('')
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [selected, setSelected] = useState<number>()
  const [estimates, setEstimates] = useState<AstraEstimate[]>()
  const job = useRef<AbortController | null>(null)
  useEffect(() => () => job.current?.abort(), [])
  useEffect(() => {
    if (!file) return
    const src = URL.createObjectURL(file)
    setUrl(src)
    return () => URL.revokeObjectURL(src)
  }, [file])

  async function run(operation: 'preview' | 'astra') {
    if (job.current) return
    const task = (job.current = new AbortController())
    setError('')
    try {
      if (operation === 'preview') {
        setProgress(tr('Loading excerpt…', 'Φόρτωση αποσπάσματος…'))
        const result = await importArchiveClip(clip.id, task.signal)
        if (!task.signal.aborted) setFile(result.file)
      } else if (file && record) {
        setProgress(tr('Astra is reviewing…', 'Ανάλυση με Astra…'))
        // Same default prompt as an ordinary review. Never include the catalog or run web checks.
        const result = await serverReview(file, '', task.signal, effort)
        if (task.signal.aborted) return
        const end = (clip.endMs - clip.startMs) / 1000
        const captions = result.captions.filter(
          (c) =>
            Number.isFinite(c.start) &&
            Number.isFinite(c.end) &&
            c.start >= 0 &&
            c.start < end &&
            c.end > c.start,
        )
        const matches = alignEstimates(result.estimates, captions)
        setEstimates(matches)
        record({
          usage: result.usage,
          basis: undefined,
          astra: matches.some((m) => m.lyingConfidence !== null) ? undefined : 'none',
        })
      }
    } catch (e) {
      if (!task.signal.aborted)
        setError(e instanceof Error ? e.message : tr('Could not finish.', 'Αποτυχία.'))
    } finally {
      setProgress('')
      job.current = null
    }
  }
  const scored = estimates?.filter((c) => c.lyingConfidence !== null)
  return (
    <section className="arcCard arcMedia">
      <div className="arcRow">
        <h2>{clip.person}</h2>
        <Source clip={clip} />
      </div>
      <p>{topic(clip)}</p>
      {url ? (
        <video src={url} controls playsInline preload="auto" aria-label={clip.person} />
      ) : (
        <div className="arcStage">
          <Film size={32} />
          {status?.links ? (
            <button className="arcPrimary" disabled={!!progress} onClick={() => run('preview')}>
              {tr('Load excerpt', 'Φόρτωση αποσπάσματος')}
            </button>
          ) : (
            <Source clip={clip} />
          )}
          <small>
            {status?.links
              ? tr('From YouTube · No API credits', 'Από το YouTube · Χωρίς χρέωση API')
              : tr(
                  'Watch on YouTube or install the link tools for previews.',
                  'Δείτε το στο YouTube ή εγκαταστήστε τα εργαλεία εισαγωγής.',
                )}
          </small>
        </div>
      )}
      <div className="arcRow arcTimes">
        <span>
          {stamp(clip.startMs / 1000, true)} – {stamp(clip.endMs / 1000, true)}
        </span>
        <span>{((clip.endMs - clip.startMs) / 1000).toFixed(2)} s</span>
      </div>
      {error && <p role="alert">{error}</p>}
      {progress && (
        <div className="arcRow">
          <p role="status">{progress}</p>
          <button onClick={() => job.current?.abort()}>{tr('Cancel', 'Ακύρωση')}</button>
        </div>
      )}
      {file && record && status?.astra && !estimates && !progress && (
        <>
          <p>
            {tr(
              'Astra sends this excerpt with sound to OpenAI. Web checks stay off for this test.',
              'Το Astra στέλνει το απόσπασμα με ήχο στην OpenAI. Ο έλεγχος πηγών παραμένει ανενεργός στη δοκιμή.',
            )}
          </p>
          <EffortPicker value={effort} onChange={setEffort} />
          <button className="arcPaid" onClick={() => run('astra')}>
            <Sparkles size={16} />
            {tr('Analyze with Astra · Paid upload', 'Ανάλυση με Astra · Με χρέωση')}
          </button>
        </>
      )}
      {scored &&
        (scored.length === 0 ? (
          <p role="status">
            {tr(
              'No estimate matched a clear statement. Recorded as no score.',
              'Δεν αντιστοιχίστηκε εκτίμηση σε σαφή δήλωση. Καταγράφηκε χωρίς εκτίμηση.',
            )}
          </p>
        ) : (
          <>
            <p>
              {tr(
                'Select the target answer to record Astra’s tentative estimate of lying. 50% means undecided.',
                'Επιλέξτε τη σωστή δήλωση για να καταχωρίσετε την ενδεικτική εκτίμηση ψέματος. Το 50% σημαίνει αβεβαιότητα.',
              )}
            </p>
            {scored.map((c) => (
              <button
                key={c.start}
                className="arcEstimate"
                aria-pressed={selected === c.start && chosen === c.lyingConfidence}
                onClick={() => {
                  setSelected(c.start)
                  record?.({ astra: c.lyingConfidence!, basis: c.basis })
                }}
              >
                <span className="arcEstimateTop">
                  <strong>{c.lyingConfidence}%</strong>
                  {c.lyingConfidence === 50
                    ? tr('Undecided', 'Αβεβαιότητα')
                    : tr('Lying estimate', 'Εκτίμηση ψέματος')}
                  <small>{basisLabel(c.basis)}</small>
                </span>
                <span>
                  {stamp(c.start, true)} · {c.text}
                </span>
                <small>{c.reason}</small>
                {c.evidence && (
                  <small>
                    {tr('Related quote', 'Σχετικό απόσπασμα')} · {stamp(c.evidence.start, true)} ·{' '}
                    {c.evidence.text}
                  </small>
                )}
                {selected === c.start && chosen === c.lyingConfidence && (
                  <b>{tr('Recorded', 'Καταχωρίστηκε')}</b>
                )}
              </button>
            ))}
          </>
        ))}
      {(usage || estimates) && <UsageSummary usage={usage} />}
    </section>
  )
}

function recorded(e?: Entry) {
  return !!e && (e.user !== undefined || e.astra !== undefined)
}

export function ArchiveTest({ close }: { close: () => void }) {
  const [session, setSession] = useState(read)
  const { sheet, index } = session
  const [persistent, setPersistent] = useState(true)
  const [status, setStatus] = useState<Status>()
  const [resetting, setResetting] = useState(false)
  const [tab, setTab] = useState<'test' | 'results' | 'extras'>('test')
  const [extra, setExtra] = useState(0)
  const bonus = tab === 'extras'
  const list = bonus ? extras : trials
  const current = bonus ? extra : index
  const clip = list[current]
  const entry = sheet[clip.id] ?? {}
  useEffect(() => {
    getStatus()
      .then(setStatus)
      .catch(() => {})
  }, [])
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify({ current: trials[index].id, sheet }))
    } catch {
      setPersistent(false)
    }
  }, [sheet, index])
  function go(n: number) {
    if (bonus) setExtra(n)
    else {
      setSession((s) => ({ ...s, index: n }))
      setTab('test')
    }
    window.scrollTo(0, 0)
  }
  function record(patch: Entry) {
    setSession((s) => ({
      ...s,
      sheet: { ...s.sheet, [clip.id]: { ...s.sheet[clip.id], ...patch } },
    }))
  }
  return (
    <main className="archive">
      <div className="arcRow">
        <button className="arcBack" onClick={close}>
          <ArrowLeft size={16} /> Interview Scope
        </button>
        <nav aria-label={tr('Archive', 'Αρχείο')}>
          {(
            [
              ['test', tr('Test', 'Δοκιμή')],
              ['results', tr('Scores & sources', 'Σκορ και πηγές')],
              ['extras', tr('Extras', 'Επιπλέον')],
            ] as const
          ).map(([id, text]) => (
            <button
              key={id}
              aria-pressed={tab === id}
              onClick={() => {
                setTab(id)
                setResetting(false)
              }}
            >
              {text}
            </button>
          ))}
        </nav>
      </div>
      <h1>{tr('Archive test', 'Δοκιμή με βίντεο αρχείου')}</h1>
      <p>
        {bonus
          ? tr(
              'Three additional examples with sources. These are excluded from scores.',
              'Τρία επιπλέον παραδείγματα με πηγές. Δεν προσμετρώνται στη βαθμολογία.',
            )
          : tr(
              '12 statements by six speakers. Judge the named speaker’s answer before revealing the sources.',
              '12 δηλώσεις από έξι ομιλητές. Κρίνετε την απάντηση του ομιλητή πριν δείτε τις πηγές.',
            )}
      </p>
      {tab === 'results' ? (
        <>
          {resetting && (
            <div className="arcRow arcCard">
              <strong>{tr('Clear your saved results?', 'Διαγραφή των αποτελεσμάτων σας;')}</strong>
              <button onClick={() => setResetting(false)}>{tr('Cancel', 'Ακύρωση')}</button>
              <button
                onClick={() => {
                  setSession({ index: 0, sheet: {} })
                  setResetting(false)
                  setTab('test')
                }}
              >
                {tr('Clear results', 'Διαγραφή')}
              </button>
            </div>
          )}
          <Results sheet={sheet} go={go} reset={() => setResetting(true)} />
        </>
      ) : (
        <>
          <div className="arcSteps">
            {list.map((c, n) => (
              <button
                key={c.id}
                aria-label={c.id + ' ' + c.person}
                aria-pressed={n === current}
                className={recorded(sheet[c.id]) ? 'arcDone' : ''}
                onClick={() => go(n)}
              >
                {n + 1}
              </button>
            ))}
          </div>
          <div className="arcGrid">
            <Excerpt
              key={clip.id}
              clip={clip}
              status={status}
              usage={entry.usage}
              chosen={entry.astra}
              record={bonus ? undefined : record}
            />
            {bonus ? (
              <section className="arcCard">
                <Evidence clip={clip} />
              </section>
            ) : (
              <section className="arcCard">
                <div className="arcRow">
                  <h2>{tr('Your call', 'Η κρίση σας')}</h2>
                  <small>
                    {trials.filter((c) => recorded(sheet[c.id])).length}/{trials.length}{' '}
                    {tr('recorded', 'καταχωρίσεις')}
                  </small>
                </div>
                <p>
                  {tr(
                    'Does the public record support this statement?',
                    'Τα διαθέσιμα στοιχεία επιβεβαιώνουν τη δήλωση;',
                  )}
                </p>
                <div className="arcChoices">
                  {(Object.keys(labels) as Call[]).map((v) => (
                    <button
                      key={v}
                      aria-pressed={entry.user === v}
                      onClick={() => record({ user: entry.user === v ? undefined : v })}
                    >
                      {labels[v]}
                    </button>
                  ))}
                </div>
                <h3>
                  <label htmlFor="arcConfidence">
                    {tr('Astra lying confidence', 'Βεβαιότητα του Astra για ψέμα')}
                  </label>
                </h3>
                <p>
                  {tr(
                    'Optional. Record only the target statement’s estimate. Leave blank if untested.',
                    'Προαιρετικά, καταχωρίστε την εκτίμηση μόνο για τη συγκεκριμένη δήλωση. Αφήστε κενό αν δεν τη δοκιμάσατε.',
                  )}
                </p>
                <div className="arcChoices">
                  <input
                    id="arcConfidence"
                    type="number"
                    min="0"
                    max="100"
                    placeholder="0–100%"
                    value={typeof entry.astra === 'number' ? entry.astra : ''}
                    onChange={(e) => {
                      const n = e.target.valueAsNumber
                      if (!e.target.value || e.target.validity.valid)
                        record({ astra: Number.isFinite(n) ? n : undefined, basis: undefined })
                    }}
                  />
                  <button
                    aria-pressed={entry.astra === 'none'}
                    onClick={() =>
                      record({
                        astra: entry.astra === 'none' ? undefined : 'none',
                        basis: undefined,
                      })
                    }
                  >
                    {noScore}
                  </button>
                </div>
                {typeof entry.astra === 'number' && (
                  <p className="arcSavedScore">
                    <strong>{entry.astra}%</strong>{' '}
                    {entry.astra === 50
                      ? tr('Undecided', 'Αβεβαιότητα')
                      : tr('Astra lying estimate', 'Εκτίμηση ψέματος Astra')}
                    {entry.basis && <> · {basisLabel(entry.basis)}</>}
                  </p>
                )}
                <div className="arcRow">
                  <button disabled={!index} onClick={() => go(index - 1)}>
                    {tr('Back', 'Πίσω')}
                  </button>
                  <button
                    className="arcPrimary"
                    onClick={() =>
                      index === trials.length - 1 ? setTab('results') : go(index + 1)
                    }
                  >
                    {index === trials.length - 1
                      ? tr('See scores', 'Δείτε το σκορ')
                      : tr('Next clip', 'Επόμενο')}
                    <ChevronRight size={15} />
                  </button>
                </div>
              </section>
            )}
          </div>
        </>
      )}
      <p className="arcFoot">
        {persistent
          ? tr('Entries are saved in this browser.', 'Οι καταχωρίσεις αποθηκεύονται τοπικά.')
          : tr(
              'Storage unavailable. Export CSV before leaving.',
              'Δεν είναι δυνατή η αποθήκευση. Κάντε εξαγωγή CSV πριν φύγετε.',
            )}{' '}
        {tr(
          'You can watch on YouTube without a key. The source may continue beyond the excerpt or reveal the answer.',
          'Μπορείτε να δείτε τα βίντεο στο YouTube χωρίς κλειδί. Η πηγή μπορεί να συνεχίζει μετά το απόσπασμα ή να αποκαλύπτει την απάντηση.',
        )}
      </p>
      <p>
        {tr(
          'This small exercise compares statements with evidence. Familiar footage or wording may influence results. It cannot validate lie detection or establish intent.',
          'Αυτή η μικρή δοκιμή συγκρίνει δηλώσεις με στοιχεία. Η αναγνώριση του βίντεο και η διατύπωση επηρεάζουν το αποτέλεσμα. Δεν τεκμηριώνει ανίχνευση ψεύδους ή πρόθεση.',
        )}
      </p>
    </main>
  )
}
