import { describe, expect, it } from 'vitest';
import {
  aesDecrypt,
  aesEncrypt,
  generateRandomKeyOrIv,
  getAesBitSize,
  parseToBytes,
} from './aes-encryption.models';
import type { AesOptions } from './aes-encryption.models';

describe('aes-encryption models', () => {
  it('matches OpenSSL and Bark AES-256-CBC PKCS7 Base64 vector bit-for-bit', async () => {
    const opts: AesOptions = {
      mode: 'CBC',
      padding: 'Pkcs7',
      key: '12345678901234567890123456789012',
      keyEncoding: 'utf8',
      iv: '1234567890123456',
      ivEncoding: 'utf8',
      outputFormat: 'base64',
    };
    const plaintext = '{"title":"Bark","body":"Hello"}';
    const encrypted = await aesEncrypt(plaintext, opts);
    expect(encrypted).toBe('WcaPGAO34c3h6C4t2BzhbkQfBa5XIyWOYLDla//gwQc=');

    const decrypted = await aesDecrypt(encrypted, opts);
    expect(decrypted).toBe(plaintext);
  });

  it('supports AES-128-ECB without IV and Hex output format', async () => {
    const opts: AesOptions = {
      mode: 'ECB',
      padding: 'Pkcs7',
      key: '1234567890123456',
      keyEncoding: 'utf8',
      iv: '',
      ivEncoding: 'utf8',
      outputFormat: 'hex',
    };
    const plaintext = 'Hello 小区管理系统';
    const encrypted = await aesEncrypt(plaintext, opts);
    expect(/^[0-9a-f]+$/.test(encrypted)).toBe(true);
    expect(await aesDecrypt(encrypted, opts)).toBe(plaintext);
  });

  it('supports Hex keys, CTR mode, and AES-256-GCM', async () => {
    const hexKey = '00112233445566778899aabbccddeeff00112233445566778899aabbccddeeff';
    const ctrOpts: AesOptions = {
      mode: 'CTR',
      padding: 'NoPadding',
      key: hexKey,
      keyEncoding: 'hex',
      iv: '0102030405060708090a0b0c0d0e0f10',
      ivEncoding: 'hex',
      outputFormat: 'base64',
    };
    const ctrCipher = await aesEncrypt('CTR payload', ctrOpts);
    expect(await aesDecrypt(ctrCipher, ctrOpts)).toBe('CTR payload');

    const gcmOpts: AesOptions = {
      mode: 'GCM',
      padding: 'Pkcs7',
      key: hexKey,
      keyEncoding: 'hex',
      iv: '123456789012',
      ivEncoding: 'utf8',
      outputFormat: 'base64',
    };
    const gcmCipher = await aesEncrypt('GCM authenticated message', gcmOpts);
    expect(await aesDecrypt(gcmCipher, gcmOpts)).toBe('GCM authenticated message');
  });

  it('validates invalid key and IV lengths with clear errors', async () => {
    expect(getAesBitSize(16)).toBe(128);
    expect(getAesBitSize(24)).toBe(192);
    expect(getAesBitSize(32)).toBe(256);
    expect(getAesBitSize(10)).toBeNull();

    await expect(
      aesEncrypt('test', {
        mode: 'CBC',
        padding: 'Pkcs7',
        key: 'short',
        keyEncoding: 'utf8',
        iv: '1234567890123456',
        ivEncoding: 'utf8',
        outputFormat: 'base64',
      }),
    ).rejects.toThrow(/Invalid AES key length/);

    await expect(
      aesEncrypt('test', {
        mode: 'CBC',
        padding: 'Pkcs7',
        key: '1234567890123456',
        keyEncoding: 'utf8',
        iv: 'short-iv',
        ivEncoding: 'utf8',
        outputFormat: 'base64',
      }),
    ).rejects.toThrow(/16-byte IV/);
  });

  it('generates exact byte-length random keys/IVs for all encodings', () => {
    const utf8Key = generateRandomKeyOrIv(32, 'utf8');
    expect(parseToBytes(utf8Key, 'utf8').length).toBe(32);

    const hexIv = generateRandomKeyOrIv(16, 'hex');
    expect(parseToBytes(hexIv, 'hex').length).toBe(16);

    const b64Key = generateRandomKeyOrIv(24, 'base64');
    expect(parseToBytes(b64Key, 'base64').length).toBe(24);
  });
});
