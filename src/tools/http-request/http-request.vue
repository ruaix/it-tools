<script setup lang="ts">
import { Copy, History, Plus, Send, Trash, X } from '@vicons/tabler';
import { useStorage } from '@vueuse/core';
import {
  HTTP_METHODS,
  buildCurlCommand,
  buildFinalUrl,
  buildRequestInit,
  detectStatusType,
  formatBytes,
  formatResponseBody,
} from './http-request.models';
import type {
  BodyMode,
  HistoryEntry,
  HttpMethod,
  HttpRequestConfig,
  HttpResponseResult,
  KeyValueItem,
} from './http-request.models';
import TextareaCopyable from '@/components/TextareaCopyable.vue';
import { useCopy } from '@/composable/copy';

const method = useStorage<HttpMethod>('http-request:method', 'GET');
const url = useStorage<string>('http-request:url', 'https://httpbin.org/get');
const params = useStorage<KeyValueItem[]>('http-request:params', [{ key: '', value: '', enabled: true }]);
const headers = useStorage<KeyValueItem[]>('http-request:headers', [{ key: '', value: '', enabled: true }]);
const bodyMode = useStorage<BodyMode>('http-request:body-mode', 'json');
const rawBody = useStorage<string>('http-request:raw-body', '{\n  "hello": "world"\n}');
const formBody = useStorage<KeyValueItem[]>('http-request:form-body', [{ key: '', value: '', enabled: true }]);
const history = useStorage<HistoryEntry[]>('http-request:history', []);

const isLoading = ref(false);
const errorMessage = ref('');
const isCorsLikely = ref(false);
const jsonFormatError = ref('');
const response = ref<HttpResponseResult | null>(null);
const responseViewMode = ref<'pretty' | 'raw'>('pretty');

let abortController: AbortController | null = null;

const methodOptions = HTTP_METHODS.map(m => ({ label: m, value: m }));

const currentConfig = computed<HttpRequestConfig>(() => ({
  method: method.value,
  url: url.value,
  params: params.value,
  headers: headers.value,
  bodyMode: bodyMode.value,
  rawBody: rawBody.value,
  formBody: formBody.value,
}));

const finalUrl = computed(() => buildFinalUrl(url.value, params.value));
const curlCommand = computed(() => buildCurlCommand(currentConfig.value));
const canHaveBody = computed(() => !['GET', 'HEAD'].includes(method.value));

const { copy: copyCurl } = useCopy({ source: curlCommand, text: 'cURL command copied!' });

const displayedResponseBody = computed(() => {
  if (!response.value) {
    return '';
  }
  return responseViewMode.value === 'pretty' ? response.value.formattedBody : response.value.rawBody;
});

const displayedResponseLanguage = computed(() => {
  if (!response.value) {
    return 'txt';
  }
  return responseViewMode.value === 'pretty' ? response.value.language : 'txt';
});

function addRow(list: KeyValueItem[]) {
  list.push({ key: '', value: '', enabled: true });
}

function removeRow(list: KeyValueItem[], index: number) {
  list.splice(index, 1);
  if (list.length === 0) {
    list.push({ key: '', value: '', enabled: true });
  }
}

function addHeaderPreset(key: string, value: string) {
  const existing = headers.value.find(h => h.key.trim().toLowerCase() === key.toLowerCase());
  if (existing) {
    existing.enabled = true;
    if (!existing.value) {
      existing.value = value;
    }
    return;
  }
  const emptyRow = headers.value.find(h => !h.key.trim() && !h.value.trim());
  if (emptyRow) {
    emptyRow.key = key;
    emptyRow.value = value;
    emptyRow.enabled = true;
  }
  else {
    headers.value.push({ key, value, enabled: true });
  }
}

function formatJsonBody() {
  jsonFormatError.value = '';
  if (!rawBody.value.trim()) {
    return;
  }
  try {
    const parsed = JSON.parse(rawBody.value);
    rawBody.value = JSON.stringify(parsed, null, 2);
  }
  catch (err) {
    jsonFormatError.value = err instanceof Error ? err.message : 'Invalid JSON';
  }
}

function saveHistory(status?: number) {
  const snapshot: HttpRequestConfig = JSON.parse(JSON.stringify(currentConfig.value));
  const entry: HistoryEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    timestamp: Date.now(),
    method: snapshot.method,
    url: buildFinalUrl(snapshot.url, snapshot.params),
    status,
    config: snapshot,
  };
  history.value = [entry, ...history.value].slice(0, 20);
}

function loadHistory(entry: HistoryEntry) {
  const cfg = entry.config;
  method.value = cfg.method;
  url.value = cfg.url;
  params.value = cfg.params.length ? JSON.parse(JSON.stringify(cfg.params)) : [{ key: '', value: '', enabled: true }];
  headers.value = cfg.headers.length ? JSON.parse(JSON.stringify(cfg.headers)) : [{ key: '', value: '', enabled: true }];
  bodyMode.value = cfg.bodyMode;
  rawBody.value = cfg.rawBody;
  formBody.value = cfg.formBody.length ? JSON.parse(JSON.stringify(cfg.formBody)) : [{ key: '', value: '', enabled: true }];
}

function cancelRequest() {
  if (abortController) {
    abortController.abort();
    abortController = null;
  }
}

async function sendRequest() {
  errorMessage.value = '';
  isCorsLikely.value = false;
  jsonFormatError.value = '';

  const targetUrl = finalUrl.value;
  if (!targetUrl) {
    errorMessage.value = 'Please enter a valid URL.';
    return;
  }

  cancelRequest();
  abortController = new AbortController();
  isLoading.value = true;
  const startTime = performance.now();

  try {
    const init = buildRequestInit(currentConfig.value, abortController.signal);
    const res = await fetch(targetUrl, init);
    const durationMs = Math.round(performance.now() - startTime);
    const resHeaders = Array.from(res.headers.entries()).map(([key, value]) => ({ key, value }));
    const contentType = res.headers.get('content-type') || '';
    const text = method.value === 'HEAD' ? '' : await res.text();
    const sizeBytes = new TextEncoder().encode(text).length;
    const { formattedBody, language } = formatResponseBody(text, contentType);

    response.value = {
      status: res.status,
      statusText: res.statusText,
      durationMs,
      sizeBytes,
      contentType,
      rawBody: text,
      formattedBody,
      language,
      headers: resHeaders,
    };
    responseViewMode.value = 'pretty';
    saveHistory(res.status);
  }
  catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      errorMessage.value = 'Request cancelled.';
    }
    else {
      const msg = err instanceof Error ? err.message : String(err);
      errorMessage.value = msg || 'Network request failed.';
      if (err instanceof TypeError) {
        isCorsLikely.value = true;
      }
      saveHistory(undefined);
    }
  }
  finally {
    isLoading.value = false;
    abortController = null;
  }
}

function formatTime(ts: number): string {
  return new Date(ts).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
</script>

<template>
  <div class="http-request-tool">
    <c-card mb-4>
      <div class="request-bar">
        <div class="method-select">
          <c-select v-model:value="method" :options="methodOptions" />
        </div>
        <div class="url-input">
          <c-input-text
            v-model:value="url"
            placeholder="https://api.example.com/v1/endpoint"
            autocomplete="off"
            autocorrect="off"
            autocapitalize="off"
            spellcheck="false"
            monospace
            @keydown.enter="sendRequest"
          />
        </div>
        <div class="bar-actions">
          <c-button v-if="!isLoading" type="primary" @click="sendRequest">
            <n-icon :component="Send" mr-1 />
            Send
          </c-button>
          <c-button v-else type="error" @click="cancelRequest">
            <n-icon :component="X" mr-1 />
            Cancel
          </c-button>
          <c-button @click="copyCurl()">
            <n-icon :component="Copy" mr-1 />
            cURL
          </c-button>
        </div>
      </div>

      <div v-if="finalUrl && finalUrl !== url.trim()" class="final-url-preview" mt-2>
        <span op-60>Final URL: </span>
        <code class="break-all">{{ finalUrl }}</code>
      </div>

      <n-tabs type="line" animated mt-4>
        <n-tab-pane name="params" :tab="`Params (${params.filter(p => p.enabled && p.key.trim()).length})`">
          <div class="kv-list">
            <div v-for="(item, idx) in params" :key="idx" class="kv-row">
              <n-checkbox v-model:checked="item.enabled" />
              <c-input-text v-model:value="item.key" placeholder="Key" monospace />
              <c-input-text v-model:value="item.value" placeholder="Value" monospace />
              <c-button circle variant="text" @click="removeRow(params, idx)">
                <n-icon :component="Trash" />
              </c-button>
            </div>
          </div>
          <c-button size="small" mt-2 @click="addRow(params)">
            <n-icon :component="Plus" mr-1 />
            Add Param
          </c-button>
        </n-tab-pane>

        <n-tab-pane name="headers" :tab="`Headers (${headers.filter(h => h.enabled && h.key.trim()).length})`">
          <div mb-3 flex flex-wrap gap-2>
            <c-button size="small" @click="addHeaderPreset('Content-Type', 'application/json')">
              + Content-Type: JSON
            </c-button>
            <c-button size="small" @click="addHeaderPreset('Authorization', 'Bearer ')">
              + Bearer Token
            </c-button>
            <c-button size="small" @click="addHeaderPreset('Accept', 'application/json')">
              + Accept: JSON
            </c-button>
          </div>
          <div class="kv-list">
            <div v-for="(item, idx) in headers" :key="idx" class="kv-row">
              <n-checkbox v-model:checked="item.enabled" />
              <c-input-text v-model:value="item.key" placeholder="Header Name" monospace />
              <c-input-text v-model:value="item.value" placeholder="Header Value" monospace />
              <c-button circle variant="text" @click="removeRow(headers, idx)">
                <n-icon :component="Trash" />
              </c-button>
            </div>
          </div>
          <c-button size="small" mt-2 @click="addRow(headers)">
            <n-icon :component="Plus" mr-1 />
            Add Header
          </c-button>
        </n-tab-pane>

        <n-tab-pane name="body" tab="Body">
          <div v-if="!canHaveBody" py-2 op-70>
            {{ method }} requests do not include a request body.
          </div>
          <template v-else>
            <div mb-3 flex flex-wrap items-center justify-between gap-2>
              <n-radio-group v-model:value="bodyMode" size="small">
                <n-radio-button value="none">
                  None
                </n-radio-button>
                <n-radio-button value="json">
                  JSON
                </n-radio-button>
                <n-radio-button value="form">
                  Form URL-Encoded
                </n-radio-button>
                <n-radio-button value="raw">
                  Raw Text
                </n-radio-button>
              </n-radio-group>

              <c-button v-if="bodyMode === 'json'" size="small" @click="formatJsonBody">
                Format JSON
              </c-button>
            </div>

            <div v-if="bodyMode === 'json' || bodyMode === 'raw'">
              <c-input-text
                v-model:value="rawBody"
                :placeholder="bodyMode === 'json' ? '{ &quot;key&quot;: &quot;value&quot; }' : 'Raw request body...'"
                rows="8"

                autocomplete="off"
                autocorrect="off"
                autocapitalize="off"
                spellcheck="false"
                monospace multiline
              />
              <div v-if="jsonFormatError" class="error-hint" mt-1>
                {{ jsonFormatError }}
              </div>
            </div>

            <div v-else-if="bodyMode === 'form'">
              <div class="kv-list">
                <div v-for="(item, idx) in formBody" :key="idx" class="kv-row">
                  <n-checkbox v-model:checked="item.enabled" />
                  <c-input-text v-model:value="item.key" placeholder="Field" monospace />
                  <c-input-text v-model:value="item.value" placeholder="Value" monospace />
                  <c-button circle variant="text" @click="removeRow(formBody, idx)">
                    <n-icon :component="Trash" />
                  </c-button>
                </div>
              </div>
              <c-button size="small" mt-2 @click="addRow(formBody)">
                <n-icon :component="Plus" mr-1 />
                Add Field
              </c-button>
            </div>
          </template>
        </n-tab-pane>

        <n-tab-pane name="curl" tab="cURL">
          <TextareaCopyable :value="curlCommand" language="txt" />
        </n-tab-pane>

        <n-tab-pane name="history" :tab="`History (${history.length})`">
          <div v-if="history.length === 0" py-2 op-60>
            No request history yet.
          </div>
          <template v-else>
            <div mb-2 flex justify-end>
              <c-button size="small" type="error" variant="text" @click="history = []">
                Clear History
              </c-button>
            </div>
            <div class="history-list">
              <div
                v-for="entry in history"
                :key="entry.id"
                class="history-item"
                @click="loadHistory(entry)"
              >
                <n-tag size="small" :bordered="false" type="info" class="font-mono">
                  {{ entry.method }}
                </n-tag>
                <span class="history-url font-mono">{{ entry.url }}</span>
                <n-tag
                  v-if="entry.status !== undefined"
                  size="small"
                  :bordered="false"
                  :type="detectStatusType(entry.status)"
                >
                  {{ entry.status }}
                </n-tag>
                <n-tag v-else size="small" :bordered="false" type="error">
                  ERR
                </n-tag>
                <span class="history-time">{{ formatTime(entry.timestamp) }}</span>
              </div>
            </div>
          </template>
        </n-tab-pane>
      </n-tabs>
    </c-card>

    <c-alert v-if="errorMessage" type="warning" title="Request Failed" mb-4>
      <div>{{ errorMessage }}</div>
      <div v-if="isCorsLikely" mt-2>
        Browser requests require the target server to allow CORS (<code>Access-Control-Allow-Origin</code>).
        If the target API blocks browser CORS, click <strong>cURL</strong> above to copy the command and run it in your terminal.
      </div>
    </c-alert>

    <c-card v-if="isLoading || response">
      <div v-if="isLoading" flex items-center justify-center gap-3 py-8>
        <n-spin size="small" />
        <span>Sending {{ method }} request...</span>
      </div>

      <template v-else-if="response">
        <div class="response-meta" mb-3>
          <div flex flex-wrap items-center gap-2>
            <n-tag :type="detectStatusType(response.status)" :bordered="false" size="medium" class="font-mono">
              {{ response.status }} {{ response.statusText }}
            </n-tag>
            <n-tag :bordered="false" size="small">
              {{ response.durationMs }} ms
            </n-tag>
            <n-tag :bordered="false" size="small">
              {{ formatBytes(response.sizeBytes) }}
            </n-tag>
            <span v-if="response.contentType" class="ct-badge">{{ response.contentType }}</span>
          </div>

          <n-radio-group v-if="response.language === 'json'" v-model:value="responseViewMode" size="small">
            <n-radio-button value="pretty">
              Pretty
            </n-radio-button>
            <n-radio-button value="raw">
              Raw
            </n-radio-button>
          </n-radio-group>
        </div>

        <n-tabs type="line" animated>
          <n-tab-pane name="res-body" tab="Response Body">
            <TextareaCopyable
              v-if="displayedResponseBody"
              :value="displayedResponseBody"
              :language="displayedResponseLanguage"
            />
            <div v-else py-3 op-60>
              (Empty response body)
            </div>
          </n-tab-pane>

          <n-tab-pane name="res-headers" :tab="`Response Headers (${response.headers.length})`">
            <div v-if="response.headers.length === 0" py-2 op-60>
              No readable headers exposed by server.
            </div>
            <div v-else class="headers-table">
              <div v-for="h in response.headers" :key="h.key" class="header-row">
                <div class="header-key font-mono">
                  {{ h.key }}
                </div>
                <div class="header-val font-mono">
                  {{ h.value }}
                </div>
              </div>
            </div>
          </n-tab-pane>
        </n-tabs>
      </template>
    </c-card>

    <div v-else class="empty-hint">
      <n-icon :component="History" mr-1 />
      Enter a URL and click <strong>Send</strong> (or press Enter) to inspect the response.
    </div>
  </div>
</template>

<style lang="less" scoped>
.http-request-tool {
  flex: 0 1 920px !important;
  max-width: 100%;
  width: 100%;
}

.request-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.method-select {
  width: 120px;
  flex-shrink: 0;
}

.url-input {
  flex: 1 1 260px;
  min-width: 0;
}

.bar-actions {
  display: flex;
  gap: 8px;
  flex-shrink: 0;
}

.final-url-preview {
  font-size: 12px;
  opacity: 0.85;
  word-break: break-all;
}

.kv-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.kv-row {
  display: grid;
  grid-template-columns: auto 1fr 1fr auto;
  gap: 8px;
  align-items: center;
}

.error-hint {
  color: #e88080;
  font-size: 12px;
}

.response-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.ct-badge {
  font-size: 12px;
  opacity: 0.7;
  font-family: monospace;
}

.headers-table {
  display: flex;
  flex-direction: column;
  border: 1px solid rgba(128, 128, 128, 0.2);
  border-radius: 6px;
  overflow: hidden;
}

.header-row {
  display: grid;
  grid-template-columns: minmax(140px, 240px) 1fr;
  gap: 12px;
  padding: 8px 12px;
  border-bottom: 1px solid rgba(128, 128, 128, 0.15);
  font-size: 13px;

  &:last-child {
    border-bottom: none;
  }
}

.header-key {
  font-weight: 600;
  word-break: break-all;
}

.header-val {
  word-break: break-all;
  opacity: 0.9;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.history-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 8px 10px;
  border-radius: 6px;
  border: 1px solid rgba(128, 128, 128, 0.18);
  cursor: pointer;
  transition: background-color 0.15s ease;

  &:hover {
    background-color: rgba(128, 128, 128, 0.1);
  }
}

.history-url {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: 13px;
}

.history-time {
  font-size: 12px;
  opacity: 0.6;
  flex-shrink: 0;
}

.empty-hint {
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  opacity: 0.65;
  font-size: 13px;
}

@media (max-width: 640px) {
  .kv-row {
    grid-template-columns: auto 1fr auto;
  }
  .header-row {
    grid-template-columns: 1fr;
    gap: 2px;
  }
}
</style>
