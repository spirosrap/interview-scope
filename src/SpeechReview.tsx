import { memo, useEffect, useState } from 'react'
import { AudioLines, ChevronDown, Play, CircleHelp, ChartNoAxesColumn } from 'lucide-react'
import { tr } from './i18n'
import { stamp, type Review, type Caption } from './metrics'
import './speechReview.css'
import { BehaviorPanel, useBehavior } from './Behavior'

type Segment = {
  line: number
  start: number
  end: number
  hz: number
  rate: number | null
  pause: number
  words: number | null
}
const methods = {
  v7_size: {
    name: tr('V7 · Duration and words', 'V7 · Διάρκεια και λέξεις'),
    badge: tr('V7 length', 'V7 διάρκεια'),
    input:
      'Duration and word count only, relative to three reference segments and in absolute terms.',
    latest: [8, 11],
    earlier: [9, 10],
  },
  v7: {
    name: tr('V7 · Speech and length', 'V7 · Ομιλία και διάρκεια'),
    badge: tr('V7 speech', 'V7 ομιλία'),
    input: 'Voice, language patterns, duration and word count.',
    latest: [7, 9],
    earlier: [11, 10],
  },
  v5: {
    name: tr('V5 · Personalized speech', 'V5 · Εξατομικευμένη ομιλία'),
    badge: tr('V5 speech', 'V5 ομιλία'),
    input: 'Voice and language patterns compared to labelled reference speech.',
    latest: [4, 5],
    earlier: [20, 9],
  },
}
type Method = keyof typeof methods
const defaultMethod = 'v7_size'
type Round = { indices: number[]; shares: Record<Method, number[][]> }
type Analysis = { model: typeof defaultMethod; windows: Segment[]; rounds: Round[] }
type View = {
  captions: Caption[]
  method: Method
  selection?: number[]
  reference?: number
  index: number
  status: 'pending' | 'ready' | 'unavailable'
  result?: Analysis
}
export function useSpeechReview(review: Review, captions: Caption[]) {
  const initial = (): View => ({
    captions,
    method: defaultMethod,
    index: 0,
    status: review.localModels?.ranking ? 'pending' : 'unavailable',
  })
  const [state, set] = useState(initial)
  // Invalidate both the calibration and displayed scores on transcript edits.
  if (state.captions !== captions) set(initial())
  const { selection, method } = state
  useEffect(() => {
    if (review.engine !== 'Local' || !review.localModels?.ranking || state.status !== 'pending')
      return
    const job = new AbortController()
    async function load() {
      try {
        const { pitch, level } = review.audio
        const response = await fetch('/api/rank', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'X-Scope': 'rank' },
          body: JSON.stringify({ pitch, level, captions, selection }),
          signal: job.signal,
        })
        if (!response.ok) throw Error()
        const result: Analysis = await response.json()
        if (result.model !== defaultMethod) throw Error()
        if (!job.signal.aborted)
          set({ captions, method, index: 0, status: 'ready', result, selection })
      } catch {
        if (!job.signal.aborted)
          set({ captions, method, index: 0, status: 'unavailable', selection })
      }
    }
    void load()
    return () => job.abort()
  }, [review, captions, selection, state.status, method])
  const behavior = useBehavior(review, captions)
  return { state, set, behavior, models: review.localModels }
}

export function speechSummary(state: View) {
  if (state.status === 'pending') return tr('Analyzing speech…', 'Ανάλυση ομιλίας…')
  if (!state.result)
    return tr('Speech analysis unavailable.', 'Η ανάλυση ομιλίας δεν είναι διαθέσιμη.')
  const model = methods[state.method].badge
  return tr(
    `${model} · ${state.result.windows.length} voiced segments · ${state.result.rounds.length} comparisons`,
    `${model} · ${state.result.windows.length} τμήματα ομιλίας · ${state.result.rounds.length} συγκρίσεις`,
  )
}

export function speechExport({ result, method, reference, index, status }: View) {
  const lengthOnly = method === defaultMethod
  return {
    model: method,
    status,
    input: methods[method].input,
    segments: result?.windows ?? [],
    comparisons:
      result?.rounds.map(({ indices, shares }) => ({ indices, choices: shares[method] })) ?? [],
    selectedComparison: result?.rounds.length ? index : null,
    referenceFalsePosition: lengthOnly || reference === undefined ? null : reference + 1,
    interpretation: [
      'Indices are zero-based segment positions, references first. Each row sums to one across three later segments.',
      lengthOnly
        ? 'One row, independent of any reference key.'
        : 'Each row assumes a different reference position is false, in order.',
      'Game shares cannot measure honesty. No speaker identification or fact-check input.',
    ].join(' '),
  }
}

const one = (v: number) => v.toFixed(1)
const fraction = (v: number) => one(100 * v) + '%'
const letters = ['A', 'B', 'C']
const testRate = (hits: number, rounds: number) =>
  (hits / rounds).toLocaleString(tr('en', 'el'), {
    style: 'percent',
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })

function shareBounds(choices: number[][], reference: number | undefined, i: number) {
  const values = reference === undefined ? choices.map((row) => row[i]) : [choices[reference][i]]
  const low = Math.min(...values),
    high = Math.max(...values)
  const text =
    fraction(low) === fraction(high) ? fraction(low) : fraction(low) + ' – ' + fraction(high)
  return { low, high, text }
}

export function liveSpeech(view: View, time: number) {
  const { result, reference, method } = view
  const badge = methods[method].badge
  if (!result)
    return { index: -1, id: -1, text: view.status === 'pending' ? badge + '…' : badge + ' · —' }
  const id = result.windows.findIndex((w) => time >= w.start && time < w.end)
  if (id === -1) return { index: -1, id, text: badge }
  const index = result.rounds.findIndex((r) => r.indices.slice(3).includes(id))
  const round = result.rounds[index]
  if (round) {
    const choice = round.indices.indexOf(id) - 3
    const { text } = shareBounds(round.shares[method], reference, choice)
    return {
      index,
      id,
      text: badge + ' · ' + tr('Game #', 'Παιχνίδι #') + (choice + 1) + ' · ' + text,
    }
  }
  const anchor = result.rounds[0]?.indices.slice(0, 3).indexOf(id) ?? -1
  const label = anchor < 0 ? '' : tr('Ref. ', 'Αναφ. ') + letters[anchor] + ' · '
  const w = result.windows[id]
  const measurement =
    method === defaultMethod && anchor >= 0
      ? one(w.end - w.start) + tr(' s', ' δ.')
      : Math.round(w.hz) + ' Hz'
  return { index, id, text: badge + ' · ' + label + measurement }
}

function leader(choices: number[][], reference?: number) {
  const rows = reference === undefined ? choices : [choices[reference]]
  const tops = rows.map((row) => {
    const first = row.indexOf(Math.max(...row))
    return row.some((x, i) => i !== first && fraction(x) === fraction(row[first])) ? -1 : first
  })
  return tops.every((i) => i === tops[0]) ? tops[0] : -1
}

function Ranking({
  view,
  round,
  active,
  replay,
}: {
  view: View
  round: Round
  active: number
  replay: (a: number, b: number) => void
}) {
  const { reference, result, captions, method } = view
  const lengthOnly = method === defaultMethod
  const choices = round.shares[method]
  if (!result) return null
  const top = leader(choices, reference)
  const summary =
    top < 0
      ? !lengthOnly && reference === undefined
        ? tr('No consistent top choice', 'Χωρίς σταθερή πρώτη επιλογή')
        : tr('Tied at the top', 'Ισοπαλία στην κορυφή')
      : tr(`Statement ${top + 1} ranks first`, `Πρώτη επιλογή η δήλωση ${top + 1}`)
  const order = reference === undefined ? [] : [...choices[reference]].sort((a, b) => b - a)
  const margin = order.length ? one(100 * (order[0] - order[1])) : ''
  const description = lengthOnly
    ? tr(
        'Only the duration and word count affect this ranking. No answer key is needed.',
        'Η κατάταξη βασίζεται μόνο στη διάρκεια και στο πλήθος των λέξεων. Δεν χρειάζεται γνωστή απάντηση.',
      )
    : reference === undefined
      ? top < 0
        ? tr(
            'Changing the reference changes the ranking or produces a tie.',
            'Η κατάταξη αλλάζει με την αναφορά ή υπάρχει ισοπαλία.',
          )
        : tr(
            'The same statement leads under all three reference assumptions.',
            'Η ίδια δήλωση προηγείται και στα τρία σενάρια αναφοράς.',
          )
      : tr(
          `With ${letters[reference]} marked false, the two highest scores are ${margin} percentage points apart.`,
          `Με ψευδή τη δήλωση ${letters[reference]}, η διαφορά των δύο πρώτων επιλογών είναι ${margin} ποσοστιαίες μονάδες.`,
        )
  return (
    <div className="rankBoard">
      <div className="rankReadout">
        <span className="rankVerdict">
          <CircleHelp size={14} />
          {tr('No reliable verdict', 'Χωρίς ασφαλές συμπέρασμα')}
        </span>
        <b>{summary}</b>
        <span>{description}</span>
        <small>
          {tr(
            'These scores cannot tell you whether someone is lying.',
            'Οι τιμές δεν δείχνουν αν κάποιος λέει ψέματα.',
          )}
        </small>
      </div>
      <div className="rankRanks">
        {round.indices.slice(3).map((id, i) => {
          const w = result.windows[id],
            { low, high, text } = shareBounds(choices, reference, i)
          return (
            <button
              key={id}
              className={'voiceChoice' + (top === i ? ' topChoice' : '')}
              aria-current={active === id ? 'true' : undefined}
              onClick={() => replay(w.start, w.end)}
            >
              <span className="choiceNumber">{i + 1}</span>
              <span className="choiceText">
                <span>
                  <Play size={10} fill="currentColor" /> {stamp(w.start, true)} ·{' '}
                  {lengthOnly
                    ? one(w.end - w.start) +
                      tr(' s · ', ' δ. · ') +
                      w.words +
                      (w.words === 1 ? tr(' word', ' λέξη') : tr(' words', ' λέξεις'))
                    : Math.round(w.hz) + ' Hz · ' + one(w.rate!) + tr(' words/s', ' λέξεις/δ.')}
                </span>
                <span title={captions[w.line].text}>{captions[w.line].text}</span>
              </span>
              <span className="choiceScore">
                <strong>{text}</strong>
                <span className="choiceTrack" aria-hidden="true">
                  <i style={{ width: fraction(low) }} />
                  <em style={{ left: fraction(low), width: fraction(high - low) }} />
                </span>
              </span>
            </button>
          )
        })}
        <div className="rankScale">
          <i />
          {tr('Equal share 33.3%', 'Ίση κατανομή 33,3%')}
          {!lengthOnly && reference === undefined && (
            <>
              <em />
              {tr('Range across A, B and C', 'Εύρος για Α, Β και C')}
            </>
          )}
        </div>
      </div>
    </div>
  )
}

function Moments({
  windows,
  captions,
  replay,
}: {
  windows: Segment[]
  captions: Caption[]
  replay: (a: number, b: number) => void
}) {
  const ordered = [...windows].sort((a, b) => a.hz - b.hz)
  const mid = Math.floor(ordered.length / 2)
  const center = (ordered[mid].hz + ordered[ordered.length - 1 - mid].hz) / 2
  const pitch = ordered.reduce((a, b) =>
    Math.abs(a.hz - center) >= Math.abs(b.hz - center) ? a : b,
  )
  const fast = windows.reduce((a, b) => ((a.rate ?? 0) >= (b.rate ?? 0) ? a : b))
  const pause = windows.reduce((a, b) => (a.pause >= b.pause ? a : b))
  const cards: [string, string, Segment][] = [
    [
      tr('Largest pitch deviation', 'Μεγαλύτερη απόκλιση τόνου'),
      Math.round(pitch.hz) +
        ' Hz' +
        (windows.length > 1 ? tr(' · median ', ' · διάμεσος ') + Math.round(center) + ' Hz' : ''),
      pitch,
    ],
  ]
  if (fast.rate)
    cards.push([
      tr('Fastest speech', 'Ταχύτερη ομιλία'),
      one(fast.rate) + tr(' words/s', ' λέξεις/δ.'),
      fast,
    ])
  if (pause.pause)
    cards.push([
      tr('Longest internal pause', 'Μεγαλύτερη παύση εντός φράσης'),
      pause.pause.toFixed(2) + tr(' s', ' δ.'),
      pause,
    ])
  return (
    <div className="voiceCards">
      {cards.map(([label, value, w]) => (
        <button key={label} onClick={() => replay(w.start, w.end)} title={captions[w.line].text}>
          <span>
            <span>{label}</span>
            <b>
              <Play size={11} />
              {stamp(w.start, true)}
            </b>
          </span>
          <strong>{value}</strong>
          <small>{captions[w.line].text}</small>
        </button>
      ))}
    </div>
  )
}

function Editor({
  result,
  round,
  captions,
  apply,
  close,
}: {
  result: Analysis
  round: Round
  captions: Caption[]
  apply: (indices: number[]) => void
  close: () => void
}) {
  const [slots, change] = useState(round.indices)
  const valid = slots.every((n, i) => !i || n > slots[i - 1])
  return (
    <div className="voiceEdit">
      <p>
        {tr(
          'Choose six separate segments from one speaker in time order. Put the three known statements first.',
          'Επιλέξτε έξι διαφορετικά τμήματα του ίδιου ομιλητή με χρονική σειρά. Πρώτα οι τρεις γνωστές δηλώσεις.',
        )}
      </p>
      <div>
        {slots.map((value, i) => (
          <label key={i}>
            {i < 3
              ? tr('Reference ', 'Αναφορά ') + letters[i]
              : tr('Compare ', 'Σύγκριση ') + (i - 2)}
            <select
              value={value}
              onChange={(e) => change(slots.map((s, j) => (i === j ? Number(e.target.value) : s)))}
            >
              {result.windows.map((w, k) => (
                <option key={k} value={k} disabled={!w.words}>
                  {stamp(w.start, true)} · {captions[w.line].text.slice(0, 95)}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      {!valid && (
        <p role="alert">
          {tr(
            'Use distinct segments in chronological order.',
            'Βάλτε τα διαφορετικά τμήματα σε χρονική σειρά.',
          )}
        </p>
      )}
      <button disabled={!valid} onClick={() => apply(slots)}>
        {tr('Recalculate', 'Νέος υπολογισμός')}
      </button>
      <button onClick={close}>{tr('Cancel', 'Ακύρωση')}</button>
    </div>
  )
}

type Props = ReturnType<typeof useSpeechReview> & {
  active: number
  activeRound: number
  replay: (a: number, b: number) => void
}
export const SpeechReview = memo(function SpeechReview({
  state,
  set,
  replay,
  active,
  activeRound,
  behavior,
  models,
}: Props) {
  const { captions, status, result, reference, index, selection, method } = state
  const lengthOnly = method === defaultMethod
  const { latest, earlier } = methods[method]
  const [edit, editing] = useState(false)
  useEffect(() => {
    if (activeRound >= 0 && !edit)
      set((prev) => (prev.result?.rounds[activeRound] ? { ...prev, index: activeRound } : prev))
  }, [activeRound, set])
  const round = result?.rounds[index]
  function run(selected?: number[]) {
    editing(false)
    set({ captions, method, index: 0, status: 'pending', selection: selected })
  }
  return (
    <section
      className="speechReview"
      id="speech-review"
      aria-label={tr('Speech analysis', 'Ανάλυση ομιλίας')}
    >
      {models?.ranking && models.behavior && (
        <div className="modelSwitch">
          <button
            type="button"
            aria-pressed={!behavior.enabled}
            onClick={() => behavior.enable(false)}
          >
            {tr('V7 / V5 · Game', 'V7 / V5 · Παιχνίδι')}
          </button>
          <button
            type="button"
            aria-pressed={behavior.enabled}
            onClick={() => behavior.enable(true)}
          >
            {tr('V3 · Behavior', 'V3 · Συμπεριφορά')}
          </button>
        </div>
      )}
      {behavior.enabled ? (
        <BehaviorPanel behavior={behavior} active={active} replay={replay} />
      ) : (
        <>
          {result && !round && (
            <p className="voiceWaiting">
              <b>
                {methods[method].badge} · {result.windows.filter((w) => w.words).length}/6
              </b>{' '}
              {tr(
                'Choose a clip with six separate voiced captions of up to eight seconds each to compare statements.',
                'Για τη σύγκριση χρειάζονται έξι ξεχωριστοί υπότιτλοι με ομιλία, διάρκειας έως οκτώ δευτερολέπτων ο καθένας.',
              )}
            </p>
          )}
          {result && round && (
            <div className="voiceGame">
              <div className="voiceHead">
                <h2>
                  <ChartNoAxesColumn size={20} />
                  {tr('False statement ranking', 'Ποια δήλωση είναι ψευδής;')}
                  <small>{tr('Experimental game', 'Πειραματικό παιχνίδι')}</small>
                </h2>
                {result.rounds.length > 1 && (
                  <select
                    aria-label={tr('Comparison', 'Σύγκριση')}
                    value={index}
                    onChange={(e) => {
                      editing(false)
                      set({ ...state, index: Number(e.target.value) })
                    }}
                  >
                    {result.rounds.map((r, i) => (
                      <option key={i} value={i}>
                        {i + 1} / {result.rounds.length} ·{' '}
                        {stamp(result.windows[r.indices[3]].start)}
                      </option>
                    ))}
                  </select>
                )}
                <button onClick={() => editing(!edit)} aria-expanded={edit}>
                  {tr('Choose segments', 'Επιλογή τμημάτων')} <ChevronDown size={15} />
                </button>
                {selection && (
                  <button onClick={() => run()}>
                    {tr('Reset to automatic', 'Αυτόματη επιλογή')}
                  </button>
                )}
              </div>
              <div className="rankMethod">
                <label>
                  {tr('Formula', 'Μοντέλο')}
                  <select
                    value={method}
                    onChange={(e) =>
                      set({ ...state, method: e.target.value as Method, reference: undefined })
                    }
                  >
                    {(Object.keys(methods) as Method[]).map((k) => (
                      <option key={k} value={k}>
                        {methods[k].name}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="rankTest" aria-live="polite">
                  <span>{tr('Latest test', 'Τελευταία δοκιμή')}</span>
                  <b>
                    {tr('English', 'Αγγλικά')} {latest[0]}/26 · {testRate(latest[0], 26)}
                  </b>
                  <b>
                    {tr('Portuguese', 'Πορτογαλικά')} {latest[1]}/28 · {testRate(latest[1], 28)}
                  </b>
                  <span>{tr('Chance 33.3%', 'Τυχαία επιλογή 33,3%')}</span>
                </div>
              </div>
              <Ranking view={state} round={round} active={active} replay={replay} />
              {edit && (
                <Editor
                  key={index}
                  result={result}
                  round={round}
                  captions={captions}
                  close={() => editing(false)}
                  apply={run}
                />
              )}
              <p>
                {tr(
                  'Assumes one speaker and one false statement per trio. Check the automatically grouped captions before comparing.',
                  'Προϋποθέτει έναν ομιλητή και μία ψευδή δήλωση ανά τριάδα. Ελέγξτε την αυτόματη ομαδοποίηση των υποτίτλων.',
                )}
              </p>
              <div className="voiceKey">
                {lengthOnly ? (
                  <span>{tr('Reference segments', 'Τμήματα αναφοράς')}</span>
                ) : (
                  <label>
                    {tr('Known false reference', 'Γνωστή ψευδής δήλωση αναφοράς')}
                    <select
                      value={reference ?? ''}
                      onChange={(e) =>
                        set({
                          ...state,
                          reference: e.target.value === '' ? undefined : Number(e.target.value),
                        })
                      }
                    >
                      <option value="">
                        {tr('Unknown · show ranges', 'Άγνωστη · εύρος τιμών')}
                      </option>
                      {letters.map((letter, i) => (
                        <option key={i} value={i}>
                          {letter} · {stamp(result.windows[round.indices[i]].start, true)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {round.indices.slice(0, 3).map((id, i) => {
                  const w = result.windows[id]
                  return (
                    <button
                      key={i}
                      title={captions[w.line].text}
                      onClick={() => replay(w.start, w.end)}
                    >
                      <b>{letters[i]}</b> {stamp(w.start, true)} <Play size={11} />
                    </button>
                  )
                })}
              </div>
              <details className="scoreHelp">
                <summary>{tr('How to read the scores', 'Πώς διαβάζονται οι τιμές')}</summary>
                <p>
                  {lengthOnly
                    ? tr(
                        'V7 uses duration and word count, both directly and relative to the first three statements. Changing the caption boundaries or transcript can change the scores. Pitch and pauses are shown separately.',
                        'Το V7 χρησιμοποιεί τη διάρκεια και το πλήθος των λέξεων, τόσο άμεσα όσο και σε σχέση με τις τρεις πρώτες δηλώσεις. Η αλλαγή των χρόνων ή της μεταγραφής μπορεί να αλλάξει τις τιμές. Ο τόνος και οι παύσεις εμφανίζονται χωριστά.',
                      )
                    : tr(
                        'The speech models compare voice and language patterns with the first three statements. V7 also includes length. If the reference answer is unknown, the stripes span the three possible keys. Only select a key if you know the answer.',
                        'Τα μοντέλα συγκρίνουν τη φωνή και τα γλωσσικά μοτίβα με τις τρεις πρώτες δηλώσεις. Το V7 υπολογίζει και το μήκος. Οι ρίγες δείχνουν το εύρος για τις τρεις πιθανές απαντήσεις. Επιλέξτε δήλωση μόνο αν γνωρίζετε την απάντηση.',
                      )}
                </p>
                <p>
                  {tr(
                    'Each game assumes one false statement in three. Its three relative weights add to 100% before rounding. Real interviews have no such rule. Source checks run independently.',
                    'Το παιχνίδι προϋποθέτει μία ψευδή δήλωση σε κάθε τριάδα. Τα τρία σχετικά βάρη δίνουν άθροισμα 100% πριν από τη στρογγυλοποίηση. Στις συνεντεύξεις δεν υπάρχει τέτοιος κανόνας. Ο έλεγχος πηγών γίνεται χωριστά.',
                  )}
                </p>
                <p className="voiceLimit">
                  {tr(
                    `Earlier test with different speakers · English ${earlier[0]}/40, Portuguese ${earlier[1]}/21. The latest test used 19 new players and manually marked statements. No model consistently beat chance. Accuracy on automatic captions or Greek interviews is unknown.`,
                    `Προηγούμενη δοκιμή με άλλους ομιλητές · αγγλικά ${earlier[0]}/40, πορτογαλικά ${earlier[1]}/21. Η τελευταία δοκιμή έγινε με 19 νέους παίκτες και χειροκίνητο διαχωρισμό δηλώσεων. Κανένα μοντέλο δεν ξεπέρασε σταθερά την τύχη. Η ακρίβεια σε αυτόματους υπότιτλους ή ελληνικές συνεντεύξεις είναι άγνωστη.`,
                  )}
                </p>
              </details>
            </div>
          )}
        </>
      )}
      {models?.ranking && (
        <div className="voiceMoments">
          <div className="voiceHead">
            <h2>
              <AudioLines size={19} />
              {tr('Speech changes', 'Αλλαγές στην ομιλία')}
            </h2>
            {!behavior.enabled && <span aria-live="polite">{speechSummary(state)}</span>}
          </div>
          {status === 'unavailable' && (
            <button onClick={() => run()}>{tr('Retry analysis', 'Επανάληψη ανάλυσης')}</button>
          )}
          {result &&
            (result.windows.length ? (
              <>
                <Moments windows={result.windows} captions={captions} replay={replay} />
                <p>
                  {tr(
                    'Replay a moment to hear the change. Speaker switches, noise and caption timing can affect the measurements.',
                    'Πατήστε για αναπαραγωγή. Η εναλλαγή ομιλητών, ο θόρυβος και οι χρόνοι υποτίτλων επηρεάζουν τις μετρήσεις.',
                  )}
                </p>
              </>
            ) : (
              <p>
                {tr(
                  'No usable speech. Check the audio and transcript language.',
                  'Δεν βρέθηκε κατάλληλη ομιλία. Ελέγξτε τον ήχο και τη γλώσσα της μεταγραφής.',
                )}
              </p>
            ))}
        </div>
      )}
    </section>
  )
})
