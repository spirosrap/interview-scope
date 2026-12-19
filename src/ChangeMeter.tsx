import { useState } from 'react'
import { CircleHelp, Activity } from 'lucide-react'
import { signalChange, type ChangeReference } from './change'
import type { Scan } from './metrics'
import { tr } from './i18n'

const names = [tr('Brows', 'Φρύδια'), tr('Mouth', 'Στόμα'), tr('Tilt', 'Κλίση'), tr('Pitch', 'Τόνος')]
export function ChangeMeter({
  reference,
  frame,
  hz,
  help,
}: {
  reference?: ChangeReference
  frame?: Scan
  hz: number
  help: () => void
}) {
  const [theatre, setTheatre] = useState(false)
  const [faceOnly, setFaceOnly] = useState(false)
  const withPitch = Boolean(reference?.pitch) && !faceOnly
  const result = signalChange(reference, frame, hz, !withPitch)
  const points = result?.points
  return (
    <section className="changes">
      <div className="changeLabel">
        <button onClick={help} title={tr('Formula and sources', 'Τύπος και πηγές')}>
          <Activity size={17} /> {tr('Signal change', 'Μεταβολή σημάτων')} <CircleHelp size={14} />
        </button>
        {reference?.pitch ? (
          <select
            className="signalMode"
            value={faceOnly ? 'face' : 'both'}
            onChange={(e) => setFaceOnly(e.target.value === 'face')}
            aria-label={tr('Signals to compare', 'Σήματα για σύγκριση')}
          >
            <option value="both">{tr('Face + pitch', 'Πρόσωπο + τόνος')}</option>
            <option value="face">{tr('Face only', 'Μόνο πρόσωπο')}</option>
          </select>
        ) : (
          <span>
            {reference
              ? tr('Face only', 'Μόνο πρόσωπο')
              : tr('Need 8 face samples', 'Απαιτούνται 8 δείγματα προσώπου')}
          </span>
        )}
      </div>
      <div className="signalTotal">
        <strong>
          {points ?? '—'}
          <small> / 100</small>
        </strong>
        <small>
          {!result
            ? tr('No reading', 'Χωρίς ένδειξη')
            : points === undefined
              ? tr('No pitch', 'Χωρίς τόνο')
              : tr('Median', 'Διάμεσος')}
        </small>
      </div>
      <div className={'changeBars' + (withPitch ? '' : ' faceOnly')}>
        {names.slice(0, withPitch ? 4 : 3).map((name, i) => (
          <div key={name}>
            <span>
              {name} <b>{result?.values[i] === undefined ? '—' : Math.round(100 * result.values[i])}</b>
            </span>
            <div>
              <i style={{ width: (result?.values[i] ?? 0) * 100 + '%' }} />
            </div>
          </div>
        ))}
      </div>
      <button
        className="demoToggle"
        aria-pressed={theatre}
        disabled={!reference}
        onClick={() => setTheatre((v) => !v)}
      >
        {theatre ? tr('Hide simulation', 'Απόκρυψη προσομοίωσης') : tr('Fictional demo', 'Προσομοίωση')}
      </button>
      {theatre && (
        <div className="theatre">
          <div>
            <b>
              {tr('FICTIONAL DISPLAY · NO LIE DETECTION', 'ΦΑΝΤΑΣΤΙΚΗ ΕΝΔΕΙΞΗ · ΔΕΝ ΑΝΙΧΝΕΥΕΙ ΨΕΜΑΤΑ')}
            </b>
            <p>
              {tr(
                'Neither percentage is a probability. A still face does not establish honesty.',
                'Οι τιμές δεν είναι πιθανότητες. Ένα ακίνητο πρόσωπο δεν αποδεικνύει ειλικρίνεια.',
              )}
            </p>
          </div>
          {points !== undefined ? (
            <div className="prop">
              <div>
                <span>
                  {tr('“Truth”', '«Αλήθεια»')} {100 - points}%
                </span>
                <span>
                  {tr('“Lie”', '«Ψέμα»')} {points}%
                </span>
              </div>
              <div className="propBar">
                <i style={{ width: 100 - points + '%' }} />
              </div>
            </div>
          ) : (
            <span className="noSplit">
              {result
                ? tr('No pitch here. Select Face only to continue.', 'Χωρίς τόνο. Επιλέξτε «Μόνο πρόσωπο».')
                : tr('Face not detected', 'Δεν εντοπίστηκε πρόσωπο')}
            </span>
          )}
        </div>
      )}
    </section>
  )
}
export function Method() {
  return (
    <>
      <h2>{tr('How the meter works', 'Πώς λειτουργεί η ένδειξη')}</h2>
      <p>
        {tr(
          'The app compares brow height, lip separation, head tilt and voiced pitch with their medians in this clip. The first two distances are divided by eye spacing. Pitch is measured in semitones.',
          'Η εφαρμογή συγκρίνει ύψος φρυδιών, άνοιγμα χειλιών, κλίση κεφαλιού και τόνο φωνής με τις διαμέσους του αποσπάσματος. Οι δύο πρώτες αποστάσεις διαιρούνται με την απόσταση των ματιών. Ο τόνος μετριέται σε ημιτόνια.',
        )}
      </p>
      <h4>{tr('Our experimental formula', 'Πειραματικός τύπος της εφαρμογής')}</h4>
      <p>
        {tr(
          'For each signal, divide the absolute difference from the median by three times its typical spread. Cap the result at 1. Multiply by 100 for the bars. The total is the median. With four bars it averages the two middle values. Face only uses the middle of three. This limits how far a single extreme reading can move the total.',
          'Για κάθε σήμα διαιρούμε την απόλυτη διαφορά από τη διάμεσο με το τριπλάσιο της τυπικής διασποράς του σήματος, με ανώτατη τιμή το 1. Οι μπάρες δείχνουν την τιμή επί 100. Η ένδειξη είναι η διάμεσος. Με τέσσερα σήματα παίρνουμε τον μέσο όρο των δύο μεσαίων τιμών. Με τρία παίρνουμε τη μεσαία τιμή. Έτσι περιορίζεται η επίδραση μιας ακραίας μέτρησης.',
        )}
      </p>
      <p>
        {tr(
          'Spread is 1.4826 times the median absolute deviation, with minimums of 0.02 and 0.04 eye spacings, 2° and 1.5 semitones. Face + pitch pauses the total when pitch is missing. Choose Face only to compare the three movements throughout. Clips without a pitch baseline use Face only. No face or fewer than eight sampled faces means no score. Camera angle, speaker changes and edits can all move the meter.',
          'Η κλίμακα είναι 1,4826 φορές η διάμεση απόλυτη απόκλιση, με ελάχιστα 0,02 και 0,04 της απόστασης των ματιών, 2° και 1,5 ημιτόνιο. Στη λειτουργία «Πρόσωπο + τόνος» η ένδειξη σταματά όταν λείπει ο τόνος. Επιλέξτε «Μόνο πρόσωπο» για συνεχή σύγκριση των τριών κινήσεων. Χωρίς τιμή αναφοράς για τον τόνο χρησιμοποιούνται μόνο οι κινήσεις. Χρειάζονται ορατό πρόσωπο και οκτώ δείγματα. Γωνίες λήψης, αλλαγές ομιλητή και μοντάζ επηρεάζουν την ένδειξη.',
        )}
      </p>
      <h4>{tr('What research supports', 'Τι δείχνουν οι μελέτες')}</h4>
      <p>
        {tr(
          'Studies found little difference in brow raises, parted lips or general head movements. Some reported a small difference in average pitch. A change from this clip’s median measures something else. No study here establishes weights that predict intent.',
          'Οι μελέτες βρήκαν πολύ μικρές διαφορές στην ανύψωση φρυδιών, στο άνοιγμα χειλιών και στις κινήσεις του κεφαλιού. Ορισμένες βρήκαν μικρή διαφορά στον μέσο τόνο φωνής. Εδώ μετράμε απόκλιση από τη διάμεσο του αποσπάσματος. Δεν έχουν τεκμηριωθεί συντελεστές που να προβλέπουν την πρόθεση εξαπάτησης.',
        )}
      </p>
      <h4>{tr('Why the demo is fictional', 'Γιατί η προσομοίωση είναι φανταστική')}</h4>
      <p>
        {tr(
          'The optional effect assigns the change score to “Lie” and its remainder to “Truth”. That choice is arbitrary. Swapping the labels would be just as defensible. Neither the manuals nor the research supply this formula. It never feeds into fact-checks or saved verdicts.',
          'Η προσομοίωση αντιστοιχίζει αυθαίρετα τη μεταβολή στο «Ψέμα» και το υπόλοιπο στην «Αλήθεια». Οι ετικέτες θα μπορούσαν εξίσου να αντιστραφούν. Ο τύπος δεν προέρχεται από εγχειρίδια ή έρευνες. Δεν επηρεάζει τον έλεγχο πηγών ή τα συμπεράσματα της αναφοράς.',
        )}
      </p>
      <h4>{tr('Manuals and research', 'Εγχειρίδια και έρευνες')}</h4>
      <p className="methodLinks">
        <a
          target="_blank"
          rel="noreferrer"
          href="https://www.fbi.gov/file-repository/reports-and-publications/hig-report-august-2016.pdf#page=6"
        >
          HIG · Interrogation Best Practices, PDF p. 6 ↗
        </a>
        <a
          target="_blank"
          rel="noreferrer"
          href="https://peacekeepingresourcehub.un.org/sites/default/files/2026-02/Manual%20on%20Investigative%20Interviewing%20for%20Criminal%20Investigation%20%282024%29.pdf#page=12"
        >
          UN · Investigative Interviewing, §4.5 ↗
        </a>
        <a
          target="_blank"
          rel="noreferrer"
          href="https://www.annualreviews.org/content/journals/10.1146/annurev-psych-010418-103135"
        >
          Vrij et al. · Reading Lies ↗
        </a>
        <a
          target="_blank"
          rel="noreferrer"
          href="https://smg.media.mit.edu/library/DePauloEtAl.Cues%20to%20Deception.pdf"
        >
          DePaulo et al. · Cues to Deception ↗
        </a>
      </p>
    </>
  )
}
