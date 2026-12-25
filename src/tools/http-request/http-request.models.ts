export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';
export type BodyMode = 'none' | 'json' | 'form' | 'raw';

export interface KeyValueItem {
  key: string
  value: string
  enabled: boolean
}

export interface HttpRequestConfig {
  method: HttpMethod
  url: string
  params: KeyValueItem[]
  headers: KeyValueItem[]
  bodyMode: BodyMode
  rawBody: string
  formBody: KeyValueItem[]
  timeoutMs?: number
}

export interface HttpResponseHeader {
  key: string
  value: string
}

export interface HttpResponseResult {
  status: number
  statusText: string
  durationMs: number
  sizeBytes: number
  contentType: string
  rawBody: string
  formattedBody: string
  language: string
  headers: HttpResponseHeader[]
}

export interface HistoryEntry {
  id: string
  timestamp: number
  method: HttpMethod
  url: string
  status?: number
  config: HttpRequestConfig
}

export const HTTP_METHODS: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

export function normalizeUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return '';
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return `https://${trimmed}`;
}

export function buildFinalUrl(rawUrl: string, params: KeyValueItem[]): string {
  const normalized = normalizeUrl(rawUrl);
  if (!normalized) {
    return '';
  }

  const activeParams = params.filter(p => p.enabled && p.key.trim() !== '');
  if (activeParams.length === 0) {
    return normalized;
  }

  try {
    const urlObj = new URL(normalized);
    for (const p of activeParams) {
      urlObj.searchParams.append(p.key.trim(), p.value);
    }
    return urlObj.toString();
  }
  catch {
    const query = activeParams
      .map(p => `${encodeURIComponent(p.key.trim())}=${encodeURIComponent(p.value)}`)
      .join('&');
    const sep = normalized.includes('?') ? '&' : '?';
    return `${normalized}${sep}${query}`;
  }
}

export function collectHeaders(config: HttpRequestConfig): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const h of config.headers) {
    if (h.enabled && h.key.trim() !== '') {
      headers[h.key.trim()] = h.value;
    }
  }

  const hasContentType = Object.keys(headers).some(k => k.toLowerCase() === 'content-type');
  const allowsBody = !['GET', 'HEAD'].includes(config.method);

  if (allowsBody && !hasContentType) {
    if (config.bodyMode === 'json' && config.rawBody.trim() !== '') {
      headers['Content-Type'] = 'application/json';
    }
    else if (config.bodyMode === 'form') {
      headers['Content-Type'] = 'application/x-www-form-urlencoded';
    }
  }

  return headers;
}

export function buildRequestBody(config: HttpRequestConfig): string | undefined {
  if (['GET', 'HEAD'].includes(config.method) || config.bodyMode === 'none') {
    return undefined;
  }

  if (config.bodyMode === 'form') {
    const sp = new URLSearchParams();
    for (const item of config.formBody) {
      if (item.enabled && item.key.trim() !== '') {
        sp.append(item.key.trim(), item.value);
      }
    }
    return sp.toString();
  }

  return config.rawBody;
}

export function buildRequestInit(config: HttpRequestConfig, signal?: AbortSignal): RequestInit {
  const headers = collectHeaders(config);
  const body = buildRequestBody(config);
  const init: RequestInit = {
    method: config.method,
    headers,
    signal,
  };
  if (body !== undefined) {
    init.body = body;
  }
  return init;
}

function shellEscapeSingle(value: string): string {
  return `'${value.replace(/'/g, '\'\\\'\'')}'`;
}

export function buildCurlCommand(config: HttpRequestConfig): string {
  const finalUrl = buildFinalUrl(config.url, config.params);
  if (!finalUrl) {
    return '';
  }

  const parts: string[] = ['curl'];
  if (config.method !== 'GET') {
    parts.push(`-X ${config.method}`);
  }
  parts.push(shellEscapeSingle(finalUrl));

  const headers = collectHeaders(config);
  for (const [k, v] of Object.entries(headers)) {
    parts.push(`-H ${shellEscapeSingle(`${k}: ${v}`)}`);
  }

  const body = buildRequestBody(config);
  if (body !== undefined && body !== '') {
    parts.push(`-d ${shellEscapeSingle(body)}`);
  }

  return parts.join(' \\\n  ');
}

export function detectResponseLanguage(contentType: string, rawBody: string): string {
  const ct = contentType.toLowerCase();
  if (ct.includes('json')) {
    return 'json';
  }
  if (ct.includes('html')) {
    return 'html';
  }
  if (ct.includes('xml')) {
    return 'xml';
  }

  const trimmed = rawBody.trim();
  if ((trimmed.startsWith('{') && trimmed.endsWith('}')) || (trimmed.startsWith('[') && trimmed.endsWith(']'))) {
    try {
      JSON.parse(trimmed);
      return 'json';
    }
    catch {
      return 'txt';
    }
  }
  return 'txt';
}

export function formatResponseBody(rawBody: string, contentType: string): { formattedBody: string; language: string } {
  const language = detectResponseLanguage(contentType, rawBody);
  if (language === 'json' && rawBody.trim() !== '') {
    try {
      const parsed = JSON.parse(rawBody);
      return { formattedBody: JSON.stringify(parsed, null, 2), language: 'json' };
    }
    catch {
      return { formattedBody: rawBody, language: 'txt' };
    }
  }
  return { formattedBody: rawBody, language };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes} B`;
  }
  if (bytes < 1024 * 1024) {
    return `${(bytes / 1024).toFixed(2)} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function detectStatusType(status: number): 'success' | 'info' | 'warning' | 'error' {
  if (status >= 200 && status < 300) {
    return 'success';
  }
  if (status >= 300 && status < 400) {
    return 'info';
  }
  if (status >= 400 && status < 500) {
    return 'warning';
  }
  return 'error';
}
