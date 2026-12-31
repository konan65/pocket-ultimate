const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = '';

  for (let i = 0; i < bytes.length; i += 1) {
    value = (value << 8) | bytes[i];
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }

  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[\s=-]+/g, '');
  let bits = 0;
  let value = 0;
  const output: number[] = [];

  for (let i = 0; i < clean.length; i += 1) {
    const idx = BASE32_ALPHABET.indexOf(clean[i]);
    if (idx === -1) {
      throw new Error(`Invalid Base32 character: ${clean[i]}`);
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      output.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(output);
}

export function generateBase32Secret(byteLength = 20): string {
  const bytes = new Uint8Array(byteLength);
  crypto.getRandomValues(bytes);
  return base32Encode(bytes);
}

export function constantTimeEqualStr(a: string, b: string): boolean {
  const enc = new TextEncoder();
  const bufA = enc.encode(a);
  const bufB = enc.encode(b);
  if (bufA.length !== bufB.length) {
    let dummy = 0;
    for (let i = 0; i < bufA.length; i += 1) {
      dummy |= bufA[i] ^ (bufB[i % Math.max(1, bufB.length)] ?? 0);
    }
    return dummy === 0 && false;
  }
  let diff = 0;
  for (let i = 0; i < bufA.length; i += 1) {
    diff |= bufA[i] ^ bufB[i];
  }
  return diff === 0;
}

/**
 * Generates an RFC 6238 TOTP code (HMAC-SHA1, 6 digits, 30s period by default)
 * using the standard Web Crypto API (zero external dependencies).
 */
export async function generateTotpCode(
  base32Secret: string,
  timeMs: number = Date.now(),
  periodSec = 30,
  digits = 6,
): Promise<string> {
  const keyBytes = base32Decode(base32Secret);
  const counter = Math.floor(timeMs / 1000 / periodSec);

  // 8-byte big-endian counter
  const counterBytes = new Uint8Array(8);
  let remaining = counter;
  for (let i = 7; i >= 0; i -= 1) {
    counterBytes[i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyBytes.buffer as ArrayBuffer,
    { name: 'HMAC', hash: 'SHA-1' },
    false,
    ['sign'],
  );

  const signature = new Uint8Array(
    await crypto.subtle.sign('HMAC', cryptoKey, counterBytes),
  );

  const offset = signature[signature.length - 1] & 0x0f;
  const binary =
    ((signature[offset] & 0x7f) << 24) |
    ((signature[offset + 1] & 0xff) << 16) |
    ((signature[offset + 2] & 0xff) << 8) |
    (signature[offset + 3] & 0xff);

  const otp = binary % 10 ** digits;
  return String(otp).padStart(digits, '0');
}

export async function verifyTotpCode(
  base32Secret: string,
  inputCode: string,
  timeMs: number = Date.now(),
  windowSteps = 1,
  periodSec = 30,
  digits = 6,
): Promise<boolean> {
  const clean = inputCode.replace(/[\s-]+/g, '');
  if (!new RegExp(`^\\d{${digits}}$`).test(clean)) {
    return false;
  }

  let matched = false;
  for (let step = -windowSteps; step <= windowSteps; step += 1) {
    const candidate = await generateTotpCode(
      base32Secret,
      timeMs + step * periodSec * 1000,
      periodSec,
      digits,
    );
    if (constantTimeEqualStr(clean, candidate)) {
      matched = true;
    }
  }
  return matched;
}

export function buildOtpAuthUri(
  secret: string,
  account = 'Admin',
  issuer = 'Pocket Ultimate',
): string {
  const label = `${encodeURIComponent(issuer)}:${encodeURIComponent(account)}`;
  const params = new URLSearchParams({
    secret: secret.replace(/[\s=-]+/g, '').toUpperCase(),
    issuer,
    algorithm: 'SHA1',
    digits: '6',
    period: '30',
  });
  return `otpauth://totp/${label}?${params.toString()}`;
}
