/** Tabs as the ARIA pattern describes them: one stop for Tab, and arrow keys between them. */

import { el } from './dom.ts';

interface TabChoice {
  id: string;
  label: string;
  panel: HTMLElement;
}

export interface Tabs {
  node: HTMLElement;
  readonly selected: string;
  select(id: string): void;
}

export function tabs(label: string, choices: TabChoice[], onSelect?: (id: string) => void): Tabs {
  let selected = choices[0]?.id ?? '';
  const buttons = choices.map(({ id, label: text, panel }) => {
    panel.id = `panel-${id}`;
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', `tab-${id}`);
    return el(
      'button',
      { type: 'button', role: 'tab', id: `tab-${id}`, 'aria-controls': panel.id, on: { click: () => choose(id) } },
      text,
    );
  });

  const show = (id: string): void => {
    selected = id;
    choices.forEach((choice, index) => {
      const current = choice.id === id;
      choice.panel.hidden = !current;
      buttons[index]!.setAttribute('aria-selected', String(current));
      buttons[index]!.tabIndex = current ? 0 : -1;
    });
  };
  const choose = (id: string): void => {
    if (id === selected) return;
    show(id);
    onSelect?.(id);
  };

  const node = el('div', { class: 'tabs', role: 'tablist', 'aria-label': label }, ...buttons);
  node.addEventListener('keydown', ({ key }) => {
    const at = choices.findIndex(({ id }) => id === selected);
    const next = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: choices.length - 1 }[key];
    if (next === undefined) return;
    const index = (next + choices.length) % choices.length;
    choose(choices[index]!.id);
    buttons[index]!.focus();
  });
  show(selected);
  return {
    node,
    get selected() {
      return selected;
    },
    select: show,
  };
}
