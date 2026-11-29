import { defineConfig } from 'wxt';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifestVersion: 3,
  manifest: {
    name: 'Cueline DevTools',
    description: 'Inspect and preview Cueline tours through Bridge v1.',
    version: '0.2.0',
    permissions: ['activeTab', 'scripting', 'storage', 'tabs'],
    host_permissions: ['http://*/*', 'https://*/*'],
    action: {
      default_title: 'Cueline DevTools',
    },
    browser_specific_settings: {
      gecko: {
        id: 'cueline-devtools@yukishidzu.dev',
        strict_min_version: '142.0',
        data_collection_permissions: {
          required: ['none'],
        },
      },
    },
  },
});
