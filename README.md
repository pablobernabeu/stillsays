# StillSays

[![Site](https://github.com/pablobernabeu/stillsays/actions/workflows/site.yml/badge.svg)](https://github.com/pablobernabeu/stillsays/actions/workflows/site.yml)

StillSays compares a document with its translation, or with a simpler rewrite of it in English, and points to the numbers, dates, times, links, negatives and passages that do not match. It runs in the browser, and nothing is uploaded.

The site is at <https://pablobernabeu.github.io/stillsays/>.

## Intended users

StillSays is for people who have to send out a version of an official letter, leaflet or piece of guidance that they cannot fully check. They may be staff in councils, clinics, schools and charities who commission translations, or anybody who has had a text put into plain English by a colleague or a chatbot. Because the comparison happens on the visitor's own computer, it can be used in offices where documents may not be sent to an online service. Each difference is worded as a question to put to a speaker of the language or to the author of the rewrite.

## Limits

StillSays does not judge whether a translation is good, and it gives no score. It looks only at figures, dates, links, negatives and missing passages, so it says nothing about names, tone, fluency or a wrongly chosen word. It also misses some of the errors that it does look for. An empty list means only that its checks have nothing to show. Wherever a mistake could harm somebody, as in health information for patients, consent forms, medicines, legal notices, safety instructions and emergencies, a qualified translator who did not make the translation should check it, whatever the page shows.

Version 0.2.0 of the checks was tested by planting about 24,000 errors, one at a time, in texts that had played no part in writing its rules. These were translations made by people, from WMT24++, and two sets of texts made by language models on 17 December 2026. Claude Sonnet 5.5 wrote and translated 48 letters at medium effort, and Claude Haiku 5.5 and Claude Sonnet 5.5 made 120 rewrites of GOV.UK guidance at low effort. In each of the six languages with such texts, it found 99% or more of the changed numbers and every changed date.

The weakest results matter more to a user. With its word lists, StillSays found only 30% of the negatives removed from the Arabic translations of WMT24++, and on untouched Arabic text, where nothing had been planted, it raised almost four strong findings in every 40 sentences, so the release rule leaves that check out in Arabic. Without the English version that the page can make, a sentence left out of a translation was found once in 5,411 cases. With that English version, Hindi did worst, and only 57% of the paragraphs missing from the Hindi letters were found. Many errors come up only as hints, kept in a separate group below the main findings. In Spanish, 87% of the removed negatives were found, but only 63% as main findings. A changed unit was never found in Russian or Kurdish (Sorani), and in rewrites a 'will' that became 'may' was missed a quarter of the time.

Two later tests on real translations show the checks in a harsher light, although neither changes what the page shows. On 109 GOV.UK leaflets and guides, translated by their publishers into 25 languages, the page would have shown 67 main findings. A language model judging blind found 47 of them false, 0.18 in 40 sentences, and 9 real. Five of the 9 can be checked by anybody, because the digits differ from the English. They include a rate of 0.05% given as 0.5% in Urdu and a wrong telephone number for the Information Commissioner's Office in Russian and Ukrainian. The other 4, about negatives in Ukrainian guides, rest on the model's reading alone. Those guides follow another version of the English page in places, so such a difference may come from that version and not from a mistake of the translator. On 20 December 2026, the 5 that anybody can check were reported to GOV.UK through the 'Report a problem with this page' form of each translated page. The other 4 were not reported. Errors could be planted in only 29 of the 102 leaflets set aside for that, and there no missing or added sentence was found without the English version.

In the second test, professional annotators had marked the errors in translations from English into Spanish, French, Italian and Portuguese, most of them made by machine. Of the major errors that involved a figure, a date, a negative or something left out, StillSays pointed to about 1 in 4. That was 9 of 40 in the news and other texts of WMT24, and 80 of 318 in biomedical abstracts. Only 8 of its 340 main findings in WMT24 fell on an error of meaning that the annotators had marked, and 310 of the 340 came from the word lists for negatives. It did better on the narrow kind of error that the number check is built for, a figure in digits that the other side lacks. It pointed to 3 of 3 such major errors in WMT24 and 8 of 11 in the abstracts. The abstracts also showed a fault that no other test had found. StillSays reads a decimal written with a raised dot, as in '13·4 per cent', as two figures, and the fault is listed for the next version of the checks.

Every verdict on whether a finding was real, harmless or false was given by a language model, Claude Opus 5.5, and no person has checked any of them, the 440 on the leaflets included. The rules and word lists were written with the same model, and no speaker of the languages has reviewed them.

For 21 of the 27 tested languages, the figures come from a second use of texts that had been read once before the rules were last changed, and they may be kinder than new texts will be. [docs/EVIDENCE.md](docs/EVIDENCE.md) gives every figure, the texts used and the limits of the test, and the evidence page of the site shows the figures for each language.

## Privacy

Documents stay on the computer. The site has no server that could receive them, no account, no cookies and no visitor statistics. Every page carries a content security policy that allows connections to the site itself only, which anybody can confirm in the network panel of a browser. The optional translation into English runs in the browser with the engine of Firefox Translations. The model for a language (15 to 38 MB) is downloaded from the site itself the first time a translation is asked for, and kept for later.

The site stores nothing else in the browser until the visitor asks for it. A chosen theme and the last tab used are remembered until the browser tab is closed. The site can keep a copy of its own files so that it works without a connection, but only if the visitor asks for one on the About page, where the copy can also be removed. Version 0.1.0 kept such a copy on every visit without asking. A copy kept that way stores nothing new during the next visit with a connection. It removes itself once the visitor closes the pages of the site, or reloads one of them from its note that a newer version is ready. Everything that the site now stores is strictly necessary for something the visitor requested.

A browser may save what is typed or pasted into a page, in files of its own on the computer. Microsoft Edge 159 did so with notes and texts of fewer than 1,024 characters, such as a short letter. The fields are now set so that Edge saved nothing in tests on 27 December 2026, made in new profiles that were not signed in. A later version may behave differently, and no other browser has been tested. A private window avoids this in Edge, and is the safer choice on a shared computer. What Edge saved from earlier versions of the site stays until it is deleted. If the user is signed in to Edge and sync is on, [Microsoft says](https://learn.microsoft.com/en-us/legal/microsoft-edge/privacy) that it also stores saved form entries on its servers. The [About page](https://pablobernabeu.github.io/stillsays/about.html#browser) gives the steps for deleting them, and [docs/DESIGN.md](docs/DESIGN.md) describes the tests.

## Comparison with a general chatbot

A small blind test used 60 short pairs of texts, 40 of them with one planted error. A general chatbot (Claude Sonnet 5.5, asked on 16 December 2026 at medium effort) pointed to all 40 errors, but also to something in 14 of the 20 pairs without an error and to 70 other places. Version 0.1.0 of the checks found 37 of the errors and pointed to something in 4 of the intact pairs. Version 0.2.0 found 38, but its rules had been changed after the answers of 0.1.0 were scored, so its run is a second use of the pairs. A chatbot sees kinds of error that StillSays cannot, but it has to be given the text. StillSays is meant for texts that may not leave the office, and for a check whose error rates are known.

## Languages

Translations can be checked between English and 31 languages, and rewrites in English. The page sorts the languages by what it can check in them.

| Group on the page | Languages |
|---|---|
| Numbers, dates, links and negatives | Bengali, French, Hindi, Italian, Polish, Portuguese, Romanian, Spanish, Ukrainian, Urdu |
| Numbers and links at once, negatives after translation into English | Albanian, Arabic, Bulgarian, Chinese, Gujarati, Hungarian, Lithuanian, Persian, Russian, Tamil, Turkish, Vietnamese |
| Numbers and links only | Kurdish (Sorani), Pashto, Punjabi, Somali, Tigrinya |
| Not tested yet | Czech, Dutch, German, Greek |

Every language in the first, second and fourth groups has a translation model, and the translation into English lets the page look for missing sentences as well. The five languages of the third group have no small model. In the four languages that have not been tested, every finding is shown as a hint.

## Running it locally

StillSays needs Node 22.22.1 or later (24.13.1 or later in the 24 line, and 25.4.0 or later in the 25 line). These releases run TypeScript directly and read text in the Windows-1252 code page correctly. It has no run-time dependencies.

```bash
npm ci
npm run models -- es pl   # optional: the Spanish and Polish models, checked against models.lock.json
npm run build             # writes the site to dist/
npm run serve             # serves it at http://127.0.0.1:4173/stillsays/
```

Without models, the site works and does not offer the translation. `npm run models` without a language fetches all 26 models, about 570 MB, from Mozilla's public store.

```bash
npm run check             # types
npm test                  # unit tests, about half a minute
npm run test:e2e          # browser tests with Playwright and axe
```

The browser tests use the installed Chrome, and Playwright's own Chromium in continuous integration. The tests that translate need the Spanish and Polish models and are skipped without them.

The evidence is rebuilt with the commands under 'Running the test again' in [docs/EVIDENCE.md](docs/EVIDENCE.md). They download the texts and take several hours, because thousands of sentences are translated on the computer. The last of them, `node bench/report.ts`, writes `public/evidence.json` and the tables of the report. [bench/data/README.md](bench/data/README.md) describes every data file, with the model, date and settings of the files that language models wrote or judged.

Three further scripts are for upkeep. `node scripts/lock-models.ts` writes `models.lock.json` from Mozilla's list of models, `node scripts/check-translation.ts` times the translation in a real browser, and `node e2e/make-images.ts` draws the social image and the icons from the site.

## Licences

The parts of the repository come under different licences.

| Part | Licence |
|---|---|
| The code of StillSays, and everything not listed below | MIT, in [LICENSE](LICENSE) |
| The translation engine in `vendor/bergamot`, from Mozilla | Mozilla Public License 2.0. It contains code from Marian, intgemm, SentencePiece and other projects, whose licences are in `vendor/bergamot/THIRD-PARTY-LICENSES.txt` |
| The translation models, fetched from Mozilla when the site is built | Mozilla Public License 2.0 |
| The typefaces Spectral, Inter and JetBrains Mono in `public/fonts` | SIL Open Font License 1.1 |
| The GOV.UK passages in `bench/data`, the rewrites made from them and the passages of published GOV.UK leaflets quoted in `bench/data/judgements-leaflets.json` | Contains public sector information licensed under the Open Government Licence v3.0 |
| Files that quote FLORES-200 or NTREX-128: `bench/data/corpus-errors.json`, `bench/data/judgements-0.2.0.json`, `bench/data/misses-0.1.0.json` and the pairs and answers in `bench/chatbot` | CC BY-SA 4.0. Passages of WMT24++ quoted in the judgements remain under Apache-2.0, and passages of GOV.UK guidance quoted in these files under the Open Government Licence v3.0 |
| The project's own data: the invented letters, the counts in the other results files and the checksums of the texts | MIT, like the code |

WMT24++, the WMT24 MQM annotations and Bio-MQM (all Apache-2.0), FLORES-200 and NTREX-128 (CC BY-SA 4.0), TICO-19 (CC0) and the published GOV.UK leaflets (Open Government Licence v3.0) are downloaded when the test runs. They are not kept in the repository.

## Similar tools

Five other tools compare a translation with its original in the browser or offline. ScreenApp's [translation checker](https://screenapp.io/features/video-translation-checker) runs in the browser and checks subtitles and video scripts for their structure, dropped lines and numbers. [Translation Number Checker](https://github.com/googanksa1/translation-number-checker) runs in the browser and compares numbers, dates, codes and links between Arabic and English. [DigitLint](https://github.com/ZXXWY-cn/digitlint) runs in the browser or on the command line and checks figures, units, comparison signs and citations after a text has been translated or rewritten, mainly between Chinese and English. It reads Word, LaTeX and Markdown files. The [Translation Accuracy Grader](https://ilmhunt.com/translation-accuracy-grader/) of ilmhunt.com runs in the browser and counts how many of the numbers, capitalised names and chosen terms of the original appear in the translation. [Carryover](https://github.com/patkusch/carryover) runs on the command line, for translators, and checks numbers, units, amounts, dates, addresses and references between English and six European languages. It also warns when a paragraph has a negative word on one side only. Online checkers such as the free [Translation Quality Assessment tool](https://www.tomedes.com/tools/post-translation) of Tomedes use a language model to score a translation, but the text is sent to their servers.

Two more tools check a rewrite in English against its original. [ownwords](https://github.com/patkusch/ownwords), by the author of Carryover, rewrites English text with a language model on the user's computer. It then checks that the numbers, dates, names, quotations, links and words of doubt such as 'may' are still there. That covers more kinds of fact than StillSays checks in a rewrite, names and quotations among them, but ownwords needs Python. For people who rewrite with an AI assistant, [avoid-ai-writing-mcp](https://github.com/conorbronsdon/avoid-ai-writing-mcp) offers a `check_rewrite` tool that compares a rewrite with its original on the computer. It warns of a dropped negative or hedge and of a changed figure, unit, limit or condition. DigitLint, above, also reads rewrites, for figures and citations.

As far as their pages showed on 20 December 2026, only Carryover and ownwords say how often they catch planted errors. Carryover reports 109 of 109 errors planted in eight texts written for it, and ownwords 217 of 217 changes to facts planted in 32 sample texts. The results page of ownwords also lists what the tool misses, such as half of the removed sentences that hold no number or name. Neither publishes catch rates for each language, or rates measured on text that played no part in building its checks.

## Continuity

The site is a set of static files on GitHub Pages, with no server, database, account or paid service behind it. Without upkeep, it keeps working as it is, and anybody can serve a copy of `dist/` from another host. The translation models are copied into the site when it is built, and `models.lock.json` pins each file by its SHA-256 checksum, so the published site does not depend on Mozilla's store.

A new build does depend on that store, because it downloads the models from there. If Mozilla moves or replaces them, the build stops at the checksum check, and that is the first thing likely to break. Later, GitHub will retire the pinned versions of its actions and of Node that the workflow uses. The word lists and the published figures describe version 0.2.0 of the checks and would stay as they are.

## Citation and reports

Please cite StillSays as given in [CITATION.cff](CITATION.cff), which GitHub turns into a 'Cite this repository' button:

> Bernabeu, P. (2026). *StillSays* (Version 0.1.1) [Computer software]. <https://github.com/pablobernabeu/stillsays>

Missed errors, needless flags, faults and corrections to the word lists are welcome as [issues](https://github.com/pablobernabeu/stillsays/issues). Issues are public, so please use a made-up sentence of the same form and never a real letter. A security or privacy problem should be reported in private, as [SECURITY.md](.github/SECURITY.md) explains. The [contributing guide](.github/CONTRIBUTING.md) and the [Code of Conduct](.github/CODE_OF_CONDUCT.md) apply to every contribution, and [CHANGELOG.md](CHANGELOG.md) lists the changes of each version.
