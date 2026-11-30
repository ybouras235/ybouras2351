import nextPlugin from '@next/eslint-plugin-next';
import reactHooks from 'eslint-plugin-react-hooks';
import { next } from '@financepilot/eslint-config/next';

export default [
  { ignores: ['next-env.d.ts', 'playwright-report/**', 'test-results/**'] },
  ...next({ tsconfigRootDir: import.meta.dirname }),
  {
    plugins: { '@next/next': nextPlugin, 'react-hooks': reactHooks },
    rules: {
      ...nextPlugin.configs.recommended.rules,
      ...nextPlugin.configs['core-web-vitals'].rules,
      ...reactHooks.configs.recommended.rules,
    },
  },
];
