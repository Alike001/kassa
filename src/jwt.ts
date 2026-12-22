// Minimal HS256 tokens, in the shape Anchor Platform's business servers expect.
import { createHmac, timingSafeEqual } from 'node:crypto';

const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const HEAD = encode({ alg: 'HS256', typ: 'JWT' });
const mac = (secret: string, text: string) => createHmac('sha256', secret).update(text).digest();
export const seconds = () => Math.floor(Date.now() / 1_000);

export function sign(secret: string, claims: Record<string, unknown>): string {
  const body = `${HEAD}.${encode(claims)}`;
  return `${body}.${mac(secret, body).toString('base64url')}`;
}

/** The claims of a valid, unexpired HS256 token, or undefined. */
export function verify(secret: string, token: string, audience?: string): Record<string, unknown> | undefined {
  const [head, payload, signature, ...rest] = token.split('.');
  if (!head || !payload || !signature || rest.length) return;
  try {
    if (JSON.parse(Buffer.from(head, 'base64url').toString()).alg !== 'HS256') return;
    const expected = mac(secret, `${head}.${payload}`);
    const given = Buffer.from(signature, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return;
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString());
    if (typeof claims.exp !== 'number' || claims.exp <= seconds()) return;
    if (audience !== undefined) {
      const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
      if (!aud.includes(audience)) return;
    }
    return claims;
  } catch {
    return;
  }
}
