import { Lock } from '@vicons/tabler';
import { defineTool } from '../tool';
import { translate } from '@/plugins/i18n.plugin';

export const tool = defineTool({
  name: translate('tools.aes-encryption.title'),
  path: '/aes-encryption',
  description: translate('tools.aes-encryption.description'),
  keywords: ['aes', 'cbc', 'ecb', 'ctr', 'gcm', 'cfb', 'ofb', 'iv', 'pkcs7', 'encrypt', 'decrypt', 'cipher', 'bark'],
  component: () => import('./aes-encryption.vue'),
  icon: Lock,
  createdAt: new Date('2026-12-25'),
});
