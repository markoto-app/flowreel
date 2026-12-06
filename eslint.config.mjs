// SPDX-License-Identifier: Apache-2.0
// @ts-check
import js from '@eslint/js'
import { defineConfig } from 'eslint/config'
import prettier from 'eslint-config-prettier'
import globals from 'globals'
import tseslint from 'typescript-eslint'

export default defineConfig(
  {
    ignores: [
      'dist/**',
      'coverage/**',
      'node_modules/**',
      'selftest/.output/**',
      'selftest/.published/**',
      'test-results/**',
      'playwright-report/**',
      'schema/**',
      // Built only inside the packed-tarball smoke project, where VitePress is installed.
      'smoke/vitepress/**'
    ]
  },
  js.configs.recommended,
  tseslint.configs.strictTypeChecked,
  {
    languageOptions: {
      globals: { ...globals.node },
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname }
    },
    rules: {
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      'no-console': 'error'
    }
  },
  {
    files: ['**/*.mjs', '**/*.js'],
    extends: [tseslint.configs.disableTypeChecked]
  },
  {
    files: ['scripts/**', 'selftest/**', 'test/**', 'src/cli/**'],
    rules: { 'no-console': 'off' }
  },
  prettier
)
