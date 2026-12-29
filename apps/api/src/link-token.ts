import { createHash, randomBytes } from 'node:crypto';

const fingerprint = (secret: string) => createHash('sha256').update(secret).digest('hex');

/** The secret of a link. The database keeps only the fingerprint. */
export function newToken(companyId: string): { token: string; tokenHash: string } {
  const secret = randomBytes(32).toString('base64url');
  // The company travels in the token, so the search already runs inside it.
  return { token: `${companyId}.${secret}`, tokenHash: fingerprint(secret) };
}

export function readToken(token: string): { companyId: string; tokenHash: string } | undefined {
  const [, companyId, secret] =
    /^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.([\w-]{43})$/.exec(token) ?? [];
  return companyId && secret ? { companyId, tokenHash: fingerprint(secret) } : undefined;
}
