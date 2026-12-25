import CryptoJS from 'crypto-js';

export type AesMode = 'CBC' | 'ECB' | 'CTR' | 'CFB' | 'OFB' | 'GCM';
export type AesPadding = 'Pkcs7' | 'ZeroPadding' | 'Iso10126' | 'AnsiX923' | 'NoPadding';
export type InputEncoding = 'utf8' | 'hex' | 'base64';
export type OutputFormat = 'base64' | 'hex';

export interface AesOptions {
  mode: AesMode
  padding: AesPadding
  key: string
  keyEncoding: InputEncoding
  iv: string
  ivEncoding: InputEncoding
  outputFormat: OutputFormat
}

export const AES_MODES: AesMode[] = ['CBC', 'ECB', 'CTR', 'CFB', 'OFB', 'GCM'];
export const AES_PADDINGS: AesPadding[] = ['Pkcs7', 'ZeroPadding', 'Iso10126', 'AnsiX923', 'NoPadding'];

export function bytesToWordArray(bytes: Uint8Array): CryptoJS.lib.WordArray {
  const words: number[] = [];
  for (let i = 0; i < bytes.length; i += 1) {
    words[i >>> 2] = (words[i >>> 2] || 0) | (bytes[i] << (24 - (i % 4) * 8));
  }
  return CryptoJS.lib.WordArray.create(words, bytes.length);
}

export function wordArrayToBytes(wordArray: CryptoJS.lib.WordArray): Uint8Array {
  const { words, sigBytes } = wordArray;
  const bytes = new Uint8Array(sigBytes);
  for (let i = 0; i < sigBytes; i += 1) {
    bytes[i] = (words[i >>> 2] >>> (24 - (i % 4) * 8)) & 0xFF;
  }
  return bytes;
}

export function bytesToBase64(bytes: Uint8Array): string {
  return CryptoJS.enc.Base64.stringify(bytesToWordArray(bytes));
}

export function bytesToHex(bytes: Uint8Array): string {
  return CryptoJS.enc.Hex.stringify(bytesToWordArray(bytes));
}

export function parseToBytes(input: string, encoding: InputEncoding): Uint8Array {
  if (encoding === 'utf8') {
    return new TextEncoder().encode(input);
  }

  const compact = input.replace(/\s+/g, '');
  if (compact === '') {
    return new Uint8Array(0);
  }

  if (encoding === 'hex') {
    if (!/^[0-9a-fA-F]+$/.test(compact) || compact.length % 2 !== 0) {
      throw new Error('Invalid Hex string (must contain an even number of 0-9 / a-f characters).');
    }
    return wordArrayToBytes(CryptoJS.enc.Hex.parse(compact));
  }

  // Base64
  if (!/^[A-Za-z0-9+/]*={0,2}$/.test(compact) || compact.length % 4 !== 0) {
    throw new Error('Invalid Base64 string.');
  }
  return wordArrayToBytes(CryptoJS.enc.Base64.parse(compact));
}

export function getAesBitSize(byteLength: number): 128 | 192 | 256 | null {
  if (byteLength === 16) {
    return 128;
  }
  if (byteLength === 24) {
    return 192;
  }
  if (byteLength === 32) {
    return 256;
  }
  return null;
}

export function generateRandomKeyOrIv(byteLength: number, encoding: InputEncoding): string {
  const raw = new Uint8Array(byteLength);
  crypto.getRandomValues(raw);

  if (encoding === 'hex') {
    return bytesToHex(raw);
  }
  if (encoding === 'base64') {
    return bytesToBase64(raw);
  }
  // UTF-8: clean lowercase alphanumeric (hex alphabet) of exact byteLength ASCII bytes
  const alphabet = '0123456789abcdef';
  let result = '';
  for (let i = 0; i < byteLength; i += 1) {
    result += alphabet[raw[i] % alphabet.length];
  }
  return result;
}

function getCryptoJsMode(mode: Exclude<AesMode, 'GCM'>) {
  switch (mode) {
    case 'CBC':
      return CryptoJS.mode.CBC;
    case 'ECB':
      return CryptoJS.mode.ECB;
    case 'CTR':
      return CryptoJS.mode.CTR;
    case 'CFB':
      return CryptoJS.mode.CFB;
    case 'OFB':
      return CryptoJS.mode.OFB;
  }
}

function getCryptoJsPadding(padding: AesPadding) {
  switch (padding) {
    case 'Pkcs7':
      return CryptoJS.pad.Pkcs7;
    case 'ZeroPadding':
      return CryptoJS.pad.ZeroPadding;
    case 'Iso10126':
      return CryptoJS.pad.Iso10126;
    case 'AnsiX923':
      return CryptoJS.pad.AnsiX923;
    case 'NoPadding':
      return CryptoJS.pad.NoPadding;
  }
}

function validateKeyAndIv(options: AesOptions): { keyBytes: Uint8Array; ivBytes: Uint8Array } {
  const keyBytes = parseToBytes(options.key, options.keyEncoding);
  if (!getAesBitSize(keyBytes.length)) {
    throw new Error(`Invalid AES key length: ${keyBytes.length} bytes. AES requires 16 (AES-128), 24 (AES-192), or 32 (AES-256) bytes.`);
  }

  if (options.mode === 'ECB') {
    return { keyBytes, ivBytes: new Uint8Array(0) };
  }

  const ivBytes = parseToBytes(options.iv, options.ivEncoding);
  if (options.mode === 'GCM') {
    if (ivBytes.length === 0) {
      throw new Error('AES-GCM requires a non-empty IV / Nonce (12 bytes recommended).');
    }
    return { keyBytes, ivBytes };
  }

  if (ivBytes.length !== 16) {
    throw new Error(`AES-${options.mode} requires a 16-byte IV (current: ${ivBytes.length} bytes).`);
  }
  return { keyBytes, ivBytes };
}

export async function aesEncrypt(plaintext: string, options: AesOptions): Promise<string> {
  const { keyBytes, ivBytes } = validateKeyAndIv(options);

  if (options.mode === 'GCM') {
    if (!globalThis.crypto?.subtle) {
      throw new Error('AES-GCM requires WebCrypto API (HTTPS or localhost).');
    }
    const cryptoKey = await globalThis.crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['encrypt']);
    const data = new TextEncoder().encode(plaintext);
    const encryptedBuffer = await globalThis.crypto.subtle.encrypt({ name: 'AES-GCM', iv: ivBytes }, cryptoKey, data);
    const cipherBytes = new Uint8Array(encryptedBuffer);
    return options.outputFormat === 'hex' ? bytesToHex(cipherBytes) : bytesToBase64(cipherBytes);
  }

  const keyWa = bytesToWordArray(keyBytes);
  const cfg: Record<string, unknown> = {
    mode: getCryptoJsMode(options.mode),
    padding: getCryptoJsPadding(options.padding),
  };
  if (options.mode !== 'ECB') {
    cfg.iv = bytesToWordArray(ivBytes);
  }

  const encrypted = CryptoJS.AES.encrypt(CryptoJS.enc.Utf8.parse(plaintext), keyWa, cfg);
  return options.outputFormat === 'hex'
    ? encrypted.ciphertext.toString(CryptoJS.enc.Hex)
    : encrypted.ciphertext.toString(CryptoJS.enc.Base64);
}

export async function aesDecrypt(ciphertext: string, options: AesOptions): Promise<string> {
  const { keyBytes, ivBytes } = validateKeyAndIv(options);
  const cipherBytes = parseToBytes(ciphertext, options.outputFormat);
  if (cipherBytes.length === 0) {
    return '';
  }

  if (options.mode === 'GCM') {
    if (!globalThis.crypto?.subtle) {
      throw new Error('AES-GCM requires WebCrypto API (HTTPS or localhost).');
    }
    const cryptoKey = await globalThis.crypto.subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['decrypt']);
    try {
      const decryptedBuffer = await globalThis.crypto.subtle.decrypt({ name: 'AES-GCM', iv: ivBytes }, cryptoKey, cipherBytes);
      return new TextDecoder().decode(decryptedBuffer);
    }
    catch {
      throw new Error('AES-GCM decryption failed (wrong key, IV, or tampered ciphertext).');
    }
  }

  const keyWa = bytesToWordArray(keyBytes);
  const cfg: Record<string, unknown> = {
    mode: getCryptoJsMode(options.mode),
    padding: getCryptoJsPadding(options.padding),
  };
  if (options.mode !== 'ECB') {
    cfg.iv = bytesToWordArray(ivBytes);
  }

  const cipherParams = CryptoJS.lib.CipherParams.create({
    ciphertext: bytesToWordArray(cipherBytes),
  });
  const decrypted = CryptoJS.AES.decrypt(cipherParams, keyWa, cfg);
  const text = decrypted.toString(CryptoJS.enc.Utf8);
  if (!text && cipherBytes.length > 0) {
    throw new Error('Decryption failed (check key, IV, mode, padding, or ciphertext format).');
  }
  return text;
}
