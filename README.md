# Interview Scope

Review a video in Greek or English. Paste an X or YouTube link, or open a file. Jump from a claim to the exact words, replay the surrounding audio, and export the transcript or a review with sources.

**This is the Mac app and web player.** The [research repository](https://github.com/spirosrap/interview-scope-research) contains the experiments and accuracy results. [Οδηγίες στα ελληνικά](MAC.md#έναρξη) · [Mac installation](MAC.md#installation) · [Screenshots](#screenshots)

**[Try 15 archive clips](benchmark/README.md)** · Watch the originals without a key. Score 12 statements from six speakers, including Nixon and Clinton, then explore three extra clips.

![Greek player with a waveform, captions, pitch gauge and two replayable excerpts in Astra](docs/screenshots/player-el.png)

*These screenshots use generated sound, fictional captions and simulated responses. The percentages illustrate the interface. No person was evaluated.*

## What Astra can tell you

With an API key configured, **GPT-6.3 Astra** opens by default. It gives a tentative percentage for each clearly audible factual statement, including a short answer on its own. Click the Astra badge to find the current statement. Click a timestamp to replay the exact words and read why Astra chose that number.

**50% means undecided.** The percentage expresses Astra’s uncalibrated estimate of deliberate falsehood. A low estimate cannot establish honesty. Facial expressions, identity and external fact-checks are excluded from the estimate. If no statement can be matched reliably, the app leaves the percentage blank. The overall verdict remains inconclusive.

In a [12-clip test](https://github.com/spirosrap/interview-scope-research/blob/main/ASTRA_ESTIMATE.md), all 12 target answers received percentages. Six were neutral and six were below 50%. None of the six contradicted statements scored above 50%. This version improves the availability of estimates. The test provides no evidence that it can reliably detect lies.

### Compare two game answers with Astra V3

Open a review and expand **Astra V3 · Compare two game answers** below the player. Use **On device** for the initial review if you want to send only selected excerpts. Choose four chronological clips of one player. Mark which of the first two examples was false in the game. The two later statements must include exactly one designated false answer. Check each cut with Play. Exclude the reveal itself.

**Compare High and V3** makes two paid High requests, reversing the targets for the second. Both columns show the relative weight on A. Expand each order to inspect the quotes, explanation, usage and local adjustment. The [pilot](https://github.com/spirosrap/interview-scope-research/blob/main/ASTRA_V3.md) found no increase in correct decisions. The paired experiment is separate from the local V3 model and individual interview estimates.

### Optional Astra V2 review

On the upload screen, choose **GPT-6.3 Astra → Review method → Astra V2 · Experimental**. One upload uses up to four paid model requests. Astra transcribes the clip, gives two independent readings of the words, then weighs both arguments. Open a statement to see the reasoning, a detail to check and an alternative explanation. Expressions and vocal delivery are for replay only. Web fact-checking remains separate.

Standard stays selected by default. In the [paired game pilot](https://github.com/spirosrap/interview-scope-research/blob/main/ASTRA_V2.md) at High, V2 decided two of 12 new pairs and got one right. The earlier combined benchmark decided ten and got seven right. The app reviews individual claims without a known false answer. The game results cannot validate those percentages.

### Reasoning and API usage

Choose **Astra reasoning** before sending a video. The app remembers Low, Medium, High, Extra high or Max on this device. Medium is the default. Max can take several minutes and use substantially more tokens. Increasing effort cannot supply evidence missing from the clip.

Open **Astra usage** under the player or in an archive review to check the model, reported effort and token counts. The total includes input and output. Cached tokens are part of input, and reasoning tokens are part of output. When available, the panel shows the number of frames returned across video reads, including repeats, and whether audio came back. No score can still cost tokens. An unavailable count is shown as a dash.

The JSON report includes these figures in `astraAssessment.usage`. Web fact-checks run separately. For charges and any included usage, check [your organization’s API analytics](https://platform.openai.com/settings/organization/analytics/usage). Check your [organization's data-sharing preferences](https://platform.openai.com/settings/organization/data-controls/sharing) before uploading sensitive material.

## Quick start

Use Node.js 22.18 or later and a browser with WebGL. The Mac launcher expects the checkout at the path below. Use a new directory for a fresh install.

```sh
git clone https://github.com/spirosrap/interview-scope.git "$HOME/Projects/InterviewScope"
cd "$HOME/Projects/InterviewScope"
npm ci
npm run dev
```

Open [127.0.0.1:5173](http://127.0.0.1:5173). The first install retrieves the face and English speech models and verifies their checksums. For a quick offline review, choose a local MP4, select **On device**, choose **English** for the fallback speech model and turn off automatic fact-checking.

- [Set up the Mac launcher, Greek Whisper transcription and link imports](MAC.md#installation). The local Whisper installer and link tools are separate from `npm ci`.
- To enable Astra or source checks, copy `.env.example` to `.env` if the file does not exist, add your own `OPENAI_API_KEY` locally and restart. Astra requires access to `gpt-6.3-astra` with video support. A configured key alone cannot confirm access or available credits.
- Choose a clip up to five minutes and 100 MiB. Astra accepts MP4 and WebM. Local MOV playback depends on codec support. For a link, choose a start time and length. Use only material you have permission to process or share.

## Try the archive test

After starting the app, choose **Try the archive test** or open [the archive on the development server](http://127.0.0.1:5173/#archive). Record a call before revealing the sources. The scorecard saves choices in your browser, separates abstentions from mistakes and supports CSV export. With [link tools](MAC.md#installation), load individual excerpts without spending API credits. The optional Astra button sends only the selected recording with sound for a paid review. Automatic web checks stay off in the archive.

[Clip list, scoring and sources](benchmark/README.md) · [Machine-readable catalog](benchmark/clips.json)

![Archive test showing the 12 scored excerpts and a blank scorecard](docs/screenshots/archive-en.png)

## What leaves your device

| Action | Data sent | Cost |
| --- | --- | --- |
| Open a local file with **On device** and online checks off | Audio and video stay on your computer. | No API usage |
| Import a public link | The local importer contacts the video platform. It uses temporary files and does not read browser cookies. | No AI API usage for importing |
| Select **Analyze with Astra** | The server sends the clip including audio and the optional question to OpenAI. It requests file deletion after analysis and sets a one-hour file expiry. | Paid API request |
| Enable **Automatic fact-check** | The transcript goes to OpenAI for web searches covering up to five claims. This switch is independent of Astra. | Separate paid API usage |

When a key is configured, automatic checks start enabled unless you previously switched them off. Check both settings before starting. Keep the server on loopback. Other local processes may reach it. The app has no user authentication or spending limit.

## Screenshots

| Ελληνικά · Open a local clip | English · Choose an excerpt from a link |
| --- | --- |
| ![Greek upload screen with Astra selected](docs/screenshots/start-el.png) | ![English link import with a start offset and duration](docs/screenshots/import-en.png) |

### Replay the evidence

The first example links two quotes. The second uses one statement and shows a neutral 50%. Correcting the transcript clears the estimates without making another upload.

![Astra statement estimates in Greek with a linked quote and a neutral single-statement estimate](docs/screenshots/astra-el.png)

### Check public claims

Click a timestamp to hear the claim, or open a source to inspect it. Save subtitles as SRT and the report as JSON. Both can contain sensitive information.

![Greek claim checks showing two example astronomy statements and links to sources](docs/screenshots/checks-el.png)

<details>
<summary>Optional local experiments · V3, V5 and V7</summary>

These run only in **On device** mode with the corresponding research assets installed. Astra runs independently. The public checkout includes the worker code and UI. It excludes private recordings, feature tables and fitted parameters, so these controls stay hidden on a fresh install.

V3 compares later statements with the same speaker’s first three usable statements. V7 is for a two-truths-and-a-lie game. Three earlier statements provide a baseline for typical duration and word count. The method ranks a second set of three. Its assumption of one false statement per round does not apply to an ordinary interview.

![Local V3 panel with fictional Greek captions and simulated game scores](docs/screenshots/v3-el.png)

[How the local models work](MAC.md#v3-for-individual-statements) · [Results on later speakers](https://github.com/spirosrap/interview-scope-research/blob/main/V3_FOLLOWUP.md)

</details>

## Development

`npm test` runs the local tests. Model-specific tests skip when private assets are absent. Use `npm run build` followed by `npm start` to serve a production build.

With the app running locally, FFmpeg and a compatible Chromium browser installed, regenerate the examples with the following commands. Set `BROWSER` to a local Chromium executable if needed. The screenshot script intercepts all analysis calls, generates a temporary test clip and blocks external requests.

```sh
npx playwright install chromium
APP=http://127.0.0.1:5173 node tests/screenshots.mjs
```

## Credits and license

This edition builds on [jimclydegm’s Interview Scope](https://github.com/jimclydegm/LieDetectorAstra6.3), inspired by [Kōda’s demo](https://x.com/aimikoda/status/2131560823101546625). It adds a Swift WebKit launcher, bilingual controls, link imports, local transcription, source checks, statement review and optional research workers. The code is available under [Apache 2.0](LICENSE). See [NOTICE](NOTICE) for changes and attribution.

The player uses MediaPipe, Pitchy, Vosk, Lucide, Inter and IBM Plex Mono. Optional components include whisper.cpp, yt-dlp, FFmpeg and Deno. Third-party models, tools, libraries and fonts retain their respective licenses.
