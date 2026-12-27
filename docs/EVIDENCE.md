# Tests of StillSays

StillSays compares two versions of a document and points to places where a fact may have changed. This report says how often version 0.2.0 of its checks finds an error that is there, how often it points to a place where nothing is wrong, and where it does badly. A reader who relies on the tool needs to know the last of these first.

The method is the one used for diagnostic tests in medicine. A test is judged by the cases it catches among those that have the condition and by the alarms it raises among those that do not. Here the condition is an error put into a correct text on purpose, so its place is always known.

## Main results

The figures that decide what the page shows come from texts that were read once, after the rules of version 0.2.0 had been frozen. There are three such sets of untouched text. WMT24++ holds news, social media posts, speech transcripts and stories translated by people, and six of its languages were used: Spanish, French, Polish, Arabic, Hindi and Urdu. The second set is 48 invented letters and leaflets in the same six languages, written and translated by a language model. The third is 120 heavier rewrites of GOV.UK guidance, also made by language models. Some 24,000 errors were planted in them, one at a time, and about 22,000 of them are of the kinds in the main tables.

Changed figures are what StillSays finds best. On WMT24++, it found 99% or more of the changed numbers and of the changed web and email addresses, and all the changed dates, in each of the six languages. On the letters, it missed 2 of 1,733 changed numbers and no date, time or address. It pointed to a correct number at most 0.6 times in 40 sentences, about the length of a two-page letter, and at most 0.2 times among its main findings.

Negations are harder, because translators often turn a thought round. With its word lists alone, StillSays found 73% to 89% of the removed negations on WMT24++ in five of the six languages, but only 30% in Arabic. It found 92% to 97% of the added ones. These shares include weaker hints, which the page keeps in a separate group. As main findings, it caught 63% of the removed negations in Spanish and 65% in Urdu, the two languages in which this check stays a main finding. On the letters, whose sentences are plainer, it found 84% to 98% of the removed negations.

A missing sentence is almost never found until the page has turned the translation back into English. With that English version, StillSays found 76% to 88% of the missing sentences on WMT24++ and 86% to 99% on the letters. Without it, a missing sentence was found once in 5,411 cases.

In the heavier rewrites, where both texts are in English, it found all the changed dates, 99% or more of the changed numbers, 96% of the removed negations and 97% of the cases in which 'must' had become 'should'. It found 75% of the cases in which 'will' had become 'may'. Of the missing sentences it found 87%, and of the missing paragraphs 82%, but only 64% and 45% of them as main findings.

The release rule, which decides whether the findings of a check are main findings, hints or left out, was applied to the untouched texts. It moved the negation check by word lists from the main findings to the hints in French, Polish and Hindi. In Arabic, where that check raised almost four strong findings in 40 sentences of correct text, it left the check out. Four checks after the translation into English changed as well, and 'The release rule and the page' gives every change.

A language model, Claude Opus 5.5, read every finding on WMT24++ and the letters without being told how it arose. Of the 1,539 findings, it judged 42 to point to a real difference that could mislead a reader and 164 to a true difference that changes nothing for the reader. It judged 1,326 to point to no difference at all and could not decide 7. No person has checked these verdicts.

Two later tests used real translations, read after version 0.2.0 had been frozen, and both show the checks in a harsher light. Neither changes what the page shows. The first took 109 pairs of an English GOV.UK leaflet or guide and the translation that its publisher had put online, in 25 languages, with no error planted. By rules alone, the page would have shown 67 main findings in their 10,423 sentences, 0.26 in 40, and 299 hints. The same blind judge found 47 of the 67 main findings false, 5 harmless and 9 real, and could not decide 6. A reader would thus meet a false main finding about once in every five or six documents of 40 sentences (0.18 in 40). Five of the 9 real ones can be checked by anybody, because the digits differ from the English. They point to a rate of 5 in 10,000 given as 5 in 1,000 in an Urdu leaflet and to one of 11 in 100 given as 50 in 100 in a Gujarati leaflet. They also point to a wrong telephone number for the Information Commissioner's Office in the Russian and Ukrainian versions of a privacy notice. The other 4 rest on the judge's reading of Ukrainian alone. With the English version, made in five of the languages, the checks of negation and passages gave 21 main findings in 1,595 sentences, and the judge found 17 of them false and none real.

Errors could be planted only in the 29 of 102 leaflet pairs whose two sides StillSays cut into the same blocks and sentences, in 12 languages. There, by rules alone, it found none of 1,304 missing sentences and none of 1,366 added ones, and only 75 of 143 changed units. It found 800 of 804 changed figures, 85% to 99% of the removed or added negations and 1,117 of 1,394 missing paragraphs, though none of these paragraphs as a main finding. With the English version, in Spanish, Arabic, Hindi and Urdu, it found 431 of 501 missing sentences, 478 of 527 missing paragraphs and 429 of 450 added sentences.

The second test set the findings beside the errors that professional annotators had marked under the MQM scheme. Its texts are machine and human translations from WMT24, English to Spanish, and from Bio-MQM, a set of biomedical abstracts in Spanish, French, Italian and Portuguese. On WMT24, only 8 of the 340 main findings (2%) fell on words that an annotator had marked as an accuracy error, and 245 stood in segments where nothing had been marked at all. Negation by word lists gave 310 of the 340. On Bio-MQM, 38 of 267 main findings (14%) fell on a marked accuracy error. But 146 of the 267 stood in English sentences that write decimals with a raised dot ('13·4'), which the number check reads as two figures. The number check is built for one kind of error, a figure in digits that the other side lacks. Where an annotator had marked such an error as major, a finding pointed to it in 3 of 3 cases on WMT24 and 8 of 11 on Bio-MQM. Of all major accuracy errors that involve a number, a date, a negation or an omission, it pointed to 9 of 40 and 80 of 318, about 1 in 4. The sections 'Published translations of GOV.UK leaflets' and 'Translations marked by professional annotators' say what each of these figures can and cannot show.

The final split of version 0.1.0 (FLORES-200, NTREX-128 and the light rewrites) was read a second time. Its figures cover all 27 languages and appear below as a second use. They deserve less trust, because rules were changed after the first reading had been seen.

## Texts

The table lists every source, who wrote or translated it and what it was used for.

| Source | What it holds | Written or translated by | Licence | Use here |
|---|---|---|---|---|
| [FLORES-200](https://github.com/facebookresearch/flores) | 2,009 sentences from 562 English web articles (news, non-fiction for children and a travel guide), in some 200 languages | Professional translators | CC BY-SA 4.0 | Final split, read twice |
| [NTREX-128](https://github.com/MicrosoftTranslator/NTREX) | 1,997 sentences from 123 English news articles, in 128 languages | Professional translators | CC BY-SA 4.0 | Development, and rows 901 to 1000 in the final split |
| [TICO-19](https://tico-19.github.io/) | 3,071 sentences of public health and travel information on COVID-19, in 36 languages | Professional translators | CC0 | Development |
| [WMT24++](https://huggingface.co/datasets/google/wmt24pp) | News, social media posts, speech transcripts and literary prose, in 55 languages and dialects | Professional translators, with the post-edited references | Apache-2.0 | Untouched, read once |
| Invented letters (`bench/data/letters.json`) | 48 letters and leaflets of the kinds that offices in the United Kingdom send, eight in each of six languages | Claude Sonnet 5.5, in English and in translation, on 17 December 2026 at medium effort | MIT | Untouched, read once |
| [GOV.UK](https://www.gov.uk/) | 40 passages of public guidance, about 225 words each | GOV.UK | Open Government Licence v3.0 | Originals of the rewrites |
| Light rewrites (`bench/data/rewrites.json`) | 159 rewrites of those passages, put into plain English or polished | Claude Haiku 5.5 and Claude Sonnet 5.5, on 16 December 2026 at low effort | Open Government Licence v3.0 | 119 in the final split, read twice |
| Heavier rewrites (`bench/data/rewrites-plain.json`) | 160 rewrites, made easy to read or about half as long | Claude Haiku 5.5 and Claude Sonnet 5.5, on 17 December 2026 at low effort | Open Government Licence v3.0 | 120 untouched, read once |
| Published GOV.UK leaflets (`bench/data/leaflets.json`) | 224 pairs of an English page on GOV.UK and its published translation, in 25 languages: 180 NHS screening leaflets from 16 publications and 44 Homes for Ukraine guides from 22 | The publishers' translators. GOV.UK does not say who they were or how the translations were checked. | Open Government Licence v3.0 | 109 untouched and 102 for planting, read once. 13 read in a pilot and not used |
| [WMT24 MQM](https://github.com/google/wmt-mqm-human-evaluation) | 9,330 segments of WMT24 news, social media posts, speech and literary prose, English to Spanish, from 14 machine translation systems and the human reference, with every error marked | Professional annotators engaged by Unbabel, one to each segment | Apache-2.0 | Untouched, read once. Counts only |
| [Bio-MQM](https://github.com/amazon-science/bio-mqm-dataset) | 9,450 segments of biomedical abstracts, English to Spanish, French, Italian and Portuguese, translated by systems and by people, with every error marked | Expert linguists (Zouhar et al., 2024) | Apache-2.0 | Untouched, read once. Counts only |

The published translations of FLORES-200, NTREX-128, TICO-19, WMT24++ and the GOV.UK leaflets were made by people. The letters, their translations and all the rewrites were written by language models, whose requests, dates and settings are in `bench/data/PROMPTS.md`. No speaker of the six languages has checked the translations of the letters.

The WMT24++ varieties are Spanish of Mexico, French of France, Polish, Arabic of Saudi Arabia, Hindi and Urdu of Pakistan. Segments that its authors mark as bad sources are left out, which leaves 2,356 sentences in 73 documents in each language.

The translated texts are downloaded when the test runs and checked against fixed checksums. This project keeps only quotations from them, each under the licence that its folder or file states. They are ten sentences from FLORES-200 in `bench/data/corpus-errors.json`, the 60 pairs of the comparison with a chatbot in `bench/chatbot`, and the passages around each judged finding in `bench/data/judgements-0.2.0.json` and, for the GOV.UK leaflets, in `bench/data/judgements-leaflets.json`. Of the annotated translations, only counts are kept, in `bench/data/results-annotations.json`. `bench/data/misses-0.1.0.json` quotes them as well, since it gives the words, sentences and paragraphs of every error that version 0.1.0 missed. `bench/data/corpora.json` lists the files that are downloaded, with their checksums.

TICO-19 contains rows in which the two sentences do not belong together, because the translation slipped by a line. A row is left out when two things hold. The length of the translation departs by more than 1.8 times from what is usual in that language, and the two sentences share no figure, name or abbreviation. The rule does not look at what StillSays says about the row. It left out 608 of the 3,071 rows in Somali, 115 in French, 29 in Chinese and between 0 and 11 in each of the others.

## Use of each text

A test on text that has helped to shape the rules says less than a test on text that has not. Every figure in this report and in `public/evidence.json` is therefore labelled by the use of its text.

| Texts | Version 0.1.0 | Version 0.2.0 | Label |
|---|---|---|---|
| Rows 1 to 900 of NTREX-128, the development part of TICO-19, 10 GOV.UK passages and their rewrites | Rules written on them | Rules written on them | Not published |
| Rows 1001 to 1997 of NTREX-128, the test part of TICO-19 | Two trials, with one rule changed between them | No figure taken from them | Not published |
| FLORES-200, rows 901 to 1000 of NTREX-128, 119 light rewrites | Read once, on 16 December 2026 | Read again, on 17 December 2026 | 'first use', then 'second use' |
| WMT24++, the invented letters, 120 heavier rewrites | Not read | Read once, on 17 December 2026 | 'untouched' |
| WMT24 MQM and Bio-MQM | Not read | Read once, on 19 December 2026 | 'untouched' |
| 13 pairs of GOV.UK leaflets | Not read | Read in a pilot on 19 December 2026 | Not published |
| The other 211 pairs of GOV.UK leaflets | Not read | Read once, on 20 December 2026 | 'untouched' |

The final split was built for version 0.1.0 from text on which no check had been run. It holds all of FLORES-200, rows 901 to 1000 of NTREX-128 without rows 979 and 982, which an early trial had printed, and the 119 light rewrites of the 30 GOV.UK passages that the rules were not written on. FLORES-200 was added because in the eight languages that the word lists were written on, the other two sources had only those 100 rows of NTREX-128 left. Version 0.1.0 read the final split once and recorded its figures in the results file of the page.

After that reading, the faults behind its misses and needless flags were reviewed, and the rules were changed on development text for version 0.2.0. The final split was then read a second time. A rule written to mend a miss of the first reading may do better on these texts than on others. The second reading is therefore not a test on unseen text, and its figures are published as a second use. The figures of 0.1.0 are kept in `public/evidence.json` as the first use, and `bench/data/evidence-0.1.0.json` keeps the file that 0.1.0 wrote. Version 0.1.0 was never released as a site.

The untouched texts were added after the final split had been read twice. No rule was written or changed with any of them in view, and each was read once, with version 0.2.0, after its rules had been frozen. `bench/splits.ts` holds the same division in a form that the test reads. The annotated translations and the GOV.UK leaflets came later still, and no rule has changed since version 0.2.0 was frozen on 17 December 2026. The annotated translations were read a second time on 20 December 2026, by the code that now runs that test, to confirm that it gives the counts of the first reading. With the same rules, such a reading repeats the counts and adds no use of the texts. The English and the human reference of WMT24 MQM overlap with WMT24++, which version 0.2.0 had read once.

The 60 pairs of the comparison with a chatbot come from the final split. The chatbot and version 0.1.0 saw them blind, and version 0.2.0 saw them as a second use.

## The first and the second use of the final split

The two readings of the final split can be set side by side, since the errors were planted with the same seeds in the same places. Kurdish (Sorani) is the exception, because its language code changed from 'ku' to 'ckb' and its errors fell elsewhere. With list labels counted in both readings, version 0.2.0 caught 92% of the negation errors by word lists, against 88% for 0.1.0, and 95% with the English version, against 90%. It caught 679 negation errors that 0.1.0 had missed and missed 67 that 0.1.0 had caught. The price was more needless flags on negation, which rose from 1.4 to 1.7 in 40 sentences by word lists and from 1.1 to 1.4 with English. Numbers, dates, times, addresses and passages changed by less than a point. The table 'Final split, first and second use side by side' gives the counts, and `bench/data/rerun-0.2.0.json` pairs every error of the two readings.

## Rule changes between 0.1.0 and 0.2.0

All the changes were made on development text, after a review of the faults behind the misses and needless flags of the first reading of the final split.

| Check | Change |
|---|---|
| Numbers | Fractions are read correctly. Units, currencies, percentages and minus signs are compared, and a likely conversion between units is a hint. The same duration in another unit is a hint. Telephone numbers are compared digit by digit, though their groups of digits may stand in any order, and the letters of postcodes and references are compared. Values exchanged between neighbouring sentences are reported. 'One' turned into 'two' in words is a main finding in rewrites and a hint in translations. The French numbers 17 to 19 and 70 to 99 in words, 'a dozen' and 'two decades' are read. An address such as '24 Mill Lane' and the Portuguese 'mm' and 'mi' are no longer read as multipliers. Numbers that label a clause or a list item are not compared. |
| Times and dates | Times such as '2-4pm', 'half past' and '0900', and words for parts of the day, are read. A day and a month that changed places are reported. The verb 'may' is no longer read as the month. Two different weekday names give a main finding. Limits such as 'no more than' and 'more than', 'at least' and 'at most', or 'before' and 'after' are compared. |
| Negation | A lost 'not' is excused by the next sentence only if that sentence has an unexplained negative of its own. A lost 'without' beside 'nobody' is a main finding. Polite phrases and 'free' raise no main finding. A softening word excuses a difference only when it is not on both sides. A main finding by word lists stays a main finding when the English version agrees. |
| Obligation, in rewrites | A negated duty is read as one thing. 'Must' turned into 'should' or 'may', and 'will' turned into 'may', stay main findings, and other swaps are hints. 'You'll' is read as 'you will'. |
| Passages | A missing passage of a few words without a figure, a link or a negative, such as a greeting, a sign-off, a title or a label, never gives a main finding. Passages without a partner that face each other are paired, or become hints. A translation that stops early, two identical texts and two unrelated texts give a warning. |
| Languages | Kurdish (Sorani) has the code 'ckb' throughout. |

On the development rows, the changes raised the lost negatives found as main findings from 1,022 to 1,081 of 1,732, and those found as hints from 262 to 370. Added negatives found as main findings rose from 1,331 to 1,369 of 1,760. In rewrites, 'will' turned into 'may' was found 44 times in 46, against 25 before. These development figures were measured while the rules were being changed, and the results files of this repository do not hold them.

## Documents

The page compares whole documents, so the test does the same. Sentences were put back into paragraphs of at most four and into documents of about 40 sentences, the length of a two-page letter. Sentences of the same article stay together and in order. A segment of WMT24++ often holds several sentences, so it counts for the sentences in it, and segments of the same kind of text are joined into documents of up to letter length. StillSays had to find out by itself which sentence belongs to which, as it does for a visitor.

## Planted errors

One error was planted at a time, in one place of one document. The place was chosen at random from a fixed starting number, so the same errors come up again whenever the test is run. Up to 150 errors of each kind were planted in each language and set of texts, or as many as the text allowed.

| Kind | Change made |
|---|---|
| Figures | One digit changed, two neighbouring digits swapped, ten times more or less, or another number in its place. Numbers written as words were replaced on the English side. |
| Dates | The day, the month or the year changed on the English side |
| Times | The hour or the minutes changed on the English side |
| Links and emails | One letter or digit of the address changed. The sources contain almost no addresses, so the same address was first added to both versions. |
| Negation | A negation removed or added on the English side, and also in the translation in the eleven languages for which rules could be written that leave a sound sentence |
| Passages | A sentence or a whole paragraph left out of the translation, or a sentence from another document added to it |
| Obligation, in rewrites only | 'Must' turned into 'should' or 'may', and 'will' into 'may' |

A language model, Claude Opus 5.5, read more than 130 of the altered sentences in twelve languages while version 0.1.0 was being written, to see that each still made sense and said something else than before. Some read awkwardly, above all Hindi and Urdu sentences with an added negation. None had kept its meaning. No speaker of these languages has checked them.

Four kinds of error were added for version 0.2.0: a unit or currency changed, a limit reversed (such as 'at least' to 'at most', or 'before' to 'after'), a weekday changed, and two values exchanged between neighbouring sentences. They are counted apart, in tables of their own, for two reasons. The figures of 0.1.0 do not include them, so leaving them out of the main tables keeps the two readings comparable. The rules also know limits and weekdays only in the twelve languages whose word lists have them, so in the main tables these kinds would mostly measure which languages have word lists.

Errors that fell in a list label are counted apart as well. Version 0.2.0 reads a number that labels a clause or a list item, such as '(4)' or '4.', as a label and does not compare it, so an error planted there is not meant to be reported. The main tables leave these errors out, so that the share caught describes the figures that the rules compare. Some of these errors were caught all the same. On WMT24++, 64 number errors fell in list labels, and 10 of them were caught. On the final split, 18 fell in list labels, and 17 of them were caught, 13 of the 14 in Turkish among them.

The letters have parts that articles lack. Seven further kinds of error left out such a part: the greeting, the sign-off, the job title, a row of a table, or the sentence after the greeting, before the sign-off or beside a table. These errors have a table of their own.

## Counting

An error counts as caught when StillSays points to the sentence that holds it, with a finding of the right kind that the untouched document did not give. A finding somewhere else in the document does not count.

In the translations, every finding in a document without a planted error counts as a needless flag. That is strict, because the published translations contain real mistakes and some of these findings are right. In the rewrites, findings that the judge filed as real changes of meaning are not counted as needless, since a language model made those changes and a reader should see them. 'Needless flags' is the number to expect in 40 sentences.

StillSays gives main findings and hints. A hint is a finding that the rules themselves consider less certain, or a finding of a check that the release rule shows as hints only. The tables give the needless flags of all findings first and those of the strong findings in brackets. Where the hints of a check are left out, the tables count what the page shows and give the hints left out apart.

The range in brackets after each share is the 95% interval (Wilson's method), rounded outwards. With 150 errors tested, a result of 90% is uncertain by about five points either way. An asterisk marks tests with fewer than 100 errors, which are small tests.

## The release rule and the page

The release rule was fixed before the final test of version 0.1.0 and has not changed. The strong findings of a check are main findings when they come to no more than 1 needless flag in 40 sentences. Up to 3, they are shown as hints. Above that the check is left out for that language. The hints of a check are left out when they alone come to more than 3.

For version 0.2.0, the rule is applied to untouched text wherever a language has it: WMT24++ and the letters together for Spanish, French, Polish, Arabic, Hindi and Urdu, and the heavier rewrites for English rewrites. The other 21 languages have only the final split, read a second time, and the page says so beside their figures. As in 0.1.0, every finding in the translations counts. On the untouched text, eight checks came out otherwise than on the final split alone.

| Language | Check | Strong findings in 40 untouched sentences | Hints in 40 untouched sentences | Shown now | Shown on the final split alone |
|---|---|---|---|---|---|
| French | Negation, by word lists | 1.25 | 1.22 | Hint | Main |
| Polish | Negation, by word lists | 1.15 | 1.30 | Hint | Main |
| Polish | Negation, with English | 1.03 | 1.29 | Hint | Main |
| Arabic | Negation, by word lists | 3.78 | 1.59 | Left out | Main |
| Arabic | Negation, with English | 1.54 | 1.73 | Hint | Main |
| Arabic | Passages, with English | 1.30 | 2.10 | Hint | Main |
| Hindi | Negation, by word lists | 1.47 | 1.90 | Hint | Main |
| Hindi | Passages, with English | 0.87 | 3.73 | Main, hints left out | Main |

Leaving out the findings that the judge filed as real differences changes none of these decisions. French negation by word lists still comes to 1.25 strong findings in 40 sentences, and Arabic to 3.74. In Arabic, a lost or added negation is now looked for only after the translation into English, and then as a hint. The table 'The release rule on untouched text' gives the counts for every check of the six languages.

Two checks can work in two ways. Without a translation model, StillSays looks for negations with a word list of the other language, and for missing paragraphs by the layout alone. With the model, it turns the translation back into English and compares two English texts. The tables call this 'with English'. Because it takes longer, it was tested on a random part of the same documents. On the final split, that part is 24 documents in Spanish, Polish, Arabic, Hindi, Urdu and French and 18 in each of the other languages. On WMT24++ it is 12 documents in each language, and on the letters it is all of them. Somali, Punjabi, Pashto, Kurdish (Sorani) and Tigrinya have no translation model.

## Findings on text without a planted error

A finding on text without a planted error is not always wrong. The published translations hold real mistakes, and language models sometimes change a meaning when they rewrite. To tell these cases apart, a language model, Claude Opus 5.5 (`claude-opus-5-5`, effort 'xhigh'), judged the findings on 17 December 2026. It judged every finding on the untouched texts and on the light rewrites, apart from seven that are described below, and a seeded random sample of 150 of the 747 main findings on the final split. It saw the two passages, a sentence of context on each side and the wording that the page shows, but not the rule that raised the finding, its strength or any count. It filed each finding as real (a difference that could lead a reader to act wrongly), harmless (a true difference that changes nothing a reader must do, pay, know or expect), false (no such difference) or unsure, and gave a reason. Its instruction is in `bench/data/PROMPTS.md` and its 1,980 verdicts are in `bench/data/judgements-0.2.0.json`. No person has checked them. The judge said that it was less sure of Urdu and Hindi idiom, of dialectal Arabic and of the less familiar languages of FLORES-200.

| Texts | Findings judged | Real | Harmless | False | Unsure |
|---|---|---|---|---|---|
| WMT24++ (untouched) | 1,496 | 42 | 161 | 1,286 | 7 |
| Invented letters (untouched) | 43 | 0 | 3 | 40 | 0 |
| Heavier rewrites (untouched) | 260 | 10 | 84 | 165 | 1 |
| Light rewrites (second use) | 31 | 0 | 0 | 31 | 0 |
| FLORES-200 and NTREX-128 (second use), sample of main findings | 150 | 9 | 11 | 130 | 0 |
| Published GOV.UK leaflets (untouched), judged on 20 December 2026 | 440 | 29 | 139 | 249 | 23 |

Most findings on correct text point to nothing. On WMT24++, fewer than 3% pointed to a real difference, so counting every finding as needless overstates the false flags only slightly. Among the main findings on the final split, real differences were commonest on numbers, at 5 of 41, in line with the mistakes listed under 'Mistakes in the published translations'. Of the 10 real changes in the heavier rewrites, 6 were missing or added passages, 3 weakened duties and 1 a negation. Seven weak findings of the English version on WMT24++ could not be matched to a judgement, because the English version paired the passages differently, and they count as needless. The table 'Findings on correct text, with the verdicts of the blind judge' gives the verdicts by check and by way of reading, and a finding raised both by word lists and with English counts in each.

For version 0.1.0, the same model had judged the findings on the light rewrites on 16 December 2026, after it had written the rules, so that judge knew the rules (`bench/data/rewrite-judgements.json`). Neither judgement found a real change of meaning among them.

## Published translations of GOV.UK leaflets

The texts that StillSays is meant for are official leaflets and letters translated by people, and GOV.UK publishes many of them beside their English originals. On 20 December 2026, 224 such pairs in 25 languages were fetched and divided by a rule written down beforehand in `bench/data/README.md`. Most are patient leaflets of the NHS screening programmes in England, and the rest are guides of the Homes for Ukraine scheme in Ukrainian and Russian. Thirteen pairs had been read in a pilot the day before and were set aside. Of the others, 109 were kept untouched and 102 were set aside for planting, at random within each language. Each pair was read once with version 0.2.0, whose display of each check was taken from `public/evidence.json` and not decided again. Every finding on the untouched pairs, 440 in all, was then judged blind by the same model, with the same instruction, as the findings of 17 December (`bench/data/judgements-leaflets.json`). The judge said that it was less sure of Arabic, Urdu, Hindi and Bengali, and least sure of eleven languages that include Tamil, Somali, Pashto and Punjabi. No person has checked its verdicts.

The findings on the untouched pairs are the nearest measure of what a user would meet. By rules alone, the page would have shown 67 main findings in 10,423 sentences, 0.26 in 40, and the judge found 47 of them false, 5 harmless, 9 real and 6 undecidable. It would also have shown 299 hints, 1.15 in 40, of which 137 were false, 126 harmless and 19 real. On the 86 NHS leaflets, 32 of the 36 main findings were false, 0.15 in 40. The 23 Homes for Ukraine guides drew 31 main findings in 1,985 sentences, 0.62 in 40, and 33 of all 67 came from Ukrainian. In places, these translations follow another version of the English page or put its sentences in another order. Some findings therefore set sentences against each other that are not translations of each other, and all 6 undecided verdicts are of this kind.

Of the 9 main findings that the judge found real, 5 concern figures, and anybody can check them against the English, because the digits differ. Two point to the same Urdu rate of 5 in 10,000 given as 5 in 1,000 (0.05% as 0.5%), and one to a Gujarati rate of 11 in 100 given as 50 in 100. The other two point to the telephone number of the Information Commissioner's Office, given as '0203' for '0303' in the Russian and Ukrainian privacy notices. The remaining 4 are findings of the negation check in the Ukrainian guides, where the judge found a statement of the English reversed or left out. These 4 rest on the judge's reading alone. Since the guides follow another version of the English page in places, such a difference may come from that version and not from a mistake of the translator. On 20 December 2026, the 5 findings that anybody can check, four errors in all, were reported to GOV.UK through the 'Report a problem with this page' form of each translated page. The other 4 were not reported.

With the English version, made in Spanish, Polish, Arabic, Hindi and Urdu, the checks of negation and passages gave 21 main findings in 1,595 sentences, 0.53 in 40. The judge found 17 of them false, 4 harmless and none real. In Spanish, that version raised more main findings on negation than the word lists did (13 against 10), and only 1 of the 13 pointed to a true difference. The 42 findings left out by the display were mostly the Arabic negations by word lists (37), and the judge found 36 of the 42 false.

These counts say how often the page would raise a needless main finding on leaflets of this kind. Taken together, the languages stay within the release rule, which allows at most one needless main finding in 40 sentences, but not each of them. Ukrainian came to 1.19 main findings in 40 sentences, 0.65 of them false, and Spanish with the English version to 1.03, 0.95 of them false. The counts cannot say how many real mistakes the leaflets hold, since nobody searched them for mistakes that StillSays missed. They rest on one judge, a language model, and on few pairs in many languages: Hindi has one untouched pair of 19 sentences, and French one of 124.

Errors were planted, one at a time, only in pairs whose two sides StillSays had cut into the same blocks and sentences, so that the place of an error was known on both. That held for only 29 of the 102 pairs, in 12 languages, and for 11 of the 21 pairs read with the English version. These are the tidier pairs, and the shares caught in them may be kinder than in the others. By rules alone, StillSays found none of the 1,304 missing sentences and none of the 1,366 added ones, which bears out the weakest result of the other tests. It found 75 of 143 changed units or currencies (52%), none of them in Gujarati, Russian, Chinese or Punjabi. It found 1,117 of 1,394 missing paragraphs (80%), but none of them as a main finding. It found 800 of 804 changed figures and 85% to 99% of the removed or added negations. With the English version, in Spanish, Arabic, Hindi and Urdu, it found 431 of 501 missing sentences (86%), 478 of 527 missing paragraphs (91%) and 429 of 450 added sentences (95%). The tables headed 'Untouched: published GOV.UK leaflets' give every count, by language and by kind of error.

## Translations marked by professional annotators

A planted error is one that StillSays was built to find. To see how the findings compare with the errors that people find, they were set beside the work of professional annotators. Before StillSays existed, these annotators had marked every error in machine and human translations under the MQM scheme, with its category and severity. Two releases were used, both under Apache-2.0. The WMT24 annotations for English to Spanish cover 9,330 segments from 14 machine translation systems and the human reference, each read by one annotator. Bio-MQM (Zouhar et al., 2024) covers 9,450 segments of biomedical abstracts translated into Spanish, French, Italian and Portuguese. Version 0.2.0 had been frozen on 17 December 2026, and the annotations were first read on 19 December, so its figures there are untouched results. Each annotated segment became one paragraph, and the segments of one document and one system became one document on each side, as a user would paste them. No English version was made, and the passage check, which needs four paragraphs on each side, ran in 1,594 of the 3,239 documents. `bench/annotations.ts` fetches the releases at fixed revisions, checks them against pinned checksums and keeps only counts. It reproduces all 2,056 counts of the first reading.

On the machine translations of WMT24, the findings seldom fall where the annotators marked an error. Only 8 of the 340 main findings (2%, 95% interval 1% to 5%) overlap words marked as an accuracy error, 6 of them a major one, although 14% of the segments hold such an error. Negation by word lists gave 310 of the 340 main findings. Only 7 of these fell on a marked accuracy error, and 227 stood in segments where nothing at all had been marked. On Bio-MQM, 38 of 267 main findings (14%) fell on a marked accuracy error, for two narrow reasons. First, 146 of the 267 stand in English sentences that write decimals with a raised dot, as in '13·4 per cent', which the number check reads as the two figures 13 and 4. Only 7 of these 146 fall on a marked accuracy error, and in 143 of them the figure reported is a piece of such a decimal. Of the other 121 main findings, 31 do (26%). Second, 186 of the 273 findings of any kind on a major error come from two Spanish systems that left out parts of long segments full of statistics, and StillSays reports each lost figure.

Of the major accuracy errors that involve a number, a date, a negation or an omission, a finding pointed to 9 of 40 on WMT24 and 80 of 318 on Bio-MQM, about 1 in 4 in all. These four kinds take in fewer than one in seven of the major accuracy errors that the annotators marked. The number check is built for one kind of error, a figure in digits that the other side lacks. A finding pointed to 3 of 3 such errors on WMT24 and 8 of 11 on Bio-MQM, and a finding of some kind stood in the segment of 10 of the 11. Such errors are rare in the annotations, so these groups are small. Most marked errors of the four kinds are mistranslations around a figure, phrases that happen to hold a negative word, or omissions of words without a figure, and the rules are not built to see them. StillSays pointed to 2 of 13 such negation errors on WMT24 and 4 of 22 on Bio-MQM.

These figures cannot be read as rates of false findings. An annotator reads each segment once and can miss errors, and MQM has no counterpart of the judge's 'harmless'. A finding on an unmarked stretch is therefore not proved false, while one that lands on a stretch marked as a major accuracy error is shown real by professional judgement. Most of the texts are machine translations, which hold far more errors than the human translations that StillSays is meant for. The share of findings on a marked error therefore mixes the precision of the checks with the faults of the systems. On the human translations, 0 of 89 findings on WMT24 and 2 of 126 on Bio-MQM fell on a major accuracy error. The errors that involve a number, a date or a negation were picked out by word lists of their own, among marked stretches of at most ten words. No person has checked that each of them concerns what its word list suggests. The categories of the WMT24 file were sorted into accuracy errors and others by their names, since the annotation guidelines that define them (Unbabel's MQM 3.0 typology) could not be found. The documents are shorter than those of the other tests, which kept the passage check from running in half of them.

Fifteen findings could be read both by the blind judge and by the annotators, in Spanish segments of WMT24++ whose reference the post-editor had left unchanged. The judge called 13 of them false and 2 harmless, and the annotators had marked no error in the translation in any of the 15 segments. The two agree, but 15 findings are too few to measure the judge.

## Results

The tables below are written by `node bench/report.ts` from the saved results. Untouched texts come first and the second use of the final split after them. A share counts main findings and hints together unless its column says otherwise. Where the hints of a check are left out, it counts main findings only.

<!-- results: start -->

### Untouched: WMT24++, figures, dates and addresses

| Language | Numbers caught | Needless flags | Shown as | Dates caught | Needless flags | Times caught | Links and emails caught |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Spanish | 100% (99 to 100), 554 | 0.6 (0.1) | main | 100% (95 to 100), 75 * | 0.0 (0.0) | 100% (60 to 100), 6 * | 100% (98 to 100), 300 |
| Polish | 99% (98 to 100), 574 | 0.4 (0.1) | main | 100% (95 to 100), 76 * | 0.0 (0.0) | 100% (60 to 100), 6 * | 100% (98 to 100), 300 |
| Arabic | 100% (99 to 100), 555 | 0.6 (0.1) | main | 100% (95 to 100), 76 * | 0.0 (0.0) | 100% (60 to 100), 6 * | 100% (98 to 100), 300 |
| Hindi | 99% (98 to 100), 554 | 0.6 (0.1) | main | 100% (95 to 100), 76 * | 0.0 (0.0) | 100% (60 to 100), 6 * | over 99% (98 to 100), 300 |
| Urdu | over 99% (98 to 100), 554 | 0.3 (0.1) | main | 100% (95 to 100), 76 * | 0.0 (0.0) | 100% (60 to 100), 6 * | over 99% (98 to 100), 300 |
| French | 99% (97 to 100), 530 | 0.5 (0.2) | main | 100% (95 to 100), 76 * | 0.0 (0.0) | 100% (60 to 100), 6 * | 100% (98 to 100), 300 |

### Untouched: WMT24++, negation

| Language | Removed, by word lists | Added, by word lists | Needless flags | Shown as | Removed, with English | Added, with English | Needless flags | Shown as |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Spanish | 87% (82 to 91), 294 | 94% (90 to 97), 300 | 1.5 (0.6) | main | 85% (70 to 93), 39 * | 95% (86 to 99), 61 * | 1.2 (0.9) | main |
| Polish | 80% (74 to 84), 274 | 92% (88 to 95), 300 | 2.6 (1.2) | hint | 65% (48 to 79), 37 * | 87% (74 to 94), 52 * | 3.2 (1.4) | hint |
| Arabic | 30% (23 to 38), 161 | 95% (91 to 97), 250 | 5.9 (4.2) | left out | 55% (34 to 75), 20 * | 94% (83 to 98), 50 * | 5.3 (2.5) | hint |
| Hindi | 73% (68 to 79), 294 | 92% (86 to 96), 150 | 3.7 (1.6) | hint | 64% (49 to 77), 45 * | 74% (57 to 86), 35 * | 2.4 (1.0) | main |
| Urdu | 89% (85 to 93), 294 | 97% (94 to 99), 300 | 1.8 (0.7) | main | 84% (70 to 93), 44 * | 97% (90 to 100), 70 * | 1.4 (0.8) | main |
| French | 88% (83 to 92), 266 | 93% (89 to 96), 300 | 2.7 (1.4) | hint | 91% (77 to 97), 34 * | 98% (90 to 100), 58 * | 1.2 (0.4) | main |

### Untouched: WMT24++, missing and added passages

| Language | Paragraph missing, without English | Paragraph missing, with English | Sentence missing, with English | Sentence added, with English | Needless flags, with English | Shown as |
| --- | --- | --- | --- | --- | --- | --- |
| Spanish | 56% (48 to 64), 150 | 98% (89 to 100), 50 * | 80% (66 to 89), 50 * | 90% (78 to 96), 50 * | 1.7 (0.6) | main |
| Polish | 48% (40 to 56), 150 | 98% (89 to 100), 50 * | 80% (66 to 89), 50 * | 70% (56 to 81), 50 * | 1.4 (0.5) | main |
| Arabic | 33% (26 to 42), 150 | 96% (86 to 99), 50 * | 80% (66 to 89), 50 * | 94% (83 to 98), 50 * | 5.6 (2.1) | hint |
| Hindi | 13% (8 to 19), 150 | 82% (69 to 91), 50 * | 76% (62 to 86), 50 * | 52% (38 to 66), 50 * | 1.3 (1.3), 5.6 more left out | main, hints left out |
| Urdu | 42% (34 to 51), 150 | 98% (89 to 100), 50 * | 88% (76 to 95), 50 * | 100% (92 to 100), 50 * | 1.4 (0.5) | main |
| French | 55% (46 to 63), 150 | 94% (83 to 98), 50 * | 78% (64 to 88), 50 * | 100% (92 to 100), 50 * | 1.3 (0.1) | main |

### Untouched: invented letters, figures, dates and addresses

| Language | Numbers caught | Needless flags | Shown as | Dates caught | Needless flags | Times caught | Links and emails caught |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Spanish | 100% (98 to 100), 289 | 0.0 (0.0) | main | 100% (95 to 100), 79 * | 0.0 (0.0) | 100% (88 to 100), 30 * | 100% (67 to 100), 8 * |
| Polish | 100% (98 to 100), 205 | 0.0 (0.0) | main | 100% (93 to 100), 58 * | 0.0 (0.0) | 100% (86 to 100), 24 * | 100% (60 to 100), 6 * |
| Arabic | over 99% (98 to 100), 303 | 0.2 (0.0) | main | 100% (95 to 100), 83 * | 0.0 (0.0) | 100% (82 to 100), 18 * | 100% (70 to 100), 9 * |
| Hindi | 100% (98 to 100), 292 | 0.0 (0.0) | main | 100% (94 to 100), 65 * | 0.0 (0.0) | 100% (82 to 100), 18 * | 100% (67 to 100), 8 * |
| Urdu | over 99% (98 to 100), 304 | 0.0 (0.0) | main | 100% (94 to 100), 63 * | 0.0 (0.0) | 100% (75 to 100), 12 * | 100% (67 to 100), 8 * |
| French | 100% (98 to 100), 340 | 0.0 (0.0) | main | 100% (94 to 100), 72 * | 0.0 (0.0) | 100% (82 to 100), 18 * | 100% (70 to 100), 9 * |

### Untouched: invented letters, negation

| Language | Removed, by word lists | Added, by word lists | Needless flags | Shown as | Removed, with English | Added, with English | Needless flags | Shown as |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Spanish | 98% (89 to 100), 49 * | 98% (89 to 100), 48 * | 0.5 (0.2) | main | 96% (86 to 99), 49 * | 96% (86 to 99), 48 * | 0.5 (0.2) | main |
| Polish | 93% (78 to 99), 29 * | 100% (88 to 100), 29 * | 0.3 (0.2) | hint | 97% (82 to 100), 29 * | 100% (88 to 100), 29 * | 0.9 (0.3) | hint |
| Arabic | 84% (68 to 94), 32 * | 100% (90 to 100), 35 * | 0.9 (0.2) | left out | 94% (79 to 99), 32 * | 94% (81 to 99), 35 * | 0.2 (0.0) | hint |
| Hindi | 98% (87 to 100), 43 * | 98% (90 to 100), 53 * | 0.0 (0.0) | hint | 100% (91 to 100), 43 * | 98% (90 to 100), 53 * | 0.0 (0.0) | main |
| Urdu | 97% (86 to 100), 37 * | 96% (87 to 99), 54 * | 0.7 (0.2) | main | 95% (82 to 99), 37 * | 93% (82 to 98), 54 * | 0.7 (0.2) | main |
| French | 95% (84 to 99), 42 * | 100% (86 to 100), 25 * | 0.3 (0.2) | hint | 98% (87 to 100), 42 * | 96% (80 to 100), 25 * | 0.3 (0.2) | main |

### Untouched: invented letters, missing and added passages

| Language | Paragraph missing, without English | Paragraph missing, with English | Sentence missing, with English | Sentence added, with English | Needless flags, with English | Shown as |
| --- | --- | --- | --- | --- | --- | --- |
| Spanish | 90% (84 to 94), 150 | 87% (80 to 92), 150 | 90% (82 to 95), 92 * | 99% (94 to 100), 103 | 0.3 (0.2) | main |
| Polish | 88% (81 to 93), 138 | 91% (84 to 95), 138 | 97% (89 to 100), 63 * | 89% (80 to 95), 76 * | 0.2 (0.0) | main |
| Arabic | 86% (79 to 91), 150 | 89% (82 to 93), 150 | 95% (88 to 99), 82 * | 99% (93 to 100), 88 * | 0.0 (0.0) | hint |
| Hindi | 85% (78 to 91), 150 | 57% (49 to 65), 150 | 86% (76 to 93), 72 * | 78% (68 to 86), 96 * | 0.0 (0.0), 0.2 more left out | main, hints left out |
| Urdu | 85% (78 to 90), 150 | 87% (80 to 92), 150 | 95% (87 to 99), 80 * | 97% (90 to 99), 89 * | 0.0 (0.0) | main |
| French | 93% (88 to 97), 150 | 86% (79 to 91), 150 | 99% (92 to 100), 72 * | 97% (90 to 99), 92 * | 2.2 (0.0) | main |

### Untouched: invented letters, parts of a letter left out

| Passage left out | Caught without English | Caught by a main finding | Caught with English | Caught by a main finding |
| --- | --- | --- | --- | --- |
| greeting missing | 94% (81 to 99), 35 * | 0% | 100% (90 to 100), 35 * | 3% |
| sign-off missing | 100% (89 to 100), 32 * | 0% | 78% (61 to 89), 32 * | 0% |
| job title missing | 90% (74 to 97), 30 * | 0% | 100% (88 to 100), 30 * | 0% |
| row of a table missing | 99% (95 to 100), 174 | 0% | 99% (95 to 100), 174 | 73% |
| sentence after the greeting missing | 77% (60 to 88), 35 * | 0% | 57% (40 to 73), 35 * | 54% |
| sentence before the sign-off missing | 56% (39 to 72), 32 * | 0% | 84% (68 to 94), 32 * | 81% |
| sentence beside a table missing | 32% (23 to 43), 84 * | 0% | 95% (88 to 99), 84 * | 71% |

### Untouched: heavier rewrites

| Check | Error planted | Caught | Caught by a main finding | Needless flags of the check | Shown as |
| --- | --- | --- | --- | --- | --- |
| Numbers | one digit changed | 99% (96 to 100), 150 | 97% | 0.4 (0.0) | main |
|  | two digits swapped | 100% (97 to 100), 150 | 97% |  |  |
|  | ten times more or less | 99% (96 to 100), 150 | 96% |  |  |
|  | number replaced | 100% (97 to 100), 150 | 96% |  |  |
|  | number in words replaced | 100% (20 to 100), 1 * | 100% |  |  |
| Dates | day changed | 100% (93 to 100), 60 * | 100% | 0.0 (0.0) | main |
|  | month changed | 100% (93 to 100), 60 * | 100% |  |  |
|  | year changed | 100% (95 to 100), 77 * | 100% |  |  |
| Times | hour changed | 100% (51 to 100), 4 * | 75% | 0.1 (0.0) | main |
|  | minutes changed | 100% (51 to 100), 4 * | 75% |  |  |
| Links and emails | web address changed | 100% (97 to 100), 150 | 100% | 0.0 (0.0) | main |
|  | email address changed | 100% (97 to 100), 150 | 100% |  |  |
| Negation | negation removed | 96% (91 to 99), 150 | 80% | 0.9 (0.4) | main |
|  | negation added | 95% (89 to 98), 150 | 89% |  |  |
| Obligation | must to should | 97% (92 to 99), 150 | 83% | 0.9 (0.1) | main |
|  | must to may | 83% (75 to 89), 146 | 73% |  |  |
|  | will to may | 75% (67 to 81), 150 | 75% |  |  |
| Passages | sentence missing | 87% (78 to 93), 98 * | 64% | 2.0 (0.5) | main |
|  | paragraph, heading or list item missing | 82% (74 to 88), 149 | 45% |  |  |
|  | sentence added | 96% (91 to 99), 150 | 63% |  |  |

### Untouched: published GOV.UK leaflets, findings on correct text with the verdicts of the blind judge

| Reading | Texts | Languages | Sentences | Shown as | Findings | In 40 sentences | Real | Harmless | False | Unsure | False in 40 sentences |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Rules alone | All | 25 | 10,423 | Main findings | 67 | 0.26 | 9 | 5 | 47 | 6 | 0.18 |
| Rules alone | All | 25 | 10,423 | Hints | 299 | 1.15 | 19 | 126 | 137 | 17 | 0.53 |
| Rules alone | All | 25 | 10,423 | Left out | 42 | 0.16 | 1 | 5 | 36 | 0 | 0.14 |
| Rules alone | NHS screening leaflets |  | 8,438 | Main findings | 36 | 0.17 | 3 | 1 | 32 | 0 | 0.15 |
| Rules alone | NHS screening leaflets |  | 8,438 | Hints | 148 | 0.70 | 1 | 63 | 84 | 0 | 0.40 |
| Rules alone | Homes for Ukraine guides |  | 1,985 | Main findings | 31 | 0.62 | 6 | 4 | 15 | 6 | 0.30 |
| Rules alone | Homes for Ukraine guides |  | 1,985 | Hints | 151 | 3.04 | 18 | 63 | 53 | 17 | 1.07 |
| With English, negation and passages | All | 5 | 1,595 | Main findings | 21 | 0.53 | 0 | 4 | 17 | 0 | 0.43 |
| With English, negation and passages | All | 5 | 1,595 | Hints | 53 | 1.33 | 0 | 2 | 51 | 0 | 1.28 |
| With English, negation and passages | All | 5 | 1,595 | Left out | 14 | 0.35 | 0 | 1 | 13 | 0 | 0.33 |

### Untouched: published GOV.UK leaflets, findings by language

| Language | Reading | Pairs | Sentences | Findings (strong) | Main findings | Hints | Left out | Main, real | Main, harmless | Main, false | Main, unsure |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Spanish | Rules alone | 6 | 506 | 25 (10) | 10 | 15 | 0 | 0 | 1 | 9 | 0 |
| Polish | Rules alone | 5 | 380 | 20 (7) | 2 | 18 | 0 | 0 | 0 | 2 | 0 |
| Arabic | Rules alone | 5 | 399 | 42 (18) | 4 | 1 | 37 | 0 | 0 | 4 | 0 |
| Hindi | Rules alone | 1 | 19 | 5 (0) | 0 | 5 | 0 | 0 | 0 | 0 | 0 |
| Urdu | Rules alone | 5 | 291 | 14 (5) | 5 | 9 | 0 | 2 | 0 | 3 | 0 |
| French | Rules alone | 1 | 124 | 4 (1) | 0 | 4 | 0 | 0 | 0 | 0 | 0 |
| Bengali | Rules alone | 6 | 689 | 25 (7) | 7 | 18 | 0 | 0 | 0 | 7 | 0 |
| Romanian | Rules alone | 6 | 526 | 11 (1) | 1 | 10 | 0 | 0 | 0 | 1 | 0 |
| Ukrainian | Rules alone | 13 | 1,107 | 123 (33) | 33 | 90 | 0 | 5 | 4 | 18 | 6 |
| Portuguese | Rules alone | 6 | 379 | 10 (0) | 0 | 10 | 0 | 0 | 0 | 0 | 0 |
| Italian | Rules alone | 3 | 326 | 15 (3) | 3 | 12 | 0 | 0 | 0 | 3 | 0 |
| Turkish | Rules alone | 2 | 195 | 4 (0) | 0 | 4 | 0 | 0 | 0 | 0 | 0 |
| Persian | Rules alone | 2 | 300 | 0 (0) | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Gujarati | Rules alone | 6 | 581 | 2 (1) | 1 | 1 | 0 | 1 | 0 | 0 | 0 |
| Tamil | Rules alone | 2 | 218 | 7 (0) | 0 | 5 | 2 | 0 | 0 | 0 | 0 |
| Bulgarian | Rules alone | 2 | 300 | 0 (0) | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| Lithuanian | Rules alone | 2 | 143 | 7 (0) | 0 | 7 | 0 | 0 | 0 | 0 | 0 |
| Hungarian | Rules alone | 2 | 300 | 2 (0) | 0 | 2 | 0 | 0 | 0 | 0 | 0 |
| Russian | Rules alone | 13 | 1,295 | 71 (1) | 1 | 70 | 0 | 1 | 0 | 0 | 0 |
| Vietnamese | Rules alone | 1 | 123 | 1 (0) | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| Albanian | Rules alone | 3 | 499 | 2 (0) | 0 | 2 | 0 | 0 | 0 | 0 | 0 |
| Chinese | Rules alone | 7 | 726 | 7 (0) | 0 | 7 | 0 | 0 | 0 | 0 | 0 |
| Somali | Rules alone | 2 | 195 | 5 (0) | 0 | 5 | 0 | 0 | 0 | 0 | 0 |
| Punjabi | Rules alone | 6 | 427 | 2 (0) | 0 | 2 | 0 | 0 | 0 | 0 | 0 |
| Pashto | Rules alone | 2 | 375 | 4 (0) | 0 | 1 | 3 | 0 | 0 | 0 | 0 |
| Spanish | With English, negation and passages | 6 | 506 | 19 (6) | 13 | 6 | 0 | 0 | 1 | 12 | 0 |
| Polish | With English, negation and passages | 5 | 380 | 20 (8) | 2 | 18 | 0 | 0 | 2 | 0 | 0 |
| Arabic | With English, negation and passages | 5 | 399 | 32 (9) | 0 | 19 | 13 | 0 | 0 | 0 | 0 |
| Hindi | With English, negation and passages | 1 | 19 | 1 (0) | 0 | 0 | 1 | 0 | 0 | 0 | 0 |
| Urdu | With English, negation and passages | 5 | 291 | 16 (3) | 6 | 10 | 0 | 0 | 1 | 5 | 0 |

### Untouched: published GOV.UK leaflets, planted errors

Rules alone: 29 of 102 pairs cut alike, errors planted in 12 languages, 3,520 of 6,622 caught, 2,157 by a strong finding. With English: 11 of 21 pairs cut alike, errors planted in 4 languages, 2,157 of 2,326 caught, 1,699 by a strong finding.

| Reading | Check | Error planted | Languages | Caught | By a strong finding | Languages in which none was caught |
| --- | --- | --- | --- | --- | --- | --- |
| Rules alone | Numbers | one digit changed, in the translation | 12 | over 99% (97 to 100), 239 | 231 | – |
| Rules alone | Numbers | two digits swapped, in the translation | 11 | 100% (97 to 100), 125 | 122 | – |
| Rules alone | Numbers | ten times more or less, in the translation | 12 | over 99% (97 to 100), 220 | 214 | – |
| Rules alone | Numbers | number replaced, in the translation | 12 | 99% (96 to 100), 220 | 211 | – |
| Rules alone | Links and emails | web address changed, in the translation | 2 | 100% (51 to 100), 4 * | 4 | – |
| Rules alone | Numbers | unit or currency changed, in the English | 12 | 52% (44 to 61), 143 | 75 | Gujarati, Russian, Chinese, Punjabi |
| Rules alone | Numbers | limit reversed, in the English | 7 | 71% (50 to 86), 24 * | 17 | Arabic |
| Rules alone | Numbers | two values exchanged between sentences, in the translation | 10 | 71% (55 to 83), 38 * | 27 | Spanish, Bengali, Chinese, Punjabi |
| Rules alone | Negation | negation removed, in the English | 7 | 88% (82 to 93), 163 | 117 | – |
| Rules alone | Negation | negation removed, in the translation | 7 | 85% (78 to 90), 148 | 100 | – |
| Rules alone | Negation | negation added, in the English | 7 | 97% (96 to 99), 808 | 678 | – |
| Rules alone | Negation | negation added, in the translation | 7 | 99% (97 to 100), 424 | 360 | – |
| Rules alone | Passages | sentence missing, in the translation | 12 | 0% (0 to 1), 1304 | 0 | Spanish, Arabic, Hindi, Urdu, Bengali, Romanian, Portuguese, Gujarati, Russian, Albanian, Chinese, Punjabi |
| Rules alone | Passages | paragraph, heading or list item missing, in the translation | 12 | 80% (77 to 83), 1394 | 0 | – |
| Rules alone | Passages | sentence added, in the translation | 11 | 0% (0 to 1), 1366 | 0 | Spanish, Arabic, Urdu, Bengali, Romanian, Portuguese, Gujarati, Russian, Albanian, Chinese, Punjabi |
| Rules alone | Numbers | number in words replaced, in the English | 1 | 100% (20 to 100), 1 * | 0 | – |
| Rules alone | Links and emails | email address changed, in the translation | 1 | 100% (20 to 100), 1 * | 1 | – |
| With English | Negation | negation removed, in the English | 4 | 89% (80 to 94), 87 * | 67 | – |
| With English | Negation | negation removed, in the translation | 4 | 90% (81 to 95), 80 * | 65 | – |
| With English | Negation | negation added, in the English | 4 | 98% (96 to 100), 442 | 422 | – |
| With English | Negation | negation added, in the translation | 4 | 98% (95 to 100), 239 | 215 | – |
| With English | Passages | sentence missing, in the translation | 4 | 86% (82 to 89), 501 | 429 | – |
| With English | Passages | paragraph, heading or list item missing, in the translation | 4 | 91% (87 to 93), 527 | 372 | – |
| With English | Passages | sentence added, in the translation | 3 | 95% (92 to 97), 450 | 129 | – |

### Untouched: translations marked by professional annotators, where the findings fall

| Texts | Findings | Count | On a marked accuracy error | On a major one | No error marked in the segment | Segments with an accuracy error |
| --- | --- | --- | --- | --- | --- | --- |
| WMT24 MQM, English to Spanish | All findings | 863 | 34 of 863, 4% (2 to 6) | 26 of 863, 3% (2 to 5) | 591 of 863, 68% (65 to 72) | 1,266 of 9,330, 14% (12 to 15) |
| WMT24 MQM, English to Spanish | Main findings | 340 | 8 of 340, 2% (1 to 5) | 6 of 340, 2% (0 to 4) | 245 of 340, 72% (67 to 77) |  |
| WMT24 MQM, English to Spanish | Main findings, numbers | 10 | 1 of 10, 10% (1 to 41) | 1 of 10, 10% (1 to 41) | 4 of 10, 40% (16 to 69) |  |
| WMT24 MQM, English to Spanish | Main findings, times | 20 | 0 of 20, 0% (0 to 17) | 0 of 20, 0% (0 to 17) | 14 of 20, 70% (48 to 86) |  |
| WMT24 MQM, English to Spanish | Main findings, negation | 310 | 7 of 310, 2% (1 to 5) | 5 of 310, 2% (0 to 4) | 227 of 310, 73% (68 to 78) |  |
| WMT24 MQM, English to Spanish | All findings, on human translations | 89 | 1 of 89, 1% (0 to 7) | 0 of 89, 0% (0 to 5) | 58 of 89, 65% (54 to 75) | 50 of 622, 8% (6 to 11) |
| Bio-MQM, English to Spanish | All findings | 644 | 258 of 644, 40% (36 to 44) | 251 of 644, 39% (35 to 43) | 65 of 644, 10% (7 to 13) | 1,040 of 3,963, 26% (24 to 28) |
| Bio-MQM, English to Spanish | Main findings | 218 | 36 of 218, 17% (12 to 23) | 35 of 218, 16% (11 to 22) | 35 of 218, 16% (11 to 22) |  |
| Bio-MQM, English to Spanish | Main findings, numbers | 174 | 33 of 174, 19% (13 to 26) | 33 of 174, 19% (13 to 26) | 29 of 174, 17% (11 to 23) |  |
| Bio-MQM, English to Spanish | Main findings, dates | 3 | 1 of 3, 33% (6 to 80) | 1 of 3, 33% (6 to 80) | 1 of 3, 33% (6 to 80) |  |
| Bio-MQM, English to Spanish | Main findings, links and emails | 3 | 1 of 3, 33% (6 to 80) | 1 of 3, 33% (6 to 80) | 2 of 3, 67% (20 to 94) |  |
| Bio-MQM, English to Spanish | Main findings, negation | 38 | 1 of 38, 3% (0 to 14) | 0 of 38, 0% (0 to 10) | 3 of 38, 8% (2 to 21) |  |
| Bio-MQM, English to Spanish | All findings, on human translations | 78 | 2 of 78, 3% (0 to 9) | 1 of 78, 1% (0 to 7) | 15 of 78, 19% (12 to 30) | 73 of 494, 15% (11 to 19) |
| Bio-MQM, English to French | All findings | 177 | 28 of 177, 16% (11 to 22) | 20 of 177, 11% (7 to 17) | 48 of 177, 27% (21 to 35) | 1,079 of 3,456, 31% (29 to 33) |
| Bio-MQM, English to French | Main findings | 36 | 2 of 36, 6% (1 to 19) | 2 of 36, 6% (1 to 19) | 15 of 36, 42% (27 to 58) |  |
| Bio-MQM, English to French | Main findings, numbers | 36 | 2 of 36, 6% (1 to 19) | 2 of 36, 6% (1 to 19) | 15 of 36, 42% (27 to 58) |  |
| Bio-MQM, English to French | All findings, on human translations | 22 | 0 of 22, 0% (0 to 15) | 0 of 22, 0% (0 to 15) | 12 of 22, 55% (34 to 74) | 80 of 384, 21% (17 to 26) |
| Bio-MQM, English to Italian | All findings | 27 | 2 of 27, 7% (2 to 24) | 2 of 27, 7% (2 to 24) | 11 of 27, 41% (24 to 60) | 189 of 1,040, 18% (15 to 21) |
| Bio-MQM, English to Italian | Main findings | 4 | 0 of 4, 0% (0 to 49) | 0 of 4, 0% (0 to 49) | 0 of 4, 0% (0 to 49) |  |
| Bio-MQM, English to Italian | Main findings, negation | 4 | 0 of 4, 0% (0 to 49) | 0 of 4, 0% (0 to 49) | 0 of 4, 0% (0 to 49) |  |
| Bio-MQM, English to Italian | All findings, on human translations | 15 | 1 of 15, 7% (1 to 30) | 1 of 15, 7% (1 to 30) | 6 of 15, 40% (19 to 65) | 73 of 514, 14% (11 to 18) |
| Bio-MQM, English to Portuguese | All findings | 23 | 0 of 23, 0% (0 to 15) | 0 of 23, 0% (0 to 15) | 15 of 23, 65% (44 to 82) | 90 of 991, 9% (7 to 12) |
| Bio-MQM, English to Portuguese | Main findings | 9 | 0 of 9, 0% (0 to 30) | 0 of 9, 0% (0 to 30) | 8 of 9, 89% (56 to 99) |  |
| Bio-MQM, English to Portuguese | Main findings, numbers | 6 | 0 of 6, 0% (0 to 40) | 0 of 6, 0% (0 to 40) | 6 of 6, 100% (60 to 100) |  |
| Bio-MQM, English to Portuguese | Main findings, negation | 3 | 0 of 3, 0% (0 to 57) | 0 of 3, 0% (0 to 57) | 2 of 3, 67% (20 to 94) |  |
| Bio-MQM, English to Portuguese | All findings, on human translations | 11 | 0 of 11, 0% (0 to 26) | 0 of 11, 0% (0 to 26) | 7 of 11, 64% (35 to 85) | 47 of 494, 10% (7 to 13) |
| Bio-MQM, all four languages | All findings | 871 | 288 of 871, 33% (30 to 37) | 273 of 871, 31% (28 to 35) | 139 of 871, 16% (13 to 19) | 2,398 of 9,450, 25% (24 to 27) |
| Bio-MQM, all four languages | Main findings | 267 | 38 of 267, 14% (10 to 19) | 37 of 267, 14% (10 to 19) | 58 of 267, 22% (17 to 28) |  |
| Bio-MQM, all four languages | Main findings, numbers | 216 | 35 of 216, 16% (11 to 22) | 35 of 216, 16% (11 to 22) | 50 of 216, 23% (18 to 30) |  |
| Bio-MQM, all four languages | Main findings, dates | 3 | 1 of 3, 33% (6 to 80) | 1 of 3, 33% (6 to 80) | 1 of 3, 33% (6 to 80) |  |
| Bio-MQM, all four languages | Main findings, links and emails | 3 | 1 of 3, 33% (6 to 80) | 1 of 3, 33% (6 to 80) | 2 of 3, 67% (20 to 94) |  |
| Bio-MQM, all four languages | Main findings, negation | 45 | 1 of 45, 2% (0 to 12) | 0 of 45, 0% (0 to 8) | 5 of 45, 11% (4 to 24) |  |
| Bio-MQM, all four languages | All findings, on human translations | 126 | 3 of 126, 2% (0 to 7) | 2 of 126, 2% (0 to 6) | 40 of 126, 32% (24 to 41) | 273 of 1,886, 14% (12 to 17) |

Of the 267 main findings on Bio-MQM, 146 of 267, 55% (48 to 61) stand in English sentences that write a decimal with a raised dot ('13·4'). In 143 of these 146, the figure reported is a piece of such a decimal, and 7 of 146, 5% (2 to 10) fall on a marked accuracy error. Of the other main findings, 31 of 121, 26% (18 to 35) fall on a marked accuracy error.

### Untouched: translations marked by professional annotators, major errors pointed to

| Major accuracy errors involving | WMT24 MQM, English to Spanish | Bio-MQM, all four languages |
| --- | --- | --- |
| A number, a date, a negation or an omission | 9 of 40, 23% (12 to 38) | 80 of 318, 25% (20 to 31) |
| A number or a date | 4 of 15, 27% (10 to 52) | 16 of 112, 14% (8 to 22) |
| A figure in digits that the other side lacks | 3 of 3, 100% (43 to 100) | 8 of 11, 73% (43 to 91) |
| The same, with any finding in the segment | 3 of 3, 100% (43 to 100) | 10 of 11, 91% (62 to 99) |
| A negation | 2 of 13, 15% (4 to 43) | 4 of 22, 18% (7 to 39) |
| An omission | 3 of 13, 23% (8 to 51) | 63 of 187, 34% (27 to 41) |
| All major accuracy errors | 26 of 1,135, 2% (1 to 4) | 87 of 1,502, 6% (4 to 8) |

The blind judge had read 147 Spanish findings on WMT24++. In 15 of them, the judge and the annotators read the same words. The judge called 13 of these false and 2 harmless. Of the findings called false, the annotators had marked no accuracy error on the words raised or in the same sentence in 13 of 13, 100% (77 to 100).

### The release rule on untouched text

| Language | Check | Layer | Untouched sentences | Main findings in 40 sentences | Hints in 40 sentences | Shown as now | Shown as on the final split alone |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Spanish | Negation | without English | 2,596 | 0.59 | 0.80 | main | main |
| Spanish | Negation | with English | 633 | 0.63 | 0.32 | main | main |
| Spanish | Passages | without English | 2,596 | 0.00 | 0.00 | main | main |
| Spanish | Passages | with English | 633 | 0.44 | 0.76 | main | main |
| French | Negation | without English | 2,594 | 1.25 | 1.22 | hint | main |
| French | Negation | with English | 631 | 0.32 | 0.57 | main | main |
| French | Passages | without English | 2,594 | 0.00 | 0.00 | main | main |
| French | Passages | with English | 631 | 0.06 | 1.58 | main | main |
| Polish | Negation | without English | 2,585 | 1.15 | 1.30 | hint | main |
| Polish | Negation | with English | 622 | 1.03 | 1.29 | hint | main |
| Polish | Passages | without English | 2,585 | 0.00 | 0.02 | main | main |
| Polish | Passages | with English | 622 | 0.32 | 0.64 | main | main |
| Arabic | Negation | without English | 2,611 | 3.78 | 1.59 | left out | main |
| Arabic | Negation | with English | 648 | 1.54 | 1.73 | hint | main |
| Arabic | Passages | without English | 2,611 | 0.00 | 0.06 | main | main |
| Arabic | Passages | with English | 648 | 1.30 | 2.10 | hint | main |
| Hindi | Negation | without English | 2,564 | 1.47 | 1.90 | hint | main |
| Hindi | Negation | with English | 601 | 0.67 | 0.93 | main | main |
| Hindi | Passages | without English | 2,564 | 0.00 | 0.05 | main | main |
| Hindi | Passages | with English | 601 | 0.87 | 3.73 | main, hints left out | main |
| Urdu | Negation | without English | 2,590 | 0.62 | 1.11 | main | main |
| Urdu | Negation | with English | 627 | 0.57 | 0.57 | main | main |
| Urdu | Passages | without English | 2,590 | 0.00 | 0.03 | main | main |
| Urdu | Passages | with English | 627 | 0.32 | 0.57 | main | main |

### Findings on correct text, with the verdicts of the blind judge

| Texts | Layer | Check | Sentences | Strong findings in 40 sentences | Real | Harmless | False | Unsure | Not judged | Weak findings in 40 sentences | Real | Harmless | False | Unsure | Not judged |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| WMT24++ | without English | Numbers | 14,136 | 0.11 | 7 | 20 | 12 | 0 | 0 | 0.38 | 12 | 75 | 47 | 0 | 0 |
| WMT24++ | without English | Dates | 14,136 | 0.00 | 1 | 0 | 0 | 0 | 0 | 0.01 | 1 | 2 | 2 | 0 | 0 |
| WMT24++ | without English | Times | 14,136 | 0.03 | 0 | 0 | 10 | 0 | 0 | 0.00 | 0 | 0 | 0 | 0 | 0 |
| WMT24++ | without English | Links and emails | 14,136 | 0.01 | 1 | 2 | 0 | 0 | 0 | 0.01 | 0 | 3 | 0 | 0 | 0 |
| WMT24++ | without English | Negation | 14,136 | 1.61 | 7 | 22 | 537 | 3 | 0 | 1.42 | 11 | 13 | 474 | 3 | 0 |
| WMT24++ | without English | Passages | 14,136 | 0.00 | 0 | 0 | 0 | 0 | 0 | 0.03 | 0 | 0 | 9 | 0 | 0 |
| WMT24++ | with English | Negation | 2,358 | 1.19 | 0 | 6 | 64 | 0 | 0 | 1.27 | 0 | 1 | 67 | 0 | 7 |
| WMT24++ | with English | Passages | 2,358 | 0.87 | 2 | 11 | 37 | 1 | 0 | 2.21 | 0 | 12 | 118 | 0 | 0 |
| Invented letters | without English | Numbers | 1,404 | 0.00 | 0 | 0 | 0 | 0 | 0 | 0.03 | 0 | 1 | 0 | 0 | 0 |
| Invented letters | without English | Times | 1,404 | 0.00 | 0 | 0 | 0 | 0 | 0 | 0.03 | 0 | 1 | 0 | 0 | 0 |
| Invented letters | without English | Negation | 1,404 | 0.14 | 0 | 0 | 5 | 0 | 0 | 0.34 | 0 | 0 | 12 | 0 | 0 |
| Invented letters | without English | Passages | 1,404 | 0.00 | 0 | 0 | 0 | 0 | 0 | 0.03 | 0 | 0 | 1 | 0 | 0 |
| Invented letters | with English | Negation | 1,404 | 0.14 | 0 | 0 | 5 | 0 | 0 | 0.28 | 0 | 1 | 9 | 0 | 0 |
| Invented letters | with English | Passages | 1,404 | 0.03 | 0 | 0 | 1 | 0 | 0 | 0.46 | 0 | 0 | 16 | 0 | 0 |
| GOV.UK, heavier rewrites | – | Numbers | 2,336 | 0.00 | 0 | 0 | 0 | 0 | 0 | 0.36 | 0 | 10 | 11 | 0 | 0 |
| GOV.UK, heavier rewrites | – | Dates | 2,336 | 0.00 | 0 | 0 | 0 | 0 | 0 | 0.02 | 0 | 1 | 0 | 0 | 0 |
| GOV.UK, heavier rewrites | – | Times | 2,336 | 0.00 | 0 | 0 | 0 | 0 | 0 | 0.05 | 0 | 3 | 0 | 0 | 0 |
| GOV.UK, heavier rewrites | – | Negation | 2,336 | 0.38 | 0 | 5 | 17 | 0 | 0 | 0.58 | 1 | 0 | 33 | 0 | 0 |
| GOV.UK, heavier rewrites | – | Obligation | 2,336 | 0.14 | 2 | 0 | 6 | 0 | 0 | 0.80 | 1 | 5 | 41 | 0 | 0 |
| GOV.UK, heavier rewrites | – | Passages | 2,336 | 0.53 | 3 | 13 | 15 | 0 | 0 | 1.59 | 3 | 47 | 42 | 1 | 0 |
| GOV.UK, light rewrites | – | Numbers | 2,319 | 0.02 | 0 | 0 | 1 | 0 | 0 | 0.02 | 0 | 0 | 1 | 0 | 0 |
| GOV.UK, light rewrites | – | Negation | 2,319 | 0.14 | 0 | 0 | 8 | 0 | 0 | 0.19 | 0 | 0 | 11 | 0 | 0 |
| GOV.UK, light rewrites | – | Obligation | 2,319 | 0.00 | 0 | 0 | 0 | 0 | 0 | 0.12 | 0 | 0 | 7 | 0 | 0 |
| GOV.UK, light rewrites | – | Passages | 2,319 | 0.00 | 0 | 0 | 0 | 0 | 0 | 0.05 | 0 | 0 | 3 | 0 | 0 |

### Main findings on the final split, a sample with the verdicts of the blind judge

| Check | Main findings judged | Real | Harmless | False | Unsure |
| --- | --- | --- | --- | --- | --- |
| Negation | 91 | 2 | 6 | 83 | 0 |
| Times | 13 | 1 | 0 | 12 | 0 |
| Numbers | 41 | 5 | 5 | 31 | 0 |
| Passages | 4 | 0 | 0 | 4 | 0 |
| Dates | 1 | 1 | 0 | 0 | 0 |

### Final split, second use: figures, dates and addresses

| Language | Numbers caught | Needless flags | Shown as | Dates caught | Needless flags | Times caught | Links and emails caught |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Spanish | over 99% (98 to 100), 746 | 0.4 (0.1) | main | 100% (98 to 100), 213 | 0.1 (0.0) | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Polish | 99% (98 to 100), 747 | 0.3 (0.2) | main | 100% (98 to 100), 213 | 0.1 (0.0) | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Arabic | 99% (98 to 100), 748 | 0.3 (0.1) | main | over 99% (97 to 100), 213 | 0.0 (0.0) | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Hindi | over 99% (99 to 100), 747 | 0.3 (0.1) | main | 100% (98 to 100), 213 | 0.0 (0.0) | 100% (87 to 100), 28 * | 99% (97 to 100), 300 |
| Urdu | over 99% (99 to 100), 748 | 0.6 (0.2) | main | 100% (98 to 100), 213 | 0.1 (0.0) | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| French | over 99% (99 to 100), 748 | 0.6 (0.1) | main | 100% (98 to 100), 213 | 0.0 (0.0) | 96% (82 to 100), 28 * | 100% (98 to 100), 300 |
| Bengali | 99% (98 to 100), 748 | 0.5 (0.1) | main | 100% (98 to 100), 213 | 0.1 (0.0) | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Romanian | 99% (98 to 100), 746 | 0.3 (0.1) | main | 100% (98 to 100), 213 | 0.1 (0.0) | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Ukrainian | 99% (98 to 100), 748 | 0.2 (0.1) | main | 100% (98 to 100), 213 | 0.1 (0.0) | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Portuguese | over 99% (99 to 100), 748 | 0.6 (0.1) | main | 100% (98 to 100), 213 | 0.0 (0.0) | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Italian | 99% (98 to 100), 739 | 0.3 (0.0) | main | 100% (98 to 100), 213 | 0.0 (0.0) | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Turkish | 99% (97 to 100), 734 | 0.4 (0.0) | main | 100% (98 to 100), 213 | 0.1 (0.0) | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Persian | 82% (79 to 85), 907 | 0.1 (0.1), 3.6 more left out | main, hints left out | not offered | – | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Gujarati | 82% (79 to 85), 907 | 0.1 (0.1), 3.0 more left out | main, hints left out | not offered | – | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Tamil | 82% (79 to 85), 907 | 0.1 (0.1), 3.2 more left out | main, hints left out | not offered | – | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Bulgarian | 98% (96 to 99), 905 | 2.2 (0.1) | main | not offered | – | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Lithuanian | 97% (96 to 99), 907 | 2.8 (0.2) | main | not offered | – | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Hungarian | 98% (97 to 99), 906 | 2.9 (0.1) | main | not offered | – | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Russian | 98% (97 to 99), 907 | 2.7 (0.0) | main | not offered | – | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Vietnamese | 98% (97 to 99), 907 | 2.9 (0.1) | main | not offered | – | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Albanian | 98% (96 to 99), 907 | 2.6 (0.1) | main | not offered | – | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Chinese | 98% (97 to 100), 907 | 3.0 (0.6) | main | not offered | – | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Somali | 98% (96 to 99), 737 | 1.0 (0.1) | main | over 99% (97 to 100), 213 | 0.3 (0.0) | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Punjabi | 98% (97 to 100), 748 | 0.4 (0.1) | main | 100% (98 to 100), 212 | 0.1 (0.0) | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Pashto | 78% (74 to 81), 907 | 0.1 (0.1), 4.6 more left out | main, hints left out | not offered | – | 96% (82 to 100), 28 * | 100% (98 to 100), 300 |
| Kurdish (Sorani) | 82% (79 to 85), 907 | 0.1 (0.1), 3.3 more left out | main, hints left out | not offered | – | 100% (87 to 100), 28 * | 100% (98 to 100), 300 |
| Tigrinya | 81% (78 to 84), 907 | 0.2 (0.2), 3.3 more left out | main, hints left out | not offered | – | 96% (82 to 100), 28 * | 100% (98 to 100), 300 |

### Final split, second use: negation

| Language | Removed, by word lists | Added, by word lists | Needless flags | Shown as | Removed, with English | Added, with English | Needless flags | Shown as |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Spanish | 79% (73 to 83), 300 | 94% (91 to 97), 300 | 2.2 (0.7) | main | 79% (72 to 85), 173 | 97% (93 to 99), 300 | 1.9 (0.6) | main |
| Polish | 77% (72 to 82), 300 | 96% (93 to 98), 300 | 2.6 (1.0) | hint | 82% (75 to 87), 159 | 97% (94 to 99), 300 | 2.0 (0.9) | hint |
| Arabic | 88% (84 to 92), 300 | 98% (96 to 100), 300 | 2.0 (0.6) | left out | 92% (86 to 95), 153 | 98% (95 to 99), 267 | 1.3 (0.4) | hint |
| Hindi | 93% (89 to 96), 300 | 98% (96 to 100), 300 | 1.2 (0.4) | hint | 95% (90 to 98), 171 | 98% (96 to 100), 300 | 1.3 (0.3) | main |
| Urdu | 91% (87 to 94), 300 | 98% (95 to 100), 300 | 1.1 (0.4) | main | 87% (81 to 92), 163 | 97% (94 to 99), 300 | 1.4 (0.3) | main |
| French | 92% (88 to 95), 300 | 96% (93 to 98), 300 | 1.3 (0.4) | hint | 93% (88 to 97), 138 | 99% (97 to 100), 300 | 0.8 (0.3) | main |
| Bengali | 91% (86 to 95), 220 | 98% (95 to 100), 300 | 1.4 (0.4) | main | 91% (82 to 97), 70 * | 97% (94 to 99), 281 | 1.4 (0.3) | main |
| Romanian | 88% (84 to 92), 300 | over 99% (98 to 100), 300 | 1.4 (0.6) | main | 92% (85 to 96), 124 | 98% (95 to 99), 300 | 1.1 (0.5) | main |
| Ukrainian | 81% (75 to 85), 300 | 97% (93 to 99), 300 | 2.0 (0.7) | main | 91% (84 to 95), 118 | 98% (95 to 99), 299 | 1.4 (0.4) | main |
| Portuguese | 93% (89 to 96), 300 | 97% (93 to 99), 300 | 1.2 (0.4) | main | 90% (83 to 94), 137 | 98% (96 to 100), 300 | 1.1 (0.4) | main |
| Italian | 81% (76 to 86), 300 | 97% (94 to 99), 300 | 1.9 (0.6) | main | 80% (72 to 86), 130 | 98% (96 to 100), 300 | 1.4 (0.5) | main |
| Turkish | not offered | not offered | – | – | 94% (83 to 98), 50 * | 99% (95 to 100), 150 | 1.8 (0.9) | main |
| Persian | not offered | not offered | – | – | 92% (81 to 97), 50 * | 99% (96 to 100), 150 | 1.2 (0.2) | main |
| Gujarati | not offered | not offered | – | – | 96% (86 to 99), 50 * | 98% (94 to 100), 150 | 1.3 (0.3) | main |
| Tamil | not offered | not offered | – | – | 90% (78 to 96), 50 * | 95% (89 to 98), 150 | 1.3 (0.4) | main |
| Bulgarian | not offered | not offered | – | – | 96% (86 to 99), 50 * | 97% (93 to 99), 150 | 1.2 (0.4) | main |
| Lithuanian | not offered | not offered | – | – | 94% (83 to 98), 50 * | 95% (89 to 98), 150 | 1.7 (0.6) | main |
| Hungarian | not offered | not offered | – | – | 98% (89 to 100), 50 * | 95% (89 to 98), 150 | 1.2 (0.4) | main |
| Russian | not offered | not offered | – | – | 94% (83 to 98), 50 * | 97% (93 to 99), 150 | 1.2 (0.5) | main |
| Vietnamese | not offered | not offered | – | – | 88% (76 to 95), 50 * | 97% (92 to 99), 150 | 1.2 (0.5) | main |
| Albanian | not offered | not offered | – | – | 98% (89 to 100), 50 * | 97% (92 to 99), 150 | 1.4 (0.6) | main |
| Chinese | not offered | not offered | – | – | 84% (71 to 92), 50 * | 95% (90 to 98), 150 | 1.4 (0.5) | main |

### Final split, second use: missing and added passages

| Language | Paragraph missing, without English | Paragraph missing, with English | Sentence missing, with English | Sentence added, with English | Needless flags, with English | Shown as |
| --- | --- | --- | --- | --- | --- | --- |
| Spanish | 82% (75 to 88), 150 | 99% (96 to 100), 150 | 94% (88 to 97), 150 | 100% (97 to 100), 150 | 0.3 (0.1) | main |
| Polish | 75% (67 to 81), 150 | 99% (95 to 100), 150 | 97% (92 to 99), 150 | 99% (95 to 100), 150 | 0.3 (0.0) | main |
| Arabic | 67% (59 to 75), 150 | 99% (96 to 100), 150 | 97% (92 to 99), 150 | 100% (97 to 100), 150 | 0.3 (0.1) | hint |
| Hindi | 59% (50 to 67), 150 | 97% (92 to 99), 150 | 95% (89 to 98), 150 | 37% (29 to 46), 150 | 0.0 (0.0), 0.4 more left out | main, hints left out |
| Urdu | 59% (51 to 67), 150 | 97% (93 to 99), 150 | 93% (88 to 97), 150 | 100% (97 to 100), 150 | 0.4 (0.1) | main |
| French | 91% (85 to 95), 150 | 99% (95 to 100), 150 | 92% (86 to 96), 150 | 98% (94 to 100), 150 | 0.2 (0.1) | main |
| Bengali | 55% (46 to 63), 150 | 97% (93 to 99), 150 | 98% (94 to 100), 150 | 100% (97 to 100), 150 | 0.6 (0.1) | main |
| Romanian | 91% (84 to 95), 150 | 98% (94 to 100), 150 | 93% (87 to 96), 150 | 100% (97 to 100), 150 | 0.0 (0.0) | main |
| Ukrainian | 69% (60 to 76), 150 | 97% (92 to 99), 150 | 95% (89 to 98), 150 | 97% (93 to 99), 150 | 0.2 (0.1) | main |
| Portuguese | 87% (80 to 92), 150 | 96% (91 to 99), 150 | 97% (92 to 99), 150 | 99% (96 to 100), 150 | 0.0 (0.0) | main |
| Italian | 83% (76 to 89), 150 | 98% (94 to 100), 150 | 91% (85 to 95), 150 | 100% (97 to 100), 150 | 0.2 (0.1) | main |
| Turkish | 75% (67 to 82), 150 | 97% (93 to 99), 150 | 96% (91 to 99), 150 | 95% (90 to 98), 150 | 0.4 (0.1) | main |
| Persian | 63% (54 to 71), 150 | 99% (96 to 100), 150 | 95% (90 to 98), 150 | 100% (97 to 100), 150 | 0.3 (0.1) | main |
| Gujarati | 49% (41 to 58), 150 | 97% (92 to 99), 150 | 95% (90 to 98), 150 | 99% (95 to 100), 150 | 0.3 (0.1) | main |
| Tamil | 49% (40 to 57), 150 | 96% (91 to 99), 150 | 94% (88 to 97), 150 | 99% (96 to 100), 150 | 0.9 (0.1) | main |
| Bulgarian | 67% (58 to 74), 150 | 98% (94 to 100), 150 | 93% (87 to 96), 150 | 100% (97 to 100), 150 | 0.2 (0.1) | main |
| Lithuanian | 60% (52 to 68), 150 | 97% (93 to 99), 150 | 92% (86 to 96), 150 | 95% (89 to 98), 150 | 0.6 (0.1) | main |
| Hungarian | 77% (69 to 84), 150 | 97% (92 to 99), 150 | 97% (93 to 99), 150 | 95% (90 to 98), 150 | 0.2 (0.1) | main |
| Russian | 63% (55 to 71), 150 | 98% (94 to 100), 150 | 95% (90 to 98), 150 | 100% (97 to 100), 150 | 0.5 (0.1) | main |
| Vietnamese | 75% (67 to 81), 150 | 98% (94 to 100), 150 | 95% (89 to 98), 150 | 100% (97 to 100), 150 | 0.2 (0.1) | main |
| Albanian | 77% (69 to 83), 150 | 99% (95 to 100), 150 | 94% (88 to 97), 150 | 100% (97 to 100), 150 | 0.1 (0.0) | main |
| Chinese | 39% (31 to 48), 150 | 99% (95 to 100), 150 | 93% (88 to 97), 150 | 98% (94 to 100), 150 | 0.8 (0.1) | main |
| Somali | 73% (65 to 80), 150 | not offered | not offered | not offered | – | – |
| Punjabi | 55% (47 to 64), 150 | not offered | not offered | not offered | – | – |
| Pashto | 57% (49 to 65), 150 | not offered | not offered | not offered | – | – |
| Kurdish (Sorani) | 59% (51 to 67), 150 | not offered | not offered | not offered | – | – |
| Tigrinya | 37% (29 to 45), 150 | not offered | not offered | not offered | – | – |

### Final split, second use: each kind of error, all languages together

| Error planted | Languages | Errors tested | Caught | Caught by a main finding |
| --- | --- | --- | --- | --- |
| one digit changed | 27 | 4044 | 99% | 96% |
| two digits swapped | 27 | 4020 | over 99% | 99% |
| ten times more or less | 27 | 4046 | 97% | 94% |
| number replaced | 27 | 4047 | 98% | 95% |
| number in words replaced | 27 | 3996 | 77% | 39% |
| day changed | 27 | 810 | 97% | 96% |
| month changed | 14 | 756 | over 99% | 92% |
| year changed | 27 | 3482 | over 99% | 99% |
| hour changed | 27 | 378 | over 99% | 97% |
| minutes changed | 27 | 378 | 99% | 95% |
| web address changed | 27 | 4050 | over 99% | over 99% |
| email address changed | 27 | 4050 | 100% | over 99% |
| negation removed | 11 | 3220 | 87% | 64% |
| negation added | 11 | 3300 | 97% | 82% |
| sentence missing | 27 | 4050 | under 1% | 0% |
| paragraph, heading or list item missing | 27 | 4050 | 66% | under 1% |
| sentence added | 27 | 3912 | 0% | 0% |
| negation removed, with English | 22 | 2086 | 89% | 71% |
| negation added, with English | 22 | 4897 | 97% | 91% |
| sentence missing, with English | 22 | 3300 | 95% | 94% |
| paragraph, heading or list item missing, with English | 22 | 3300 | 98% | 97% |
| sentence added, with English | 22 | 3300 | 96% | 29% |

### Final split, second use: light rewrites

| Check | Error planted | Caught | Caught by a main finding | Needless flags of the check | Shown as |
| --- | --- | --- | --- | --- | --- |
| Numbers | one digit changed | 100% (97 to 100), 150 | 100% | 0.0 (0.0) | main |
|  | two digits swapped | 100% (97 to 100), 150 | 99% |  |  |
|  | ten times more or less | 100% (97 to 100), 150 | 99% |  |  |
|  | number replaced | 100% (97 to 100), 150 | 99% |  |  |
|  | number in words replaced | 100% (20 to 100), 1 * | 100% |  |  |
| Dates | day changed | 100% (94 to 100), 64 * | 100% | 0.0 (0.0) | main |
|  | month changed | 100% (94 to 100), 64 * | 100% |  |  |
|  | year changed | 100% (95 to 100), 83 * | 100% |  |  |
| Times | hour changed | 100% (51 to 100), 4 * | 100% | 0.0 (0.0) | main |
|  | minutes changed | 100% (51 to 100), 4 * | 100% |  |  |
| Links and emails | web address changed | 100% (97 to 100), 150 | 100% | 0.0 (0.0) | main |
|  | email address changed | 100% (97 to 100), 150 | 100% |  |  |
| Negation | negation removed | 95% (90 to 98), 150 | 87% | 0.3 (0.1) | main |
|  | negation added | 94% (88 to 97), 150 | 91% |  |  |
| Obligation | must to should | 98% (94 to 100), 149 | 95% | 0.1 (0.0) | main |
|  | must to may | 91% (85 to 96), 141 | 82% |  |  |
|  | will to may | 87% (81 to 92), 150 | 87% |  |  |
| Passages | sentence missing | 77% (69 to 84), 131 | 53% | 0.1 (0.0) | main |
|  | paragraph, heading or list item missing | 81% (73 to 87), 150 | 53% |  |  |
|  | sentence added | 99% (95 to 100), 150 | 72% |  |  |

### Final split, first and second use side by side

| Check | Layer | Languages | Caught, first use (0.1.0) | Caught, second use (0.2.0) | Caught by both | By 0.1.0 alone | By 0.2.0 alone | By neither | Needless flags, first use | Needless flags, second use |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Numbers | without English | 26 | 99% (98 to 99), 21331 | 99% (98 to 99), 21331 | 21014 | 6 | 23 | 288 | 1.9 (0.1) | 1.7 (0.1) |
| Dates | without English | 14 | over 99% (99 to 100), 2981 | over 99% (99 to 100), 2981 | 2970 | 0 | 9 | 2 | 0.1 (0.0) | 0.1 (0.0) |
| Times | without English | 26 | 99% (98 to 100), 728 | over 99% (98 to 100), 728 | 723 | 0 | 2 | 3 | 0.0 (0.0) | 0.0 (0.0) |
| Links and emails | without English | 26 | over 99% (99 to 100), 7800 | over 99% (99 to 100), 7800 | 7798 | 0 | 0 | 2 | 0.0 (0.0) | 0.0 (0.0) |
| Negation | without English | 11 | 88% (86 to 89), 6520 | 92% (91 to 93), 6520 | 5666 | 40 | 334 | 480 | 1.4 (0.5) | 1.7 (0.6) |
| Passages | without English | 26 | 23% (21 to 24), 11562 | 23% (21 to 24), 11562 | 2597 | 13 | 5 | 8947 | 0.0 (0.0) | 0.0 (0.0) |
| Negation | with English | 22 | 90% (89 to 92), 6983 | 95% (94 to 96), 6983 | 6287 | 27 | 345 | 324 | 1.1 (0.4) | 1.4 (0.5) |
| Passages | with English | 22 | 97% (96 to 98), 9900 | 97% (96 to 98), 9900 | 9606 | 6 | 4 | 284 | 0.4 (0.2) | 0.3 (0.1) |

### Light rewrites, findings on unaltered text as judged for 0.1.0

| Check | Findings | Real change of meaning | Harmless change | False flag |
| --- | --- | --- | --- | --- |
| Numbers | 1 | 0 | 1 | 0 |
| Negation | 19 | 0 | 19 | 0 |
| Obligation | 12 | 0 | 10 | 2 |
| Passages | 3 | 0 | 3 | 0 |

### Errors in list labels, final split

| Language | Check | Layer | Errors in list labels | Caught | Caught, labels left out | Caught, labels counted |
| --- | --- | --- | --- | --- | --- | --- |
| Hindi | Numbers | without English | 1 | 1 | over 99% (99 to 100), 747 | over 99% (99 to 100), 748 |
| Turkish | Numbers | without English | 14 | 13 | 99% (97 to 100), 734 | 99% (97 to 100), 748 |
| Bulgarian | Numbers | without English | 2 | 2 | 98% (96 to 99), 905 | 98% (96 to 99), 907 |
| Hungarian | Numbers | without English | 1 | 1 | 98% (97 to 99), 906 | 98% (97 to 99), 907 |

### Errors in list labels, WMT24++

| Language | Check | Layer | Errors in list labels | Caught | Caught, labels left out | Caught, labels counted |
| --- | --- | --- | --- | --- | --- | --- |
| Spanish | Numbers | without English | 11 | 0 | 100% (99 to 100), 554 | 98% (96 to 99), 565 |
| French | Numbers | without English | 12 | 3 | 99% (97 to 100), 530 | 97% (95 to 99), 542 |
| Polish | Numbers | without English | 12 | 3 | 99% (98 to 100), 574 | 98% (96 to 99), 586 |
| Arabic | Numbers | without English | 6 | 0 | 100% (99 to 100), 555 | 99% (97 to 100), 561 |
| Hindi | Numbers | without English | 11 | 1 | 99% (98 to 100), 554 | 98% (96 to 99), 565 |
| Urdu | Numbers | without English | 12 | 3 | over 99% (98 to 100), 554 | 98% (96 to 99), 566 |

### Kinds of error planted since 0.2.0, final split

| Language | unit or currency changed | limit reversed | weekday changed | two values exchanged between sentences |
| --- | --- | --- | --- | --- |
| Spanish | 90% (80 to 95), 69 * | 44% (29 to 61), 36 * | 94% (79 to 99), 31 * | 89% (74 to 96), 35 * |
| Polish | 83% (72 to 91), 71 * | 53% (36 to 69), 34 * | 87% (71 to 95), 31 * | 78% (62 to 89), 37 * |
| Arabic | 90% (80 to 95), 69 * | 59% (42 to 74), 34 * | 84% (67 to 93), 31 * | 66% (49 to 79), 38 * |
| Hindi | 88% (79 to 94), 76 * | 59% (43 to 73), 41 * | 89% (71 to 97), 27 * | 83% (65 to 93), 29 * |
| Urdu | 73% (61 to 82), 74 * | 39% (25 to 56), 38 * | 72% (52 to 86), 25 * | 87% (70 to 95), 30 * |
| French | 91% (81 to 96), 67 * | 61% (44 to 76), 36 * | 90% (75 to 97), 31 * | 89% (72 to 97), 28 * |
| Bengali | 86% (76 to 92), 77 * | 23% (12 to 38), 40 * | 93% (78 to 99), 29 * | 81% (64 to 92), 32 * |
| Romanian | 93% (85 to 98), 74 * | 65% (49 to 78), 40 * | 76% (57 to 88), 29 * | 82% (65 to 92), 33 * |
| Ukrainian | 79% (68 to 87), 76 * | 51% (36 to 66), 41 * | 76% (57 to 88), 29 * | 77% (60 to 88), 35 * |
| Portuguese | 93% (84 to 97), 71 * | 67% (50 to 80), 39 * | 87% (71 to 95), 31 * | 86% (66 to 96), 22 * |
| Italian | 87% (77 to 93), 76 * | 59% (43 to 73), 39 * | 94% (79 to 99), 31 * | 85% (66 to 94), 26 * |
| Turkish | 87% (77 to 93), 77 * | 20% (10 to 35), 40 * | 90% (74 to 97), 30 * | 92% (75 to 98), 26 * |
| Persian | 1% (0 to 7), 77 * | not planted | not planted | 63% (46 to 77), 35 * |
| Gujarati | 8% (3 to 16), 77 * | not planted | not planted | 65% (46 to 79), 31 * |
| Tamil | 13% (7 to 23), 77 * | not planted | not planted | 67% (47 to 82), 27 * |
| Bulgarian | 7% (2 to 15), 74 * | not planted | not planted | 79% (61 to 91), 29 * |
| Lithuanian | 35% (24 to 46), 75 * | not planted | not planted | 79% (60 to 90), 28 * |
| Hungarian | 35% (24 to 46), 75 * | not planted | not planted | 79% (63 to 90), 34 * |
| Russian | 0% (0 to 5), 73 * | not planted | not planted | 72% (56 to 85), 36 * |
| Vietnamese | 36% (26 to 48), 77 * | not planted | not planted | 88% (70 to 96), 25 * |
| Albanian | 35% (25 to 47), 77 * | not planted | not planted | 75% (58 to 87), 36 * |
| Chinese | 7% (3 to 16), 72 * | not planted | not planted | 79% (63 to 90), 34 * |
| Somali | 41% (30 to 53), 75 * | not planted | not planted | 87% (67 to 96), 23 * |
| Punjabi | 11% (5 to 20), 75 * | not planted | not planted | 67% (48 to 81), 30 * |
| Pashto | 5% (1 to 14), 61 * | not planted | not planted | 57% (36 to 76), 21 * |
| Kurdish (Sorani) | 0% (0 to 5), 76 * | not planted | not planted | 68% (50 to 81), 34 * |
| Tigrinya | 7% (2 to 15), 76 * | not planted | not planted | 69% (51 to 83), 32 * |

### Kinds of error planted since 0.2.0, WMT24++

| Language | unit or currency changed | limit reversed | weekday changed | two values exchanged between sentences |
| --- | --- | --- | --- | --- |
| Spanish | 92% (78 to 98), 37 * | 69% (42 to 88), 13 * | 100% (83 to 100), 19 * | 85% (57 to 96), 13 * |
| Polish | 90% (76 to 96), 39 * | 86% (60 to 96), 14 * | 100% (83 to 100), 19 * | 85% (57 to 96), 13 * |
| Arabic | 86% (71 to 94), 36 * | 50% (25 to 75), 12 * | 93% (68 to 99), 14 * | 100% (75 to 100), 12 * |
| Hindi | 97% (86 to 100), 37 * | 50% (25 to 75), 12 * | 100% (82 to 100), 18 * | 89% (56 to 99), 9 * |
| Urdu | 92% (79 to 98), 39 * | 54% (29 to 77), 13 * | 60% (35 to 81), 15 * | 92% (64 to 99), 12 * |
| French | 88% (71 to 96), 32 * | 67% (39 to 87), 12 * | 100% (83 to 100), 19 * | 88% (52 to 98), 8 * |

### Kinds of error planted since 0.2.0, invented letters

| Language | unit or currency changed | limit reversed | weekday changed | two values exchanged between sentences |
| --- | --- | --- | --- | --- |
| Spanish | 100% (88 to 100), 31 * | 100% (77 to 100), 13 * | 90% (69 to 98), 20 * | 50% (26 to 74), 14 * |
| Polish | 94% (73 to 99), 17 * | 92% (64 to 99), 12 * | 91% (62 to 99), 11 * | 60% (23 to 89), 5 * |
| Arabic | 100% (88 to 100), 29 * | 59% (36 to 79), 17 * | 79% (59 to 91), 24 * | 100% (64 to 100), 7 * |
| Hindi | 97% (84 to 100), 33 * | 83% (60 to 95), 18 * | 88% (65 to 97), 17 * | 89% (56 to 99), 9 * |
| Urdu | 100% (89 to 100), 32 * | 73% (48 to 90), 15 * | 95% (78 to 100), 22 * | 50% (21 to 79), 8 * |
| French | 97% (83 to 100), 31 * | 86% (60 to 96), 14 * | 89% (67 to 97), 18 * | 69% (42 to 88), 13 * |

### Kinds of error planted since 0.2.0, light rewrites

| Error planted | Caught | Caught by a main finding |
| --- | --- | --- |
| unit or currency changed | 83% (76 to 89), 150 | 83% |
| limit reversed | 98% (94 to 100), 150 | 97% |
| two values exchanged between sentences | 89% (79 to 95), 66 * | 89% |
| weekday changed | 98% (88 to 100), 44 * | 98% |

### Kinds of error planted since 0.2.0, heavier rewrites

| Error planted | Caught | Caught by a main finding |
| --- | --- | --- |
| unit or currency changed | 75% (67 to 82), 150 | 75% |
| limit reversed | 97% (92 to 99), 150 | 95% |
| two values exchanged between sentences | 82% (70 to 91), 56 * | 80% |
| weekday changed | 88% (74 to 95), 41 * | 85% |

### Beside a general chatbot

| Checked by | Planted errors pointed to, of 40 | Untouched pairs with something pointed to, of 20 | Other places pointed to | Use of the pairs |
| --- | --- | --- | --- | --- |
| Claude Sonnet 5.5 | 40 | 14 | 70 | blind |
| StillSays 0.1.0 | 37 | 4 | 28 | blind |
| StillSays 0.2.0 | 38 | 4 | 24 | second use |

<!-- results: end -->

## The worst results

It looks for seven kinds of difference and for nothing else. A wrong word, a wrong name, a change in who has to do something or a misleading tone is not looked for, and the tool stays silent about it. A text without findings is therefore not a correct text.

A sentence that was left out is almost never found without the English version. None of 461 in the letters, 900 on WMT24++ or 1,304 in the published GOV.UK leaflets was found, and only 1 of 4,050 on the final split, as a hint in Tigrinya. The layout gives away a whole missing paragraph in 85% to 93% of cases in the letters, but on WMT24++ in only 13% of cases in Hindi and at most 56% in the other languages. With the English version, Hindi still does worst. On the letters it found 57% of the missing paragraphs, and on WMT24++ only 52% of the added sentences, while raising 6.9 needless flags in 40 sentences, mostly hints, which the page now leaves out.

Removed negations are the error that matters most and the one missed most often. On WMT24++, the word lists missed 70% of them in Arabic. The check also raised 3.78 strong findings in every 40 untouched Arabic sentences, which is why the release rule leaves it out there. Many of its Arabic references are written in the spoken Arabic of Saudi Arabia, with negatives such as 'مو' and 'ما راح' that the word list, made for Modern Standard Arabic, does not know. This variety was chosen before any result had been seen. Official letters are usually written in Modern Standard Arabic, and on the letters the same check found 84% of the removed negations with 0.2 strong needless flags in 40 sentences, but the rule follows the untouched texts taken together. A fault of the Arabic word list adds to the needless flags: it reads 'قط' ('ever') inside 'فقط' ('only'). Thirteen of the findings that the judge saw, all of them false, came from it. Because the check is left out in Arabic, these findings are not listed. Because of them, the page may still say that some findings are not shown. The fault is to be put right in the next version of the checks. With the English version, removed negations were missed in 45% of cases in Arabic, 36% in Hindi and 35% in Polish, though each of these tests had fewer than 50 errors. Most of the misses have one cause. The translator had put the thought the other way round, such as 'unhurt' for 'not injured', so the two texts already differed in their negations before the error was planted. The same habit of translators causes most of the needless flags. 'Make sure to ask' becomes 'do not forget to ask' in good Spanish, and the tool points to it.

Decimals written with a raised dot, as in '13·4 per cent', are read as two figures, 13 and 4, and the figure is then reported as changed or missing. This is the house style of The Lancet and some other British medical journals, and leaflets that quote them may follow it. None of the texts on which the rules were written or tested used it. The fault came to light only on Bio-MQM, where 146 of the 267 main findings stood in such sentences, and only 7 of them fell on an error that the annotators had marked. The engine of version 0.2.0 stays as it was frozen. The fault is listed in `docs/DESIGN.md` and pinned by a test in `test/engine/next-version.test.ts` for the next version of the checks.

Some changed figures pass without any finding, and the planted errors do not show it. One of two equal figures in a sentence passes when it is left out, added, replaced by another that the sentence also holds, or, often, given another unit, as in '4 tablets 4 times a day for 2 weeks' or '2 tablets 4 times a day for 2 months' for '2 tablets 4 times a day for 2 weeks'. The days, months and years planted here were never ones that the sentence already held, so the shares for dates say nothing about this case. In the 17 languages without a list of multipliers, an amount passes when it is 100, 1,000 or a million times smaller than in the English, because a word such as 'thousand' may follow it unseen. A wrong word of this kind passes as well, as in '5 Milliarden' for '5 million'. These languages are Bulgarian, Czech, German, Greek, Persian, Gujarati, Hungarian, Lithuanian, Dutch, Russian, Albanian, Tamil, Vietnamese, Chinese, Kurdish (Sorani), Pashto and Tigrinya. The only errors of scale that the test planted were ten times too large or too small, and that factor is not let through. In every language but English, a figure such as '5.000' or '5,000' passes beside '5', because the mark may stand for thousands or decimals. A telephone number passes with its groups of digits in another order, and so does a reference number written in groups, such as an NHS number. The checks do not compare 'once' with 'twice', the signs < and >, or 'half' with 'one', nor, in most phrases, the periods of a rate, as in 'once a week' and 'once a day'. In translations, 'half', 'one' and 'two' in words can pass for one another, depending on the language. Of a time with raised minutes, as in '14³⁰', they read only the hour. Apart from changed units, none of these errors was planted on purpose, so the shares above do not count them. How often they occur in real translations is not known. They are listed and pinned by tests in the same two files.

On machine translations, the negation check by word lists raises many findings where annotators saw nothing wrong. On the Spanish of WMT24 MQM, it gave 310 of the 340 main findings, and 227 of them stood in segments without any marked error. Machine translations turn thoughts round as human translators do, and some of them also add or drop a negative word in a way that changes nothing.

Units are compared only in languages whose word lists know them. On the final split, a changed unit or currency was found once in 77 cases in Persian and never in Russian (73 cases) or Kurdish (Sorani) (76 cases). In Pashto, Bulgarian, Chinese, Tigrinya, Gujarati, Punjabi and Tamil, it was found 3 to 10 times in 61 to 77 cases. A reversed limit was found in only 8 of 40 cases in Turkish, 9 of 40 in Bengali, 15 of 38 in Urdu and 16 of 36 in Spanish. On WMT24++, it was found in 6 of 12 cases in Arabic and in Hindi. On the published GOV.UK leaflets, a changed unit was found in 75 of 143 cases, and in none in Gujarati, Russian, Chinese or Punjabi.

Thirteen of the languages have no word list of months: Persian, Gujarati, Tamil, Bulgarian, Lithuanian, Hungarian, Russian, Vietnamese, Albanian, Chinese, Pashto, Kurdish (Sorani) and Tigrinya. In six of them, Bulgarian, Lithuanian, Hungarian, Russian, Albanian and Kurdish (Sorani), the checks take the names of months from the browser's own calendar data, so a changed month can still be found; the page understates this and lists names of months as not checked. In the other seven, a changed month is not found, and the day and year are compared as plain numbers. Numbers written as words in those languages are mostly not read, which leads to many uncertain findings. In six of the thirteen, Persian, Gujarati, Tamil, Pashto, Kurdish (Sorani) and Tigrinya, the release rule leaves those hints out, and the share of number errors caught there is 78% to 82% for that reason.

Some correct figures are still flagged because the two versions count differently. Temperatures and lengths converted to other units give a finding, now as a hint, and so do figures rounded in the conversion.

The letters show where their own parts trip the checks. A missing passage of a few words without a figure, a link or a negative never gives a main finding. A missing greeting, sign-off or job title, noticed in 78% to 100% of cases, was for that reason nearly always a hint. The exception was a long Arabic greeting to the parents of a school class, too long for that rule, which the English version caught as a main finding. In French, sign-offs worded differently gave 13 hints on missing passages in the eight letters, 2.2 in 40 sentences.

In the heavier rewrites, 'will' turned into 'may' was missed in a quarter of cases, and 'must' turned into 'may' in 17%. Missing headings and short list items often go unnoticed, because their words are repeated elsewhere in the passage. Only 45% of the missing paragraphs were found as main findings.

## Comparison with a general chatbot

`bench/chatbot` holds a small blind comparison: 60 pairs of short texts from the final split, ten each in Spanish, Polish, Urdu, Arabic and Hindi and ten rewrites. Forty of them carry one planted error of mixed kinds and twenty are untouched. The pairs are short texts of 8 to 15 sentences. `node bench/chatbot/score.ts` applies the same rule to every set of answers: an error is caught when one of the places listed quotes the sentence that holds it. The files, the instruction given to the chatbot and its settings are in that folder, with a README.

Claude Sonnet 5.5, asked on 16 December 2026 at medium effort with ten pairs in each request, pointed to all 40 errors. It also pointed to something in 14 of the 20 untouched pairs and to 70 other places in all, some of which are real mistakes of the published translations. The same model had written six of the ten rewrites. StillSays 0.1.0, which saw the pairs blind, caught 37 of the 40 errors (95% interval 80% to 98%), pointed to something in 4 untouched pairs and to 28 other places. Version 0.2.0, a second use of the pairs, caught 38, pointed to something in 4 untouched pairs and to 24 other places. It still misses a negation removed in Polish, and it now misses a sentence added in Hindi, whose hints on passages the release rule leaves out. With 40 errors, a difference of a few errors between two systems may be chance.

A general chatbot pointed to more, including wrong words, which StillSays cannot see. It also receives the text of the document, and StillSays does not send it anywhere. StillSays is for texts that may not be sent to such a service, for offices where one is not allowed, and for a check that gives the same answer every time, with known error rates. Where a text is not confidential, using both is better than using either.

## Mistakes in the published translations

On the first reading of the final split, the main findings on figures were read one by one by Claude Opus 5.5, the language model that wrote the rules of version 0.1.0. Many of them are mistakes of the published translations, which were made by professionals and checked. In Spanish, this holds for six of the nine main findings on numbers. A Spanish sentence gives 1922 as the year of a murder of 1992, a Polish one moves a race of 2008 to the year 200, and a Turkish one ends the Middle Ages in the year 13000. The ten clearest are listed in `bench/data/corpus-errors.json` with their row numbers.

On 19 December 2026, each of the ten was looked up in FLORES+, the version of the corpus that the Open Language Data Initiative now maintains, at version 5.2. Its files are gated and were not downloaded. Their text was established by rebuilding each file from FLORES-200 and comparing its git hash with the one that the public interface of the dataset lists. The Turkish year had already been corrected there, from 13000 to 1300, in a change that another contributor proposed on 24 July 2026 and that was merged on 27 July. That correction was made independently of this project, nearly five months before StillSays first read FLORES-200. The other nine are unchanged in FLORES+ 5.2. Six of them show the error in digits or a code (three in Spanish and one each in French, Polish and Romanian), so anybody can check them against the English. The Portuguese, Ukrainian and Urdu ones are in words, which a dictionary can confirm, but a speaker should word the fix. None of the nine has been reported to the maintainers yet. In the figures of this report, all ten still count as needless flags.

## Limits of this test

The untouched texts that decide what the page shows are news, social media posts, speech transcripts and stories, letters written by a language model, and rewrites of official guidance. The published GOV.UK leaflets, read later, are closer to what the page is for. But most of them are NHS screening leaflets, many languages have only a few pairs, and errors could be planted in only 29 of them. A translation made in a hurry may contain errors that look different from the planted ones, as the errors marked by professional annotators do. Only six languages have untouched text that decides the display. For the other 21, the figures come from texts that had been read before the rules were last changed, and they may be kinder than new texts will be.

The planted errors are of the kinds that the tool was built to find. The shares say how reliably it finds those and cannot say how many of all possible errors it would find. Beside the errors marked by professional annotators, mostly in machine translations, it pointed to only about 1 in 4 of the major errors that involved a figure, a date, a negation or an omission. Habits of writing that the test texts lack can hide faults that no planted error shows, as the decimals with a raised dot did until Bio-MQM was read.

The rules and the word lists were written with a language model, Claude Opus 5.5, and no speaker of the languages has reviewed them. The same model judged the findings on correct text, those on the published GOV.UK leaflets among them, and no person has checked its verdicts. Because it wrote the rules of version 0.1.0, it may share their blind spots. The rewrites and the letters were written by two other models of the same company, so the judge may have read them too kindly. The texts were not searched for changes of meaning that the tool did not point to.

Times, and many of the figures with the English version, were tested on fewer than 100 errors, because the texts contain few times and the English version was made for part of the documents only.

## Running the test again

You need Node 22.22.1 or later (24.13.1 or later in the 24 line, and 25.4.0 or later in the 25 line), about 300 MB of disk space and several hours. The texts are downloaded when they are first needed.

```
npm install
node bench/corpora.ts                                # downloads the texts, checks them and counts the rows left out
node bench/run.ts --split confirmation               # WMT24++
node bench/letter-run.ts                             # the invented letters
node bench/rewrite-run.ts --split final --heavier    # the heavier rewrites
npm run bench                                        # the final split, then the tables above and public/evidence.json
node bench/chatbot/build.ts                          # writes the 60 pairs for the chatbot comparison
node bench/chatbot/engine.ts                         # runs StillSays on them, with the display that public/evidence.json sets
node bench/chatbot/score.ts                          # scores every file of answers in that folder
node bench/report.ts                                 # once more, so that public/evidence.json takes in the new scores
```

The published GOV.UK leaflets and the annotated translations are read by commands of their own. `bench/data/README.md` gives the rule of each step of the leaflets. The leaflets are read again from the list in `bench/data/leaflets.json`, and each page fetched again must match the checksum that it had on 20 December 2026.

```
node bench/leaflets.ts                                    # fetches the leaflet pairs that the cache lacks and checks every text against its checksum
node bench/leaflet-run.ts --part untouched                # findings on the untouched pairs, by rules alone
node bench/leaflet-run.ts --part planting                 # planted errors, by rules alone
node bench/leaflet-run.ts --layer back-translation --budget 14 --rate 0.1   # both parts with the English version, as far as 14 minutes allow
node bench/leaflet-run.ts --report                        # writes bench/data/results-leaflets.json
node bench/blind-export.ts <items> <key> --corpus leaflets   # writes the findings on the untouched pairs for blind judging
node bench/judgement-import.ts <items> <key> <judgements> --corpus leaflets   # joins the blind verdicts to the findings
node --max-old-space-size=500 bench/annotations.ts        # the annotated translations, in under a minute
node bench/report.ts                                      # the tables above and public/evidence.json
```

The checks by rules take about two minutes a language. The English versions take between two and twenty minutes a language, because thousands of sentences are translated on your own computer. A run that stops can be started again and goes on where it was. `node bench/run.ts es --layer rules` runs one language with one method.

Results are kept together with a checksum of the rules. When the rules change, old results are not mixed with new ones, and everything has to be run again. Anybody who does so should say that the untouched texts have then been used more than once.

`bench/data/results.json` holds every count of the final split behind the tables, by source and by side, and the files beside it hold those of the untouched texts, the published leaflets (`results-leaflets.json`) and the annotated translations (`results-annotations.json`). `public/evidence.json` is the part that the website reads, with every figure labelled by the use of its text. The report writes only the tables under 'Results'. The figures quoted in the text of this document, above and below them, are written by hand and have to be checked against the new tables after every run.
