import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { defineConfig, globalIgnores } from 'eslint/config'

export default defineConfig([
  // mockServiceWorker.js é gerado pelo `msw init`, não é código do projeto.
  globalIgnores(['dist', 'public/mockServiceWorker.js']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
  },
  {
    // O mock server é o backend de mentira: o app só o conhece pelo HTTP. Quem o liga é o
    // `main.tsx`, e os testes o usam para armar falhas.
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/mocks/**', 'src/test/**', 'src/main.tsx', 'src/**/*.test.{ts,tsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['**/mocks/**'],
              message: 'Páginas, componentes e services não importam de src/mocks: falam com a API pelo api/client.',
            },
          ],
        },
      ],
    },
  },
])
