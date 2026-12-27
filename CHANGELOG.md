# Changelog

All notable changes to StillSays are recorded in this file. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

StillSays carries two version numbers. The version of the site, used in the headings below, is the one in `package.json` and `CITATION.cff`. The version of the checks is `ENGINE_VERSION` in `src/engine/index.ts`. It changes whenever a rule or a word list changes, and the published figures name it.

## [Unreleased]

### Added

- When a language was chosen by hand and the next text or file is clearly in another one, the page says so below the list of languages, as in 'The translation looks like Portuguese, but Spanish is chosen.', and offers a button to change it. A choice made by hand still stays until the user changes it, and one made with the text in view is not questioned. Before, a text pasted over an earlier one was compared in the language of the earlier one without a word, so the Spanish list could read the Portuguese 'no' ('in the') as a negative and hide a lost 'not'. The page does not question a choice of Czech or of a language that is not listed, since it cannot recognise them. Nor does it question the choice where a short text only lacks the letters of the language chosen, or shares them with another. A few words of Russian may have no 'ы' and pass for Bulgarian, and the 'ą' of Lithuanian also stands in Polish. The checks are unchanged at version 0.2.0.

### Changed

- The first page says that StillSays is for checking a translation and not for making one, because two fields with lists of languages can look like a translator.
- The headings of the pages, and the title and heading of the first page, name their subject in plain words, and the picture for shared links is drawn again.
- The evidence page says that no person has checked the judgements of the language model. It used to say 'yet', but no such check is planned.
- The About page links to UK Guidance Changes, the new name and address of the sister project.
- StillSays needs Node 22.22.1 or later (24.13.1 or later in the 24 line, and 25.4.0 or later in the 25 line), where it needed 22.18. Node 22.13.0 to 22.22.0, 24.0.0 to 24.13.0 and Node 25 before 25.4.0 decode text in the Windows-1252 code page as Latin-1 (https://github.com/nodejs/node/issues/60888). When the unit tests or the scripts of the tests on real translations run in those releases, the readers turn a curly apostrophe or a euro sign in a plain-text file into a control character. Browsers decode such text correctly, so the site was never affected. The job of the workflow on the oldest Node uses 22.22.1.
- 'Not checked here', `docs/EVIDENCE.md` and the faults for the next version in `docs/DESIGN.md` name changes that pass without a finding: one of two equal figures in a sentence that is left out, added, replaced by another figure of the sentence or, often, given another unit; '5.000' or '5,000' in another language beside '5' in the English; an amount with a wrong word such as 'thousand', or 100, 1,000 or a million times smaller than in the English, in the 17 languages without a list of multipliers; a telephone or reference number with its groups of digits in another order; the period of a rate in most phrases, and 'once' beside 'twice'; the signs < and >; and 'half' beside 'one', and in many languages 'two' beside either. They also name times with raised minutes, as in '14³⁰', of which only the hour is read. `test/engine/next-version.test.ts` pins each of them down. The checks are unchanged at version 0.2.0.

### Fixed

- Where the release rule leaves out the hints of a check in a language, the results say so. The hints about numbers are left out in Persian, Gujarati, Tamil, Pashto, Kurdish (Sorani) and Tigrinya, and those about added or missing passages in Hindi after the translation into English. In Arabic, all the negatives that the word list finds are left out. A letter in one of these languages that had lost an amount or a telephone number was met with 'Nothing found by these checks'. The heading now says that the checks found nothing certain enough to show, a sentence below it and on the sheet of questions says that some findings are not shown, and 'Not checked here' names their kind whenever the check ran. The checks are unchanged at version 0.2.0, and the page still leaves out the same hints.
- A symbol in a Word file whose font is named after a property that every object has, such as 'Constructor', is read as its own character instead of being dropped.
- Microsoft Edge saved, in the user's own profile, notes and texts of fewer than 1,024 characters that had been typed or pasted into the page. Each such field now stands in a form of its own, and both say `autocomplete="off"`. With fields set in this way, Edge 159 saved nothing in tests on 27 December 2026. What Edge saved from earlier versions stays in its profile until it is deleted. A new section of the About page, 'Text saved by the browser', gives the steps for deleting it and advises a private window on a shared computer. The README and `docs/DESIGN.md` describe the fault and the tests.
- While a tab served by the site's worker was still open, keeping the copy again after removing it reported a copy that the browser did not hold, so the pages failed to open without a connection. The browser takes back the worker that the open tab keeps alive without installing it again, and installing is the step that fetches the files. The page now looks for a newer version of the worker and asks the newest worker to make its copy again if the copy is missing, or empty because the browser stopped the worker half-way. A newer version waiting behind a worker that has lost its copy takes over once its own copy is complete. A worker of version 0.1.1, which does not know the request, is replaced by the newer version first, unless the server cannot be reached. If the copy is not complete within two minutes of the request, it is removed, and the About page asks the visitor to close the site's other tabs, reload the page and try again. A copy removed while the worker is still making it, for example from another tab, is no longer reported as kept, and the About page says that it was removed.
- The About page reported a copy as kept whenever the site's worker was registered, even where the browser had stopped the worker before the copy was complete. It now does so only while the copy holds the site's first page, and otherwise offers to keep the copy again.
- Short texts in Spanish, French and Italian could be taken for Romanian, and were then checked for Romanian names of months and negatives. The engine lists 'al', 'de', 'la' and 'un' as frequent words of Romanian and not of the other three. The page now guesses again without these words wherever the engine's guess is Romanian or none. It still asks for the language where the signs are few, and now does so for some short Romanian texts written without their special letters. The guess only sets the list of languages, and no check reads it, so the checks and all of `src/engine/` are unchanged at version 0.2.0. `docs/DESIGN.md` lists the engine's fault for the next version.
- Short Spanish notices with several 'no' were taken for Portuguese, Hindi texts with the word 'होते' or 'छ' for a language that is not listed, Persian typed with the Arabic forms of its letters for Arabic, and Vietnamese whose accents are stored apart from their letters for a language that is not listed.
- When the translation into English explained the last hint, the results showed neither a list nor the document. When it brought the first place, they stayed on the document and showed no card. The document or the list now comes into view.
- When English was set for both versions, the page said that both were in English, even where only the setting was wrong. It now says what to do in either case.
- Where the page could not guess a language, it said that there was too little text, even for a long text whose signs were divided between two languages. It now says that it cannot tell the language from the text.
- Where the browser refused to unregister the site's worker, 'Remove the copy' kept the copy's files too. It now deletes them all the same, so that the pages come from the server, and still says that the copy could not be removed.
- When two tabs showed the note that a newer version is ready, pressing its button in one tab made that version take over, and the button in the other tab then did nothing. The button now reloads the page at once whenever the newer version has already taken over. That version also takes over by itself when the copy is kept again behind a worker that has lost its own.
- On Node 22.18.0 the tests of encodings failed while their suite was being built, and that release did not count the failure, so the job on the oldest Node passed without running them. Each case now makes its bytes inside its own test. A new test decodes Windows-1252 bytes written from the code page's table, without the decoder under test, and the job fails on any test or suite that its report marks as failed.
- With the larger spacing between letters and words that some readers set, the example at the top of the first page breaks into two lines. It ran past the edge of the window, by 32 pixels in a window of 390, and the page scrolled sideways. The browser test of such spacing now notices words that are cut off or run out of their box, and a page that scrolls sideways.

## [0.1.1] - 2026-12-21

The site stores nothing in the browser until the visitor asks for something that needs it, and everything it then stores is strictly necessary for a service that the visitor requested. Under the UK's rules on storage in browsers, such storage needs no consent. The rules are in regulation 6 of the Privacy and Electronic Communications (EC Directive) Regulations 2003 and in their Schedule A1, in force since 5 February 2026. Version 0.1.0 kept a copy of the site on every visit without asking, and kept a chosen theme and tab after the visit had ended. It also made an empty store for models wherever it offered a translation. Copies of the site kept without asking now remove themselves, and a page removes the settings and the empty store when it opens. The checks are unchanged at version 0.2.0.

### Added

- A button on the About page keeps a copy of the site in the browser, so that it works without a connection, and another removes the copy. Removing it unregisters the service worker and deletes every copy of the site's files, but leaves the translation models alone.
- Unit tests and browser tests check that a visit stores nothing in the browser and that the copy is kept and removed only on request. They also check that the settings of version 0.1.0 and an empty store for models are removed, and that a chosen theme lasts through a reload in the same tab. The axe tests cover the buttons on the About page, before and after a copy is kept.
- Browser tests build version 0.1.0 from its tag, let a visitor keep its copy and then deploy the current build at the same address. They check that the copy removes itself, that nothing new is stored, that the worker never reloads the open page, that the models stay and that a copy can then be kept on request. One of them keeps a page of version 0.1.0 open in another tab while the copy is removed. The workflow fetches the tag for them.
- A job in the workflow runs the type check and the unit tests on Node 22.18.0, the minimum that `package.json`, the README and the contributing guide state. It is the first release of Node 22 that strips types by default and has `import.meta.main`.
- `docs/DESIGN.md` lists two more faults to mend in the next version of the checks. First, the release rule should only ever demote a check, since on the published leaflets Ukrainian, and Spanish with the English version, went over one main finding in 40 sentences. Second, the page lists names of months as not checked in six languages whose months the checks read from the browser.

### Changed

- The copy of the site that works without a connection is kept only when the visitor asks for it, and its service worker is then registered at `service-worker.js?kept=1`.
- A copy that version 0.1.0 kept without asking, with its worker at the bare address `service-worker.js`, removes itself the next time the site is opened with a connection. The updated worker stores nothing and handles no request. Once a page of version 0.1.0 is reloaded from its note about a newer version, or every such page is closed, the worker deletes the copy and unregisters. A page that the old worker does not serve removes such a copy itself, and a page that finds no worker deletes any cache of version 0.1.0 that was left behind. The worker and the page delete these caches by name, so that the names of other sites' caches at the same address are not read. The About page says what the visitor sees.
- A chosen theme and the last tab used are kept in the browser's session storage, so that they last until the tab is closed. The keys that version 0.1.0 left in local storage are removed when a page opens.
- When the page offers a translation into English, it looks for a model already on the computer without creating an empty store for models in the browser. A page removes an empty store that version 0.1.0 made this way, and a download opens the store again before it writes a file, so that this removal cannot lose a model.
- The README, the About page and `docs/DESIGN.md` say what the site stores in the browser, and when.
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

- Fractions are read correctly, units, currencies, percentages and minus signs are compared with their numbers, and a likely conversion between units is a hint. Telephone numbers are compared digit by digit, though their groups of digits may stand in any order, values exchanged between neighbouring sentences are reported, and a number that labels a clause or a list item is not compared.
- More ways of writing a time are read. A day and a month that changed places are reported, two different weekdays give a main finding, and limits such as 'at least' and 'at most', or 'before' and 'after', are compared.
- A lost 'not' is excused by the next sentence only when that sentence has an unexplained negative of its own. Polite phrases and the word 'free' raise no main finding.
- In rewrites, 'must' turned into 'should' or 'may', and 'will' turned into 'may', stay main findings.
- A missing passage of a few words without a figure, a link or a negative, such as a greeting, a sign-off, a title or a label, never gives a main finding.
- Kurdish (Sorani) has the language code 'ckb' throughout.
- The release rule is now applied to texts that were read once, after the rules had been frozen, wherever a language has them: Spanish, French, Polish, Arabic, Hindi, Urdu and English rewrites. On these texts, the negation check by word lists became a hint in French, Polish and Hindi and is left out in Arabic. Four checks that use the English version changed as well.

[Unreleased]: https://github.com/pablobernabeu/stillsays/compare/v0.1.1...HEAD
[0.1.1]: https://github.com/pablobernabeu/stillsays/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/pablobernabeu/stillsays/releases/tag/v0.1.0
