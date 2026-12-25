import { Send } from '@vicons/tabler';
import { defineTool } from '../tool';
import { translate } from '@/plugins/i18n.plugin';

export const tool = defineTool({
  name: translate('tools.http-request.title'),
  path: '/http-request',
  description: translate('tools.http-request.description'),
  keywords: ['http', 'request', 'api', 'rest', 'fetch', 'curl', 'postman', 'get', 'post', 'put', 'patch', 'delete', 'webhook'],
  component: () => import('./http-request.vue'),
  icon: Send,
  createdAt: new Date('2026-12-25'),
});
