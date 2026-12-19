import { useState } from 'react'
import { ChevronDown, Gauge } from 'lucide-react'
import { tr, ui } from './i18n'
import { defaultEffort, efforts, isEffort, type AstraUsage, type Effort } from './astraUsage'
import './astraControls.css'

const preference = 'scope-astra-effort'
const names: Record<Effort, string> = {
  low: tr('Low', 'Χαμηλό'),
  medium: tr('Medium', 'Μεσαίο'),
  high: tr('High', 'Υψηλό'),
  xhigh: tr('Extra high', 'Πολύ υψηλό'),
  max: tr('Max', 'Μέγιστο'),
}
export function useEffort() {
  const [effort, set] = useState<Effort>(() => {
    try {
      const value = localStorage.getItem(preference)
      if (isEffort(value)) return value
    } catch {
      /* Storage is optional. */
    }
    return defaultEffort
  })
  return [
    effort,
    (value: Effort) => {
      set(value)
      try {
        localStorage.setItem(preference, value)
      } catch {
        /* Use the current selection. */
      }
    },
  ] as const
}

export function EffortPicker({
  value,
  onChange,
}: {
  value: Effort
  onChange: (v: Effort) => void
}) {
  return (
    <div className="effortPicker">
      <label>
        <Gauge size={17} aria-hidden="true" />
        <span>{tr('Astra reasoning', 'Επίπεδο συλλογισμού Astra')}</span>
        <select
          value={value}
          onChange={(e) => {
            const next = e.currentTarget.value
            if (isEffort(next)) onChange(next)
          }}
        >
          {efforts.map((e) => (
            <option key={e} value={e}>
              {names[e]}
            </option>
          ))}
        </select>
      </label>
      {value !== defaultEffort && (
        <small>
          {value === 'low'
            ? tr(
                'Favors speed and lower token use.',
                'Προτεραιότητα στην ταχύτητα και τη μικρότερη χρήση token.',
              )
            : tr(
                'May take longer and use more tokens. Accuracy can still vary.',
                'Μπορεί να χρειαστεί περισσότερο χρόνο και περισσότερα token. Η ακρίβεια παραμένει αβέβαιη.',
              )}
        </small>
      )}
    </div>
  )
}

const number = new Intl.NumberFormat(ui === 'el' ? 'el-GR' : 'en-US')
const display = (n?: number) => (n === undefined ? '—' : number.format(n))
export function UsageSummary({ usage: u }: { usage?: AstraUsage }) {
  if (!u)
    return (
      <p className="astraUsageMissing">
        {tr(
          'API usage unavailable for this review.',
          'Δεν υπάρχουν στοιχεία χρήσης API για αυτή την ανάλυση.',
        )}
      </p>
    )
  const metrics = [
    [tr('Input', 'Είσοδος'), display(u.input)],
    [tr('Output', 'Έξοδος'), display(u.output)],
    [tr('Reasoning', 'Συλλογισμός'), display(u.reasoning)],
    [tr('Cached input', 'Από την κρυφή μνήμη'), display(u.cached)],
  ]
  return (
    <details className="astraUsage">
      <summary>
        <Gauge size={16} aria-hidden="true" />
        <span>
          {tr('Astra usage', 'Χρήση Astra')} ·{' '}
          {u.effort ? names[u.effort] : tr('Effort unreported', 'Άγνωστο επίπεδο')}
        </span>
        <b>{display(u.total)} tokens</b>
        <ChevronDown size={16} aria-hidden="true" />
      </summary>
      <div className="usageDetail">
        <div className="usageModel">
          <strong>{u.model}</strong>
          {u.requests && <span>Astra V2 · {u.requests} {tr('requests', 'αιτήματα')}</span>}
          {u.frames !== undefined && (
            <span>
              {display(u.frames)} {tr('frames', 'καρέ')}
            </span>
          )}
          {u.audio !== undefined && (
            <span>
              {u.audio ? tr('Audio read', 'Με ήχο') : tr('No audio returned', 'Χωρίς ήχο')}
            </span>
          )}
        </div>
        {u.effort !== u.requested && (
          <p>
            {tr('Requested', 'Ζητήθηκε')} · {names[u.requested]}
          </p>
        )}
        <dl>
          {metrics.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
        <p>
          {tr(
            'OpenAI includes reasoning in output and cached tokens in input. These counts cover all requests in this Astra review. Web checks are separate.',
            'Η έξοδος περιλαμβάνει τον συλλογισμό και η είσοδος τα αποθηκευμένα token. Οι μετρήσεις αφορούν μόνο τα αιτήματα αυτής της ανάλυσης Astra. Ο έλεγχος πηγών γίνεται χωριστά.',
          )}
        </p>
      </div>
    </details>
  )
}
