import { defaultEffort, readUsage, type Effort, type AstraUsage } from './astraUsage'
import { alignEstimates } from './astraEstimates'
import { buildReference } from './change'
import { tr, ui } from './i18n'
import { loadFace, track } from './face'
import {
  browBaseline,
  measure,
  observations,
  rate,
  type Caption,
  type Scan,
  type Speech,
  type Review,
} from './metrics'

export type Mode = 'Astra' | 'Local'
export type Status = { behavior: boolean; ranking: 'v7_size' | null; links: boolean; astra: boolean; offline: boolean; whisper: boolean }
export const getStatus = (): Promise<Status> => fetch('/api/status').then((res) => res.json())

export type Language = 'el' | 'en' | 'auto'
async function whisper(samples: Float32Array, language: Language, signal: AbortSignal) {
  const pcm = Int16Array.from(samples, (v) => Math.max(-32768, Math.min(32767, Math.round(v * 32768))))
  const response = await fetch('/api/speech', {
    method: 'POST',
    body: pcm.buffer,
    signal,
    headers: { 'Content-Type': 'application/octet-stream', 'X-Scope': 'speech', 'X-Language': language },
  })
  if (!response.ok) throw Error('Whisper')
  return (await response.json()) as { words: Caption[]; language: string }
}
async function transcribe(samples: Float32Array, signal: AbortSignal): Promise<Caption[]> {
  const { Model } = await import('vosk-browser')
  signal.throwIfAborted()
  const model = new Model('/speech/vosk.tar.gz', -1)
  try {
    return await new Promise<Caption[]>((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason), { once: true })
      model.on('error', reject)
      model.on('load', (msg) => {
        if (msg.event !== 'load' || !msg.result) return reject()
        const recognizer = new model.KaldiRecognizer(rate)
        const words: Caption[] = []
        recognizer.setWords(true)
        const size = rate / 2
        let position = 0
        const next = () => {
          if (signal.aborted) return
          if (position < samples.length) {
            recognizer.acceptWaveformFloat(samples.slice(position, position + size), rate)
            position += size
          } else if (position < samples.length + size) {
            position += size
            recognizer.retrieveFinalResult()
          } else resolve(words)
        }
        recognizer.on('error', reject)
        recognizer.on('result', (msg) => {
          if (msg.event === 'result')
            for (const w of msg.result.result || []) {
              words.push({ text: w.word === 'i' ? 'I' : w.word, start: w.start, end: w.end })
            }
          next()
        })
        recognizer.on('partialresult', next)
        next()
      })
    })
  } finally {
    model.terminate()
  }
}
function group(words: Caption[]) {
  const lines: Caption[] = []
  for (const word of words) {
    const prev = lines.at(-1)
    if (!prev || prev.text.length > 46 || word.start - prev.end > 0.6 || /[.?!;]$/.test(prev.text))
      lines.push({ ...word })
    else {
      prev.text += ' ' + word.text
      prev.end = word.end
    }
  }
  return lines
}
function waitFor(video: HTMLVideoElement, event: string, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const end = () => {
      clearTimeout(timer)
      video.removeEventListener(event, ok)
      video.removeEventListener('error', fail)
      signal.removeEventListener('abort', fail)
    }
    const fail = () => {
      end()
      reject(
        new Error(
          tr(
            'This video cannot be decoded. Try an H.264 MP4 with AAC audio.',
            'Αδυναμία ανάγνωσης. Δοκιμάστε MP4 με εικόνα H.264 και ήχο AAC.',
          ),
        ),
      )
    }
    const ok = () => {
      end()
      resolve()
    }
    const timer = setTimeout(fail, 15000)
    video.addEventListener(event, ok)
    video.addEventListener('error', fail)
    signal.addEventListener('abort', fail, { once: true })
  })
}
export async function serverReview(
  file: File, question: string, signal: AbortSignal, effort: Effort = defaultEffort, v2 = false,
): Promise<Speech & { estimates?: unknown; usage?: AstraUsage }> {
  const response = await fetch('/api/analyze', {
    method: 'POST',
    signal,
    body: file,
    headers: {
      'Content-Type': file.name.toLowerCase().endsWith('.webm') ? 'video/webm' : 'video/mp4',
      'X-Scope': 'astra',
      'X-Astra-Effort': effort,
      ...(v2 ? { 'X-Astra-Version': 'v2' } : {}),
      'X-UI': ui,
      'X-Question': encodeURIComponent(question),
    },
  })
  const result = await response.json()
  if (!response.ok)
    throw new Error(
      tr(
        result.error,
        'Η ανάλυση Astra απέτυχε. Ελέγξτε την πρόσβαση στο API ή δοκιμάστε τοπική ανάλυση.',
      ),
    )
  return { ...result, usage: readUsage(result.usage) }
}
export async function analyze(
  file: File,
  question: string,
  engine: Mode,
  signal: AbortSignal,
  progress: (msg: string) => void,
  language: Language = 'auto',
  effort: Effort = defaultEffort,
  v2 = false,
): Promise<Review> {
  if (!/\.(mp4|webm|mov)$/i.test(file.name) || file.size > 100 * 1024 * 1024)
    throw new Error(
      tr('Choose an MP4, MOV or WebM up to 100 MB.', 'Επιλέξτε MP4, MOV ή WebM έως 100 MB.'),
    )
  if (engine === 'Astra' && /\.mov$/i.test(file.name))
    throw new Error(
      tr(
        'Use MP4 or WebM with Astra, or switch to local analysis.',
        'Για το Astra επιλέξτε MP4 ή WebM, ή δοκιμάστε τοπική ανάλυση.',
      ),
    )
  const url = URL.createObjectURL(file)
  const video = document.createElement('video')
  const notes: string[] = []
  video.muted = true
  video.playsInline = true
  video.preload = 'auto'
  try {
    progress(tr('Reading video…', 'Ανάγνωση βίντεο…'))
    const ready = waitFor(video, 'loadeddata', signal)
    video.src = url
    await ready
    const { duration } = video
    if (!video.videoWidth || !Number.isFinite(duration) || duration <= 0)
      throw new Error(
        tr(
          'Choose a playable video file with a known duration.',
          'Το αρχείο πρέπει να έχει γνωστή διάρκεια και να μπορεί να αναπαραχθεί.',
        ),
      )
    if (duration > 300)
      throw new Error(tr('Choose a clip up to 5 minutes long.', 'Επιλέξτε βίντεο έως 5 λεπτά.'))
    progress(tr('Measuring pitch and audio levels…', 'Μέτρηση φωνής και έντασης…'))
    let samples: Float32Array<ArrayBufferLike> = new Float32Array(0)
    try {
      const audio = await new OfflineAudioContext(1, 1, rate).decodeAudioData(await file.arrayBuffer())
      samples = audio.getChannelData(0)
      if (audio.numberOfChannels > 1) {
        const right = audio.getChannelData(1)
        for (let i = 0; i < samples.length; i++) samples[i] = (samples[i] + right[i]) * 0.5
      }
    } catch {
      notes.push(
        tr(
          'No decodable audio track. Audio measurements are unavailable.',
          'Δεν ήταν δυνατή η ανάγνωση του ήχου.',
        ),
      )
    }
    signal.throwIfAborted()
    const audio = measure(samples)
    const name = question.trim() || file.name
    const status = await getStatus()
    const speechSignal = AbortSignal.any([signal, AbortSignal.timeout(245000)])
    const speech = (async () => {
      if (engine === 'Astra' || !audio.base) return null
      if (status.whisper) return whisper(samples, language, speechSignal)
      if (language === 'en' && status.offline)
        return { words: await transcribe(samples, speechSignal), language: 'en' }
      return null
    })().catch(() => null)
    const frames: Scan[] = []
    try {
      const detector = await loadFace()
      const count = Math.min(120, Math.max(4, Math.ceil(duration * 6)))
      for (let i = 0; i < count; i++) {
        signal.throwIfAborted()
        progress(
          tr('Checking facial movements · ', 'Κινήσεις προσώπου · ') +
            Math.floor((100 * i) / count) +
            '%',
        )
        const sought = waitFor(video, 'seeked', signal)
        video.currentTime = ((i + 0.4) * duration) / count
        await sought
        const face = track(detector, video)
        if (face) frames.push(face.stats)
      }
    } catch {
      notes.push(tr('The face scan could not finish.', 'Η ανίχνευση προσώπου δεν ολοκληρώθηκε.'))
    }
    signal.throwIfAborted()
    if (!frames.length)
      notes.push(
        tr(
          'No clear face was detected in the sampled frames.',
          'Δεν εντοπίστηκε καθαρό πρόσωπο στα επιλεγμένα καρέ.',
        ),
      )
    const browMedian = browBaseline(frames)
    const changeReference = buildReference(frames, audio)
    if (engine === 'Astra') {
      progress(v2 ? tr('Astra V2 is transcribing and comparing both arguments…', 'Το Astra V2 μεταγράφει και συγκρίνει τα επιχειρήματα…') : tr('Astra is reviewing the video and audio…', 'Το Astra αναλύει το βίντεο και τον ήχο…'))
      const { summary, captions: rawCaptions, cues, estimates, usage } = await serverReview(file, question, signal, effort, v2)
      const captions = rawCaptions
        .filter((c) => Number.isFinite(c.start) && Number.isFinite(c.end) && c.start >= 0 && c.start < duration && c.end > c.start)
        .map(c=>({...c,end:Math.min(c.end,duration)}))
      return {
        url,
        name,
        duration,
        engine,
        notes,
        audio,
        browMedian,
        changeReference,
        summary,
        captions,
        astraUsage: usage,
        astraEstimates: alignEstimates(estimates, captions),
        cues: cues
          .filter((c) => c.time >= 0 && c.time < duration)
          .sort((a, b) => a.time - b.time)
          .slice(0, 5),
      }
    }
    progress(tr('Checking speech and repeated words…', 'Μεταγραφή και έλεγχος επαναλήψεων…'))
    const transcript = await speech
    const words = transcript?.words
    signal.throwIfAborted()
    if (!words?.length)
      notes.push(
        tr(
          'No automatic transcript available. Repeated words could not be checked.',
          'Δεν υπάρχει μεταγραφή. Αδύνατος ο έλεγχος επαναλήψεων.',
        ),
      )
    const cues = observations(audio, frames, words || [], duration)
    const summary = [
      audio.base
        ? tr('Median pitch was ', 'Διάμεση συχνότητα φωνής ') + audio.base + ' Hz.'
        : tr('No consistent voice pitch was detected.', 'Δεν εντοπίστηκε σταθερή συχνότητα φωνής.'),
      frames.length
        ? tr('The scan found a face in ', 'Εντοπίστηκε πρόσωπο σε ') +
          frames.length +
          tr(' sampled frames.', ' καρέ.')
        : '',
      words?.length
        ? tr(
            'Review the automatic captions to check what was said.',
            'Συγκρίνετε τους αυτόματους υπότιτλους με τον ήχο.',
          )
        : '',
    ]
      .filter(Boolean)
      .join(' ')
    return {
      url,
      name,
      duration,
      audio,
      browMedian,
      changeReference,
      engine,
      notes,
      cues,
      summary,
      language: transcript?.language,
      captions: group(words || []),
    }
  } catch (error) {
    URL.revokeObjectURL(url)
    throw error
  } finally {
    video.removeAttribute('src')
    video.load()
  }
}
