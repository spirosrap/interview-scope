import { useEffect, useState, useRef } from 'react'
import { BookOpenCheck, ExternalLink, Pencil, Check, LoaderCircle, Captions, Play, X } from 'lucide-react'
import { stamp, type Review, type Caption } from './metrics'
import { tr, ui } from './i18n'

export const labels = {
  supported: tr('Supported', 'Επιβεβαιώνεται'),
  contradicted: tr('Contradicted', 'Διαψεύδεται'),
  mixed: tr('Mixed evidence', 'Μερική επιβεβαίωση'),
  unverified: tr('Unverified', 'Ανεπιβεβαίωτο'),
}
type Claim = {
  line: number
  claim: string
  explanation: string
  verdict: keyof typeof labels
  sources: { title: string; url: string }[]
}
type Report = { checkedAt: string; claims: Claim[] }
export function useChecks(review: Review) {
  const [captions, update] = useState(review.captions)
  const [result, setResult] = useState<Report>()
  const [error, setError] = useState('')
  const [pending, setPending] = useState(false)
  const request = useRef<AbortController | null>(null)
  const run = async () => {
    if (!captions.length || request.current) return
    const job = (request.current = new AbortController())
    setError('')
    setPending(true)
    try {
      const res = await fetch('/api/check', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Scope': 'check', 'X-UI': ui },
        body: JSON.stringify({ lines: captions.map((c) => c.text) }),
        signal: job.signal,
      })
      const data = await res.json()
      if (!res.ok) throw Error(data.error)
      if (!job.signal.aborted) setResult(data)
    } catch (e) {
      if (!job.signal.aborted)
        setError(
          e instanceof Error && ['key', 'api_401', 'api_403', 'api_429'].includes(e.message)
            ? tr(
                'Check your OpenAI API access and balance.',
                'Ελέγξτε την πρόσβαση και το υπόλοιπο του OpenAI API.',
              )
            : tr(
                'The search could not be verified. Try again later.',
                'Ο έλεγχος δεν ολοκληρώθηκε. Δοκιμάστε ξανά αργότερα.',
              ),
        )
    } finally {
      if (request.current === job) {
        request.current = null
        setPending(false)
      }
    }
  }
  useEffect(() => {
    if (review.autoCheck) void run()
    return () => request.current?.abort()
  }, [review])
  function cancel() {
    request.current?.abort()
    request.current = null
    setPending(false)
  }
  function correct(next: Caption[]) {
    cancel()
    setResult(undefined)
    setError('')
    update(next)
  }
  return { captions, result, error, pending, run, cancel, correct }
}
export type Checks = ReturnType<typeof useChecks>

export function FactPanel({
  checks,
  seek,
  time,
  language,
}: {
  checks: Checks
  seek: (s: number) => void
  time: number
  language?: string
}) {
  const { captions, result, pending, error, run, cancel, correct } = checks
  const [edit, setEdit] = useState<Caption[]>()
  const active = captions.findIndex((c) => time >= c.start && time < c.end)
  const [transcript, setTranscript] = useState(false)
  function download() {
    const srt = (n: number) => '00:' + stamp(n, true).replace('.', ',') + '0'
    const text = captions
      .map(({ start, end, text }, i) => [i + 1, srt(start) + ' --> ' + srt(end), text, ''].join('\n'))
      .join('\n')
    const link = document.createElement('a')
    link.href = URL.createObjectURL(new Blob(['\uFEFF' + text], { type: 'text/plain;charset=utf-8' }))
    link.download = 'interview-scope.srt'
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 1000)
  }
  return (
    <section className="facts" id="facts">
      <div className="factHeader">
        <h2>
          <BookOpenCheck size={21} />
          {tr('Claim check', 'Έλεγχος ισχυρισμών')}
        </h2>
        {captions.length > 0 && (
          <button onClick={() => setTranscript(!transcript)} aria-expanded={transcript}>
            <Captions size={18} />
            {tr('Transcript', 'Μεταγραφή')} {language?.toUpperCase()}
          </button>
        )}
      </div>
      <div aria-live="polite" className="checkStatus">
        {!captions.length ? (
          tr('No speech transcript to check.', 'Δεν υπάρχει μεταγραφή για έλεγχο.')
        ) : pending ? (
          <>
            <LoaderCircle className="spin" />
            {tr('Checking sources…', 'Αναζήτηση πηγών…')}{' '}
            <button onClick={cancel}>{tr('Stop', 'Διακοπή')}</button>
          </>
        ) : (
          error ||
          (result
            ? result.claims.length
              ? tr(
                  'Up to five claims. Check the transcript and linked sources before relying on the findings.',
                  'Έως πέντε ισχυρισμοί. Ελέγξτε τη μεταγραφή και τις πηγές πριν βγάλετε συμπεράσματα.',
                )
              : tr(
                  'No checkable public claims found.',
                  'Δεν εντοπίστηκαν δημόσια επαληθεύσιμοι ισχυρισμοί.',
                )
            : tr(
                'Online check is off. A check sends the transcript to OpenAI and uses API credits.',
                'Ο έλεγχος είναι ανενεργός. Η εκτέλεση στέλνει τη μεταγραφή στην OpenAI με χρέωση API.',
              ))
        )}
        {!pending && !result && !!captions.length && !edit && (
          <button className="runCheck" onClick={run}>
            {tr('Check online · paid API', 'Έλεγχος με χρέωση API')}
          </button>
        )}
      </div>
      {transcript && (
        <div className="transcript">
          <div className="tools">
            {!edit ? (
              <>
                <button onClick={() => setEdit(captions)} disabled={pending}>
                  <Pencil size={14} />
                  {tr('Edit captions', 'Διόρθωση')}
                </button>
                <button onClick={download}>{tr('Save subtitles', 'Αποθήκευση')} .srt</button>
              </>
            ) : (
              <>
                <button
                  disabled={edit.some((c) => !c.text.trim())}
                  onClick={() => {
                    if (edit !== captions) correct(edit)
                    setEdit(undefined)
                  }}
                >
                  <Check size={16} />
                  {tr('Save & clear checks', 'Αποθήκευση και εκκαθάριση ελέγχων')}
                </button>
                <button onClick={() => setEdit(undefined)}>
                  <X size={16} />
                  {tr('Cancel', 'Ακύρωση')}
                </button>
              </>
            )}
          </div>
          <div className="lines">
            {(edit || captions).map((c, i) => (
              <div key={i} className={i === active ? 'speaking' : ''}>
                <button onClick={() => seek(c.start)}>{stamp(c.start)}</button>
                {edit ? (
                  <input
                    type="text"
                    maxLength={500}
                    aria-label={stamp(c.start)}
                    value={c.text}
                    onChange={(e) =>
                      setEdit(edit.map((v, j) => (i === j ? { ...v, text: e.target.value } : v)))
                    }
                  />
                ) : (
                  <span>{c.text}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
      {result?.claims.map(({ line, verdict, claim, explanation, sources }, i) => (
        <article id={'claim-' + line} key={i} className={line === active ? 'highlight' : ''}>
          <div className="claimTop">
            <button onClick={() => seek(captions[line].start)}>
              <Play size={12} />
              {stamp(captions[line].start, true)}
            </button>
            <b className={verdict}>{labels[verdict]}</b>
          </div>
          <h4>{claim}</h4>
          <p>{explanation}</p>
          <div className="sources">
            {sources.map((s, j) => (
              <a key={s.url} title={s.url} href={s.url} target="_blank" rel="noopener noreferrer">
                {j + 1} · {s.title}
                <ExternalLink size={13} />
              </a>
            ))}
          </div>
        </article>
      ))}
    </section>
  )
}
