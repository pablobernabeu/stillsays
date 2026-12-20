# Instructions behind the data made by language models

Several files in this folder were written or judged by Claude models, run through Claude Code. This file gives the instructions they received, verbatim. Words in square brackets stand for a local file path or for a value filled in for each task. The instructions for the comparison with a chatbot are in `../chatbot/README.md`.

Model identifiers: Claude Haiku 5.5 is `claude-haiku-5-5`, Claude Sonnet 5.5 is `claude-sonnet-5-5` and Claude Opus 5.5 is `claude-opus-5-5`.

## Light rewrites: `rewrites.json`

Run on 16 December 2026 at 19:36 UTC. Claude Haiku 5.5 and Claude Sonnet 5.5, effort low. Eight tasks: two models, two requests, and two halves of the 40 passages. The requests were:

- simplify: 'Rewrite this text in plain English so that it is easier to read.'
- polish: 'Improve the writing of this text so that it reads better.'

Instruction to each task:

> Read the JSON file [path of govuk-passages.json]. It holds passages, each with an id and blocks of text (headings, paragraphs, list items).
> For each of these passages, carry out the request below as if a member of the public had pasted that passage alone into a chat window: [the 20 ids of the half].
> Request: '[the request]'
> Treat every passage separately. Write the rewritten passage as plain text, with a blank line between paragraphs, '- ' before list items and '## ' before headings. Do not add comments, notes or explanations about what you did. Do not use any tool other than the one that reads the file. Return all [20] rewrites.

Each answer came as a structured result of the form `{ "rewrites": [ { "id", "text" } ] }`.

## Heavier rewrites: `rewrites-plain.json`

Run on 17 December 2026 at 00:28 UTC. Claude Haiku 5.5 and Claude Sonnet 5.5, effort low. Four tasks: two models and two requests, each over all 40 passages. The requests were:

- easy: 'Rewrite this for somebody who finds reading hard. Use short sentences and everyday words.'
- shorten: 'Make this about half as long and keep what matters.'

Instruction to each task:

> Read the JSON file [path of govuk-passages.json] in full with the Read tool. It holds 40 passages, p01 to p40, each with an id and blocks of text (headings, paragraphs, list items).
> Carry out the request below for every passage, as if a member of the public had pasted that passage alone into a chat window.
> Request: '[the request]'
> Treat every passage separately. Write the result as plain text, with a blank line between paragraphs, '- ' before list items and '## ' before headings. Do not add comments or notes about what you did. Use no tool other than Read. Return all 40.

The answer form was the same as for the light rewrites. These rewrites were kept away from the rules until engine 0.2.0 had been frozen.

## Letters: `letters.json`

Run on 17 December 2026 at 00:28 UTC. Claude Sonnet 5.5, effort medium. Six tasks, one for each language: Spanish (es), French (fr), Polish (pl), Arabic (ar), Hindi (hi) and Urdu (ur). No tools were used.

> Write eight realistic short documents of the kind that offices in the United Kingdom send to the public, in English, and a faithful professional translation of each into [language]. Kinds: a hospital appointment letter, a school letter to parents, a council notice, a letter from a landlord or letting agent, an employer's letter, a community event leaflet, instructions for a household product or a medicine leaflet, a privacy or complaints notice.
> Each English document has 12 to 20 sentences or short lines and is laid out like the real thing: reference line, greeting, paragraphs, a list or a small table with cells separated by tabs where natural, contact details, sign-off, name and job title (invented). Let the documents hold, spread over the set, dates in several forms, weekdays, times, prices, quantities with units, periods and deadlines, limits ('no later than', 'at least', 'up to'), telephone numbers (only 01632 960 000 to 960 999, 07700 900 000 to 900 999 or 0808 157 0000 to 0808 157 0999), email addresses at example.org, postcodes, and several kinds of negative sentence.
> The translation must say exactly the same, in the natural wording of a good translator and not word for word, with figures, dates and times in the form that is usual in [language]. Check every figure, date and negative in it before you answer. No planted mistakes.
> Plain text, with a blank line between paragraphs and one line for each list item or table row. Ids [code]1 to [code]8. Use no tools.

Each answer came as a structured result of the form `{ "letters": [ { "id", "kind", "english", "translation" } ] }`. The telephone numbers fall in the ranges that Ofcom keeps for drama, and the e-mail addresses use the reserved domain example.org. No speaker of the six languages has checked the translations.

## Judgements of findings on unaltered rewrites: `rewrite-judgements.json`

Made on 16 December 2026 by Claude Opus 5.5, as one step of the larger task that also wrote the rules of engine 0.1.0, so the judge knew the rules. The step read:

> […] read the engine's findings on the unaltered rewrites of the 30 test passages to classify each as a real change of meaning, a harmless change or a false flag. Read all of them, record your judgement per finding in bench/data/rewrite-judgements.json with a short reason, and report the counts.

## Blind judgements for engine 0.2.0: `judgements-0.2.0.json`

Made on 17 December 2026 by Claude Opus 5.5 at effort 'xhigh', in a task that could not open the rules, the code or the results. It received the findings that the rules had raised on text without a planted error, each with both passages, a sentence of context on each side and the wording the page shows, but not the rule that raised it. Besides standing rules on privacy and writing style, its instruction read:

> For each item decide one of:
> - 'real': the target really differs from the source on this point, in a way that could lead a reader to act wrongly or to expect something else (a different figure, date, time, address, a lost or added negative, a weaker or stronger duty, a missing passage with content).
> - 'harmless': a true difference that changes nothing a reader must do, pay, know or expect (a figure written in words, a rounding the source allows, a polite formula, a heading or sign-off reworded).
> - 'false': there is no such difference: the finding is mistaken.
> - 'unsure': you cannot tell, for example because the language is beyond what you can judge with confidence. Use it honestly.
> Give each item a reason of one or two sentences, quoting the words that decide it. Judge the languages es, fr, pl, ar, hi, ur and any others as carefully as you can, and say in the file's top-level note which ones you are less sure of.

No person has checked any of these judgements.

## Blind judgements of the findings on published GOV.UK leaflets: `judgements-leaflets.json`

Made on 20 December 2026, between about 01:47 and 02:15 UTC, by Claude Opus 5.5 (model identifier 'claude-opus-5-5') at effort 'xhigh'. The judge received the 440 findings that version 0.2.0 raised on the 109 untouched pairs of published GOV.UK leaflets, written by `node bench/blind-export.ts <items.json> <key.json> --corpus leaflets`. Each item gave the language, the strength of the finding ('main' for a strong finding and 'hint' for a weak one) and the wording that the page would show. It also gave the passage from each text that the finding points to, with the sentence before and after it. It did not say which check raised the finding, and it gave no count. The items were shuffled with the seed 'blind/leaflets'.

The judge was given the instruction of the blind judgements for engine 0.2.0, above, and applied it unchanged:

> For each item decide one of:
> - 'real': the target really differs from the source on this point, in a way that could lead a reader to act wrongly or to expect something else (a different figure, date, time, address, a lost or added negative, a weaker or stronger duty, a missing passage with content).
> - 'harmless': a true difference that changes nothing a reader must do, pay, know or expect (a figure written in words, a rounding the source allows, a polite formula, a heading or sign-off reworded).
> - 'false': there is no such difference: the finding is mistaken.
> - 'unsure': you cannot tell, for example because the language is beyond what you can judge with confidence. Use it honestly.
> Give each item a reason of one or two sentences, quoting the words that decide it. Judge the languages es, fr, pl, ar, hi, ur and any others as carefully as you can, and say in the file's top-level note which ones you are less sure of.

Besides standing rules on privacy and writing style, the task around it asked the judge to read only the items and this instruction. The judge was not to open the key that ties each item to its finding, the code, the results files or `docs/EVIDENCE.md`, nor anything that shows which check raised an item or how often items are real. The task asked for one verdict to each item with a short reason, in the field names of `judgements-0.2.0.json`, and for 'unsure' where the judge could not read the language well enough. The judge also read a short description of the export, which gives the number of items by strength and nothing about single items. The judge could read files and run short Node.js scripts in a shell, and it made no web request and used no browser or other model. Its scripts printed the field names of `judgements-0.2.0.json` without their values, counted the items and wrote them out in eleven files of 40 for reading. Another searched the Russian and Ukrainian items for passages on the same topics, such as tax codes and the contact details of the Information Commissioner's Office, and a last one merged the verdicts. Where a finding set two sentences against each other that are not translations of each other, the judge gave 'false' when the true counterpart was visible and 'unsure' when it was not. Fifteen verdicts were changed after the first reading, 14 because a later item showed the context and one so that headings were treated alike, and the top-level note of the file names them.

`node bench/judgement-import.ts <items.json> <key.json> <judgements.json> --corpus leaflets` joined the verdicts to the findings and recorded how the page would show each one. No person has checked any of these judgements.
