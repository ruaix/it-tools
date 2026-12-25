<script setup lang="ts">
import { ArrowRight, Key, Lock, Refresh, Signature } from '@vicons/tabler';
import {
  compressSm2PublicKey,
  deriveSm2PublicKey,
  generateRandomKeyOrIv,
  generateSm2KeyPair,
  parseToBytes,
  sm2DecryptText,
  sm2EncryptText,
  sm2SignText,
  sm2VerifyText,
  sm3Digest,
  sm4DecryptText,
  sm4EncryptText,
} from './sm-crypto.models';
import type { InputEncoding, OutputFormat, Sm2CipherMode, Sm4Mode, Sm4Options, Sm4Padding } from './sm-crypto.models';
import TextareaCopyable from '@/components/TextareaCopyable.vue';

const encodingOptions: { label: string; value: InputEncoding }[] = [
  { label: 'UTF-8', value: 'utf8' },
  { label: 'Hex', value: 'hex' },
  { label: 'Base64', value: 'base64' },
];

const outputFormatOptions: { label: string; value: OutputFormat }[] = [
  { label: 'Hex', value: 'hex' },
  { label: 'Base64', value: 'base64' },
];

// ==================== SM4 State ====================
const sm4Mode = ref<Sm4Mode>('cbc');
const sm4Padding = ref<Sm4Padding>('pkcs#7');
const sm4KeyEncoding = ref<InputEncoding>('utf8');
const sm4Key = ref('1234567890123456');
const sm4IvEncoding = ref<InputEncoding>('utf8');
const sm4Iv = ref('6543210987654321');
const sm4OutputFormat = ref<OutputFormat>('hex');
const sm4Plaintext = ref('{"msg":"你好，中国国密 SM4"}');
const sm4CipherInput = ref('');

const sm4ModeOptions: { label: string; value: Sm4Mode }[] = [
  { label: 'CBC', value: 'cbc' },
  { label: 'ECB', value: 'ecb' },
  { label: 'GCM', value: 'gcm' },
];

const sm4PaddingOptions: { label: string; value: Sm4Padding }[] = [
  { label: 'PKCS#7', value: 'pkcs#7' },
  { label: 'None', value: 'none' },
];

const sm4NeedsIv = computed(() => sm4Mode.value !== 'ecb');
const sm4SupportsPadding = computed(() => sm4Mode.value !== 'gcm');

const sm4KeyInfo = computed(() => {
  try {
    const bytes = parseToBytes(sm4Key.value, sm4KeyEncoding.value);
    if (bytes.length === 16) {
      return { valid: true, text: '16 bytes · SM4-128' };
    }
    return { valid: false, text: `${bytes.length} bytes (need 16)` };
  }
  catch (err) {
    return { valid: false, text: err instanceof Error ? err.message : 'Invalid key' };
  }
});

const sm4IvInfo = computed(() => {
  if (!sm4NeedsIv.value) {
    return { valid: true, text: 'Not used in ECB' };
  }
  try {
    const bytes = parseToBytes(sm4Iv.value, sm4IvEncoding.value);
    if (sm4Mode.value === 'gcm') {
      return bytes.length > 0
        ? { valid: true, text: bytes.length === 12 ? '12 bytes (recommended)' : `${bytes.length} bytes` }
        : { valid: false, text: '0 bytes (12 bytes recommended)' };
    }
    return bytes.length === 16
      ? { valid: true, text: '16 bytes' }
      : { valid: false, text: `${bytes.length} bytes (need 16)` };
  }
  catch (err) {
    return { valid: false, text: err instanceof Error ? err.message : 'Invalid IV' };
  }
});

const sm4Options = computed<Sm4Options>(() => ({
  mode: sm4Mode.value,
  padding: sm4Padding.value,
  key: sm4Key.value,
  keyEncoding: sm4KeyEncoding.value,
  iv: sm4Iv.value,
  ivEncoding: sm4IvEncoding.value,
  outputFormat: sm4OutputFormat.value,
}));

const sm4EncryptState = computed(() => {
  if (sm4Plaintext.value === '') {
    return { value: '', error: '' };
  }
  try {
    return { value: sm4EncryptText(sm4Plaintext.value, sm4Options.value), error: '' };
  }
  catch (err) {
    return { value: '', error: err instanceof Error ? err.message : 'SM4 encryption failed.' };
  }
});

const sm4DecryptState = computed(() => {
  if (!sm4CipherInput.value.trim()) {
    return { value: '', error: '' };
  }
  try {
    return { value: sm4DecryptText(sm4CipherInput.value, sm4Options.value), error: '' };
  }
  catch (err) {
    return { value: '', error: err instanceof Error ? err.message : 'SM4 decryption failed.' };
  }
});

function randomizeSm4Key() {
  sm4Key.value = generateRandomKeyOrIv(16, sm4KeyEncoding.value);
}

function randomizeSm4Iv(byteLen: 12 | 16) {
  sm4Iv.value = generateRandomKeyOrIv(byteLen, sm4IvEncoding.value);
}

function sendSm4ToDecrypt() {
  if (sm4EncryptState.value.value) {
    sm4CipherInput.value = sm4EncryptState.value.value;
  }
}

// Initialize SM4 decrypt input with default encrypted result
sm4CipherInput.value = sm4EncryptState.value.value;

// ==================== SM3 State ====================
const sm3Input = ref('abc');
const sm3HmacKey = ref('');

const sm3Result = computed(() => sm3Digest(sm3Input.value, sm3HmacKey.value || undefined));

// ==================== SM2 State ====================
const initialKp = generateSm2KeyPair();
const sm2PublicKey = ref(initialKp.publicKey);
const sm2PrivateKey = ref(initialKp.privateKey);
const sm2KeyError = ref('');

const sm2CipherMode = ref<Sm2CipherMode>(1);
const sm2Include04 = ref(false);
const sm2Plaintext = ref('你好，中国国密 SM2');
const sm2CipherOutput = ref('');
const sm2EncryptError = ref('');
const sm2CipherInput = ref('');
const sm2DecryptOutput = ref('');
const sm2DecryptError = ref('');

const sm2SignMessage = ref('需要签名的报文内容');
const sm2SignHash = ref(true);
const sm2SignDer = ref(false);
const sm2SignUserId = ref('1234567812345678');
const sm2Signature = ref('');
const sm2SignError = ref('');

const sm2CipherModeOptions: { label: string; value: Sm2CipherMode }[] = [
  { label: 'C1C3C2 (国密标准)', value: 1 },
  { label: 'C1C2C3 (旧版)', value: 0 },
];

function regenSm2Keys() {
  sm2KeyError.value = '';
  const kp = generateSm2KeyPair();
  sm2PublicKey.value = kp.publicKey;
  sm2PrivateKey.value = kp.privateKey;
}

function handleDerivePubKey() {
  sm2KeyError.value = '';
  try {
    sm2PublicKey.value = deriveSm2PublicKey(sm2PrivateKey.value);
  }
  catch (err) {
    sm2KeyError.value = err instanceof Error ? err.message : 'Failed to derive public key.';
  }
}

function handleCompressPubKey() {
  sm2KeyError.value = '';
  try {
    sm2PublicKey.value = compressSm2PublicKey(sm2PublicKey.value);
  }
  catch (err) {
    sm2KeyError.value = err instanceof Error ? err.message : 'Failed to compress public key.';
  }
}

function runSm2Encrypt() {
  sm2EncryptError.value = '';
  try {
    sm2CipherOutput.value = sm2EncryptText(sm2Plaintext.value, sm2PublicKey.value, sm2CipherMode.value, sm2Include04.value);
  }
  catch (err) {
    sm2CipherOutput.value = '';
    sm2EncryptError.value = err instanceof Error ? err.message : 'SM2 encryption failed.';
  }
}

function sendSm2ToDecrypt() {
  if (sm2CipherOutput.value) {
    sm2CipherInput.value = sm2CipherOutput.value;
    runSm2Decrypt();
  }
}

function runSm2Decrypt() {
  sm2DecryptError.value = '';
  if (!sm2CipherInput.value.trim()) {
    sm2DecryptOutput.value = '';
    return;
  }
  try {
    sm2DecryptOutput.value = sm2DecryptText(sm2CipherInput.value, sm2PrivateKey.value, sm2CipherMode.value);
  }
  catch (err) {
    sm2DecryptOutput.value = '';
    sm2DecryptError.value = err instanceof Error ? err.message : 'SM2 decryption failed.';
  }
}

function runSm2Sign() {
  sm2SignError.value = '';
  try {
    sm2Signature.value = sm2SignText(sm2SignMessage.value, sm2PrivateKey.value, {
      hash: sm2SignHash.value,
      der: sm2SignDer.value,
      userId: sm2SignUserId.value,
    });
  }
  catch (err) {
    sm2Signature.value = '';
    sm2SignError.value = err instanceof Error ? err.message : 'SM2 signing failed.';
  }
}

const sm2VerifyStatus = computed(() => {
  if (!sm2Signature.value.trim() || !sm2PublicKey.value.trim()) {
    return null;
  }
  return sm2VerifyText(sm2SignMessage.value, sm2Signature.value, sm2PublicKey.value, {
    hash: sm2SignHash.value,
    der: sm2SignDer.value,
    userId: sm2SignUserId.value,
  });
});

// Pre-populate SM2 encrypt/decrypt & sign demo
runSm2Encrypt();
sm2CipherInput.value = sm2CipherOutput.value;
runSm2Decrypt();
runSm2Sign();
</script>

<template>
  <div class="sm-crypto-tool">
    <n-tabs type="segment" animated>
      <!-- ==================== SM4 ==================== -->
      <n-tab-pane name="sm4" tab="SM4 对称加解密">
        <c-card title="SM4 参数配置" mb-4 mt-2>
          <div class="params-grid">
            <div>
              <c-select v-model:value="sm4Mode" label="Mode (模式):" :options="sm4ModeOptions" />
            </div>
            <div>
              <c-select
                v-if="sm4SupportsPadding"
                v-model:value="sm4Padding"
                label="Padding (填充):"
                :options="sm4PaddingOptions"
              />
              <c-input-text v-else label="Padding (填充):" value="AEAD (16B Auth Tag)" readonly />
            </div>
            <div>
              <c-select v-model:value="sm4OutputFormat" label="密文格式:" :options="outputFormatOptions" />
            </div>
          </div>

          <div mt-4>
            <div mb-1 flex flex-wrap items-center justify-between gap-2>
              <div flex items-center gap-2>
                <span class="field-label">SM4 密钥 (Key)</span>
                <n-tag size="small" :bordered="false" :type="sm4KeyInfo.valid ? 'success' : 'warning'">
                  {{ sm4KeyInfo.text }}
                </n-tag>
              </div>
              <c-button size="small" @click="randomizeSm4Key">
                <n-icon :component="Refresh" mr-1 />
                随机 16B Key
              </c-button>
            </div>
            <div class="input-with-enc">
              <div class="enc-select">
                <c-select v-model:value="sm4KeyEncoding" :options="encodingOptions" />
              </div>
              <div class="val-input">
                <c-input-text v-model:value="sm4Key" placeholder="16 字节 SM4 密钥..." clearable raw-text monospace />
              </div>
            </div>
          </div>

          <div v-if="sm4NeedsIv" mt-4>
            <div mb-1 flex flex-wrap items-center justify-between gap-2>
              <div flex items-center gap-2>
                <span class="field-label">{{ sm4Mode === 'gcm' ? 'IV / Nonce' : 'IV 偏移量' }}</span>
                <n-tag size="small" :bordered="false" :type="sm4IvInfo.valid ? 'success' : 'warning'">
                  {{ sm4IvInfo.text }}
                </n-tag>
              </div>
              <div flex gap-2>
                <c-button size="small" @click="randomizeSm4Iv(16)">
                  <n-icon :component="Refresh" mr-1 />
                  随机 16B (CBC)
                </c-button>
                <c-button size="small" @click="randomizeSm4Iv(12)">
                  <n-icon :component="Refresh" mr-1 />
                  随机 12B (GCM)
                </c-button>
              </div>
            </div>
            <div class="input-with-enc">
              <div class="enc-select">
                <c-select v-model:value="sm4IvEncoding" :options="encodingOptions" />
              </div>
              <div class="val-input">
                <c-input-text v-model:value="sm4Iv" placeholder="16 字节 IV..." monospace clearable raw-text />
              </div>
            </div>
          </div>
        </c-card>

        <div class="io-grid">
          <c-card title="SM4 加密 (Encrypt)">
            <c-input-text
              v-model:value="sm4Plaintext"
              label="明文:"
              placeholder="输入需要加密的文本..."
              rows="5"

              raw-text monospace multiline
            />
            <div mb-2 mt-4 flex items-center justify-between>
              <span class="field-label">密文 ({{ sm4OutputFormat.toUpperCase() }})</span>
              <c-button v-if="sm4EncryptState.value" size="small" variant="text" @click="sendSm4ToDecrypt">
                填入右侧解密
                <n-icon :component="ArrowRight" ml-1 />
              </c-button>
            </div>
            <c-alert v-if="sm4EncryptState.error" type="warning" title="SM4 加密失败">
              {{ sm4EncryptState.error }}
            </c-alert>
            <TextareaCopyable v-else :value="sm4EncryptState.value" language="txt" />
          </c-card>

          <c-card title="SM4 解密 (Decrypt)">
            <c-input-text
              v-model:value="sm4CipherInput"
              :label="`密文 (${sm4OutputFormat.toUpperCase()}):`"
              placeholder="粘贴 SM4 密文..."
              rows="5"
              multiline
              raw-text
              monospace
            />
            <div class="field-label" mb-2 mt-4>
              解密结果
            </div>
            <c-alert v-if="sm4DecryptState.error" type="warning" title="SM4 解密失败">
              {{ sm4DecryptState.error }}
            </c-alert>
            <TextareaCopyable v-else :value="sm4DecryptState.value" language="txt" />
          </c-card>
        </div>
      </n-tab-pane>

      <!-- ==================== SM3 ==================== -->
      <n-tab-pane name="sm3" tab="SM3 杂凑 / HMAC">
        <c-card title="SM3 摘要计算" mt-2>
          <c-input-text
            v-model:value="sm3Input"
            label="输入文本:"
            placeholder="输入需要计算 SM3 哈希的内容..."
            rows="5"
            multiline
            raw-text
            monospace
          />

          <div mt-3>
            <c-input-text
              v-model:value="sm3HmacKey"
              label="HMAC-SM3 密钥（可选，留空则计算标准 SM3）:"
              placeholder="留空为普通 SM3，填写则计算 HMAC-SM3"
              monospace
              clearable
              raw-text
            />
          </div>

          <div class="sm3-outputs" mt-4>
            <div>
              <div class="field-label" mb-1>
                {{ sm3HmacKey ? 'HMAC-SM3' : 'SM3' }} · Hex (小写 · 64位)
              </div>
              <TextareaCopyable :value="sm3Result.hex" language="txt" />
            </div>
            <div>
              <div class="field-label" mb-1>
                {{ sm3HmacKey ? 'HMAC-SM3' : 'SM3' }} · Hex (大写 · 64位)
              </div>
              <TextareaCopyable :value="sm3Result.hexUpper" language="txt" />
            </div>
            <div>
              <div class="field-label" mb-1>
                {{ sm3HmacKey ? 'HMAC-SM3' : 'SM3' }} · Base64
              </div>
              <TextareaCopyable :value="sm3Result.base64" language="txt" />
            </div>
          </div>
        </c-card>
      </n-tab-pane>

      <!-- ==================== SM2 ==================== -->
      <n-tab-pane name="sm2" tab="SM2 非对称加密 / 签名">
        <c-card title="SM2 公私钥对 (Hex)" mb-4 mt-2>
          <div mb-3 flex flex-wrap gap-2>
            <c-button type="primary" size="small" @click="regenSm2Keys">
              <n-icon :component="Key" mr-1 />
              生成新密钥对
            </c-button>
            <c-button size="small" @click="handleDerivePubKey">
              从私钥推导公钥
            </c-button>
            <c-button size="small" @click="handleCompressPubKey">
              压缩公钥 (66位)
            </c-button>
          </div>

          <c-alert v-if="sm2KeyError" type="warning" title="密钥格式错误" mb-3>
            {{ sm2KeyError }}
          </c-alert>

          <div class="io-grid">
            <c-input-text
              v-model:value="sm2PublicKey"
              label="公钥 (Public Key Hex):"
              placeholder="04开头的130位非压缩公钥或66位压缩公钥"
              rows="3"
              multiline
              raw-text
              monospace
            />
            <c-input-text
              v-model:value="sm2PrivateKey"
              label="私钥 (Private Key Hex):"
              placeholder="64位十六进制私钥"
              rows="3"
              multiline
              raw-text
              monospace
            />
          </div>
        </c-card>

        <c-card title="SM2 公钥加密 / 私钥解密" mb-4>
          <div mb-3 flex flex-wrap items-center gap-4>
            <div style="width: 220px">
              <c-select v-model:value="sm2CipherMode" label="密文排列模式:" :options="sm2CipherModeOptions" />
            </div>
            <n-checkbox v-model:checked="sm2Include04" mt-4>
              加密结果附加 04 前缀（兼容 Java Hutool / BouncyCastle）
            </n-checkbox>
          </div>

          <div class="io-grid">
            <div>
              <c-input-text
                v-model:value="sm2Plaintext"
                label="明文:"
                placeholder="输入待加密文本..."
                rows="4"
                multiline
                raw-text
                monospace
              />
              <div mb-2 mt-3 flex flex-wrap items-center justify-between gap-2>
                <c-button type="primary" size="small" @click="runSm2Encrypt">
                  <n-icon :component="Lock" mr-1 />
                  公钥加密
                </c-button>
                <c-button v-if="sm2CipherOutput" size="small" variant="text" @click="sendSm2ToDecrypt">
                  填入右侧解密
                  <n-icon :component="ArrowRight" ml-1 />
                </c-button>
              </div>
              <c-alert v-if="sm2EncryptError" type="warning" title="SM2 加密失败">
                {{ sm2EncryptError }}
              </c-alert>
              <TextareaCopyable v-else :value="sm2CipherOutput" language="txt" />
            </div>

            <div>
              <c-input-text
                v-model:value="sm2CipherInput"
                label="密文 (Hex，自动兼容带或不带 04 前缀):"
                placeholder="粘贴 SM2 十六进制密文..."
                rows="4"
                multiline
                raw-text
                monospace
              />
              <div mb-2 mt-3>
                <c-button type="primary" size="small" @click="runSm2Decrypt">
                  私钥解密
                </c-button>
              </div>
              <c-alert v-if="sm2DecryptError" type="warning" title="SM2 解密失败">
                {{ sm2DecryptError }}
              </c-alert>
              <TextareaCopyable v-else :value="sm2DecryptOutput" language="txt" />
            </div>
          </div>
        </c-card>

        <c-card title="SM2 私钥签名 / 公钥验签">
          <div mb-3 flex flex-wrap items-center gap-4>
            <n-checkbox v-model:checked="sm2SignHash">
              SM3 预处理 (hash: true)
            </n-checkbox>
            <n-checkbox v-model:checked="sm2SignDer">
              ASN.1 DER 编码 (der)
            </n-checkbox>
            <div style="width: 240px">
              <c-input-text v-model:value="sm2SignUserId" label="User ID:" label-position="left" monospace />
            </div>
          </div>

          <c-input-text
            v-model:value="sm2SignMessage"
            label="待签名 / 待验签原文:"
            rows="3"
            multiline
            raw-text
            monospace
          />

          <div mb-2 mt-3 flex flex-wrap items-center justify-between gap-2>
            <c-button type="primary" size="small" @click="runSm2Sign">
              <n-icon :component="Signature" mr-1 />
              使用私钥签名
            </c-button>
            <n-tag
              v-if="sm2VerifyStatus !== null"
              :bordered="false"
              :type="sm2VerifyStatus ? 'success' : 'error'"
            >
              {{ sm2VerifyStatus ? '公钥验签通过 ✓ (Valid Signature)' : '公钥验签失败 ✗ (Invalid Signature)' }}
            </n-tag>
          </div>

          <c-alert v-if="sm2SignError" type="warning" title="SM2 签名失败" mb-2>
            {{ sm2SignError }}
          </c-alert>

          <c-input-text
            v-model:value="sm2Signature"
            label="签名值 (Hex，修改原文或签名可实时测试验签):"
            rows="3"
            multiline
            raw-text
            monospace
          />
        </c-card>
      </n-tab-pane>
    </n-tabs>
  </div>
</template>

<style lang="less" scoped>
.sm-crypto-tool {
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

.sm3-outputs {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

@media (max-width: 768px) {
  .params-grid,
  .io-grid {
    grid-template-columns: 1fr;
  }
}
</style>
