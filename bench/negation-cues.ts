/**
 * How to take a negation out of a sentence, or put one in, in the languages
 * whose word lists include negation. The cues are written for this purpose and
 * are not read from the engine, because a test that plants only what the
 * engine knows would flatter it.
 */

import type { LangCode } from '../src/engine/types.ts';

export interface NegationCues {
  /** The negation to take out, with what is left in its place. */
  remove: [pattern: string, left: string][];
  /** Words that go on denying when the negation is gone, or set phrases. */
  leave: string;
  /** Common verbs, with the same verb denied. */
  add: [pattern: string, denied: string][];
}

/** Word boundaries that also work outside the Latin alphabet. */
const OPEN = '(?<![\\p{L}\\p{M}\\p{N}\'’-])';
const CLOSE = '(?![\\p{L}\\p{M}\\p{N}\'’-])';

/** Turns a match down when one of these whole words stands before it. */
const notAfter = (words: string): string => `(?<!(?:^|[^\\p{L}\\p{M}])(?:${words}) )`;

const CUES: Record<LangCode, NegationCues> = {
  en: {
    remove: [
      ['(is|are|was|were|do|does|did|has|have|had|will|would|should|must|could|may|might) not (?!only|just|simply|merely|least)', '$1 '],
      ['cannot', 'can'],
      ["(is|are|was|were|do|does|did|has|have|had|would|should|could)n['’]t", '$1'],
      ["won['’]t", 'will'],
      ["can['’]t", 'can'],
      ['never ', ''],
      ['no longer ', ''],
      ['not (?=all|every|enough|clear|known|available|always|yet|allowed|possible|to)', ''],
    ],
    leave: 'nor|neither|whether or not|why not|if not|or not|not to mention',
    add: [
      ['(is|are|was|were|will|would|should|must|could|has been|have been) (?!not|also|only|just|still|that|what|why|how|because|likely)(?=[a-z])', '$1 not '],
      ['can (?!not|also|only|just|still)(?=[a-z])', 'cannot '],
    ],
  },
  es: {
    remove: [['[Nn]o (?!solo|sólo|solamente|obstante|más|menos|en vano)(?=\\p{Ll})', '']],
    leave: 'nunca|jamás|nadie|nada|ning\\p{L}+|tampoco|ni|por qué no|si no|o no|a no ser|hasta que no|sino',
    add: [[`${notAfter('se|lo|la|le|les|los|las|me|te|nos|no|sí|ya')}(es|son|está|están|era|fue|puede|pueden|debe|deben|tiene|tienen|hay|ha|han|será) (?=\\p{Ll})`, 'no $1 ']],
  },
  fr: {
    remove: [["(?:ne |n['’])(\\p{L}+(?: \\p{L}+)?) pas (?!seulement|que|moins|plus)", '$1 '], ["(?:ne |n['’])(\\p{L}+)-?(?: \\p{L}+)? pas(?=[.,])", '$1']],
    leave: 'jamais|rien|personne|aucun|aucune|ni|non plus|pourquoi pas|ou pas|sans',
    add: [
      [`${notAfter('ne|y|en|se|le|la|les|lui|leur|il|elle|on|qui|ce|nous|vous|me|te|tout|plus|où')}(est|était|a|avait) (?=\\p{Ll})`, "n'$1 pas "],
      [`${notAfter('ne|y|en|se|le|la|les|lui|leur|nous|vous|me|te|tout|plus|où')}(sont|peut|peuvent|doit|doivent|sera|seront|furent|fut) (?=\\p{Ll})`, 'ne $1 pas '],
    ],
  },
  pl: {
    remove: [['[Nn]ie (?!tylko|mniej|więcej|później|wcześniej|jedynie|dość|licząc|mówiąc)(?=\\p{Ll})', '']],
    leave: 'nigdy|nikt|nikogo|nikomu|nic|niczego|niczym|żad\\p{L}+|ani|nigdzie|czy nie|dlaczego nie|bynajmniej|wcale|dopóki|zanim|póki|ale',
    add: [[`${notAfter('nie|się|to|co')}(jest|są|był|była|było|były|może|mogą|musi|muszą|ma|mają|będzie|będą|został|została|zostało|zostały) (?=\\p{Ll})`, 'nie $1 ']],
  },
  ar: {
    remove: [['(?:لا|لم|لن|ليس|ليست) (?!يزال|تزال|يزالون|زال|زالت|سيما|بد|شك|بأس|فقط|يقل|تقل|يزيد|تزيد|يتجاوز|تتجاوز|سوى|إلا)(?=\\p{L})', '']],
    leave: 'إلا|سوى|فحسب|فقط|بل|لا|لم|لن|ليس|ليست',
    add: [
      ['(يمكن|يجب|يجوز|ينبغي|يوجد|توجد|يستطيع|تستطيع|يحتاج|تحتاج|يعتبر|تعتبر|يعني|تعني) (?=\\p{L})', 'لا $1 '],
      ['كان (?=\\p{L})', 'لم يكن '],
      ['كانت (?=\\p{L})', 'لم تكن '],
    ],
  },
  hi: {
    remove: [[`${notAfter('ही|या|कि|तो|क्यों')}नहीं (?!तो|बल्कि|केवल|सिर्फ)(?=\\p{L})`, '']],
    leave: 'बल्कि|न तो|न ही|या नहीं|ही नहीं|क्यों नहीं|न|मत|बिना',
    add: [[`${notAfter('नहीं|न|ही|भी|क्या')}(है|हैं|था|थे|थी)(?= ?[।|])`, 'नहीं $1']],
  },
  ur: {
    remove: [[`${notAfter('ہی|یا|کہ|تو|کیوں')}نہیں (?!تو|بلکہ|صرف)(?=\\p{L})`, '']],
    leave: 'بلکہ|نہ|نہ صرف|ہی نہیں|یا نہیں|کیوں نہیں|مت|بغیر',
    add: [[`${notAfter('نہیں|نہ|ہی|بھی|کیا')}(ہے|ہیں|تھا|تھے|تھی)(?= ?۔)`, 'نہیں $1']],
  },
  pt: {
    remove: [['[Nn]ão (?!só|apenas|somente|obstante|mais|menos|raro)(?=\\p{Ll})', '']],
    leave: 'nunca|jamais|ninguém|nada|nenhu\\p{L}+|nem|tampouco|ou não|se não|por que não|porque não|sem|mas sim',
    add: [[`${notAfter('se|o|a|lhe|me|te|nos|não|já|nunca|que se')}(é|são|está|estão|era|foi|foram|pode|podem|deve|devem|tem|têm|há|será) (?=\\p{Ll})`, 'não $1 ']],
  },
  it: {
    remove: [['[Nn]on (?!solo|soltanto|appena|più di|meno|oltre|a caso)(?=\\p{Ll})', '']],
    leave: 'mai|nessun\\p{L}*|niente|nulla|nemmeno|neppure|neanche|né|perché non|se non|o non|finché non|bensì',
    add: [[`${notAfter('si|non|lo|la|li|le|ci|vi|ne|mi|ti|gli|già|che')}(è|sono|era|erano|può|possono|deve|devono|ha|hanno|sarà|fu|furono) (?=\\p{Ll})`, 'non $1 ']],
  },
  ro: {
    remove: [['[Nn]u (?!numai|doar|mai puțin|mai mult|mai mare|mai mici)(?=\\p{Ll})', '']],
    leave: 'niciodată|nimeni|nimic|niciun|nicio|nici|nicăieri|sau nu|de ce nu|dacă nu|până nu|ci',
    add: [[`${notAfter('se|nu|îl|o|le|îi|își|ne|vă|mă|i|l|s|te|își')}(este|sunt|era|erau|poate|pot|trebuie|are|au|va|vor) (?=\\p{Ll})`, 'nu $1 ']],
  },
  uk: {
    remove: [["[Нн]е (?!тільки|лише|менше|більше|пізніше|раніше|просто|варто)(?=\\p{Ll})", '']],
    leave: 'ніколи|ніхто|нікого|нікому|нічого|ніщо|жод\\p{L}+|ніде|ні|ані|чому не|чи не|поки не|доки не|а',
    add: [[`${notAfter('не|чи|що б|б|би')}(є|може|можуть|був|була|було|були|буде|будуть|має|мають|повинен|повинні|повинна) (?=\\p{Ll})`, 'не $1 ']],
  },
  bn: {
    remove: [['(?<=[\\p{L}\\p{M}]) না(?= ?[।,])', ''], ['(?<=[\\p{L}\\p{M}]) না (?=যে|এবং|বরং|কারণ)', ' ']],
    leave: 'শুধু|কেবল|কি|নয়|নেই|কখনও|কখনো|বা|যতক্ষণ|যদি',
    add: [
      ['(হয়|পারে|পারেন|পারি|করে|করেন|হবে|ছিল|ছিলেন|থাকে)(?= ?।)', '$1 না'],
      ['আছে(?= ?।)', 'নেই'],
    ],
  },
};

export interface CueRule {
  pattern: RegExp;
  replacement: string;
}

export interface CompiledCues {
  remove: CueRule[];
  leave: RegExp;
  add: CueRule[];
  /** Any sign of a negation, so that none is put in beside it. */
  present: RegExp;
}

const PRESENT: Record<LangCode, string> = {
  en: "not|cannot|no|never|none|nobody|nothing|nowhere|nor|neither|without|unless|hardly|\\p{L}+n['’]t",
  es: 'no|sin', fr: "ne|n['’]\\p{L}+|non|pas|sans", pl: 'nie|bez', ar: 'غير|بدون|دون|ما', hi: 'नहीं|बगैर|ना', ur: 'نہیں|بلا|نا',
  pt: 'não', it: 'non|senza', ro: 'nu|fără', uk: 'не|без|немає', bn: 'না|ছাড়া|নি|ছাড়া',
};

const compiled = new Map<LangCode, CompiledCues>();

const whole = (body: string, flags: string): RegExp => new RegExp(`${OPEN}(?:${body})${CLOSE}`, flags);

/** A pattern that opens with a look-behind, or closes with a space or a look-ahead, sets its own limit there. */
const rule = ([pattern, replacement]: [string, string]): CueRule => ({
  pattern: new RegExp(`${pattern.startsWith('(?<=') ? '' : OPEN}(?:${pattern})${/[ )]$/.test(pattern) ? '' : CLOSE}`, 'gu'),
  replacement,
});

export function negationCues(lang: LangCode): CompiledCues | undefined {
  const known = compiled.get(lang);
  if (known) return known;
  const cues = CUES[lang];
  if (!cues) return undefined;
  const built: CompiledCues = {
    remove: cues.remove.map(rule),
    leave: whole(cues.leave, 'iu'),
    add: cues.add.map(rule),
    present: whole(`${PRESENT[lang]!}|${cues.leave}`, 'iu'),
  };
  compiled.set(lang, built);
  return built;
}
