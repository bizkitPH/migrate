import js from '@eslint/js'
import ts from 'typescript-eslint'
export default ts.config(
  { ignores: ['**/dist/**', 'release/**', '.tmp/**'] },
  js.configs.recommended,
  ...ts.configs.recommended,
  {
    files: ['**/*.mjs', '**/*.js'],
    languageOptions: {
      globals: Object.fromEntries(
        ['process', 'console', 'URL', 'Buffer', 'self', 'fetch', 'caches', 'Response'].map((k) => [
          k,
          'readonly',
        ]),
      ),
    },
  },
)
