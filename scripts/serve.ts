/**
 * Serves a folder on this computer only, in the way of GitHub Pages: below
 * /stillsays/, with 404.html for a wrong address and about.html for /about.
 *
 *   node scripts/serve.ts                  dist on port 4173, or the next free one
 *   node scripts/serve.ts --port 5000 --root public --base /
 *
 * Tests import `startServer`, which takes any free port.
 */

import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { extname, join, resolve, sep } from 'node:path';
import { parseArgs } from 'node:util';
import { reasonOf, root } from './models.ts';

const HOST = '127.0.0.1';
const FIRST_PORT = 4173;
const PORTS_TO_TRY = 20;

/** Where the site is published. The page for wrong addresses relies on it. */
const PUBLISHED_BASE = '/stillsays/';

const TYPES: Readonly<Record<string, string>> = {
  '.css': 'text/css; charset=utf-8',
  '.gz': 'application/gzip',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8',
};

export interface RunningServer {
  /** Address of the first page, with a slash at the end. */
  url: string;
  /** Paths requested so far, for tests that check what a page loads. */
  requests: string[];
  close(): Promise<void>;
}

export interface ServerOptions {
  folder: string;
  /** 0 takes any free port. */
  port?: number;
  /** Path at which the folder is served, with a slash at both ends. */
  base?: string;
  headers?: Record<string, string>;
}

export async function startServer({ folder, port = 0, base = '/', headers = {} }: ServerOptions): Promise<RunningServer> {
  const requests: string[] = [];
  const server = createServer((request, response) => {
    requests.push(request.url ?? '/');
    answer({ folder: resolve(folder), base, headers }, request, response).catch(() => {
      if (!response.headersSent) response.writeHead(500);
      response.end();
    });
  });
  await listen(server, port);
  return {
    url: `http://${HOST}:${(server.address() as AddressInfo).port}${base}`,
    requests,
    close: () =>
      new Promise((done) => {
        server.close(() => done());
        server.closeAllConnections();
      }),
  };
}

function listen(server: Server, port: number): Promise<void> {
  return new Promise((done, fail) => {
    server.once('error', fail);
    server.listen(port, HOST, () => {
      server.off('error', fail);
      done();
    });
  });
}

interface Site {
  folder: string;
  base: string;
  headers: Record<string, string>;
}

async function answer(
  { folder, base, headers }: Site,
  request: IncomingMessage,
  response: ServerResponse,
): Promise<void> {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  const address = request.url ?? '/';
  // Nothing else is served outside the base, so the bare address leads to the site.
  const found = address === '/' && base !== '/' ? { redirect: base } : await findFile({ folder, base }, address);
  if (found && 'redirect' in found) {
    response.writeHead(301, { Location: found.redirect }).end();
    return;
  }
  const file = found ?? (address.startsWith(base) ? await fileAt(join(folder, '404.html')) : undefined);
  if (file === undefined) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }
  response.writeHead(found ? 200 : 404, {
    'Content-Type': TYPES[extname(file.path).toLowerCase()] ?? 'application/octet-stream',
    'Content-Length': file.size,
    // A build that was just replaced should show at the next reload.
    'Cache-Control': 'no-cache',
    ...headers,
  });
  if (request.method === 'HEAD') response.end();
  else createReadStream(file.path).on('error', () => response.destroy()).pipe(response);
}

interface FoundFile {
  path: string;
  size: number;
}

async function fileAt(path: string): Promise<FoundFile | undefined> {
  const info = await stat(path).catch(() => undefined);
  return info?.isFile() ? { path, size: info.size } : undefined;
}

async function findFile(
  { folder, base }: Pick<Site, 'folder' | 'base'>,
  address: string,
): Promise<FoundFile | { redirect: string } | undefined> {
  let name: string;
  try {
    name = decodeURIComponent(new URL(address, 'http://localhost').pathname);
  } catch {
    return undefined;
  }
  if (!`${name}/`.startsWith(base)) return undefined;
  const path = resolve(join(folder, name.slice(base.length - 1)));
  if (path !== folder && !path.startsWith(folder + sep)) return undefined;
  const info = await stat(path).catch(() => undefined);
  if (info?.isFile()) return { path, size: info.size };
  if (!info?.isDirectory()) return fileAt(`${path}.html`);
  // Without the slash, relative addresses in the page would point one level up.
  if (!name.endsWith('/')) return { redirect: `${encodeURI(name)}/` };
  return fileAt(join(path, 'index.html'));
}

if (import.meta.main) {
  const { values } = parseArgs({
    options: {
      port: { type: 'string' },
      root: { type: 'string', default: 'dist' },
      base: { type: 'string', default: PUBLISHED_BASE },
    },
  });
  const folder = resolve(root, values.root);
  if (!(await stat(folder).catch(() => undefined))?.isDirectory()) {
    console.error(`There is no folder ${values.root}. Run 'npm run build' first.`);
    process.exit(1);
  }
  const first = Number(values.port ?? FIRST_PORT);
  const last = values.port === undefined ? first + PORTS_TO_TRY : first;
  for (let port = first; ; port++) {
    try {
      const { url } = await startServer({ folder, port, base: values.base });
      console.log(`Serving ${values.root} at ${url}`);
      break;
    } catch (error) {
      const busy = (error as NodeJS.ErrnoException).code === 'EADDRINUSE';
      if (busy && port < last) continue;
      console.error(`Could not start: ${reasonOf(error)}`);
      process.exit(1);
    }
  }
}
