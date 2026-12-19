import { useEffect, useRef, useState } from 'react'
import { tr, greek } from './i18n'
import { stamp, type Review } from './metrics'
import './astraPairs.css'

type Order = {high:number; v3:number; points:number; quoteA:string; quoteB:string;
  available:boolean; explanation:string; deleted:boolean; usage:{total:number}}
type Outcome = 'A'|'B'|'tie'|'flip'
type Result = {high:Outcome; v3:Outcome; orders:Order[]}
const methods = ['high','v3'] as const
const describe = (s:Outcome) => s==='flip' ? tr('Order changed the pick','Αλλαγή επιλογής')
  : s==='tie' ? tr('Undecided','Ισοπαλία') : tr('Picked ','Επιλογή ')+s
const refs = [tr('Earlier 1','Αρχική 1'),tr('Earlier 2','Αρχική 2'),'A','B']
const languages = ['Greek','English','Spanish','French','Portuguese','German']
const names = ['Ελληνικά','Αγγλικά','Ισπανικά','Γαλλικά','Πορτογαλικά','Γερμανικά']

export function AstraPairs({review,replay}:{review:Review;replay:(a:number,b:number)=>void}) {
  const [ready,setReady] = useState<boolean>()
  const [running,setRunning] = useState(false)
  const [lang,setLang] = useState(greek ? 'Greek' : 'English')
  const [focus,setFocus] = useState('sole player')
  const [ref,setRef] = useState('')
  const [cuts,setCuts] = useState<string[][]>(()=>refs.map(()=>['','']))
  const [result,setResult] = useState<Result>()
  const [error,setError] = useState(false)
  const cancel = useRef<AbortController | null>(null)
  useEffect(()=>()=>{
    cancel.current?.abort()
  },[])
  function clear(){ setResult(undefined); setError(false) }
  const windows=cuts.map(row=>row.map(x=>x.trim() ? Number(x) : NaN))
  const valid=windows.map(([a,b])=>a>=0 && b<=Math.min(review.duration,300)
    && b-a>=0.599999 && b-a<=30)
  const ok=valid.every(Boolean) && windows.every(([a],i)=>!i||a>=windows[i-1][1]) && !!ref
  function update(i:number, values:string[]){
    setCuts(cuts.map((v,j)=>i===j?values:v))
    clear()
  }
  async function run(){
    if (!ok || running || !ready) return
    const controller=new AbortController()
    cancel.current=controller
    clear()
    setRunning(true)
    try {
      const signal=controller.signal
      const video=await (await fetch(review.url,{signal})).blob()
      const data=await fetch('/api/pair',{method:'POST',signal,body:video,headers:{
        'X-Scope':'pair','Content-Type':video.type.includes('webm')?'video/webm':'video/mp4',
        'X-Selection':JSON.stringify({lang,focus,ref:Number(ref),windows}),
      }})
      if(!data.ok) throw Error()
      setResult(await data.json())
    } catch {setError(true)}
    finally {setRunning(false)}
  }
  return <details className="astraPairs" onToggle={e=>{
    if(e.currentTarget.open && ready===undefined)
      void fetch('/api/status').then(r=>r.json()).then(x=>setReady(!!x.astra && x.pair!==false)).catch(()=>setReady(false))
  }}>
    <summary>Astra V3 · {tr('Compare two game answers','Σύγκριση δύο απαντήσεων στο παιχνίδι')}
      <small>{tr('Experimental','Πειραματικό')}</small></summary>
    <p>{tr('Choose four excerpts from one player. First choose two earlier answers with known labels, then two new answers with exactly one marked false. Leave out reveals, music and other voices.',
      'Επιλέξτε τέσσερα αποσπάσματα από το ίδιο άτομο. Πρώτα δύο αρχικές δηλώσεις με γνωστό αποτέλεσμα και μετά δύο νέες, από τις οποίες μία είναι ψευδής στο παιχνίδι. Αφήστε έξω τις αποκαλύψεις, τη μουσική και άλλες φωνές.')}</p>
    <fieldset disabled={running} onChange={clear}>
      <div className="pairSettings">
        <label>{tr('Spoken language','Γλώσσα')}
          <select value={lang} onChange={e=>setLang(e.target.value)}>
            {languages.map((l,i)=><option key={l} value={l}>{greek?names[i]:l}</option>)}
          </select></label>
        <label>{tr('Speaker','Ομιλητής')}
          <select value={focus} onChange={e=>setFocus(e.target.value)}>
            <option value="sole player">{tr('Only player','Μόνο ένα άτομο')}</option>
            <option value="left">{tr('On the left','Αριστερά')}</option>
            <option value="right">{tr('On the right','Δεξιά')}</option>
          </select></label>
        <label>{tr('Earlier false answer','Αρχική ψευδής δήλωση')}
          <select value={ref} onChange={e=>setRef(e.target.value)}>
            <option value="">{tr('Choose…','Επιλέξτε…')}</option>
            <option value="0">{refs[0]}</option><option value="1">{refs[1]}</option>
          </select></label>
      </div>
      <p>{tr('Select captions or enter seconds in time order. Each clip must last 0.6 to 30 seconds.',
        'Επιλέξτε υπότιτλους ή δώστε χρόνους σε δευτερόλεπτα με χρονική σειρά. Διάρκεια κάθε αποσπάσματος από 0,6 έως 30 δευτερόλεπτα.')}</p>
      {refs.map((label,i)=><div className="pairCut" key={label}>
        <b>{label}</b>
        <select value="" aria-label={label+' '+tr('caption','υπότιτλος')} onChange={e=>{
          if (!e.target.value)return
          const c=review.captions[Number(e.target.value)]
          update(i,[String(c.start),String(c.end)])
        }}>
          <option value="">{tr('Use a caption…','Από υπότιτλο…')}</option>
          {review.captions.map((c,j)=><option value={j} key={j}>{stamp(c.start)} · {c.text}</option>)}
        </select>
        {[tr('Start','Αρχή'),tr('End','Τέλος')].map((title,j)=><input key={title}
          aria-label={label+' '+title} type="number" min="0" max={review.duration} step="0.01"
          placeholder={title} value={cuts[i][j]} onChange={e=>update(i,cuts[i].map((x,k)=>j===k?e.target.value:x))}/>)}
        <button type="button" disabled={!valid[i]} onClick={()=>replay(windows[i][0],windows[i][1])}>
          {tr('Play','Ακρόαση')}</button>
      </div>)}
    </fieldset>
    <p>{tr('Only the four excerpts go to OpenAI in two orders. Two paid High requests. The app requests deletion after each upload. V3 adjusts the High weights locally.',
      'Στην OpenAI αποστέλλονται μόνο τα τέσσερα αποσπάσματα με δύο σειρές. Δύο αιτήματα High με χρέωση. Η εφαρμογή ζητά διαγραφή μετά από κάθε αποστολή. Το V3 προσαρμόζει το αποτέλεσμα τοπικά.')}</p>
    {ready===false?<p>{tr('Requires a configured API key and FFmpeg.','Απαιτείται ρύθμιση κλειδιού API και FFmpeg.')}</p>:
    <button className="pairRun" disabled={!ready||!ok||running} type="button" onClick={run}>
      {running?tr('Reviewing both orders…','Ανάλυση και των δύο σειρών…'):
        tr('Compare High and V3 · Paid','Σύγκριση High και V3 · Με χρέωση')}</button>}
    {error && <p role="alert">{tr('Incomplete comparison. Check the cuts and your API usage before retrying.',
      'Η σύγκριση δεν ολοκληρώθηκε. Ελέγξτε τα χρονικά όρια και τη χρήση API πριν δοκιμάσετε ξανά.')}</p>}
    {result && <div className="pairResult" role="status">
      <p>{tr('These weights compare which answer was marked false in the game. They cannot establish intent. Check both transcripts before relying on the comparison.',
        'Τα ποσοστά συγκρίνουν ποια απάντηση χαρακτηρίστηκε ψευδής στο παιχνίδι. Δεν τεκμηριώνουν πρόθεση. Ελέγξτε και τις δύο μεταγραφές.')}</p>
      <table><thead><tr><th>{tr('Method','Μέθοδος')}</th><th>A · AB</th><th>A · BA</th><th>{tr('Decision','Απόφαση')}</th></tr></thead>
        <tbody>{methods.map(m=><tr key={m}><td>{m==='high'?'High':'Astra V3'}</td>
          <td>{result.orders[0][m]}%</td><td>{100-result.orders[1][m]}%</td>
          <td>{describe(result[m])}</td></tr>)}</tbody></table>
      <p>{tr('Both columns show weight on A. B receives the remainder. A tie or reversal means no decision.',
        'Και οι δύο στήλες δείχνουν το ποσοστό της A. Η B λαμβάνει το υπόλοιπο. Ισοπαλία ή αλλαγή επιλογής σημαίνει ότι δεν υπάρχει απόφαση.')}</p>
      {result.orders.map((o,i)=><details key={i}><summary>{i?'BA':'AB'} · {o.usage.total.toLocaleString()} tokens · {o.available?
        tr('V3 adjustment to A ','Προσαρμογή V3 για A ')+(i?-o.points:o.points):tr('Insufficient audio, kept High','Ανεπαρκής ήχος, έμεινε το High')}</summary>
        <p>A · {i?o.quoteB:o.quoteA}</p><p>B · {i?o.quoteA:o.quoteB}</p>
        <p>{i?'BA':'AB'} · {o.explanation}</p>
      </details>)}
      {result.orders.some(o=>!o.deleted)&&<p>{tr('Upload deletion unconfirmed.','Η διαγραφή δεν επιβεβαιώθηκε.')}</p>}
    </div>}
  </details>
}
