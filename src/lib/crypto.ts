// =============================================================================
// RSA Cryptographic Operations (NFR6)
// Key generation, signing, and verification for notice authentication
// Private keys encrypted with AES-256-GCM (server-side vault)
// =============================================================================

import crypto from 'crypto';

const KEY_VAULT_SECRET = process.env.KEY_VAULT_SECRET;

if (!KEY_VAULT_SECRET || KEY_VAULT_SECRET === 'default-dev-key-change-in-production' || KEY_VAULT_SECRET.length < 32) {
  throw new Error('CRITICAL: KEY_VAULT_SECRET is missing, default, or too weak (must be >= 32 chars).');
}

const ALGORITHM = 'aes-256-gcm';

/**
 * Generate an RSA-2048 key pair for a newly registered user.
 *
 * The private key is immediately encrypted via AES-256-GCM before it leaves
 * this function, ensuring plaintext private keys are never persisted.
 *
 * @returns {{ publicKey: string, privateKeyEnc: string }}
 *   - `publicKey`    — PEM-encoded SPKI public key (stored in the `users` table).
 *   - `privateKeyEnc` — AES-256-GCM encrypted PEM private key (iv:authTag:ciphertext).
 *
 * @security
 *   - RSA modulus length: 2048 bits (NIST-recommended minimum).
 *   - Private key encoding: PKCS#8 PEM, encrypted at rest with the server vault secret.
 *   - Key derivation for encryption uses `crypto.scryptSync` (CPU-hard KDF).
 */
export function generateKeyPair(): { publicKey: string; privateKeyEnc: string } {
  const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', {
    modulusLength: 2048,
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
  const privateKeyEnc = encryptPrivateKey(privateKey);
  return { publicKey, privateKeyEnc };
}

/**
 * Encrypt a PEM-encoded private key using AES-256-GCM with the server vault secret.
 *
 * @param {string} privateKey — Plaintext PEM-encoded PKCS#8 private key.
 * @returns {string} Colon-delimited string in the format `iv:authTag:ciphertext` (all hex-encoded).
 *
 * @security
 *   - Derives a 256-bit encryption key from `KEY_VAULT_SECRET` using `scryptSync`.
 *   - Generates a random 128-bit IV per encryption to ensure ciphertext uniqueness.
 *   - Produces a 128-bit GCM authentication tag to guarantee ciphertext integrity.
 */
function encryptPrivateKey(privateKey: string): string {
  const key = crypto.scryptSync(KEY_VAULT_SECRET as string, 'salt', 32);
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(privateKey, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

/**
 * Decrypt a private key that was encrypted with {@link encryptPrivateKey}.
 *
 * @param {string} encryptedData — Colon-delimited string `iv:authTag:ciphertext` (hex-encoded).
 * @returns {string} Plaintext PEM-encoded PKCS#8 private key.
 *
 * @throws {Error} If the authentication tag verification fails (tampered ciphertext).
 *
 * @security
 *   - Verifies the GCM authentication tag before returning plaintext, preventing
 *     use of tampered or corrupted key material.
 *   - Derives the decryption key from `KEY_VAULT_SECRET` using the same `scryptSync` parameters.
 */
function decryptPrivateKey(encryptedData: string): string {
  const [ivHex, authTagHex, encrypted] = encryptedData.split(':');
  const key = crypto.scryptSync(KEY_VAULT_SECRET as string, 'salt', 32);
  const iv = Buffer.from(ivHex, 'hex');
  const authTag = Buffer.from(authTagHex, 'hex');
  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);
  let decrypted = decipher.update(encrypted, 'hex', 'utf8');
  decrypted += decipher.final('utf8');
  return decrypted;
}

/**
 * Sign arbitrary data using a user's AES-encrypted private key.
 *
 * Decrypts the private key from the vault, signs the data with RSA-SHA256,
 * and returns the base64-encoded signature. Used for notice authentication (NFR6).
 *
 * @param {string} data — The plaintext payload to sign (e.g., `title:body:category`).
 * @param {string} encryptedPrivateKey — The user's vault-encrypted private key.
 * @returns {string} Base64-encoded RSA-SHA256 digital signature.
 *
 * @security
 *   - Private key is decrypted in memory only for the duration of signing.
 *   - Uses SHA-256 as the digest algorithm for the RSA signature.
 *   - GCM auth-tag verification occurs during decryption (tamper detection).
 */
export function signData(data: string, encryptedPrivateKey: string): string {
  const privateKey = decryptPrivateKey(encryptedPrivateKey);
  const sign = crypto.createSign('SHA256');
  sign.update(data);
  sign.end();
  return sign.sign(privateKey, 'base64');
}

/**
 * Verify an RSA-SHA256 signature against a user's public key.
 *
 * Used when reading notices to confirm the content has not been altered
 * since the author signed it (cryptographic non-repudiation, NFR6).
 *
 * @param {string} data — The original plaintext payload that was signed.
 * @param {string} signature — The base64-encoded RSA-SHA256 signature to verify.
 * @param {string} publicKey — PEM-encoded SPKI public key of the signer.
 * @returns {boolean} `true` if the signature is valid; `false` otherwise.
 *
 * @security
 *   - Returns `false` (rather than throwing) on any verification error,
 *     preventing information leakage about the failure reason.
 */
export function verifySignature(data: string, signature: string, publicKey: string): boolean {
  try {
    const verify = crypto.createVerify('SHA256');
    verify.update(data);
    verify.end();
    return verify.verify(publicKey, signature, 'base64');
  } catch {
    return false;
  }
}
