import { describe, expect, it } from 'vitest';
import {
  buildCurlCommand,
  buildFinalUrl,
  buildRequestInit,
  detectStatusType,
  formatBytes,
  formatResponseBody,
} from './http-request.models';
import type { HttpRequestConfig } from './http-request.models';

describe('http-request models', () => {
  it('builds final URL with protocol normalization and enabled params', () => {
    const url = buildFinalUrl('api.example.com/v1/items?page=1', [
      { key: 'q', value: 'hello world', enabled: true },
      { key: 'ignored', value: '1', enabled: false },
    ]);
    expect(url).toBe('https://api.example.com/v1/items?page=1&q=hello+world');
  });

  it('builds request init with auto JSON content-type and omits body on GET', () => {
    const postCfg: HttpRequestConfig = {
      method: 'POST',
      url: 'https://api.example.com/push',
      params: [],
      headers: [{ key: 'X-Custom', value: 'abc', enabled: true }],
      bodyMode: 'json',
      rawBody: '{"ok":true}',
      formBody: [],
    };
    const init = buildRequestInit(postCfg);
    expect(init.method).toBe('POST');
    expect(init.body).toBe('{"ok":true}');
    expect(init.headers).toEqual({
      'X-Custom': 'abc',
      'Content-Type': 'application/json',
    });

    const getInit = buildRequestInit({ ...postCfg, method: 'GET' });
    expect(getInit.body).toBeUndefined();
    expect(getInit.headers).toEqual({ 'X-Custom': 'abc' });
  });

  it('generates clean cURL command with shell escaping', () => {
    const cmd = buildCurlCommand({
      method: 'POST',
      url: 'https://bark.example.com/push',
      params: [],
      headers: [{ key: 'Authorization', value: 'Bearer tok', enabled: true }],
      bodyMode: 'json',
      rawBody: '{"title":"it\'s ok"}',
      formBody: [],
    });
    expect(cmd).toContain('curl \\\n  -X POST');
    expect(cmd).toContain('\'https://bark.example.com/push\'');
    expect(cmd).toContain('-H \'Authorization: Bearer tok\'');
    expect(cmd).toContain('-H \'Content-Type: application/json\'');
    expect(cmd).toContain('-d \'{"title":"it\'\\\'\'s ok"}\'');
  });

  it('formats JSON response bodies and detects non-JSON cleanly', () => {
    const res = formatResponseBody('{"a":1,"b":"ok"}', 'application/json; charset=utf-8');
    expect(res.language).toBe('json');
    expect(res.formattedBody).toBe('{\n  "a": 1,\n  "b": "ok"\n}');

    const plain = formatResponseBody('pong', 'text/plain');
    expect(plain.language).toBe('txt');
    expect(plain.formattedBody).toBe('pong');
  });

  it('formats byte sizes and maps status types', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2048)).toBe('2.00 KB');
    expect(detectStatusType(200)).toBe('success');
    expect(detectStatusType(302)).toBe('info');
    expect(detectStatusType(404)).toBe('warning');
    expect(detectStatusType(502)).toBe('error');
  });
});
