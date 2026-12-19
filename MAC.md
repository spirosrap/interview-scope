# Interview Scope for Mac

Open **Interview Scope** in your user Applications folder. The launcher starts a loopback server on port 52139 and loads the production build from `~/Projects/InterviewScope`. Keep this checkout in place. Closing the window stops the server. Export your work before starting a new review with **File → New review**.

## Archive test · Δοκιμή με βίντεο αρχείου

Choose **Try the archive test** on the start screen to open [the 15 examples](benchmark/README.md). Use **Load excerpt** after setting up the link tools. You can also follow each YouTube link and fill in the scorecard without an API key. The optional paid Astra action runs separately for each scored clip.

Επιλέξτε **Δοκιμή με βίντεο αρχείου** στην αρχική οθόνη για τα [15 παραδείγματα](benchmark/README.md). Για την προβολή στο YouTube και τη βαθμολόγηση δεν χρειάζεται κλειδί API. Η προαιρετική ανάλυση με Astra χρεώνεται ανά βίντεο.

## Έναρξη

1. Επικολλήστε έναν δημόσιο σύνδεσμο από το X ή το YouTube. Με τα πεδία **Έναρξη** και **Διάρκεια** επιλέξτε έως 5 λεπτά. Για παράδειγμα, με έναρξη `05:10` και διάρκεια `00:30` βλέπετε το απόσπασμα από το 5:10 έως το 5:40. Μπορείτε επίσης να σύρετε ένα αρχείο βίντεο έως 100 MiB στο παράθυρο.
2. Όταν υπάρχει κλειδί API, προεπιλέγεται το **GPT-6.3 Astra**. Χρειάζεται μόνο το βίντεο που θέλετε να εξετάσετε. Για τοπική μεταγραφή επιλέξτε **Στον Mac** και **Ελληνικά** με εγκατεστημένο Whisper.
3. Ο **Αυτόματος έλεγχος ισχυρισμών** χρησιμοποιεί το API της OpenAI με χρέωση. Απενεργοποιήστε τον πριν την ανάλυση για να μείνει και το κείμενο στον Mac.
4. Πατήστε **Ανάλυση με Astra · Με χρέωση** για να στείλετε το βίντεο, τον ήχο και την προαιρετική ερώτηση στην OpenAI. Πατήστε **Ισχυρισμοί** για τις πηγές ή επιλέξτε χρονική ένδειξη για αναπαραγωγή.
5. Στη **Μεταγραφή** μπορείτε να διορθώσετε ή να αποθηκεύσετε υπότιτλους. Η διόρθωση ακυρώνει τα προηγούμενα ευρήματα. Ο νέος έλεγχος χρεώνεται χωριστά. Η **Αναφορά** εξάγει αρχείο JSON με τη μεταγραφή και τους συνδέσμους των πηγών.

Αν διακοπεί προσωρινά η σύνδεση με το YouTube, η εφαρμογή δοκιμάζει ξανά έως τρεις φορές για κάθε ροή εικόνας ή ήχου. Οι επαναλήψεις γίνονται πριν από την αποστολή στο Astra και δεν καταναλώνουν μονάδες API.

Στην τοπική λειτουργία, κάτω από το βίντεο, πατήστε **Μεταβολή σημάτων** για τον τύπο και τις πηγές. Στο **Μόνο πρόσωπο** η ένδειξη είναι η μεσαία από τρεις μετρήσεις. Στο **Πρόσωπο + τόνος** είναι ο μέσος όρος των δύο μεσαίων μετρήσεων. Όταν ο τόνος δεν μετριέται, η συνολική ένδειξη μένει κενή σε αυτή τη λειτουργία. Η **Προσομοίωση** εμφανίζει φανταστικά ποσοστά «Αλήθεια» και «Ψέμα» μόνο για οπτική επίδειξη. Η ένδειξη σβήνει όταν δεν εντοπίζεται πρόσωπο. Ο έλεγχος πηγών αφορά συγκεκριμένους ισχυρισμούς. Οι παύσεις, η φωνή και οι κινήσεις του προσώπου δεν αρκούν για να διαπιστώσουμε αν κάποιος λέει ψέματα.

## Astra V3 · Game comparison / Σύγκριση παιχνιδιού

After reviewing a video, expand **Astra V3** below the player. Choose two labeled examples and then two answers from the same person, one true and one false in each pair. Select captions or enter seconds. The app uses FFmpeg to prepare the four excerpts in two orders. Comparison sends both edits to OpenAI for two paid High requests. The local adjustment adds no API requests. Both columns show the weight on A. A reversal or tie leaves the pair undecided. The [pilot](https://github.com/spirosrap/interview-scope-research/blob/main/ASTRA_V3.md) found no accuracy gain.

Ανοίξτε το **Astra V3** κάτω από το πρόγραμμα αναπαραγωγής. Επιλέξτε δύο αρχικές δηλώσεις με γνωστό αποτέλεσμα και δύο μεταγενέστερες από το ίδιο άτομο. Κάθε ζεύγος πρέπει να περιέχει μία αλήθεια και ένα ψέμα στο παιχνίδι. Χρησιμοποιήστε τους υπότιτλους ή εισαγάγετε χρόνους σε δευτερόλεπτα. Η σύγκριση στέλνει τα τέσσερα αποσπάσματα στην OpenAI με δύο διαφορετικές σειρές και χρεώνει δύο αιτήματα High. Η προσαρμογή γίνεται τοπικά. Και οι δύο στήλες δείχνουν το ποσοστό της A. Ισοπαλία ή αλλαγή επιλογής σημαίνει ότι δεν υπάρχει απόφαση. Στη δοκιμή η ακρίβεια δεν βελτιώθηκε.

## Astra V2 · Experimental / Πειραματική

On the video input screen choose **GPT-6.3 Astra → Review method → Astra V2 · Experimental**. The app sends one upload and makes up to four paid model requests for transcription, two opposing readings and a final review. A 50% estimate means undecided. Standard stays selected by default. V2 tied on ten of 12 new game pairs. The [experiment](https://github.com/spirosrap/interview-scope-research/blob/main/ASTRA_V2.md) tested pairs at High. It does not establish accuracy for individual interviews.

Στην οθόνη εισαγωγής βίντεο επιλέξτε **GPT-6.3 Astra → Μέθοδος ανάλυσης → Astra V2 · Πειραματική**. Η εφαρμογή ανεβάζει το βίντεο μία φορά και κάνει έως τέσσερα αιτήματα με χρέωση για τη μεταγραφή, δύο αντίθετες ερμηνείες και την τελική αξιολόγηση. Το 50% σημαίνει ότι το Astra δεν καταλήγει σε συμπέρασμα. Η **Βασική** μέθοδος παραμένει προεπιλεγμένη. Στη δοκιμή με υψηλό επίπεδο συλλογισμού, το V2 έδωσε ισοπαλία σε δέκα από τα δώδεκα νέα ζεύγη δηλώσεων. Η δοκιμή δεν τεκμηριώνει την ακρίβεια των εκτιμήσεων σε συνεντεύξεις.

## Astra reasoning and usage · Συλλογισμός και χρήση

Select the reasoning level under **GPT-6.3 Astra**, or after loading an archive excerpt. Medium is the default. The choice is saved locally. Max can take several minutes. Open **Astra usage** to check which effort the API reported, token totals and media reads. The report includes these counts even when Astra has insufficient evidence. The archive keeps the last successful usage record per scored clip. Web checks are separate.

Επιλέξτε **Επίπεδο συλλογισμού Astra** πριν από την ανάλυση. Η προεπιλογή είναι **Μεσαίο**. Η εφαρμογή θυμάται την επιλογή σας στη συσκευή. Το **Μέγιστο** μπορεί να χρειαστεί αρκετά λεπτά και περισσότερα token. Ανοίξτε τη **Χρήση Astra** για να δείτε το επίπεδο που ανέφερε το API, τα token, τα καρέ και την ένδειξη ήχου. Τα token συλλογισμού περιλαμβάνονται στην έξοδο. Τα στοιχεία του ελέγχου πηγών υπολογίζονται χωριστά.

## Paste a link

Paste a public X post or YouTube video in the URL field. For paid actions, Return focuses the analysis button. Check your choices and activate the button to proceed. YouTube timestamps set **Start** automatically. To review a different section, set **Start** and **Length** in seconds, mm:ss or h:mm:ss, then use the analysis button. The default is up to five minutes from the start you selected. The review clock starts at zero. The source and start offset appear in the report export. The local file option still accepts recordings up to five minutes and 100 MiB.

The importer contacts the video site without browser cookies. It reads YouTube video and audio in chunks of up to 4 MiB and retries temporary stream errors up to three times. These retries happen before any Astra upload and use no API credits. It creates a temporary MP4, removes that file after import or cancellation, and keeps the clip available in the current review. Nothing is added to Downloads. Live streams and restricted videos are unsupported. Some public videos may be unavailable if a platform blocks automated access.

In **On device** mode, play the video and click **Signal change** below the player for the calculation. **Face only** uses the middle of the three facial changes. **Face + pitch** averages the middle two of four changes and pauses the total when pitch is missing. **Fictional demo** adds an optional simulated split, off by default. It needs eight frames with a detected face and a visible face now.

## Controls and privacy

Choose **English** on the start screen to change the interface. The spoken language and the interface language are independent. To change language during a review, export your work first and start a new review. The app remembers the interface language and the automatic check switch.

- **On device** runs MediaPipe and audio measurements locally. The embedded browser sends 16 kHz mono audio to the local Node service for multilingual Whisper. Temporary audio and word timings are removed after processing. The app does not save reviews automatically.
- **Automatic fact-check** starts enabled when a key is available. It sends the transcript to OpenAI for up to five public claims, using GPT-5.4 mini with web search. Each check can make up to four search tool calls. Search queries may disclose parts of a claim. A missing traceable citation leaves a claim unverified. Follow source links to check context. Automatic transcription and search can both be wrong.
- **GPT-6.3 Astra** is selected when a key is configured. It uploads the recording and question to OpenAI for paid analysis, even with the web check disabled. The app requests deletion after analysis and sets a one-hour file expiration. Use only recordings you have permission to share.
- To keep a review offline, choose a local file, use **On device** and turn off **Automatic fact-check**. The launcher checks your interactive zsh environment for OPENAI_API_KEY when starting its local server. The server can also read a local .env file. No key is bundled. Keep the app local. Other programs on the Mac can reach the loopback port.
- Select **Transcript** for SRT export or editing. After edits, claim checks are cleared. Original audio measurements and observation markers still refer to the first analysis. **Report → Export JSON** includes captions and evidence links. Treat both exports as private.

## Installation

Use an Apple silicon Mac with Xcode Command Line Tools, Homebrew in `/opt/homebrew`, and Node 22.18 or newer. Start with the [quick start](README.md#quick-start) to clone the app and run `npm ci`. From the project directory, run these commands to add the multilingual speech model, link importer and desktop launcher.

For YouTube imports, use a Homebrew FFmpeg build with HTTPS support for `request_size` and `reconnect_max_retries`. You can check these options with `ffmpeg -h protocol=https`. Tested with FFmpeg 8.1.2.

The installer uses ad hoc signing unless you set `APP_IDENTITY` to your signing identity. It installs a local build in your user Applications folder. Quit any open copy before upgrading. No login item is created.

```sh
cd ~/Projects/InterviewScope
brew install cmake ffmpeg deno uv
bash install-speech.sh
uv venv --python 3.12 .local/link-tools
uv pip install --python .local/link-tools/bin/python 'yt-dlp[default]==2026.12.12'
npm test
npm run build
bash mac/install.sh
open "$HOME/Applications/Interview Scope.app"
```

The speech installer builds [whisper.cpp](https://github.com/ggml-org/whisper.cpp/tree/v1.9.6) with Metal and verifies the [multilingual Whisper large-v3-turbo Q5 model](https://huggingface.co/ggerganov/whisper.cpp/blob/main/ggml-large-v3-turbo-q5_0.bin). The upstream English Vosk model remains as a fallback for the explicit English language option if Whisper is missing. This local build adds a Swift WebKit launcher and changes the upstream web interface and server. The upstream license is in LICENSE.

## Astra estimates

Use the Astra badge to jump to the current answer. The percentage is Astra’s tentative estimate that the speaker knowingly made a false statement. **50% means undecided.** The estimates are uncalibrated. Facial expressions, V3 and web checks do not set the percentage.

- **Statement only** uses the available words and context without a second citation.
- **Related quote** links another timestamp. **Repeated wording** marks identical words at different times. Repetition alone cannot confirm an answer.
- **No matched estimate** indicates there was no usable match to the transcript. Editing the transcript clears the assessments. JSON exports include the score, basis and reason under `astraAssessment.statements`.

**Ελληνικά** — Πατήστε την ένδειξη Astra για να δείτε τη δήλωση, την εκτίμηση και την αιτιολόγηση. Το ποσοστό εκφράζει την εκτίμηση του Astra ότι ο ομιλητής είπε εν γνώσει του κάτι ψευδές. Το **50% σημαίνει αβεβαιότητα**. Αρκεί μία σαφής δήλωση. Αν υπάρχει δεύτερο σχετικό απόσπασμα, μπορείτε να το ακούσετε. Η ίδια διατύπωση σε άλλη χρονική στιγμή δεν αποτελεί ανεξάρτητη επιβεβαίωση. Η αλλαγή της μεταγραφής διαγράφει τις εκτιμήσεις χωρίς νέα αποστολή. Τα ποσοστά δεν αποδεικνύουν πρόθεση.

## V3 for individual statements

These optional experiments depend on separate local parameters. They are hidden on a clean checkout and never run on an Astra review. For the underlying experiments see [Interview Scope Research](https://github.com/spirosrap/interview-scope-research).

With local research assets installed, **V3 · Behavior** is the default in **On device** mode. Choose V7 before analysis or switch in the player. The game is the fallback if the V3 assets are unavailable. Select a single-speaker recording. V3 compares each later eligible caption with the first three usable ones, without requiring a known answer. Select **Change reference** to choose three earlier segments manually. Replay any row by clicking it. The overlay follows playback. Switch back to game mode to cancel a running scan. Completed V3 results stay in memory for this review. Editing the transcript clears them and triggers a fresh scan when V3 is active.

The panel displays two complementary model scores and the direction of each of the four component classifiers. The 0.5 threshold forces a choice for each eligible statement. The percentages are uncalibrated. The first Greek games yielded 19/24, the replication 9/16 and the later controlled test 54/120. No automatic speaker recognition is performed. A camera cut, changed speaker or unrelated soundtrack can invalidate a comparison. The separate online fact-check still sends the transcript to OpenAI if enabled.

**Ελληνικά** — Στην τοπική λειτουργία με τα ερευνητικά μοντέλα εγκατεστημένα, η προεπιλογή είναι **V3 · Συμπεριφορά**. Μπορείτε να αλλάξετε μοντέλο και κατά την αναπαραγωγή. Οι τρεις πρώτες κατάλληλες δηλώσεις αποτελούν την αναφορά. Με την **Αλλαγή αναφοράς** διαλέξτε τρία προηγούμενα τμήματα του ίδιου ομιλητή. Πατήστε μια γραμμή για αναπαραγωγή. Το V3 δεν αναγνωρίζει αυτόματα ομιλητές. Οι ενδείξεις αφορούν ετικέτες παιχνιδιού και δεν αποδεικνύουν αν κάποιος λέει ψέματα.

V3 uses the original four-channel weights rebuilt from the controlled sample. Live inputs differ from the research windows. The local worker receives the video bytes on loopback, writes a private temporary file during scanning and removes it on exit. It samples the face at up to 15 Hz and posture at up to 3 Hz. It approximates the earlier 6 Hz tracking check on the sampled frames and looks for eight matches with voiced audio. It skips incomplete captions, clips over eight seconds per caption, multiple detected faces, insufficient overlap and nearly still face regions. The motion check looks for at least three frame changes inside the first face region. This heuristic can reject quiet recordings and cannot establish who is speaking. Missing shoulder measurements use the original imputation rule. No frame coordinates enter exports.

Worker development uses Python 3.12 in `.local/v2/env`, the [pinned packages](workers/requirements.txt), and a sibling checkout named `interview-scope-research`. V3 reads the [MediaPipe pose model](https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/1/pose_landmarker_lite.task) from `.local/v2/pose.task`. The SHA-256 checksum is `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`. Its fitted parameters live in `.local/behavior/v3.npz`. The optional `scope_behavior.py --prepare` step requires private training tables and two validation sets. The app never trains on user clips.

## Statement comparisons in the player

The version beside Interview Scope identifies the Mac launcher. The player badge shows the active scoring formula. Click it to jump to the comparison, then click a timestamp to replay a statement. Both imports and local files use the same local worker. Automatic fact-checking and Astra have separate sharing and billing settings.

The game mode defaults to **V7 · Duration and words** (the frozen speech study's `v7_size` control). It uses duration and word count, both directly and relative to the three reference segments. It needs no answer key. In the latest games on previously unseen players, it led the tested models in both languages. It got 8/26 English rounds and 11/28 Portuguese rounds right, compared with 4/26 and 8/28 for V8. Chance averages one in three. Its earlier results were 9/40 and 10/21. The default was chosen after seeing these results. Neither a stable advantage nor accuracy on automatic transcripts or Greek interviews has been established.

The game assumes one speaker and one designated false statement per trio. Automatic grouping uses three reference captions followed by groups of three later captions. Each must have a measurable voice and countable words within eight seconds. Check the grouping with **Choose segments**. There is no automatic speaker identification. The bars represent relative weights for the three game choices. They cannot establish whether someone is lying.

Under **Formula**, V7 speech uses voice, language patterns and length. V5 uses voice and language patterns. Only these two modes use a labelled reference. Stripes span the three possible reference keys. Choose A, B or C only when you know the answer. Switching models clears the key and updates the player and report. Transcript edits reset the model and grouping. The JSON report identifies the active method, includes its reference settings and shares, and keeps the honesty result inconclusive.

**Ελληνικά** — Πατήστε την ένδειξη μοντέλου στο βίντεο για τη σύγκριση. Το **V7 · Διάρκεια και λέξεις** υπολογίζει τη διάρκεια και το πλήθος λέξεων σε σχέση με τις τρεις πρώτες δηλώσεις. Στην τελευταία δοκιμή πέτυχε 8/26 στα αγγλικά και 11/28 στα πορτογαλικά. Η τυχαία επιλογή πετυχαίνει κατά μέσο όρο μία στις τρεις. Η ακρίβεια σε ελληνικές συνεντεύξεις παραμένει άγνωστη.

Με την **Επιλογή τμημάτων** ελέγξτε ότι οι έξι δηλώσεις είναι του ίδιου ατόμου. Το παιχνίδι προϋποθέτει μία ψευδή δήλωση ανά τριάδα. Τα ποσοστά δείχνουν το σχετικό βάρος κάθε επιλογής στο παιχνίδι. Δεν δείχνουν αν κάποιος λέει ψέματα. Στο **Μοντέλο** υπάρχουν επίσης οι εκδόσεις ομιλίας V7 και V5. Μόνο σε αυτές επιλέγετε τη γνωστή ψευδή δήλωση αναφοράς. Αν δεν τη γνωρίζετε, οι ρίγες δείχνουν το εύρος για τις τρεις πιθανές απαντήσεις.

The game worker uses the separate local parameter file `.local/speech-model/params.npz`. Rebuilding it with `scope_rank.py --prepare` requires private controlled training and validation features. The app does not ship these files. The [screenshot test](tests/screenshots.mjs) uses synthetic data and works independently of the Python workers.
