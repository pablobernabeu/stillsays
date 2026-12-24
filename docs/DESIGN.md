# StillSays: design

StillSays compares a document with its translation, or with a rewritten version in the same language, and points to the places where the meaning may have changed. It runs in the browser, and nothing is uploaded. This document describes version 0.1.1 of the site, which carries version 0.2.0 of the checks.

## Intended users

StillSays is for people who have to send out a version that they cannot fully check. They include staff in councils, clinics, schools and charities who commission translated letters, leaflets and guidance, and research teams with translated information sheets. They also include anybody who asks a colleague or a chatbot to simplify or polish a text. Many of them work in offices where a document may not be sent to an online service, so the comparison has to happen on their own computer.

A general chatbot can do part of this job, and in a small blind test it pointed to more errors than StillSays, including wrong words. It also pointed to something in most of the pairs that held no error, and it has to receive the text. StillSays is meant for texts that may not leave the office, and for a check that gives the same answer every time, with published error rates. 'Comparison with a general chatbot' in `docs/EVIDENCE.md` gives the figures.

## The promise, and its limits

The page answers 'where should I look?'. It never answers 'is this right?'.

1. It shows no score, no pass mark, no green tick and no word such as 'safe', 'correct' or 'verified'.
2. When nothing is found, it says: 'Nothing found by these checks. This does not mean that the translation is right.' Beneath that, as beneath any list of findings, it says that the checks look only at figures, dates, links, negatives and missing passages. In translations, it adds that the checks pointed to only about 1 in 4 of the serious errors that professional annotators had marked and that involved a figure, a date, a negative or something left out. The sheet of questions says the same. Where the release rule left a finding out, the page does not say that nothing was found. It says that the checks found nothing certain enough to show, and that findings of a less certain kind were left out.
3. The share of errors that a check missed in tests appears beside the results, for the language in use.
4. It says plainly, on the results and on the sheet of questions, that wherever a mistake could harm somebody, as in health information for patients, a qualified translator who did not make the translation should check it, whatever the page shows.
5. It does not judge fluency, tone, names or wrong word choice, and says so.
6. Each finding is worded as something to ask a speaker of the language or the author of the rewrite.

## Two jobs

In a translation, one side is in English and the other in one of 31 other languages, in either direction. In a rewrite, both sides are in English: an original, and a version of it that was simplified, shortened or polished. The rewrite checks read English only.

## The checks of version 0.2.0

Most checks work by rule, run as soon as two texts are compared and need no download. They read numbers in local digits, with decimal and thousand marks, fractions and scale words (million, lakh, crore), and with their units, currencies, percentages and signs. Telephone numbers are compared digit by digit, and so are the letters of postcodes and references. They read clock times and dates, with the names of months in English and fourteen other languages. In English and twelve of those, they also read weekdays and limits such as 'at least' and 'at most' or 'before' and 'after'. They compare web and email addresses, and negatives in the eleven languages whose word lists for them have been tested. In rewrites they also compare words of obligation (must, should, may, will, can). A number that labels a clause or a list item is not compared. Passages are paired by position, length and shared anchors, and a paragraph without a partner is reported.

A second layer is optional and starts with one button. A small translation model turns the other side back into English on the device, downloading 15 to 38 MB once for each language. It gives a readable English version beside each passage, finds missing and added sentences by matching the two English texts, and compares negatives in English. The engine is the one behind Firefox Translations, and 26 languages have a model.

A finding is strong when both sides disagree on the same fact, for instance when one number is missing and another has appeared. It is weak when something is only missing or only added, or when a likely conversion between units explains the difference. Strong findings can be main findings, and weak ones are at most hints, which the page keeps in a separate group below the main findings. The group of hints about a lost or added 'not' opens at first, and so do the other hints when nothing else was found. A missing passage of a few words without a figure, a link or a negative, such as a greeting, a sign-off, a title or a label, never gives a main finding.

Three warnings about the two texts as a whole come before any single place. The first says that the two versions are identical. The second says that one of them stops early, because nothing in it corresponds to the end of the other. The third says that so little corresponds that the two texts may not belong together.

## Release rule, fixed before the final evaluation

The strong findings of a check are shown as main findings for a language only if, on correct text, they come to no more than one needless flag in 40 sentences, the length of a two-page letter. Up to three, they are shown as hints. Above that, the check is left out for that language. The hints of a check are left out when they alone come to more than three in 40 sentences, and the page then names them under 'Not checked here' whenever the check ran in that language. A language is offered for a check only when at least 100 planted errors were tested, unless the page labels the figure as a small test.

From version 0.2.0 of the checks, the rule is applied to text that was read only once, after the rules had been frozen, wherever a language has such text. That text is WMT24++ and the invented letters for Spanish, French, Polish, Arabic, Hindi and Urdu, and the heavier rewrites for English rewrites. For the other 21 languages it is applied to the final split, which version 0.1.0 had read before, and the page says so. On the untouched text, the negation check by word lists became a hint in French, Polish and Hindi and is left out in Arabic, where a lost 'not' is now looked for only in the English version. `docs/EVIDENCE.md` gives every decision and the uses of each text.

## Evidence

The tool is tested like a diagnostic test. Known errors are planted one at a time in correct text. For each language and kind of error, the published tables give how many were caught, how often correct text was flagged and how many cases were tested, with 95% Wilson intervals. The rules were written on one part of the texts and evaluated on others.

| Source | Use | Licence |
|---|---|---|
| NTREX-128 | News sentences in 128 languages, with document boundaries. Development, and rows 901 to 1000 in the final split | CC BY-SA 4.0 |
| TICO-19 | Public health sentences in 36 languages. Development | CC0 |
| FLORES-200 | Sentences from web articles in some 200 languages. Final split, read with versions 0.1.0 and 0.2.0 | CC BY-SA 4.0 |
| WMT24++ | News, social media posts, speech transcripts and literary prose, translated by people. Read once, to test version 0.2.0 | Apache-2.0 |
| GOV.UK guidance | 40 passages in English, the originals of the rewrites | Open Government Licence v3.0 |
| Invented letters | 48 letters and leaflets with translations into six languages, written by Claude Sonnet 5.5 on 17 December 2026 at medium effort. Read once, like WMT24++ | MIT |
| Light and heavier rewrites | 319 rewrites of the GOV.UK passages, made by Claude Haiku 5.5 and Claude Sonnet 5.5 at low effort, the light ones on 16 December 2026 and the heavier ones on 17 December 2026. 119 light rewrites are in the final split, and 120 heavier ones were read once | Open Government Licence v3.0 |
| Published GOV.UK leaflets | 224 pairs of an English GOV.UK leaflet or guide and its published translation, in 25 languages. Read once, on 20 December 2026, after version 0.2.0 had been frozen. They do not decide the display | Open Government Licence v3.0 |
| WMT24 MQM and Bio-MQM | Machine and human translations into Spanish, French, Italian and Portuguese whose errors professional annotators had marked. Read once, on 19 December 2026, after version 0.2.0 had been frozen, and kept as counts only | Apache-2.0 |

The corpora and the leaflets are downloaded into an ignored cache folder when the test runs, and checked against pinned checksums. The repository holds only quotations from them, and the README of each data folder states the licence of every file. The instructions given to the language models are in `bench/data/PROMPTS.md`.

A language model, Claude Opus 5.5, judged blind whether the findings on correct text pointed to a difference that could mislead a reader, to a harmless one or to none. It judged the findings on the untouched texts and the light rewrites, a random sample of 150 main findings on the final split and, on 20 December 2026, every finding on the untouched pairs of published leaflets. No person has checked its verdicts. A small blind comparison with a general chatbot used 60 short pairs from the final split. Both are reported in `docs/EVIDENCE.md`.

## Architecture

The code falls into seven folders, and the first five have a fixed rule about what they may import.

| Folder | Contents | May import |
|---|---|---|
| `src/engine/` | Pure TypeScript: segments, facts, alignment, comparison and the word lists. No browser or Node interfaces. | Nothing outside the folder |
| `src/readers/` | Word files and plain text to `DocumentInput`. No dependencies: the browser's own decompression reads the file. | `engine/types.ts` |
| `src/translate/` | Worker and client for the translation engine, with pinned and checked model files. | `engine/types.ts` |
| `src/app/` | The pages, the worker that reads and compares, and the offline copy. All wording that depends on the documents sits in `messages.ts`. | All of the above |
| `bench/` | The evaluation. Writes `public/evidence.json` and the tables of `docs/EVIDENCE.md`. | `engine/`, `translate/` |
| `scripts/` | Build, local server, download and locking of models. | |
| `test/`, `e2e/` | Unit tests run by `node --test`, and browser tests with Playwright and axe. | |

- TypeScript throughout, run directly by Node for tests and scripts, bundled with esbuild for the browser. No framework and no run-time dependency.
- Relative imports carry the `.ts` extension. Only syntax that Node can strip is used (no enums, namespaces or parameter properties).
- Reading a file and comparing two texts happen in a worker (`src/app/background.ts`), so that a long document cannot freeze the page. A file may be up to 20 MB, a text up to 2 million characters or 50,000 paragraphs, and a comparison up to 3,000 sentences on each side, which takes about four seconds.
- The translation runs in a second worker (`src/translate/worker.ts`), which receives every file from the page and fetches nothing but the engine's script. Only one model is loaded at a time, since two would need twice the memory.
- A content security policy allows connections to the site itself only, so the privacy claim can be tested by anybody.
- Fonts and models are served from the site. Models are fetched at deployment from Mozilla's public store, checked against the SHA-256 sums pinned in `models.lock.json` and never committed.
- The site stores nothing in the browser until the visitor asks for something that needs it, and everything it then stores is strictly necessary for a service that the visitor requested. Strictly necessary storage needs no consent. Paragraph 4 of Schedule A1 to the Privacy and Electronic Communications (EC Directive) Regulations 2003, in force since 5 February 2026, exempts it from the ban in regulation 6(1).
- A service worker keeps a copy of the site so that it works without a connection, but only after the visitor asks for one with a button on the About page. The page then registers the worker at `service-worker.js?kept=1`, a query that GitHub Pages ignores when it serves the file. Another button on the About page unregisters the worker and deletes every cache whose name begins with `stillsays-site-`. Each build has its own cache, and a new version waits until every open page is closed or the visitor asks for it.
- A tab that the worker serves keeps the worker alive after the copy is removed. If the visitor asks for the copy again, in that tab or in another, the browser brings back the same worker. It does not install the worker again, and installing is the step that fetches the files. Nor does it look for a newer version of the script. The page therefore looks for a newer version itself and then asks the newest worker to make its copy again if the copy is missing. The worker counts its copy as kept only when it holds the site's first page, so it also fills a copy that the browser left empty by stopping the worker half-way. A newer version that waits behind a worker whose copy was removed takes over as soon as its own copy is complete. Without its copy, the older worker fetches every file from the server, which already holds the newer version. After the take-over, the open pages receive the same files as before, now from the newer version's copy, so they open without a connection again. A worker of version 0.1.1 does not know the request and never answers. Unless the server cannot be reached, the newer version replaces it before the page asks.
- The page waits at most two minutes for the copy, from the visitor's request to the worker's answer, the install of a new worker included. After that, it removes the copy and asks the visitor to close the site's other tabs, reload the page and try again. Where the limit passes during an install, the browser unregisters the worker only once the install has ended. The page therefore reports at once and deletes the copy's files after the browser has unregistered the worker. A later request in the same tab waits for that removal, within its own two minutes, so that the removal cannot take the copy that the request makes. The page may remove the copy while the worker is still making it, once the page has stopped waiting, and so may 'Remove the copy' in another tab. The worker therefore makes its cache before it fetches anything. The removal then deletes the cache together with every file written to it afterwards, and the worker finds the copy missing and says so. A worker cannot see its registration being removed, so the page checks that the registration still stands once the worker has answered. Where it is gone, the page says that the copy was removed while it was being made, probably in another tab, and does not blame the connection.
- A page that opens reports the copy as kept, and offers to remove it, only where the worker's registration stands and a copy of the site's files holds the site's first page. The worker counts its own copy in the same way. The check opens no cache, since opening one would make it, and a cache of version 0.1.0 does not count. The browser may have stopped the worker while it made its copy, and the page that asked may have been closed before its limit, which leaves the registration with an empty cache. The page then offers to keep the copy and leaves the worker to that request, which makes the copy whole or removes it. The page cannot tell such a worker from one that is making the copy for another tab at that moment. Removing that one would take the copy that the other tab is about to report as kept. Meanwhile, the worker costs nothing, since without its copy it fetches every file from the server.
- Where the browser refuses to unregister the worker, 'Remove the copy' still deletes the copy's files, so that the worker fetches every file from the server. The page then says that the copy could not be removed.
- Two cases can still leave a copy of the site's files that no worker serves. A request that reaches the worker more than two minutes after the visitor asked, once the page has stopped waiting and removed the worker, makes a whole copy. So does an install still under way at the limit in a tab that is closed before the install ends, since the browser then unregisters the worker but no page deletes the copy's files. Such a copy is never served. The next request to keep the copy makes it the copy again or deletes it, and 'Remove the copy', in a tab that still offers it, deletes it.
- Version 0.1.0 registered the worker at the bare address, `service-worker.js`, on every visit and without asking. When the browser updates such a worker, the current script finds itself at that address and removes the copy. It stores nothing and handles no request, so pages come from the network. Like any new version, it waits until the pages of version 0.1.0 that the old worker serves are closed, or until the visitor accepts the newer version in the note that such a page shows. Taking over sooner would leave an open page of version 0.1.0 to load files of the current version, and the button in its note would do nothing. Once active, the worker deletes the caches of the two builds that version 0.1.0 deployed, `stillsays-site-ef51252b34fe` and `stillsays-site-8b4cfcc00b04`, and unregisters. It deletes them by name, because the other sites at pablobernabeu.github.io share this storage, and listing it would read the names of their caches. It never reloads a page, since an open page may hold the visitor's texts. A page that the old worker does not serve, as after a reload that bypasses it, removes the copy itself. A page that finds no worker at all deletes the same two caches, because a worker of version 0.1.0 that still serves a page in another tab opens its cache again, empty, once the copy has been removed. The models are never touched. The browser tests build version 0.1.0 from its tag and follow a visitor through the upgrade.
- The page remembers only the theme and the last tab, and only once the visitor has chosen them. They are kept in `sessionStorage`, so they last until the browser tab is closed. The keys that version 0.1.0 left in `localStorage` are removed when a page opens. Nothing about a document is stored.
- The translator keeps a model once a translation has been asked for. When the page offers a translation, the translator looks for a stored model without creating the cache that would hold one. Version 0.1.0 created that cache, which stayed empty, and a page now deletes the cache when it holds no file. A download opens the cache again before each write. Otherwise, a page opened in another tab during the first download, which finds the cache still empty and deletes it, would lose the model.
- Page language is British English.

## Look

The sister documentation sites share a palette and typefaces, and StillSays uses them: ink `#0E2233`, teal `#0F6E6E` (light `#5BC7C7`), amber `#E8A33D`, paper `#FBFAF6` and dark paper `#0B1B29`. The passages of the documents and the headings are set in Spectral, the page in Inter and figures in JetBrains Mono. Scripts that these typefaces do not cover, such as Arabic, Devanagari and Ethiopic, use the fonts of the system. There are light and dark themes.

The signature is a thread. Two passages sit side by side and a thin line joins each fact to its counterpart. Where the fact has changed, the line is amber and broken. The opening view shows this on an example before the visitor does anything.

Accessibility target: WCAG 2.2 AA. Everything works by keyboard and screen reader, the thread is decorative and repeated in words, right-to-left passages are set correctly, and colour never carries meaning alone.

## Continuity

The site is a set of static files on GitHub Pages, with no server, database, account or paid service. If its author stops, the site keeps working as it is without upkeep, and anybody can serve a copy of the built site from another host. The models are copied into the site at deployment and pinned by checksum, so the published site does not depend on Mozilla's store. A new build does, and if Mozilla moves or replaces the files, the build stops at the checksum check. That is the first thing likely to break. Later, GitHub will retire the pinned versions of its actions and of Node that the workflow uses. The word lists and the published figures describe version 0.2.0 of the checks and would stay as they are.

## Left out of the first version

The first version does not read scanned files, PDF files or the headers and footers of Word files. It does not compare layout or names, and it does not correct errors. Words of obligation are compared in rewrites only, not across languages. There are no accounts, no analytics and no server.

Somali, Punjabi, Pashto, Tigrinya and Kurdish (Sorani) have no usable small model. Only the checks of numbers, dates, times and links are offered for them, and the page says so. Czech, Dutch, German and Greek have a model but have not been tested, so every finding in them is shown as a hint.

## Faults to mend in the next version of the checks

Version 0.2.0 stays as it was frozen on 17 December 2026, so the faults found since then are listed here for the next version, each with the evidence that showed it.

The number check reads a decimal written with a raised dot, as in '13·4 per cent', as the two figures 13 and 4. Medical journals in the house style of The Lancet write decimals this way, and leaflets that quote them may do so too. On Bio-MQM, 146 of the 267 main findings stood in such sentences, and only 7 of them fell on an error that the annotators had marked (`docs/EVIDENCE.md`). `test/engine/next-version.test.ts` pins the fault down as it stands. The next version should read '13·4' as one figure, equal to '13.4' and '13,4', and the texts on which its rules are written and tested should include decimals of this kind.

The Arabic word list for negation reads 'قط' ('ever') inside 'فقط' ('only'). Thirteen of the findings that the blind judge saw on 17 December 2026, ten of them on WMT24++, came from it, and all of them were false (`docs/EVIDENCE.md`). The check by word lists is left out in Arabic, so the fault does not reach the page.

The release rule should only ever demote a check. In version 0.2.0, the rule is applied to the untouched texts of a language where it has them, and to the final split otherwise. The published GOV.UK leaflets were read after the display had been set, and they do not decide it. On those leaflets, two readings went over the limit of one main finding in 40 sentences that the rule sets. Ukrainian, by rules alone, came to 1.19 main findings in 40 sentences, 31 of its 33 from the negation check, which alone came to 1.12. Spanish with the English version came to 1.03, all 13 from the negation check (`docs/EVIDENCE.md`). In the next version, each check should be shown at the most cautious level that any untouched source supports. A source read later could then move a check from the main findings to the hints, or leave it out, but never move it up.

In Bulgarian, Lithuanian, Hungarian, Russian, Albanian and Kurdish (Sorani), the checks read the names of months from the browser's own calendar data and can find a changed month (`docs/EVIDENCE.md`). The page nevertheless lists names of months as not checked in these six languages. Its list of what is checked in each language should follow what the checks read.
