<script setup lang="ts">
import { ArrowRight, Refresh } from '@vicons/tabler';
import {
  AES_MODES,
  AES_PADDINGS,
  aesDecrypt,
  aesEncrypt,
  generateRandomKeyOrIv,
  getAesBitSize,
  parseToBytes,
} from './aes-encryption.models';
import type { AesMode, AesOptions, AesPadding, InputEncoding, OutputFormat } from './aes-encryption.models';
import TextareaCopyable from '@/components/TextareaCopyable.vue';

const mode = ref<AesMode>('CBC');
const padding = ref<AesPadding>('Pkcs7');
const keyEncoding = ref<InputEncoding>('utf8');
const key = ref('12345678901234567890123456789012');
const ivEncoding = ref<InputEncoding>('utf8');
const iv = ref('1234567890123456');
const outputFormat = ref<OutputFormat>('base64');

const plaintext = ref('{"title":"Bark","body":"Hello"}');
const ciphertextOutput = ref('');
const encryptError = ref('');

const ciphertextInput = ref('WcaPGAO34c3h6C4t2BzhbkQfBa5XIyWOYLDla//gwQc=');
const decryptedOutput = ref('');
const decryptError = ref('');

const modeOptions = AES_MODES.map(m => ({ label: m, value: m }));
const paddingOptions = AES_PADDINGS.map(p => ({ label: p, value: p }));
const encodingOptions: { label: string; value: InputEncoding }[] = [
  { label: 'UTF-8', value: 'utf8' },
  { label: 'Hex', value: 'hex' },
  { label: 'Base64', value: 'base64' },
];
const outputFormatOptions: { label: string; value: OutputFormat }[] = [
  { label: 'Base64', value: 'base64' },
  { label: 'Hex', value: 'hex' },
];

const needsIv = computed(() => mode.value !== 'ECB');
const supportsPadding = computed(() => mode.value !== 'GCM');

const keyInfo = computed(() => {
  try {
    const bytes = parseToBytes(key.value, keyEncoding.value);
    const bits = getAesBitSize(bytes.length);
    if (bits) {
      return { valid: true, text: `${bytes.length} bytes · AES-${bits}` };
    }
    return { valid: false, text: `${bytes.length} bytes (need 16 / 24 / 32)` };
  }
  catch (err) {
    return { valid: false, text: err instanceof Error ? err.message : 'Invalid key' };
  }
});

const ivInfo = computed(() => {
  if (!needsIv.value) {
    return { valid: true, text: 'Not used in ECB' };
  }
  try {
    const bytes = parseToBytes(iv.value, ivEncoding.value);
    if (mode.value === 'GCM') {
      if (bytes.length === 12) {
        return { valid: true, text: '12 bytes (recommended)' };
      }
      if (bytes.length > 0) {
        return { valid: true, text: `${bytes.length} bytes` };
      }
      return { valid: false, text: '0 bytes (12 bytes recommended)' };
    }
    if (bytes.length === 16) {
      return { valid: true, text: '16 bytes' };
    }
    return { valid: false, text: `${bytes.length} bytes (need 16)` };
  }
  catch (err) {
    return { valid: false, text: err instanceof Error ? err.message : 'Invalid IV' };
  }
});

const currentOptions = computed<AesOptions>(() => ({
  mode: mode.value,
  padding: padding.value,
  key: key.value,
  keyEncoding: keyEncoding.value,
  iv: iv.value,
  ivEncoding: ivEncoding.value,
  outputFormat: outputFormat.value,
}));

function randomizeKey(byteLen: 16 | 24 | 32) {
  key.value = generateRandomKeyOrIv(byteLen, keyEncoding.value);
}

function randomizeIv(byteLen: 12 | 16) {
  iv.value = generateRandomKeyOrIv(byteLen, ivEncoding.value);
}

function sendEncryptedToDecrypt() {
  if (ciphertextOutput.value) {
    ciphertextInput.value = ciphertextOutput.value;
  }
}

watch(
  [plaintext, currentOptions],
  async () => {
    encryptError.value = '';
    if (plaintext.value === '') {
      ciphertextOutput.value = '';
      return;
    }
    try {
      ciphertextOutput.value = await aesEncrypt(plaintext.value, currentOptions.value);
    }
    catch (err) {
      ciphertextOutput.value = '';
      encryptError.value = err instanceof Error ? err.message : 'Encryption failed.';
    }
  },
  { immediate: true },
);

watch(
  [ciphertextInput, currentOptions],
  async () => {
    decryptError.value = '';
    if (!ciphertextInput.value.trim()) {
      decryptedOutput.value = '';
      return;
    }
    try {
      decryptedOutput.value = await aesDecrypt(ciphertextInput.value, currentOptions.value);
    }
    catch (err) {
      decryptedOutput.value = '';
      decryptError.value = err instanceof Error ? err.message : 'Decryption failed.';
    }
  },
  { immediate: true },
);
</script>

<template>
  <div class="aes-tool">
    <c-card title="AES Parameters" mb-4>
      <div class="params-grid">
        <div>
          <c-select v-model:value="mode" label="Mode:" :options="modeOptions" />
        </div>
        <div>
          <c-select
            v-if="supportsPadding"
            v-model:value="padding"
            label="Padding:"
            :options="paddingOptions"
          />
          <c-input-text
            v-else
            label="Padding:"
            value="AEAD (128-bit Auth Tag)"
            readonly
          />
        </div>
        <div>
          <c-select v-model:value="outputFormat" label="Ciphertext format:" :options="outputFormatOptions" />
        </div>
      </div>

      <div class="secret-block" mt-4>
        <div mb-1 flex flex-wrap items-center justify-between gap-2>
          <div flex items-center gap-2>
            <span class="field-label">Secret Key</span>
            <n-tag size="small" :bordered="false" :type="keyInfo.valid ? 'success' : 'warning'">
              {{ keyInfo.text }}
            </n-tag>
          </div>
          <div flex flex-wrap gap-2>
            <c-button size="small" @click="randomizeKey(16)">
              <n-icon :component="Refresh" mr-1 />
              16B (AES-128)
            </c-button>
            <c-button size="small" @click="randomizeKey(32)">
              <n-icon :component="Refresh" mr-1 />
              32B (AES-256)
            </c-button>
          </div>
        </div>
        <div class="input-with-enc">
          <div class="enc-select">
            <c-select v-model:value="keyEncoding" :options="encodingOptions" />
          </div>
          <div class="val-input">
            <c-input-text
              v-model:value="key"
              placeholder="16 / 24 / 32 bytes key..."

              clearable raw-text monospace
            />
          </div>
        </div>
      </div>

      <div v-if="needsIv" class="secret-block" mt-4>
        <div mb-1 flex flex-wrap items-center justify-between gap-2>
          <div flex items-center gap-2>
            <span class="field-label">{{ mode === 'GCM' ? 'IV / Nonce' : 'IV (Initialization Vector)' }}</span>
            <n-tag size="small" :bordered="false" :type="ivInfo.valid ? 'success' : 'warning'">
              {{ ivInfo.text }}
            </n-tag>
          </div>
          <div flex flex-wrap gap-2>
            <c-button size="small" @click="randomizeIv(16)">
              <n-icon :component="Refresh" mr-1 />
              16B (CBC/CTR)
            </c-button>
            <c-button size="small" @click="randomizeIv(12)">
              <n-icon :component="Refresh" mr-1 />
              12B (GCM)
            </c-button>
          </div>
        </div>
        <div class="input-with-enc">
          <div class="enc-select">
            <c-select v-model:value="ivEncoding" :options="encodingOptions" />
          </div>
          <div class="val-input">
            <c-input-text
              v-model:value="iv"
              :placeholder="mode === 'GCM' ? '12 bytes nonce...' : '16 bytes IV...'"
              monospace
              clearable
              raw-text
            />
          </div>
        </div>
      </div>
    </c-card>

    <div class="io-grid">
      <c-card title="Encrypt">
        <c-input-text
          v-model:value="plaintext"
          label="Plaintext:"
          placeholder="Enter text to encrypt..."
          rows="5"

          raw-text monospace multiline
        />

        <div mb-2 mt-4 flex items-center justify-between>
          <span class="field-label">Ciphertext ({{ outputFormat.toUpperCase() }})</span>
          <c-button v-if="ciphertextOutput" size="small" variant="text" @click="sendEncryptedToDecrypt">
            Test in Decrypt
            <n-icon :component="ArrowRight" ml-1 />
          </c-button>
        </div>

        <c-alert v-if="encryptError" type="warning" title="Encryption Error">
          {{ encryptError }}
        </c-alert>
        <TextareaCopyable v-else :value="ciphertextOutput" language="txt" />
      </c-card>

      <c-card title="Decrypt">
        <c-input-text
          v-model:value="ciphertextInput"
          :label="`Ciphertext (${outputFormat.toUpperCase()}):`"
          placeholder="Paste ciphertext to decrypt..."
          rows="5"
          multiline
          raw-text
          monospace
        />

        <div class="field-label" mb-2 mt-4>
          Decrypted Plaintext
        </div>

        <c-alert v-if="decryptError" type="warning" title="Decryption Error">
          {{ decryptError }}
        </c-alert>
        <TextareaCopyable v-else :value="decryptedOutput" language="txt" />
      </c-card>
    </div>
  </div>
</template>

<style lang="less" scoped>
.aes-tool {
  flex: 0 1 960px !important;
  max-width: 100%;
  width: 100%;
}

.params-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.field-label {
  font-size: 13px;
  font-weight: 600;
}

.input-with-enc {
  display: flex;
  gap: 8px;
  align-items: center;
}

.enc-select {
  width: 110px;
  flex-shrink: 0;
}

.val-input {
  flex: 1;
  min-width: 0;
}

.io-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}

@media (max-width: 768px) {
  .params-grid,
  .io-grid {
    grid-template-columns: 1fr;
  }
}
</style>
