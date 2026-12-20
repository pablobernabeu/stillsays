# Data of the evaluation

Some of these files were written or judged by language models, all of them Claude models run through Claude Code. `PROMPTS.md` gives the instructions that each received, verbatim, with the date and effort. The comparison with a chatbot has its own folder, `../chatbot`, with its own README.

## Texts

The texts are the GOV.UK passages and what language models made of them, with the files that describe the published translations.

| File | Contents | Made by | Licence |
|---|---|---|---|
| `govuk-passages.json` | 40 passages of guidance, read from GOV.UK on 16 December 2026 | Copied from GOV.UK by `bench/rewrites.ts` | Contains public sector information licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/) |
| `rewrites.json` | 159 light rewrites of those passages, put into plain English or polished, with the requests | Claude Haiku 5.5 and Claude Sonnet 5.5, effort low, 16 December 2026 | Derived from the passages, same licence |
| `rewrites-plain.json` | 160 heavier rewrites, made easy to read or about half as long, with the requests | Claude Haiku 5.5 and Claude Sonnet 5.5, effort low, 17 December 2026 | Derived from the passages, same licence |
| `letters.json` | 48 invented letters and leaflets in English, eight for each of six languages, with a translation of each. No person, place or number in them is real. | Claude Sonnet 5.5, effort medium, 17 December 2026. No speaker has checked the translations. | MIT, like the code |
| `corpus-errors.json` | Ten likely mistakes in the published translations of FLORES-200, with the state of each in FLORES+ 5.2 on 19 December 2026: one corrected there in July 2026 by another contributor, nine unchanged and not yet reported, six of them visible in digits or a code | Found by StillSays 0.1.0 | Quotes [FLORES-200](https://github.com/facebookresearch/flores), [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) |
| `corpora.json` | Addresses and checksums of the texts that are downloaded for the test, the annotated translations of WMT24 MQM and Bio-MQM among them, each at a fixed revision | `bench/corpora.ts` | MIT, like the code |
| `leaflets.json` | Addresses, dates and checksums of pairs of an English GOV.UK leaflet or guide and its published translation, with their division into seen, untouched and planting pairs. It holds none of their text. | `bench/leaflets.ts`, 20 December 2026 | MIT, like the code. The pages themselves are under the Open Government Licence v3.0. |

The published translations themselves (FLORES-200, NTREX-128, TICO-19, [WMT24++](https://huggingface.co/datasets/google/wmt24pp), the GOV.UK leaflets, and the annotated translations of [WMT24 MQM](https://github.com/google/wmt-mqm-human-evaluation) and [Bio-MQM](https://github.com/amazon-science/bio-mqm-dataset)) are downloaded when the test runs and are not kept here. WMT24++, WMT24 MQM and Bio-MQM are licensed Apache-2.0, the GOV.UK pages OGL v3.0, the others CC BY-SA 4.0 or CC0.

## Judgements

Three files judge the findings that the checks raised on text without a planted error.

| File | Contents | Made by | Licence |
|---|---|---|---|
| `rewrite-judgements.json` | Each finding of version 0.1.0 on the unaltered light rewrites, judged as a real change of meaning, a harmless change or a false flag, with a reason | Claude Opus 5.5, 16 December 2026, the model that had written the rules of 0.1.0, so the judge knew the rules | Quotes the rewrites, OGL v3.0 |
| `judgements-leaflets.json` | Each of the 440 findings of version 0.2.0 on the 109 untouched pairs of published GOV.UK leaflets, by rules alone and, in Spanish, Polish, Arabic, Hindi and Urdu, with the English version, judged as real, harmless, false or unsure, with a reason and with how the page would show it | Claude Opus 5.5, effort xhigh, 20 December 2026, blind to the rules, the code and the counts, with the instruction of `judgements-0.2.0.json` | Quotes the leaflets, which are Crown copyright under the OGL v3.0 |
| `judgements-0.2.0.json` | Each finding of version 0.2.0 on text without a planted error, judged as real, harmless, false or unsure, with a reason. Every finding on the letters and both sets of rewrites was judged, and every finding on WMT24++ apart from seven hints after the translation into English, which were missed when the findings were exported; a seeded random sample of 150 of the 747 main findings on FLORES-200 and NTREX-128 was judged as well. | Claude Opus 5.5, effort xhigh, 17 December 2026, blind to the rules, the code and the counts | Quotes FLORES-200 and NTREX-128 and is therefore shared under CC BY-SA 4.0. The WMT24++ passages quoted in it remain under Apache-2.0, the GOV.UK passages under the OGL v3.0 and the letters under MIT. |

No person has checked the judgements in any of these files. `bench/judgement-import.ts` joins the blind verdicts to the findings and writes `judgements-0.2.0.json`. With `--corpus leaflets`, it writes `judgements-leaflets.json`, records how the page would show each finding in each reading and checks that the judged findings add up to the counts in `results-leaflets.json`.

## Results

The results files hold counts, made by the scripts of `bench/`, and are licensed MIT, like the code. The exception is `misses-0.1.0.json`, which gives for each missed error the words that were changed, left out or added, among them whole sentences and paragraphs of FLORES-200 and NTREX-128. It is therefore shared under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), and the GOV.UK rewrites that it quotes remain under the OGL v3.0.

| File | Contents |
|---|---|
| `results.json` | Counts for each language, check and kind of error in the final split (FLORES-200, NTREX-128 and the light rewrites), read a second time with version 0.2.0 |
| `results-0.1.0.json`, `evidence-0.1.0.json`, `misses-0.1.0.json` | The first reading of the final split, with version 0.1.0, as recorded on 16 December 2026: the counts, the figures of the page and every planted error that was missed |
| `rerun-0.2.0.json` | The second reading of the final split beside the first, with each error paired with the same error in the first reading |
| `results-confirmation.json` | Counts from WMT24++, read once with version 0.2.0 after its rules had been frozen |
| `results-letters.json` | Counts from the invented letters, read once with version 0.2.0 |
| `results-heavier-rewrites.json` | Counts from the heavier rewrites of the 30 test passages, read once with version 0.2.0 |
| `results-leaflets.json` | Counts from the published translations of GOV.UK leaflets, read once with version 0.2.0: findings on the untouched pairs, also as the page would show them, and errors planted in the pairs for planting |
| `results-annotations.json` | Counts from the translations of WMT24 MQM and Bio-MQM whose errors professional annotators had marked, read with version 0.2.0 after it had been frozen: where the findings fall among the marked errors, which major errors a finding points to, and the blind judge's verdicts beside the annotators' marks. It holds no text. |

## Published translations of GOV.UK leaflets

The pairs in `leaflets.json` are English pages on GOV.UK beside the translations that their publishers made and published. Most are patient leaflets of the NHS screening programmes in England, published by the UK Health Security Agency (earlier Public Health England) and NHS England; the others are guides of the Homes for Ukraine scheme, in Ukrainian and Russian. The pages are Crown copyright under the Open Government Licence v3.0. GOV.UK does not say who translated them or how the translations were checked. `node bench/leaflets.ts` fetches the pages from the GOV.UK Content API into the ignored folder `.cache/leaflets` and refuses any page that no longer matches its checksum.

The rule of each step below was written here before the step was run.

### 1. The pairs and their division

`node bench/leaflets.ts --discover` finds the pairs in the way that a pilot of 19 December 2026 found them, fetches each page once, one request at a time with a pause of 0.3 seconds after each and the User-Agent 'research-check', and writes `leaflets.json`. The NHS leaflets come from the publications in the seven collections of screening information leaflets. A publication is read only if it has a single English HTML leaflet, leaving aside audio, sign-language, easy-read and large-print versions, and each of its translated HTML leaflets is paired with that English one. The guides are the detailed guides that a search of GOV.UK for 'Homes for Ukraine' finds, each beside its editions in other languages. The Afghan resettlement guidance, which the pilot also listed, is read by the same rule. A pair is kept when its translation is in one of the 27 languages that StillSays compares, no change note other than one about translations, formats or titles is dated after the translation first appeared (for the guides, after the translation was last updated), both pages have text, neither is withdrawn, and the translation is written mainly in the script of its language, in simplified characters for Chinese. For a language written in Latin letters, more than half of the letters of the translation must be Latin; for any other, more than half of its letters outside the Latin script must be in the script of the language. The file records how many pairs each part of the rule left out. Each page is kept with two checksums: one of the HTML body that the Content API gave, and one of the Markdown that `bench/leaflet-text.ts` makes of it, which is the text that the checks read.

The division is drawn once, when the file is written, and before any finding on these pairs has been read other than those of the pilot. The 13 pairs that the pilot read are 'seen' and are not read again: the leaflets on colposcopy and on colonoscopy in Spanish, Polish, Arabic, Hindi, Urdu and French, and the Arabic instructions for the bowel screening kit. In each language the other pairs are sorted by their id and shuffled with the generator of `bench/random.ts`, seeded with '20261220/' followed by the language code. The first half, rounded up, is 'untouched' and the rest is for 'planting'. The division is made within each language so that every language with at least two pairs left has pairs in both halves. `leaflets.json` records the seed, the number of pairs in each part and language, and a checksum of the division.

The division was first drawn at 01:26 UTC on 20 December 2026 with a test of the script that weighed all letters alike. That test left out one simplified Chinese leaflet, the instructions for the bowel screening kit, whose short text holds more Latin letters in abbreviations and addresses than Chinese characters. The test was changed to the one above, and the pairs were fetched and the division drawn again with the same seed, before any finding on the pairs had been read. Only the Chinese pairs could fall differently.

The rule kept 224 pairs in 25 languages: 180 NHS leaflets from 16 publications and 44 guides from 22. It left out 264 pairs with a later change note, 270 translations of publications with several English parts, 9 of publications without an English HTML leaflet and 60 in languages that StillSays does not compare. The two Afghan pairs in Pashto are among those with a later change note, since their contact details were updated after they had been translated. Of the 224 pairs, 13 are seen, 109 untouched (86 leaflets and 23 guides) and 102 for planting (81 and 21). The checksum of the division is `f591b62a32af497cae004799cb67e436c2c035bd44e951352fe32a391f0fffc0`.

### 2. Findings on the untouched pairs

`node bench/leaflet-run.ts --part untouched` reads each untouched pair with version 0.2.0 by rules alone, without an English version, as `bench/letter-run.ts` reads the letters. The HTML of each page is turned into simple Markdown, the text reader of StillSays reads it as a pasted text, and the two texts are compared in the mode 'translation'. Every finding counts as a needless flag, under the check that raised it, and is given in 40 English sentences, all findings and strong findings apart. Each finding is also counted as the page would show it, as a main finding, a hint or left out, under the display that `public/evidence.json` sets for each language and check, by the code of the page (`src/app/places.ts`). That display is not decided again from these pairs.

### 3. Planted errors

`node bench/leaflet-run.ts --part planting` reads each planting pair as it is, then with one error planted at a time, with the planting code and kinds that the letters used: those of `kindsFor` in `bench/translation-run.ts`, up to 150 errors of each kind on each side in each language, from the seed 'leaflets/' followed by the language code. As for the letters, errors go only into pairs whose two sides the reader of StillSays cut into the same blocks and sentences, the leaflets' own web and email addresses are changed and none are added, and an added sentence comes from another leaflet of the same language. The seven kinds that leave out a part of a letter, such as the greeting or the sign-off, are not planted, since leaflets do not have those parts. An error counts as caught when a finding of the right check that the pair without the error did not give points to the changed sentence. Errors in list labels are counted apart. Shares are given with 95% Wilson intervals.

### 4. The English version

The checks of negations and passages can also run after the page has turned the translation into English. The run that does so (`--layer back-translation`) reads the untouched and the planting pairs of a language again with the translation model of the page, and plants only the kinds of error of those two checks. It takes some minutes a language. It was started once, with `--budget 14 --rate 0.1`, so that it would end within 15 minutes, and only for the five languages whose models were already on the computer (Spanish, Polish, Arabic, Hindi and Urdu), so that it fetched nothing. Languages are taken in the order of `bench/languages.ts`. A language is started only when its sentences still to be translated, with 300 more for planted negations, fit in what is left of the 14 minutes at the slowest rate measured so far in the run, or at 0.1 seconds a sentence before the first measurement. The rate is measured on the whole time of each part, so it errs on the slow side. The other languages with a model, and any of the five that do not fit, are left for a run on a computing cluster.

### 5. Findings for blind judging

`node bench/blind-export.ts <items.json> <key.json> --corpus leaflets` writes every finding on the untouched pairs, by rules alone and, where the English version was made, with it, in the blind form of `judgements-0.2.0.json`. Each item gives both passages with a sentence of context on each side, the language, whether the finding is strong or weak and the wording that the page shows, but not the check, the rule or any count. The items are shuffled with the seed 'blind/leaflets'. The key that ties each item to its finding is written apart and kept from the judge. The items quote the leaflets and are kept outside this repository.

### 6. Blind judging

The 440 findings written in step 5 were judged blind on 20 December 2026 by Claude Opus 5.5 at effort 'xhigh', with the instruction of the judgements of 17 December, unchanged. `PROMPTS.md` gives the instruction and the settings of the run. `node bench/judgement-import.ts <items.json> <key.json> <judgements.json> --corpus leaflets` reads the untouched pairs again, from the cache and with the cached English versions, joins each verdict to its finding and writes `judgements-leaflets.json`. It records, for each finding, every reading in which it stands and how the page would show it there, and it prints a warning wherever the judged findings and the counts of `results-leaflets.json` disagree. They agree in every language, reading and check.

## Translations marked by professional annotators

`node --max-old-space-size=500 bench/annotations.ts` sets the findings of version 0.2.0 beside the errors that professional annotators had marked under MQM. It fetches the WMT24 annotations for English to Spanish (google/wmt-mqm-human-evaluation) and round two of the main phase of Bio-MQM, English to Spanish, French, Italian and Portuguese (amazon-science/bio-mqm-dataset). Both are fetched at the revisions and checksums pinned in `corpora.json`, with the User-Agent 'research-check'. `reference_r1.json`, an earlier version of a Bio-MQM reference by the same annotator, is not fetched, and the second annotation of a segment is left out, so that each segment has one annotator. The word lists that pick out errors involving a number, a date or a negation are in `bench/annotation-data.ts`, apart from those of the checks. The run takes under a minute and writes counts only to `results-annotations.json`. These annotations were first read on 19 December 2026 by separate scripts, whose 2,056 counts the run reproduces.
