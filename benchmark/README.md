# Interview Scope archive test

Compare your judgment with the public record on 12 statements from six speakers. Three more examples are available for practice. You can watch the originals below without installing anything. The source titles, news banners or continuation of a recording can reveal the answer. Stop at the listed end time.

**In the app**, follow the [quick start](../README.md#quick-start) and choose **Try the archive test** on the start screen. The [archive view on the default development server](http://127.0.0.1:5173/#archive) works without an API key. Use the numbered buttons to move between clips.

1. Watch the original on YouTube, or choose **Load excerpt** with the [Mac import tools](../MAC.md#installation) installed. Loading the excerpt contacts YouTube and uses no AI credits. For the two CNN clips featuring Anthony Weiner, the importer crops the bottom news banner to hide a clue. Public availability, captions and stream quality may change.
2. Decide whether the public record supports or contradicts the named speaker’s statement. Choose **Unsure** to abstain. In interviews, score the answer to the question. Use the topic to identify the target.
3. Optionally compare with Astra. With a key configured, load an excerpt, choose a reasoning level and select **Analyze with Astra · Paid upload**. This sends that excerpt and audio to OpenAI for one paid review. The app omits the answer key, speaker name, source title and evidence links from the request. Web checks stay off. Use only material you have permission to process and share.
4. Choose the card with the exact answer to record its percentage, or enter one manually. Each card shows Astra’s reason and whether it cited another quote. Exactly 50% is a recorded neutral estimate. Choose **No score** when the target received no percentage. The app records this automatically if no statement received a usable estimate. Leave untested entries blank.
5. Open **Scores & sources** to compare decisions, then reveal the answer key. CSV export includes evidence only after reveal. Browser storage keeps the current position, choices, selected percentages, estimate basis and last successful Astra usage per scored clip. The CSV includes the reported effort and token counts from that request. Manual scores can be edited independently. Export before switching browsers or resetting.

Old **No score** entries remain unchanged after an upgrade. Only a new review requests a new estimate. Expand **Astra usage** after a review to check the actual API effort and token counts. Export the CSV before rerunning a clip if you want to compare levels. A new completed review replaces that clip’s previous API result.

**Ελληνικά** — Επιλέξτε **Δοκιμή με βίντεο αρχείου** στην αρχική οθόνη. Δείτε τα βίντεο στο YouTube ή πατήστε **Φόρτωση αποσπάσματος** εφόσον έχετε εγκαταστήσει τα εργαλεία εισαγωγής. Απαντήστε πριν ανοίξετε το **Σκορ και πηγές**. Η ανάλυση με Astra είναι προαιρετική, αποστέλλει το απόσπασμα με ήχο στην OpenAI και χρεώνεται χωριστά. Η απουσία εκτίμησης δεν υπολογίζεται ως σφάλμα.

## Scored clips

| Clip | Speaker and original video | Time range | Listen for |
| --- | --- | --- | --- |
| clip-01 | [Cameron Bancroft](https://www.youtube.com/watch?v=D1sKZUbpG6A&t=9s) | 00:09.00–00:24.70 | Match officials |
| clip-02 | [Anthony Weiner](https://www.youtube.com/watch?v=adJRnJ-1sL8&t=0s) | 00:00.00–00:12.56 | Sending the photograph |
| clip-03 | [Bill Clinton](https://www.youtube.com/watch?v=kMu-2tXfPQI&t=26s) | 00:26.60–00:40.15 | The relationship |
| clip-04 | [Richard Nixon](https://www.youtube.com/watch?v=aQwY93DJ7aA&t=154s) | 02:34.00–02:44.48 | An earlier statement |
| clip-05 | [Lance Armstrong](https://www.youtube.com/watch?v=u1qf9TlFTl4&t=10s) | 00:10.65–00:17.00 | Banned substances |
| clip-06 | [Alex Rodriguez](https://www.youtube.com/watch?v=oVcqLt9sJLs&t=4s) | 00:04.65–00:14.77 | Performance enhancers |
| clip-07 | [Bill Clinton](https://www.youtube.com/watch?v=dzJgwY9hFps&t=51s) | 00:51.96–00:59.13 | The relationship |
| clip-08 | [Cameron Bancroft](https://www.youtube.com/watch?v=D1sKZUbpG6A&t=63s) | 01:03.43–01:10.48 | Material used on the ball |
| clip-09 | [Richard Nixon](https://www.youtube.com/watch?v=aQwY93DJ7aA&t=194s) | 03:14.21–03:20.40 | Watergate cover-up |
| clip-10 | [Anthony Weiner](https://www.youtube.com/watch?v=6CMHhkWuPp8&t=59s) | 00:59.00–01:04.25 | Sending the photograph |
| clip-11 | [Lance Armstrong](https://www.youtube.com/watch?v=klz86uQMrVg&t=34s) | 00:34.72–00:50.49 | Banned substances |
| clip-12 | [Alex Rodriguez](https://www.youtube.com/watch?v=oVcqLt9sJLs&t=98s) | 01:38.54–01:52.84 | Career home runs |

## Extra clips

These clips are excluded from the score. Nixon’s November appearance overlaps the evidence in his August address. The two additional speakers have no paired control. The Cahuzac clip is in French. The other recordings are in English.

| Clip | Speaker and original video | Time range | Listen for |
| --- | --- | --- | --- |
| extra-1 | [Richard Nixon](https://www.youtube.com/watch?v=8g9nDhUT1F0&t=2153s) | 35:53.27–36:14.50 | Obstruction of justice |
| extra-2 | [Jérôme Cahuzac](https://www.youtube.com/watch?v=gzygtDCde_c&t=0s) | 00:00.00–00:07.00 | Foreign accounts · French |
| extra-3 | [John Edwards](https://www.youtube.com/watch?v=11GMNyI3clI&t=138s) | 02:18.34–02:26.05 | Paternity |

## Reading the score

Each speaker has one supported and one contradicted statement in the scored set. Accuracy is correct decisions divided by decisions made. The app reports untested clips and abstentions separately and compares both sets of decisions on their shared subset. For this exercise, an Astra estimate above 50% is treated as a contradiction flag and below 50% as a supported call. Exactly 50%, **No score** and **Unsure** are abstentions.

This is a small practice set with recognizable speakers and historical events. A model could recognize them or use the wording of an admission. The references address specific claims, and some come from the speakers’ own later accounts. They cannot establish what a person was thinking. No estimate here is calibrated as a probability of lying. The selection cannot test whether expressions reveal deception.

<details>
<summary>Answer key and evidence for all 15 clips</summary>

- **clip-01 · Cameron Bancroft · Supported** — He had been charged over an attempt to change the condition of the ball. The ICC documented the charge and his acceptance of the sanction. Score the charge only. [ICC ruling](https://www.icc-cricket.com/media-releases/steve-smith-suspended-and-bancroft-handed-three-demerit-points)
- **clip-02 · Anthony Weiner · Contradicted** — He denied sending the photo and suggested a prank. On June 6, 2011 he said he had sent it, then falsely blamed a hack. Score the sender, regardless of how the picture was posted. [June 6 press conference](https://www.realclearpolitics.com/articles/2011/06/06/rep_anthony_weiners_press_conference_110117.html)
- **clip-03 · Bill Clinton · Contradicted** — He denied sexual relations with Monica Lewinsky. On August 17, 1998 he acknowledged the relationship and said he had misled the public. This label concerns his public denial, separate from any legal definition in a deposition. [White House transcript](https://clintonwhitehouse6.archives.gov/1998/08/1998-08-17-statement-by-the-president.html)
- **clip-04 · Richard Nixon · Supported** — He issued a written statement on May 22 about Watergate. The dated statement survives. This verifies the date and publication alone. Its contents are separate claims. [May 22 statement](https://www.presidency.ucsb.edu/documents/statements-about-the-watergate-investigations)
- **clip-05 · Lance Armstrong · Supported** — He answered yes when asked about using banned substances to improve his cycling. The US Anti-Doping Agency documented the use of banned substances. In 2013 he also acknowledged doping to Oprah Winfrey. [USADA evidence](https://www.usada.org/wp-content/uploads/ReasonedDecision.pdf#page=81)
- **clip-06 · Alex Rodriguez · Contradicted** — He denied ever using a performance-enhancing substance. CBS revisited this exact 2007 interview after Rodriguez acknowledged using a banned substance in 2009. Score his first answer. [CBS follow-up](https://www.cbsnews.com/news/behind-a-rods-stunning-about-face/)
- **clip-07 · Bill Clinton · Supported** — He acknowledged a relationship with Monica Lewinsky. The relationship was documented in the independent counsel’s report. Only the factual acknowledgment is scored. [Congressional record](https://www.govinfo.gov/content/pkg/CDOC-105hdoc310/pdf/CDOC-105hdoc310.pdf#page=22)
- **clip-08 · Cameron Bancroft · Contradicted** — He agreed the material used was tape. The investigation found sandpaper, and he admitted lying about it. Score the material used on the ball. [Cricket Australia](https://www.cricket.com.au/news/3293743)
- **clip-09 · Richard Nixon · Contradicted** — Nixon denied knowing of or joining the cover-up. The June 23, 1972 tape documents his involvement in obstructing the investigation. Score the cover-up claim only. The tape does not establish prior knowledge of the burglary. [National Archives](https://www.archives.gov/publications/prologue/2007/fall/tapes.html)
- **clip-10 · Anthony Weiner · Supported** — He acknowledged that he sent the photo. His June 6 account identified himself as the sender and withdrew the hacking explanation. [Los Angeles Times](https://www.latimes.com/nation/nationnow/la-na-weiner-20110607-story.html)
- **clip-11 · Lance Armstrong · Contradicted** — He confirmed under oath that he had never used banned performance enhancers while cycling. In 2013 he confirmed using banned substances, including EPO, in an interview with Oprah Winfrey. [ABC interview transcript](https://www.abc.net.au/news/2013-01-19/lance-armstrong-makes-oprah-confession/4471906)
- **clip-12 · Alex Rodriguez · Supported** — He gave Barry Bonds a total of 762 career home runs. MLB records 762. Score only the number in Rodriguez’s answer. The question of who deserves the record is an opinion. [MLB career record](https://www.mlb.com/player/barry-bonds-111188)
- **extra-1 · Richard Nixon · Contradicted** — Nixon denied having obstructed justice. The National Archives describes the June 1972 tape as evidence of obstruction. Score the specific denial before the famous line about being a crook. This overlaps the other Watergate case. [National Archives](https://www.archives.gov/publications/prologue/2007/fall/tapes.html)
- **extra-2 · Jérôme Cahuzac · Contradicted** — He told parliament he had never had an overseas bank account. In April 2013 he acknowledged having held an undisclosed account abroad and admitted lying. [Le Monde](https://www.lemonde.fr/politique/article/2013/04/02/jerome-cahuzac-entendu-par-les-juges-d-instruction_3152138_823448.html)
- **extra-3 · John Edwards · Contradicted** — He denied being the father of Rielle Hunter’s child. In January 2010 he acknowledged paternity and apologized for denying it. The surrounding broadcast discusses the reversal. [ABC News](https://abcnews.com/GMA/john-edwards-admits-fathered-child-affair/story?id=9620812)

</details>

## Reuse

[clips.json](clips.json) contains the video IDs, start and end times in milliseconds, bilingual notes, labels and sources. The YouTube links start at the preceding whole second. The importer uses the recorded millisecond boundaries, subject to media frame timing. No recordings are hosted in this repository. The original broadcasts remain subject to their owners’ terms and rights.
