import crypto from 'crypto';

// Derive a 32-byte key from environment secret or fall back to an ephemeral in-memory secret
const RAW_SECRET = process.env.BIOMETRIC_VAULT_SECRET;
const VAULT_KEY: Buffer = RAW_SECRET
  ? crypto.createHash('sha256').update(RAW_SECRET).digest()
  : crypto.randomBytes(32);

const SESSION_KEY: Buffer = crypto
  .createHash('sha256')
  .update(Buffer.concat([VAULT_KEY, Buffer.from('identra-session-hmac')]))
  .digest();

export interface EncryptedTemplatePayload {
  templateId: string;
  ivHex: string;
  authTagHex: string;
  ciphertextHex: string;
  mimeType: string;
  createdAt: string;
}

export function encryptBiometricTemplate(
  base64Data: string,
  mimeType: string
): EncryptedTemplatePayload {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', VAULT_KEY, iv);
  const encrypted = Buffer.concat([
    cipher.update(base64Data, 'utf8'),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();
  const templateId = `TPL-AES-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;

  return {
    templateId,
    ivHex: iv.toString('hex'),
    authTagHex: authTag.toString('hex'),
    ciphertextHex: encrypted.toString('hex'),
    mimeType,
    createdAt: new Date().toISOString(),
  };
}

export function decryptBiometricTemplate(payload: EncryptedTemplatePayload): {
  base64Data: string;
  mimeType: string;
} {
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    VAULT_KEY,
    Buffer.from(payload.ivHex, 'hex')
  );
  decipher.setAuthTag(Buffer.from(payload.authTagHex, 'hex'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(payload.ciphertextHex, 'hex')),
    decipher.final(),
  ]);
  return {
    base64Data: decrypted.toString('utf8'),
    mimeType: payload.mimeType,
  };
}

export interface SignedSessionClaims {
  operatorName: string;
  role: string;
  permissions: string[];
  issuedAt: string;
  exp: number;
}

export function signOperatorToken(claims: Omit<SignedSessionClaims, 'issuedAt' | 'exp'>): {
  token: string;
  issuedAt: string;
} {
  const issuedAt = new Date().toISOString();
  const payload: SignedSessionClaims = {
    ...claims,
    issuedAt,
    exp: Date.now() + 1000 * 60 * 60 * 12, // 12h session
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_KEY)
    .update(encoded)
    .digest('base64url');
  return { token: `${encoded}.${sig}`, issuedAt };
}

export function verifyOperatorToken(token: string): SignedSessionClaims | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_KEY)
    .update(encoded)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as SignedSessionClaims;
    if (Date.now() > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}
