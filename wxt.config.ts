import { defineConfig } from 'wxt';

export default defineConfig({
  manifestVersion: 3,
  manifest: {
    name: 'Cueline DevTools',
    description: 'Inspect and preview Cueline tours through Bridge v1.',
    version: '0.1.0',
    permissions: ['activeTab', 'scripting'],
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
