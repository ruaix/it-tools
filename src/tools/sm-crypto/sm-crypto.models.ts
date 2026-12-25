import { sm2, sm3, sm4 } from 'sm-crypto-v2';
import {
  bytesToBase64,
  bytesToHex,
  generateRandomKeyOrIv,
  parseToBytes,
} from '../aes-encryption/aes-encryption.models';
import type { InputEncoding, OutputFormat } from '../aes-encryption/aes-encryption.models';

export type { InputEncoding, OutputFormat };
export { generateRandomKeyOrIv, parseToBytes };

export type Sm4Mode = 'cbc' | 'ecb' | 'gcm';
export type Sm4Padding = 'pkcs#7' | 'none';
export type Sm2CipherMode = 1 | 0; // 1 = C1C3C2 (GM/T standard), 0 = C1C2C3 (legacy)

export interface Sm4Options {
  mode: Sm4Mode
  padding: Sm4Padding
  key: string
  keyEncoding: InputEncoding
  iv: string
  ivEncoding: InputEncoding
  outputFormat: OutputFormat
}

export interface Sm2KeyPair {
  publicKey: string
  privateKey: string
}

export interface Sm2SignOptions {
  hash: boolean
  der: boolean
  userId: string
}

// ==================== SM4 ====================

function validateSm4KeyAndIv(options: Sm4Options): { keyBytes: Uint8Array; ivBytes: Uint8Array } {
  const keyBytes = parseToBytes(options.key, options.keyEncoding);
  if (keyBytes.length !== 16) {
    throw new Error(`Invalid SM4 key length: ${keyBytes.length} bytes. SM4 requires exactly 16 bytes (128-bit).`);
  }

  if (options.mode === 'ecb') {
    return { keyBytes, ivBytes: new Uint8Array(0) };
  }

  const ivBytes = parseToBytes(options.iv, options.ivEncoding);
  if (options.mode === 'gcm') {
    if (ivBytes.length === 0) {
      throw new Error('SM4-GCM requires a non-empty IV / Nonce (12 bytes recommended).');
    }
    return { keyBytes, ivBytes };
  }

  if (ivBytes.length !== 16) {
    throw new Error(`SM4-CBC requires a 16-byte IV (current: ${ivBytes.length} bytes).`);
  }
  return { keyBytes, ivBytes };
}

export function sm4EncryptText(plaintext: string, options: Sm4Options): string {
  const { keyBytes, ivBytes } = validateSm4KeyAndIv(options);

  if (options.mode === 'gcm') {
    const res = sm4.encrypt(plaintext, keyBytes, {
      mode: 'gcm',
      iv: ivBytes,
      output: 'array',
    });
    const combined = new Uint8Array(res.output.length + res.tag.length);
    combined.set(res.output, 0);
    combined.set(res.tag, res.output.length);
    return options.outputFormat === 'hex' ? bytesToHex(combined) : bytesToBase64(combined);
  }

  const cipherBytes = sm4.encrypt(plaintext, keyBytes, {
    mode: options.mode,
    iv: options.mode === 'cbc' ? ivBytes : undefined,
    padding: options.padding,
    output: 'array',
  });
  return options.outputFormat === 'hex' ? bytesToHex(cipherBytes) : bytesToBase64(cipherBytes);
}

export function sm4DecryptText(ciphertext: string, options: Sm4Options): string {
  const { keyBytes, ivBytes } = validateSm4KeyAndIv(options);
  const cipherBytes = parseToBytes(ciphertext, options.outputFormat);
  if (cipherBytes.length === 0) {
    return '';
  }

  if (options.mode === 'gcm') {
    if (cipherBytes.length < 16) {
      throw new Error('SM4-GCM ciphertext must include the 16-byte authentication tag.');
    }
    const payload = cipherBytes.slice(0, cipherBytes.length - 16);
    const tag = cipherBytes.slice(cipherBytes.length - 16);
    try {
      return sm4.decrypt(payload, keyBytes, {
        mode: 'gcm',
        iv: ivBytes,
        tag,
        output: 'string',
      });
    }
    catch {
      throw new Error('SM4-GCM decryption failed (wrong key, IV, or tampered ciphertext).');
    }
  }

  try {
    return sm4.decrypt(cipherBytes, keyBytes, {
      mode: options.mode,
      iv: options.mode === 'cbc' ? ivBytes : undefined,
      padding: options.padding,
      output: 'string',
    });
  }
  catch {
    throw new Error('SM4 decryption failed (check key, IV, mode, padding, or ciphertext format).');
  }
}

// ==================== SM3 ====================

export function sm3Digest(input: string, hmacKey?: string): { hex: string; hexUpper: string; base64: string } {
  const hex = hmacKey
    ? sm3(input, { key: new TextEncoder().encode(hmacKey), mode: 'hmac' })
    : sm3(input);
  const bytes = parseToBytes(hex, 'hex');
  return {
    hex,
    hexUpper: hex.toUpperCase(),
    base64: bytesToBase64(bytes),
  };
}

// ==================== SM2 ====================

export function generateSm2KeyPair(): Sm2KeyPair {
  return sm2.generateKeyPairHex();
}

export function deriveSm2PublicKey(privateKey: string): string {
  const cleaned = privateKey.trim();
  if (!/^[0-9a-fA-F]{64}$/.test(cleaned)) {
    throw new Error('SM2 private key must be a 64-character Hex string (32 bytes).');
  }
  return sm2.getPublicKeyFromPrivateKey(cleaned);
}

export function compressSm2PublicKey(publicKey: string): string {
  const cleaned = publicKey.trim();
  if (!cleaned) {
    throw new Error('Public key is empty.');
  }
  return sm2.compressPublicKeyHex(cleaned);
}

export function sm2EncryptText(
  plaintext: string,
  publicKey: string,
  cipherMode: Sm2CipherMode = 1,
  include04Prefix = false,
): string {
  const pub = publicKey.trim();
  if (!pub) {
    throw new Error('Please provide an SM2 public key (Hex).');
  }
  const encrypted = sm2.doEncrypt(plaintext, pub, cipherMode);
  return include04Prefix ? `04${encrypted}` : encrypted;
}

export function sm2DecryptText(
  ciphertextHex: string,
  privateKey: string,
  cipherMode: Sm2CipherMode = 1,
): string {
  const priv = privateKey.trim();
  if (!priv) {
    throw new Error('Please provide an SM2 private key (Hex).');
  }
  let cleanHex = ciphertextHex.replace(/\s+/g, '');
  if (!cleanHex) {
    return '';
  }
  if (!/^[0-9a-fA-F]+$/.test(cleanHex)) {
    throw new Error('SM2 ciphertext must be a valid Hex string.');
  }
  // Auto-strip leading '04' uncompressed point marker used by Java BouncyCastle / Hutool
  if (cleanHex.startsWith('04') && cleanHex.length > 192) {
    cleanHex = cleanHex.slice(2);
  }
  const decrypted = sm2.doDecrypt(cleanHex, priv, cipherMode);
  if (!decrypted) {
    throw new Error('SM2 decryption failed (check private key or C1C3C2 / C1C2C3 mode).');
  }
  return decrypted;
}

export function sm2SignText(message: string, privateKey: string, options: Sm2SignOptions): string {
  const priv = privateKey.trim();
  if (!priv) {
    throw new Error('Please provide an SM2 private key (Hex).');
  }
  return sm2.doSignature(message, priv, {
    hash: options.hash,
    der: options.der,
    userId: options.userId || '1234567812345678',
  });
}

export function sm2VerifyText(message: string, signatureHex: string, publicKey: string, options: Sm2SignOptions): boolean {
  const pub = publicKey.trim();
  const sig = signatureHex.replace(/\s+/g, '');
  if (!pub || !sig) {
    return false;
  }
  try {
    return sm2.doVerifySignature(message, sig, pub, {
      hash: options.hash,
      der: options.der,
      userId: options.userId || '1234567812345678',
    });
  }
  catch {
    return false;
  }
}
