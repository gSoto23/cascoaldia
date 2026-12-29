export const hex = (bytes: ArrayBuffer) =>
  [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

/** The list brings only fingerprints of the badges. */
export const fingerprint = async (code: string) =>
  hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(code)));
