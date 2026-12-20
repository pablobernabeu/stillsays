/**
 * Documents for a first try. They are invented, with telephone numbers from
 * the range that Ofcom reserves for drama, and they carry planted errors. At
 * least one error in each is beyond the checks, and the page says which, so
 * that an example shows the limits as well as the findings.
 */

import type { CheckId, LangCode, Mode } from '../engine/types.ts';

interface PlantedError {
  check: CheckId;
  /** Words of the original in the passage that has the error. */
  near: string;
  /** True when only the translation into English can confirm it. */
  later?: boolean;
}

export interface Example {
  id: string;
  mode: Mode;
  /** Wording of the button. */
  name: string;
  original: { lang: LangCode; text: string };
  other: { lang: LangCode; text: string };
  planted: PlantedError[];
  /** Planted errors that no check can find, in words. */
  missed: string[];
}

const letter: Example = {
  id: 'letter',
  mode: 'translation',
  name: 'Appointment letter in English and Spanish',
  original: {
    lang: 'en',
    text: `Your housing advice appointment

Dear tenant,

Your appointment is on Wednesday 14 April 2027 at 9.30am, on the second floor of the Civic Centre.

Please do not arrive before 9.15am, because the doors are closed until then.

What to bring

- your tenancy agreement
- two recent letters that show your address
- bank statements for the last 3 months

The appointment takes about 45 minutes. It is free. You do not have to make a decision on the day.

We can arrange an interpreter for you. Please ask us when you confirm the appointment.

If you cannot come, please tell us at least 48 hours before. Call 01632 960 147 or write to appointments@example.org.

If you miss two appointments, we will close your case. You can ask us to open it again within 28 days.`,
  },
  other: {
    lang: 'es',
    text: `Su cita de asesoramiento sobre vivienda

Estimada inquilina, estimado inquilino:

Su cita es el martes 14 de abril de 2027 a las 9:30, en la segunda planta del Centro Cívico.

Por favor, no llegue antes de las 9:15, porque las puertas están cerradas hasta esa hora.

Qué debe traer

- su contrato de trabajo
- dos cartas recientes en las que figure su dirección
- los extractos bancarios de los últimos 3 meses

La cita dura unos 45 minutos. Es gratuita. Tiene que tomar una decisión ese mismo día.

Si no puede venir, avísenos con al menos 48 horas de antelación. Llame al 01632 960 174 o escriba a appointments@example.org.

Si falta a dos citas, cerraremos su caso. Puede pedirnos que lo reabramos en un plazo de 18 días.`,
  },
  planted: [
    { check: 'date', near: 'Wednesday 14 April' },
    { check: 'negation', near: 'You do not have to make a decision' },
    { check: 'passage', near: 'We can arrange an interpreter', later: true },
    { check: 'number', near: '01632 960 147' },
    { check: 'number', near: 'within 28 days' },
  ],
  missed: ['the English asks for a tenancy agreement and the Spanish for an employment contract (‘contrato de trabajo’)'],
};

const leaflet: Example = {
  id: 'leaflet',
  mode: 'translation',
  name: 'Holiday club leaflet in English and Urdu',
  original: {
    lang: 'en',
    text: `Free holiday club for children

The club is for children aged 5 to 11. It runs from Monday 2 August to Friday 20 August 2027.

Sessions start at 10am and finish at 3pm. Lunch is included every day.

You do not need to pay.

Each child needs a form signed by a parent or carer. Please return the form by 16 July.

Children cannot go home on their own. An adult must collect them by 3.15pm.

There are 60 places. To book one, call 01632 960 281.`,
  },
  other: {
    lang: 'ur',
    text: `بچوں کے لیے چھٹیوں کا مفت کلب

یہ کلب ۵ سے ۱۱ سال کی عمر کے بچوں کے لیے ہے۔ یہ پیر ۲ اگست سے جمعہ ۲۰ اگست ۲۰۲۷ تک جاری رہے گا۔

سیشن صبح ۱۰ بجے شروع ہوتے ہیں اور سہ پہر ۳ بجے ختم ہوتے ہیں۔

آپ کو رقم ادا کرنے کی ضرورت ہے۔

ہر بچے کے لیے ایک فارم درکار ہے جس پر والد یا والدہ کے دستخط ہوں۔ براہِ کرم فارم ۲۶ جولائی تک واپس کر دیں۔

بچے اکیلے گھر نہیں جا سکتے۔ ایک بالغ شخص کو انہیں سہ پہر ۳:۱۵ بجے تک لینے آنا ہوگا۔

کل ۶۰ جگہیں ہیں۔ جگہ بک کرنے کے لیے 01632 960 281 پر فون کریں۔`,
  },
  planted: [
    { check: 'negation', near: 'You do not need to pay' },
    { check: 'date', near: '16 July' },
    { check: 'passage', near: 'Lunch is included', later: true },
  ],
  missed: ['the English asks for the signature of ‘a parent or carer’, and the Urdu asks for a parent only'],
};

const notice: Example = {
  id: 'notice',
  mode: 'rewrite',
  name: 'Council notice and its simpler version',
  original: {
    lang: 'en',
    text: `Changes to garden waste collections

From Monday 5 April 2027, garden waste will be collected every two weeks instead of every week.

Residents must register by 19 March 2027 in order to continue to receive the service. The annual charge is £46.50 for the first bin and £32 for each additional bin.

Residents in receipt of Council Tax Reduction are not required to pay the charge, provided that they register by the deadline.

Bins should be placed at the kerbside by 6.30am on the day of collection and must not be placed out before 7pm on the previous evening.

Plastic bags cannot be accepted, including those described as compostable. Food waste must not be placed in the garden waste bin.

No collections will take place between 20 December 2027 and 7 January 2028.

Residents who no longer wish to use the service may request the removal of the bin free of charge. Requests should be made to bins@example.org or by calling 01632 960 390.`,
  },
  other: {
    lang: 'en',
    text: `Changes to your garden waste collection

From Monday 5 April 2027 we will collect your garden waste every two weeks instead of every week.

You should register by 19 March 2027 if you want to keep the service. It costs £46.50 a year for your first bin and £23 for each extra bin.

If you get Council Tax Reduction, you do not have to pay.

Put your bin at the kerb by 6.30am on collection day. Do not put it out before 7pm the evening before.

We cannot take plastic bags, even compostable ones.

We will not collect between 20 December 2027 and 7 January 2028.

If you no longer want your bin, we can take it away for free. Email bins@example.org or call 01632 960 390.`,
  },
  planted: [
    { check: 'obligation', near: 'Residents must register' },
    { check: 'number', near: '£32 for each additional bin' },
    { check: 'passage', near: 'Food waste must not be placed' },
  ],
  missed: ['the original lets people off the charge only if they register by the deadline, and the rewrite leaves that condition out'],
};

export const EXAMPLES: readonly Example[] = [letter, leaflet, notice];

export const examplesFor = (mode: Mode): Example[] => EXAMPLES.filter((example) => example.mode === mode);
