import { Play, Sparkles } from 'lucide-react'
import { tr } from './i18n'
import { stamp, type Caption } from './metrics'
import type { AstraEstimate } from './astraEstimates'
import { UsageSummary } from './AstraControls'
import type { AstraUsage } from './astraUsage'
import './astraPanel.css'

const unknown = tr('No matched estimate', 'Χωρίς αντιστοίχιση')
export function astraLive(item: AstraEstimate) {
  const p = item.lyingConfidence
  if (p === null) return unknown
  if (p === 50) return tr('50% · Undecided', '50% · Αβεβαιότητα')
  return tr('Lying estimate ', 'Εκτίμηση ψέματος ') + p + '%'
}

export function basisLabel(basis: AstraEstimate['basis']) {
  if (basis === 'repeated') return tr('Repeated wording', 'Ίδια διατύπωση')
  return basis === 'linked'
    ? tr('Related quote', 'Σχετικό απόσπασμα')
    : tr('Statement only', 'Μόνο η δήλωση')
}

export function AstraPanel({
  usage,
  items,
  active,
  edited,
  replay,
}: {
  usage?: AstraUsage
  items: AstraEstimate[]
  active?: AstraEstimate
  edited: boolean
  replay: (a: number, b: number) => void
}) {
  const total = items.filter((a) => a.lyingConfidence !== null).length
  const timeButton = (c: Caption) => (
    <button className="astraReplay" type="button" onClick={() => replay(c.start, c.end)}>
      <Play size={11} fill="currentColor" />
      {stamp(c.start, true)}
      <span>{c.text}</span>
    </button>
  )
  return (
    <section className="astraPanel" id="astra-panel">
      <div className="astraHeading">
        <Sparkles size={19} />
        <h2>
          {usage?.requests ? tr('Astra V2 · Statement review', 'Astra V2 · Ανάλυση δηλώσεων') : tr(
            'Astra · Confidence the speaker was lying',
            'Astra · Βεβαιότητα ότι ο ομιλητής είπε ψέματα',
          )}
        </h2>
        <span>{tr('Experimental', 'Πειραματικό')}</span>
        {!edited && items.length > 0 && (
          <b>
            {total}/{items.length} {tr('scored', 'με εκτίμηση')}
          </b>
        )}
      </div>
      <p>
        {tr(
          'Astra estimates the chance that the speaker knowingly said something false. 50% means undecided. A single statement can receive a tentative estimate. These percentages are uncalibrated.',
          'Το Astra εκτιμά την πιθανότητα να είπε ο ομιλητής εν γνώσει του κάτι ψευδές. Το 50% σημαίνει αβεβαιότητα. Αρκεί μία δήλωση για μια ενδεικτική εκτίμηση. Τα ποσοστά δεν έχουν βαθμονομηθεί.',
        )}
      </p>
      <UsageSummary usage={usage} />
      {edited ? (
        <p role="status">
          {tr(
            'Estimates cleared after transcript changes. No new upload was made.',
            'Οι εκτιμήσεις διαγράφηκαν μετά την αλλαγή της μεταγραφής. Δεν έγινε νέα αποστολή.',
          )}
        </p>
      ) : !items.length ? (
        <p className="astraMissing">
          {tr(
            'No assessment could be matched to a spoken statement.',
            'Δεν βρέθηκε εκτίμηση που να αντιστοιχεί σε δήλωση του βίντεο.',
          )}
        </p>
      ) : (
        <div className="astraRows">
          {items.map((a, i) => (
            <article key={i} id={'astra-row-' + i} aria-current={a === active}>
              <div className="astraScore">
                {a.lyingConfidence === null ? (
                  <span>{unknown}</span>
                ) : (
                  <>
                    <strong>{a.lyingConfidence}%</strong>
                    <span>
                      {a.lyingConfidence === 50
                        ? tr('Undecided', 'Αβεβαιότητα')
                        : tr('Lying estimate', 'Εκτίμηση ψέματος')}
                    </span>
                    <div aria-hidden="true">
                      <i style={{ width: a.lyingConfidence + '%' }} />
                    </div>
                  </>
                )}
              </div>
              <div>
                {a.lyingConfidence !== null && (
                  <span className="astraBasis" data-basis={a.basis}>
                    {basisLabel(a.basis)}
                  </span>
                )}
                {timeButton(a)}
                {a.reason && <p>{a.reason}</p>}
                {a.review && (
                  <details className="astraArguments">
                    <summary>{tr('Compare both readings', 'Σύγκριση των δύο αναγνώσεων')}</summary>
                    <p><b>{tr('For', 'Υπέρ')}</b> · {a.review.support}</p>
                    <p><b>{tr('Against', 'Κατά')}</b> · {a.review.challenge}</p>
                    <p><b>{tr('Checkable detail', 'Επαληθεύσιμο στοιχείο')}</b> · {a.review.checkable}</p>
                    <p><b>{tr('Alternative', 'Εναλλακτική εξήγηση')}</b> · {a.review.alternative}</p>
                  </details>
                )}
                {a.evidence && (
                  <div className="astraEvidence">
                    <b>{tr('Replay context', 'Ακούστε τα συμφραζόμενα')}</b>
                    {timeButton(a.evidence)}
                  </div>
                )}
              </div>
            </article>
          ))}
        </div>
      )}
    </section>
  )
}
