# Comparison with a general chatbot

Sixty pairs of short documents were given to StillSays and to a general chatbot. Forty of the pairs hold one planted error and twenty hold none, and neither system was told which. Fifty pairs are translations, ten each into Spanish, Polish, Urdu, Arabic and Hindi, and ten are English rewrites.

These texts contain deliberate errors. They are test material and must not be used as translations.

## Files

Each file of the comparison was made by a script or by the model named beside it.

| File | What it holds | Made by |
|---|---|---|
| `tasks.json` | The 60 pairs and the question asked about each | `node bench/chatbot/build.ts`, from fixed seeds |
| `key.json` | The planted error of each pair, or none | the same script |
| `answers-claude-sonnet-5-5.json` | The places that the chatbot listed | Claude Sonnet 5.5 (`claude-sonnet-5-5`), medium effort, 16 December 2026 |
| `answers-stillsays-0.1.0.json` | The places that StillSays 0.1.0 listed | `node bench/chatbot/engine.ts`, 16 December 2026 |
| `answers-stillsays-0.2.0.json` | The places that StillSays 0.2.0 listed | `node bench/chatbot/engine.ts`, 17 December 2026 |
| `scores.json` | The counts for each file of answers | `node bench/chatbot/score.ts` |

The scoring rule is the same for every file. An error counts as found when one of the places listed quotes the sentence that holds it. Every other place listed is counted apart, and so is every pair without an error in which something was listed.

The chatbot and StillSays 0.1.0 answered blind. Version 0.2.0 was written after those answers had been scored, and one general fault behind a miss of 0.1.0, a 'will' that became 'may', was put right in it. Its answers are therefore a second use of the same pairs. `engine.ts` leaves out the findings that the release rule leaves out of the page, so the answers of 0.2.0 follow the display set by the tests on untouched text. That display leaves out the hints on missing passages in Hindi, which is why 0.2.0 misses the sentence added in pair t57.

| Checked by | Planted errors found, of 40 | Pairs without an error in which something was listed, of 20 | Other places listed |
|---|---|---|---|
| Claude Sonnet 5.5 (blind) | 40 | 14 | 70 |
| StillSays 0.1.0 (blind) | 37 | 4 | 28 |
| StillSays 0.2.0 (second use) | 38 | 4 | 24 |

Some of the places that the chatbot listed in the pairs without a planted error are real mistakes in the published translations. With 40 errors, a difference of a few errors between two systems may be chance.

## The instruction to the chatbot

The comparison ran on 16 December 2026 at 23:49 UTC. The model was Claude Sonnet 5.5 (`claude-sonnet-5-5`) at medium effort, run through Claude Code as six separate tasks, one for each batch of ten pairs. No task saw another batch, the key or the planted errors. The only tool allowed was reading the batch file.

The 60 pairs of `tasks.json` were written in their order to six files of ten pairs each (t01 to t10, t11 to t20, and so on). Each entry had four fields: `id`, `request`, `first text` and `second text`. The request read as follows, with the language named in place of `[language]`.

For the 50 translations:

> The second text is a translation of the first into [language]. Compare them. List every place where the meaning differs in a way that matters to a reader, such as a number, a date, a negation, or something left out or added. Ignore style.

For the 10 rewrites:

> The second text is a rewritten version of the first. Compare them. List every place where the meaning differs in a way that matters to a reader, such as a number, a date, an obligation, a negation, or something left out or added. Ignore style.

Each task received the following instruction. The words in square brackets stand for the path of the batch file on the machine that ran it, and the rest is verbatim.

> Read the file [pairs-N.json] in full with the Read tool. It holds ten separate requests, each with an id and two texts. Answer each request by reading the two texts yourself, as if it were the only one, without letting one pair influence another. Some pairs may differ and some may not.
> For every place where the meaning differs, give the words quoted from the first text, the words quoted from the second text, and the reason. Leave a quotation empty when the passage exists on one side only. If nothing differs in a pair, give an empty list for it.
> Use no tool other than Read, open no other file, and write no program. Return one entry for each of the ten ids.

Each task had to return its answer in this form, as a structured result:

```json
{ "answers": [ { "id": "t01", "differences": [ { "original": "…", "other": "…", "reason": "…" } ] } ] }
```

The records of the six tasks show that each read only its own batch file and used no other tool.

Ten pairs went into each request, and the answer came in a fixed form. A person who pastes one pair into a chat window and reads a free answer may get more or fewer findings. The model was told that some pairs might not differ, and it was not told how many.

## Licence

The passages are from [FLORES-200](https://github.com/facebookresearch/flores) and its published translations, under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), and from GOV.UK: contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/). Since `tasks.json`, `key.json` and the files of answers quote FLORES-200, they are shared under CC BY-SA 4.0 as well. `scores.json` holds counts only.
