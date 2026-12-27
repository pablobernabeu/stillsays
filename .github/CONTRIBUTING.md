# Contributing to StillSays

Thank you for considering a contribution.

## Reporting an error that was missed, or a needless flag

Please open an issue at <https://github.com/pablobernabeu/stillsays/issues> with
the shortest pair of sentences that shows it, and say which languages they are in.
Issues are public. Never paste a real letter, or anything that names a person or
could identify one. A made-up sentence with the same form is just as useful.

Corrections to the word lists are very welcome from speakers of each language.
They are in `src/engine/lexicon/`, one file for each language.

## Setting up

StillSays needs Node 22.22.1 or later (24.13.1 or later in the 24 line, and 25.4.0 or later in the 25 line). These releases run TypeScript directly and read text in the Windows-1252 code page correctly.

```bash
npm ci
npm run check       # types
npm test            # unit tests
npm run build       # writes the site to dist/
npm run serve       # serves it on this computer
npm run test:e2e    # browser tests, with Playwright
```

The browser tests that translate need the Spanish and Polish models, which
`npm run models -- es pl` fetches. Without them, those tests are skipped. The
browser tests of the offline copy build version 0.1.0 of the site from its tag,
so a clone without tags needs `git fetch origin tag v0.1.0` first.

## Conventions

- The checks in `src/engine/` import nothing from outside that folder, and they
  run in a browser and in Node.
- There are no run-time dependencies, and no text of a document may leave the
  browser or be stored by the site.
- The site stores nothing else in the browser until the visitor asks for
  something that needs it, and a choice such as the theme lasts only until the
  tab is closed. `docs/DESIGN.md` gives the reason.
- A field for the user's words goes through `unsaved` in `src/app/dom.ts`,
  because Microsoft Edge may otherwise save them in its own files.
- A copy of the site kept on request registers its service worker at
  `service-worker.js?kept=1`. The bare address is the one that version 0.1.0
  used without asking, and a worker there removes its copy, so the mark must
  stay.
- The page never says that a text is right. Its limits are in `docs/DESIGN.md`.
- Rules are adjusted on development text only. The texts of the final split and
  the untouched texts that test a version are listed in `bench/splits.ts` and
  must not be used to write rules. A change to the engine makes the published
  results out of date, so the test has to be run again as `docs/EVIDENCE.md`
  describes, and the report must then say that its texts were used once more.
- The wording that depends on the documents is in `src/app/messages.ts`, and
  the fixed prose of each page is in its HTML file, all in plain British English.

## Pull requests

Please base your work on `main`, keep the change focused, and add or update tests
with the code. The workflows check every pull request.

By contributing, you agree that your contribution is licensed under the MIT licence
and that you will follow the [Code of Conduct](CODE_OF_CONDUCT.md).
