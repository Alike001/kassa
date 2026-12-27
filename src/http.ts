import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';

const MAX_BODY = 64 * 1024;

export class HttpError extends Error {
  readonly status: number;
  readonly extra: object;
  constructor(status: number, message: string, extra: object = {}) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}

export interface Request {
  method: string;
  path: string;
  query: Record<string, string>;
  headers: IncomingMessage['headers'];
  /** Raw body, needed to check signatures. */
  raw: string;
  /** Throws a 400 when read if the body was malformed, so login is checked first. */
  readonly body: Record<string, string>;
}
export interface Reply {
  status?: number;
  type?: string;
  body: unknown;
  headers?: Record<string, string>;
}
export type Handler = (request: Request) => Promise<Reply> | Reply;

async function readBody(message: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of message) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'body too large');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

/** JSON, form and multipart bodies all become one flat object of strings. */
async function parseBody(raw: Buffer, type: string): Promise<Record<string, string> | undefined> {
  if (!raw.length) return {};
  try {
    const entries = /multipart\/form-data|x-www-form-urlencoded/.test(type)
      ? [...(await new Response(new Uint8Array(raw), { headers: { 'content-type': type } }).formData())]
      : Object.entries(JSON.parse(raw.toString()));
    return Object.fromEntries(entries.filter(([, v]) => ['string', 'number', 'boolean'].includes(typeof v)).map(([k, v]) => [k, String(v)]));
  } catch {
    return undefined;
  }
}

function write(response: ServerResponse, { status = 200, type = 'application/json', body, headers = {} }: Reply, head = false) {
  response.writeHead(status, {
    'content-type': type,
    'access-control-allow-origin': '*',
    'access-control-allow-headers': 'authorization, content-type, mcp-session-id, mcp-protocol-version, last-event-id',
    'access-control-allow-methods': 'GET, HEAD, POST, PUT, DELETE, OPTIONS',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    ...headers,
  });
  // A HEAD request gets the GET answer's status and headers, with no body.
  response.end(head ? undefined : typeof body === 'string' || Buffer.isBuffer(body) ? body : JSON.stringify(body));
}

export function serve(port: number, handler: Handler, host?: string) {
  const server = createServer(async (message, response) => {
    try {
      const url = new URL(message.url ?? '/', 'http://localhost');
      if (message.method === 'OPTIONS') return write(response, { status: 204, body: '' });
      const raw = await readBody(message);
      const body = await parseBody(raw, message.headers['content-type'] ?? '');
      const head = message.method === 'HEAD';
      write(response, await handler({
        method: head ? 'GET' : message.method ?? 'GET',
        path: url.pathname.replace(/(.)\/$/, '$1'),
        query: Object.fromEntries(url.searchParams),
        headers: message.headers,
        raw: raw.toString(),
        get body() {
          if (!body) throw new HttpError(400, 'the body could not be read');
          return body;
        },
      }), head);
    } catch (error) {
      if (error instanceof HttpError) return write(response, { status: error.status, body: { error: error.message, ...error.extra } });
      console.error(error);
      write(response, { status: 500, body: { error: 'something went wrong on our side' } });
    }
  });
  return new Promise<typeof server>((ready, fail) => server.once('error', fail).listen(port, host, () => ready(server)));
}
