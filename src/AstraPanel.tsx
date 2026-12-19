import { Play, Sparkles } from 'lucide-react'
import { tr } from './i18n'
import { stamp, type Caption } from './metrics'
import type { AstraEstimate } from './astraEstimates'
import { UsageSummary } from './AstraControls'
import type { AstraUsage } from './astraUsage'
import './astraPanel.css'

const unknown = tr('Insufficient evidence', 'Ανεπαρκή στοιχεία')
export function astraLive(item: AstraEstimate) {
  return item.lyingConfidence === null
    ? unknown
    : tr('Lying estimate ', 'Εκτίμηση ψέματος ') + item.lyingConfidence + '%'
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
          {tr(
            'Astra · Confidence the speaker was lying',
            'Astra · Βεβαιότητα ότι ο ομιλητής είπε ψέματα',
          )}
        </h2>
        <span>{tr('Experimental', 'Πειραματικό')}</span>
        {!edited && items.length > 0 && (
          <b>
            {total}/{items.length} {tr('with evidence', 'με στοιχεία')}
          </b>
        )}
      </div>
      <p>
        {tr(
          'The percentage shows how confident Astra says it is that the speaker knowingly made a false claim. Its accuracy is unknown. Check both quotes. Facial expressions alone are insufficient.',
          'Το ποσοστό δείχνει πόσο βέβαιο δηλώνει το Astra ότι ο ομιλητής είπε εν γνώσει του κάτι ψευδές. Η ακρίβεια είναι άγνωστη. Ακούστε και τα δύο αποσπάσματα. Οι εκφράσεις του προσώπου από μόνες τους δεν αρκούν.',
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
          {unknown} ·{' '}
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
                    <span>{tr('Astra estimate', 'Εκτίμηση Astra')}</span>
                    <div>
                      <i style={{ width: a.lyingConfidence + '%' }} />
                    </div>
                  </>
                )}
              </div>
              <div>
                {timeButton(a)}
                {a.reason && <p>{a.reason}</p>}
                {a.evidence && (
                  <div className="astraEvidence">
                    <b>{tr('Supporting quote', 'Σχετικό απόσπασμα')}</b>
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
