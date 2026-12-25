import { ShieldLock } from '@vicons/tabler';
import { defineTool } from '../tool';
import { translate } from '@/plugins/i18n.plugin';

export const tool = defineTool({
  name: translate('tools.sm-crypto.title'),
  path: '/sm-crypto',
  description: translate('tools.sm-crypto.description'),
  keywords: ['sm2', 'sm3', 'sm4', 'guomi', 'gm', '国密', 'hmac', 'cbc', 'ecb', 'gcm', 'c1c3c2', 'c1c2c3', 'encrypt', 'decrypt', 'sign', 'verify', 'hash'],
  component: () => import('./sm-crypto.vue'),
  icon: ShieldLock,
  createdAt: new Date('2026-12-25'),
});
