// ESLint flat config (ESLint 9+)
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import react from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';

export default [
  // Ignorar artefactos
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/.vite/**',
      '**/coverage/**',
      '**/mongo-data/**',
      '**/mongo-data-*/**',
      'client/src/vite-env.d.ts',
    ],
  },

  // Base JS
  js.configs.recommended,

  // TypeScript: recomendado + chequeo estricto de tipos solo en server (cliente usa JSX)
  ...tseslint.configs.recommended,

  // Reglas comunes a todo el repo
  {
    files: ['**/*.{ts,tsx,js,mjs}'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'module',
      globals: {
        console: 'readonly',
        process: 'readonly',
        Buffer: 'readonly',
        crypto: 'readonly',
        fetch: 'readonly',
        URL: 'readonly',
        URLSearchParams: 'readonly',
        setTimeout: 'readonly',
        clearTimeout: 'readonly',
        setInterval: 'readonly',
        clearInterval: 'readonly',
        window: 'readonly',
        document: 'readonly',
        navigator: 'readonly',
        HTMLElement: 'readonly',
        HTMLInputElement: 'readonly',
        AbortSignal: 'readonly',
        Event: 'readonly',
        KeyboardEvent: 'readonly',
        MouseEvent: 'readonly',
        BeforeUnloadEvent: 'readonly',
        FormEvent: 'readonly',
        ReactNode: 'readonly',
      },
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      'no-console': 'off', // CLI app personal: console.* es legítimo
      'prefer-const': 'warn',
      eqeqeq: ['error', 'smart'],
      'no-var': 'error',
      // Permitir bloques vacíos cuando son intencionales (catch noop, try sin hacer nada)
      'no-empty': ['error', { allowEmptyCatch: true }],
    },
  },

  // Cliente (React + Vite): activar reglas React
  {
    files: ['client/**/*.{ts,tsx}'],
    plugins: {
      react,
      'react-hooks': reactHooks,
    },
    settings: { react: { version: 'detect' } },
    languageOptions: {
      globals: {
        // Vite/React globals adicionales
        import: 'readonly',
        import_meta: 'readonly',
      },
    },
    rules: {
      'react/jsx-uses-react': 'off', // react-jsx runtime no necesita import
      'react/react-in-jsx-scope': 'off',
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
    },
  },

  // Tests: relajar reglas
  {
    files: ['**/tests/**/*.{ts,tsx}', '**/*.test.{ts,tsx}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      'no-console': 'off',
    },
  },

  // Scripts CLI y entrypoints del server: console y process.exit son legítimos
  {
    files: [
      'server/src/index.ts',
      'server/src/seed.ts',
      'server/src/db.ts',
      'server/e2e.mjs',
      'server/diagnostico*.mjs',
    ],
    rules: {
      'no-console': 'off',
    },
  },
];
