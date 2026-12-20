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

StillSays needs Node 22.18 or later, which runs TypeScript directly.

```bash
npm ci
npm run check       # types
npm test            # unit tests
npm run build       # writes the site to dist/
npm run serve       # serves it on this computer
npm run test:e2e    # browser tests, with Playwright
```

The browser tests that translate need the Spanish and Polish models, which
`npm run models -- es pl` fetches. Without them, those tests are skipped.

## Conventions

- The checks in `src/engine/` import nothing from outside that folder, and they
  run in a browser and in Node.
- There are no run-time dependencies, and no text of a document may leave the
  browser or be stored.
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
