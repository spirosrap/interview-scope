import { useEffect, useState } from 'react'
import { ScanFace, Play, ChevronDown } from 'lucide-react'
import { tr } from './i18n'
import { stamp, type Review, type Caption } from './metrics'
import './behavior.css'

type Statement = {
  line: number
  start: number
  end: number
  reason: null | 'multiple' | 'face' | 'joint' | 'frames' | 'still'
  joint: number
  pose: number
  falseScore?: number
  directions?: number[]
}
type Scores = { model: 'v3_unlabelled'; references: number[]; statements: Statement[] }
type State = {
  captions: Caption[]
  selection?: number[]
  data?: Scores
  percent?: number
  error?: boolean
}
const share = (p: number) => (100 * p).toFixed(1) + '%'
const label = (p: number) => (p >= 0.5 ? tr('False', 'Ψευδής') : tr('True', 'Αληθής'))
const reasonText = (reason: Statement['reason']) =>
  ({
    still: tr('Frozen or nearly still image', 'Στατική ή σχεδόν ακίνητη εικόνα'),
    multiple: tr('Multiple faces', 'Πολλά πρόσωπα'),
    joint: tr(
      'Insufficient face and voice overlap',
      'Ανεπαρκής ταυτόχρονη ανίχνευση προσώπου και φωνής',
    ),
    face: tr('No clear face', 'Ασαφές πρόσωπο'),
    frames: tr('Too few video frames', 'Λίγα καρέ'),
    before: tr('Before reference ends', 'Πριν το τέλος της αναφοράς'),
  })[reason ?? 'before']

async function scan(
  review: Review,
  state: State,
  signal: AbortSignal,
  progress: (v: number) => void,
) {
  const { pitch, level } = review.audio
  if (!review.url.startsWith('blob:')) throw Error()
  const media = await fetch(review.url, { signal }).then((r) => r.blob())
  const header = JSON.stringify({
    pitch,
    level,
    captions: state.captions,
    references: state.selection,
  })
  const response = await fetch('/api/behavior', {
    method: 'POST',
    signal,
    headers: { 'X-Scope': 'behavior', 'Content-Type': 'application/octet-stream' },
    body: new Blob([header, '\n', media]),
  })
  if (!response.ok || !response.body) throw Error()
  const reader = response.body.getReader()
  const decoder = new TextDecoder()
  let text = '',
    data: Scores | undefined
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    text += decoder.decode(value, { stream: true })
    const lines = text.split('\n')
    text = lines.pop()!
    for (const line of lines) {
      const event = JSON.parse(line)
      if (event.error) throw Error()
      if (event.model === 'v3_unlabelled') data = event
      else if (event.total) progress(Math.floor((event.done / event.total) * 100))
    }
  }
  if (!data) throw Error()
  return data
}

export function useBehavior(review: Review, captions: Caption[]) {
  const [enabled, enable] = useState(!!review.localModels?.behavior && !!review.startV3)
  const [state, set] = useState<State>({ captions })
  if (state.captions !== captions) set({ captions })
  const { data, error, selection } = state
  const pending = review.engine === 'Local' && enabled && !data && !error
  useEffect(() => {
    if (!pending) return
    const job = new AbortController()
    const write = (patch: Partial<State>) => {
      if (!job.signal.aborted) set({ captions, selection, ...patch })
    }
    scan(review, { captions, selection }, job.signal, (percent) => write({ percent }))
      .then((data) => write({ data }))
      .catch(() => write({ error: true }))
    return () => job.abort()
  }, [review, captions, selection, pending])
  const valid = data?.statements.filter((r) => r.falseScore !== undefined).length ?? 0
  const summary = error
    ? tr('V3 unavailable', 'V3 μη διαθέσιμο')
    : pending
      ? tr('V3 · Scanning ', 'V3 · Ανάλυση ') + (state.percent ?? 0) + '%'
      : tr(`V3 · ${valid} statements scored`, `V3 · ${valid} δηλώσεις με βαθμολογία`)
  function live(time: number) {
    const id = data?.statements.findIndex((r) => time >= r.start && time < r.end) ?? -1
    const p = data?.statements[id]?.falseScore
    let text = pending ? summary : 'V3'
    if (p !== undefined)
      text += ' · ' + tr('Model', 'Μοντέλο') + ' · ' + label(p) + ' ' + share(Math.max(p, 1 - p))
    else if (id >= 0)
      text += data?.references.includes(id)
        ? tr(' · Reference', ' · Αναφορά')
        : tr(' · No score', ' · Χωρίς τιμή')
    return { index: -1, id, text }
  }
  const report = {
    model: 'v3_unlabelled',
    status: error ? 'unavailable' : pending ? 'pending' : 'ready',
    references: data?.references ?? [],
    statements: data?.statements ?? [],
    interpretation:
      'Zero-based references and caption indices. FalseScore is the experimental V3 score for the false game label. The 0.5 boundary forces a choice. Direction signs for voice, language, face/eyes and head/posture are positive toward false. These scores cannot establish honesty. No automatic speaker identification or fact-check input.',
  }
  return {
    enabled,
    enable,
    pending,
    state,
    live,
    summary,
    report,
    run: (references?: number[]) => set({ captions, selection: references }),
  }
}
type Behavior = ReturnType<typeof useBehavior>

function ReferenceEditor({
  data,
  captions,
  apply,
}: {
  data: Scores
  captions: Caption[]
  apply: (r: number[]) => void
}) {
  const [slots, change] = useState(data.references)
  const usable = data.statements.map((s, i) => ({ s, i })).filter(({ s }) => !s.reason)
  const valid =
    slots.length === 3 &&
    slots[0] < slots[1] &&
    slots[1] < slots[2] &&
    slots[2] < usable[usable.length - 1].i
  return (
    <details className="v3Refs">
      <summary>
        {tr('Change reference', 'Αλλαγή αναφοράς')} <ChevronDown size={14} />
      </summary>
      <p>
        {tr(
          'Choose three earlier statements by the same speaker in time order. Only later statements will be scored.',
          'Επιλέξτε τρεις προηγούμενες δηλώσεις του ίδιου ομιλητή με χρονική σειρά. Θα βαθμολογηθούν μόνο οι επόμενες δηλώσεις.',
        )}
      </p>
      <div className="voiceEdit">
        <div>
          {slots.map((value, j) => (
            <label key={j}>
              {tr('Reference ', 'Αναφορά ')}
              {j + 1}
              <select
                value={value}
                onChange={(e) =>
                  change(slots.map((n, k) => (j === k ? Number(e.target.value) : n)))
                }
              >
                {usable.map(({ s, i }) => (
                  <option key={i} value={i}>
                    {stamp(s.start, true)} · {captions[s.line].text.slice(0, 80)}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <button disabled={!valid} onClick={() => apply(slots)}>
          {tr('Recalculate V3', 'Νέος υπολογισμός V3')}
        </button>
        {!valid && (
          <p role="alert">
            {tr(
              'Use three distinct references and leave at least one later statement.',
              'Διαλέξτε τρεις διαφορετικές δηλώσεις και αφήστε τουλάχιστον μία επόμενη δήλωση.',
            )}
          </p>
        )}
      </div>
    </details>
  )
}

export function BehaviorPanel({
  behavior,
  active,
  replay,
}: {
  behavior: Behavior
  active: number
  replay: (a: number, b: number) => void
}) {
  const { state, run, summary, pending } = behavior
  const { captions, error, data } = state
  const rows = data?.statements ?? []
  const refs = data?.references ?? []
  const options = rows.map((s, i) => ({ s, i })).filter(({ s }) => s.falseScore !== undefined)
  const [picked, pick] = useState(-1)
  const current =
    options.find((r) => r.i === active) ?? options.find((r) => r.i === picked) ?? options[0]
  const s = current?.s
  const p = s?.falseScore
  const skipped = rows.filter((r) => r.reason)
  const fields = [
    tr('Voice', 'Φωνή'),
    tr('Language', 'Γλώσσα'),
    tr('Face and eyes', 'Πρόσωπο και μάτια'),
    tr('Head and posture', 'Κεφάλι και στάση'),
  ]
  function play(r: Statement) {
    replay(r.start, r.end)
  }
  return (
    <div className="voiceGame behavior" data-mode="v3">
      <div className="voiceHead">
        <h2>
          <ScanFace size={20} />
          {tr('V3 · Individual statements', 'V3 · Μεμονωμένες δηλώσεις')}
          <small>{tr('Experimental', 'Πειραματικό')}</small>
        </h2>
        <span role="status">{summary}</span>
      </div>
      {pending && (
        <>
          <progress max={100} value={state.percent ?? 0} />
          <p>
            {tr(
              'Checking face, posture and voice on this Mac. Switch to the game to stop.',
              'Έλεγχος προσώπου, στάσης και φωνής στον Mac. Αλλάξτε σε παιχνίδι για διακοπή.',
            )}
          </p>
        </>
      )}
      {error && (
        <>
          <p role="alert">
            {tr(
              'V3 could not finish the local scan. Check the video format and local models.',
              'Η τοπική ανάλυση V3 απέτυχε. Ελέγξτε τη μορφή του βίντεο και τα τοπικά μοντέλα.',
            )}
          </p>
          <button onClick={() => run()}>{tr('Retry V3', 'Επανάληψη V3')}</button>
        </>
      )}
      {data && (
        <>
          <div className="v3History">
            <span>{tr('Greek games', 'Ελληνικά παιχνίδια')}</span>
            <b>{tr('First test 19/24 · 79.2%', 'Αρχική δοκιμή 19/24 · 79,2%')}</b>
            <b>{tr('New speakers 9/16 · 56.3%', 'Νέοι ομιλητές 9/16 · 56,3%')}</b>
            <span>{tr('Always true 10/16', 'Πάντα αληθής 10/16')}</span>
          </div>
          <p>
            {tr(
              'Compare only statements from one speaker. The first three usable segments form the reference. The app cannot identify who is talking.',
              'Συγκρίνετε μόνο δηλώσεις ενός ομιλητή. Τα τρία πρώτα κατάλληλα τμήματα αποτελούν την αναφορά. Η εφαρμογή δεν αναγνωρίζει ποιος μιλάει.',
            )}
          </p>
          {refs.length > 0 && (
            <div className="voiceKey">
              <span>{tr('Reference', 'Αναφορά')}</span>
              {refs.map((i) => (
                <button key={i} onClick={() => play(rows[i])} title={captions[rows[i].line].text}>
                  <Play size={10} />
                  {stamp(rows[i].start, true)}
                </button>
              ))}
              {options.length > 0 && (
                <ReferenceEditor data={data} captions={captions} apply={run} />
              )}
              {state.selection && <button onClick={() => run()}>{tr('Reset', 'Επαναφορά')}</button>}
            </div>
          )}
          {p === undefined ? (
            <p className="voiceLimit">
              {tr(
                'No score. V3 needs at least four separate voiced captions up to eight seconds long, each with one visible face and eight matching voice and face samples.',
                'Χωρίς βαθμολογία. Χρειάζονται τουλάχιστον τέσσερις υπότιτλοι ομιλίας έως οκτώ δευτερόλεπτα, με ένα ορατό πρόσωπο και οκτώ ταυτόχρονα δείγματα φωνής και προσώπου ανά τμήμα.',
              )}
            </p>
          ) : (
            <>
              <div className="v3Body">
                <div className="rankReadout">
                  <span className="rankVerdict">
                    {stamp(s.start, true)} ·{' '}
                    {tr(
                      'Model score · no reliable verdict',
                      'Τιμή μοντέλου · χωρίς ασφαλές συμπέρασμα',
                    )}
                  </span>
                  <b>
                    {label(p)} · {share(Math.max(p, 1 - p))}
                  </b>
                  <div className="v3Gauge">
                    <i style={{ width: share(1 - p) }} />
                  </div>
                  <div className="v3Legend">
                    <span>
                      {tr('True', 'Αληθής')} {share(1 - p)}
                    </span>
                    <span>
                      {tr('False', 'Ψευδής')} {share(p)}
                    </span>
                  </div>
                  <div className="v3Channels">
                    {s.directions?.map((v, i) => (
                      <div key={i}>
                        <span>{fields[i]}</span>
                        <strong>{v === 0 ? '—' : label(v > 0 ? 1 : 0)}</strong>
                      </div>
                    ))}
                  </div>
                  <small>
                    {tr(
                      'The model must choose a game label. The percentage cannot tell you how likely someone is to be lying.',
                      'Το μοντέλο επιλέγει υποχρεωτικά ετικέτα παιχνιδιού. Το ποσοστό δεν δείχνει πόσο πιθανό είναι να λέει ψέματα κάποιος.',
                    )}
                  </small>
                  {(s.pose < 3 || refs.some((i) => rows[i].pose < 3)) && (
                    <small>
                      {tr(
                        'Limited shoulder tracking. V3 fills missing measurements with training medians.',
                        'Περιορισμένη ορατότητα ώμων. Το V3 συμπληρώνει τις ελλείψεις με τις διαμέσους του δείγματος εκπαίδευσης.',
                      )}
                    </small>
                  )}
                </div>
                <div className="v3List">
                  {options.map(({ s: r, i }) => (
                    <button
                      className="voiceChoice"
                      key={i}
                      aria-current={current.i === i}
                      onClick={() => {
                        pick(i)
                        play(r)
                      }}
                    >
                      <span className="choiceText">
                        <span>
                          <Play size={11} />
                          {stamp(r.start, true)} · {r.joint} {tr('joint samples', 'κοινά δείγματα')}
                        </span>
                        <span title={captions[r.line].text}>{captions[r.line].text}</span>
                      </span>
                      <span className="choiceScore">
                        <strong>{label(r.falseScore!)}</strong>
                        <span>{share(Math.max(r.falseScore!, 1 - r.falseScore!))}</span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}
          {skipped.length > 0 && (
            <details className="scoreHelp">
              <summary>
                {tr('Skipped statements', 'Τμήματα που παραλείφθηκαν')} · {skipped.length}
              </summary>
              {skipped.map((r) => (
                <button key={r.line} onClick={() => play(r)}>
                  {stamp(r.start, true)} · {reasonText(r.reason)}
                </button>
              ))}
            </details>
          )}
          <details className="scoreHelp">
            <summary>{tr('How reliable is V3?', 'Πόσο αξιόπιστο είναι το V3;')}</summary>
            <p>
              {tr(
                'Only 3 of 7 false calls matched the new Greek speakers’ reveals. V3 got 54/120 answers right in another controlled test. Automatic caption timing can change the score. The four rows show the direction of each component, with learned weights. Factual claims are checked separately.',
                'Μόνο 3 από τις 7 ενδείξεις «Ψευδής» επιβεβαιώθηκαν στους νέους Έλληνες ομιλητές. Σε άλλη ελεγχόμενη δοκιμή το V3 πέτυχε 54/120. Οι χρόνοι των υποτίτλων επηρεάζουν τις τιμές. Οι τέσσερις ενδείξεις δείχνουν την κατεύθυνση κάθε συνιστώσας. Το μοντέλο μαθαίνει τα βάρη στην εκπαίδευση. Ο έλεγχος ισχυρισμών γίνεται χωριστά.',
              )}
            </p>
          </details>
        </>
      )}
    </div>
  )
}
