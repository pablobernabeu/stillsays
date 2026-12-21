# Changelog

All notable changes to StillSays are recorded in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

StillSays carries two version numbers. The version of the site, used in the headings below, is the one in `package.json` and `CITATION.cff`. The version of the checks is `ENGINE_VERSION` in `src/engine/index.ts`. It changes whenever a rule or a word list changes, and the published figures name it.

## [Unreleased]

### Added

- A job in the workflow runs the type check and the unit tests on Node 22.18.0, the minimum that `package.json`, the README and the contributing guide state. It is the first release of Node 22 that strips types by default and has `import.meta.main`.
- `docs/DESIGN.md` lists two more faults to mend in the next version of the checks. First, the release rule should only ever demote a check, since on the published leaflets Ukrainian, and Spanish with the English version, went over one main finding in 40 sentences. Second, the page lists names of months as not checked in six languages whose months the checks read from the browser.

### Changed

- The README, `docs/EVIDENCE.md` and the evidence page say that the 5 findings on published leaflets that anybody can check by their digits were reported to GOV.UK on 20 December 2026.
- The workflow uploads the site with `actions/upload-pages-artifact` 5.0.1, pinned by its commit.
- The code of conduct gives a way to report a problem without a GitHub account, by writing to the maintainer through <https://pablobernabeu.github.io>.
- The scripts of the tests on real translations no longer assume what they do not check. They stop with an error at a severity that neither annotation release uses, at a judged finding that two rows of WMT24++ could hold, at a judged sentence that does not stand in the annotated text as the judge saw it, and at a subset that the report does not know.
- `bench/annotations.ts` decides with the code of the page whether each finding is a main finding, a hint or left out, as `bench/leaflet-run.ts` does.

### Fixed

All the fixes below are in the scripts of the tests on real translations, and none of them changes a published count. `bench/annotations.ts` gives the same `bench/data/results-annotations.json` as before, and `bench/real-report.ts` gives the same tables.

- Figures written in digits outside ASCII no longer all agree with one another when the annotated translations are read (`bench/annotation-data.ts`).
- Each figure in a list is tried when a finding on the annotated translations is checked for a character reference such as '&#39;' (`bench/annotations.ts`).
- The share of a translation written in the script of its language counts letters only, so digits, combining marks and punctuation of that script no longer stand in for letters (`bench/leaflets.ts`).
- Among the reasons for leaving a pair of leaflets out, a withdrawn publication counts once for each of its translations, as every other reason counts pairs (`bench/leaflets.ts`).
- A run on the leaflets lists the checks that ran on any pair, and plants errors for each of them, where it used to look at the first pair alone (`bench/leaflet-run.ts`).

## [0.1.0] - 2026-12-20

The first public release of the site. It carries version 0.2.0 of the checks.

### Added

- A page that compares a document with its translation, between English and 31 other languages, or with a rewrite in English. It reads pasted text, Word files (.docx) and plain text files, and the comparison runs in a worker in the browser.
- Checks of numbers, dates, times, web and email addresses, telephone numbers and negatives, of words of obligation in rewrites, and of missing and added passages. Each finding is strong or weak, and for each language and check the release rule decides whether its findings are main findings, hints or left out.
- Warnings when the two versions are identical, when one of them stops early and when the two texts seem unrelated.
- An optional translation into English on the device, with the engine of Firefox Translations and 26 models pinned by checksum in `models.lock.json`.
- Marks and notes for each place, and a sheet of questions for the translator or the author that can be printed or copied. The results and the sheet say what the checks cannot see and how few of the serious errors marked by professional annotators they pointed to. They also say that wherever a mistake could harm somebody, a qualified translator who did not make the translation, or an expert in the case of a rewrite, should check it.
- An evidence page and `docs/EVIDENCE.md`. They give the share of planted errors caught and the needless flags for each language, check and set of texts, say how often each text had been used, give the verdicts of a blind judge on the findings on correct text, and report a small comparison with a general chatbot.
- Two later tests on real translations, read after the checks had been frozen. Neither changes what the page shows. The first ran the checks on 109 published translations of GOV.UK leaflets and guides, and the blind verdicts on its 440 findings are in `bench/data/judgements-leaflets.json`, with the instruction and the settings of the judge in `bench/data/PROMPTS.md`. `bench/judgement-import.ts --corpus leaflets` joins them to the findings and checks them against the counts in `bench/data/results-leaflets.json`. The second set the findings beside the errors that professional annotators had marked in WMT24 MQM and Bio-MQM. `bench/annotations.ts` downloads both releases at pinned revisions and checksums, keeps only counts, in `bench/data/results-annotations.json`, and gives the same counts as the first reading of 19 December 2026.
- Sections on both tests in `docs/EVIDENCE.md` and on the evidence page, and the blocks `leaflets`, `annotations` and `corpusErrors` in `public/evidence.json`. The limits in `README.md`, `docs/EVIDENCE.md` and on the evidence page report the false main findings on the published leaflets, the sentences missed there and the fault with raised dots.
- The state of each FLORES-200 mistake in FLORES+ 5.2, in `bench/data/corpus-errors.json`. The Turkish one was corrected there by another contributor in July 2026, and nine are unchanged.
- A list in `docs/DESIGN.md` of faults to mend in the next version of the checks, among them decimals written with a raised dot, as in '13·4', which the number check reads as two figures. `test/engine/next-version.test.ts` pins down the present behaviour.
- Tests of the reading of the annotated translations and of the published files on real translations. `bench/corpora.ts` lends its downloads, which can send headers, and its reading of WMT24++ to the other scripts of the test, and `bench/tables.ts` formats the tables of the report.
- An offline copy of the site, light and dark themes, and pages that aim at level AA of WCAG 2.2 and are tested with axe.
- A workflow that runs the type check, the unit tests and the browser tests on every change and deploys the site to GitHub Pages from `main`.

### Changed

These are the changes in the checks since their version 0.1.0, which was tested on 16 December 2026 and not released. Its figures are kept in `public/evidence.json` as the first use of the texts it read, and `docs/EVIDENCE.md` describes each change.

- Fractions are read correctly, units, currencies, percentages and signs are compared with their numbers, and a likely conversion between units is a hint. Telephone numbers are compared digit by digit, values exchanged between neighbouring sentences are reported, and a number that labels a clause or a list item is not compared.
- More ways of writing a time are read. A day and a month that changed places are reported, two different weekdays give a main finding, and limits such as 'at least' and 'at most', or 'before' and 'after', are compared.
- A lost 'not' is excused by the next sentence only when that sentence has an unexplained negative of its own. Polite phrases and the word 'free' raise no main finding.
- In rewrites, 'must' turned into 'should' or 'may', and 'will' turned into 'may', stay main findings.
- A missing passage of a few words without a figure, a link or a negative, such as a greeting, a sign-off, a title or a label, never gives a main finding.
- Kurdish (Sorani) has the language code 'ckb' throughout.
- The release rule is now applied to texts that were read once, after the rules had been frozen, wherever a language has them: Spanish, French, Polish, Arabic, Hindi, Urdu and English rewrites. On these texts, the negation check by word lists became a hint in French, Polish and Hindi and is left out in Arabic. Four checks that use the English version changed as well.

[Unreleased]: https://github.com/pablobernabeu/stillsays/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/pablobernabeu/stillsays/releases/tag/v0.1.0
