import { describe, expect, it } from 'vitest';
import {
  compressSm2PublicKey,
  deriveSm2PublicKey,
  generateSm2KeyPair,
  sm2DecryptText,
  sm2EncryptText,
  sm2SignText,
  sm2VerifyText,
  sm3Digest,
  sm4DecryptText,
  sm4EncryptText,
} from './sm-crypto.models';
import type { Sm4Options } from './sm-crypto.models';

describe('sm-crypto models (SM2 / SM3 / SM4)', () => {
  it('computes official GM/T 0004-2012 SM3 test vector and HMAC-SM3', () => {
    const res = sm3Digest('abc');
    expect(res.hex).toBe('66c7f0f462eeedd9d1f2d46bdc10e4e24167c4875cf2f7a2297da02b8f4ba8e0');
    expect(res.hexUpper).toBe(res.hex.toUpperCase());
    expect(res.base64.length).toBe(44);

    const hmac = sm3Digest('abc', 'secret-key');
    expect(hmac.hex.length).toBe(64);
    expect(hmac.hex).not.toBe(res.hex);
  });

  it('encrypts and decrypts SM4 in CBC, ECB, and GCM modes', () => {
    const cbcOpts: Sm4Options = {
      mode: 'cbc',
      padding: 'pkcs#7',
      key: '1234567890123456',
      keyEncoding: 'utf8',
      iv: '6543210987654321',
      ivEncoding: 'utf8',
      outputFormat: 'base64',
    };
    const msg = '国密 SM4 测试消息 2026';
    const cbcCipher = sm4EncryptText(msg, cbcOpts);
    expect(sm4DecryptText(cbcCipher, cbcOpts)).toBe(msg);

    const ecbOpts: Sm4Options = { ...cbcOpts, mode: 'ecb', outputFormat: 'hex' };
    const ecbCipher = sm4EncryptText(msg, ecbOpts);
    expect(/^[0-9a-f]+$/.test(ecbCipher)).toBe(true);
    expect(sm4DecryptText(ecbCipher, ecbOpts)).toBe(msg);

    const gcmOpts: Sm4Options = { ...cbcOpts, mode: 'gcm', iv: '123456789012', outputFormat: 'base64' };
    const gcmCipher = sm4EncryptText(msg, gcmOpts);
    expect(sm4DecryptText(gcmCipher, gcmOpts)).toBe(msg);
  });

  it('rejects invalid SM4 key and IV lengths', () => {
    expect(() =>
      sm4EncryptText('hi', {
        mode: 'cbc',
        padding: 'pkcs#7',
        key: 'too-short',
        keyEncoding: 'utf8',
        iv: '1234567890123456',
        ivEncoding: 'utf8',
        outputFormat: 'hex',
      }),
    ).toThrow(/16 bytes/);
  });

  it('supports SM2 keypair generation, C1C3C2/C1C2C3 encryption, 04 prefix compatibility, and sign/verify', () => {
    const kp = generateSm2KeyPair();
    expect(deriveSm2PublicKey(kp.privateKey)).toBe(kp.publicKey);
    expect(compressSm2PublicKey(kp.publicKey).length).toBe(66);

    const msg = '国密 SM2 非对称加密与签名';
    const c1c3c2With04 = sm2EncryptText(msg, kp.publicKey, 1, true);
    expect(c1c3c2With04.startsWith('04')).toBe(true);
    expect(sm2DecryptText(c1c3c2With04, kp.privateKey, 1)).toBe(msg);

    const c1c2c3 = sm2EncryptText(msg, kp.publicKey, 0, false);
    expect(sm2DecryptText(c1c2c3, kp.privateKey, 0)).toBe(msg);

    const signOpts = { hash: true, der: true, userId: '1234567812345678' };
    const sig = sm2SignText(msg, kp.privateKey, signOpts);
    expect(sm2VerifyText(msg, sig, kp.publicKey, signOpts)).toBe(true);
    expect(sm2VerifyText(`${msg}!`, sig, kp.publicKey, signOpts)).toBe(false);
  });
});
