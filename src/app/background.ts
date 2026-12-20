/** The worker: reads files and compares texts, so that neither can freeze the page. */

import type { BackgroundReply, BackgroundRequest } from './background-protocol.ts';
import { compareSources, read, troubleFrom } from './background-work.ts';

addEventListener('message', async ({ data }: MessageEvent<BackgroundRequest>) => {
  const { id } = data;
  const reply = (message: BackgroundReply): void => postMessage(message);
  try {
    reply({ id, ok: true, answer: data.type === 'read' ? await read(data) : compareSources(data) });
  } catch (error) {
    reply({ id, ok: false, trouble: troubleFrom(error) });
  }
});
