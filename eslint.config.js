import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import react from 'eslint-plugin-react';
import hooks from 'eslint-plugin-react-hooks';
import prettier from 'eslint-config-prettier';
import { projectStyle } from './tooling/eslint-style.js';

export default tseslint.config(
        {
                ignores: [
                        'dist/**',
                        'node_modules/**',
                        '.agents/**',
                        'test-results/**',
                        'playwright-report/**',
                ],
        },
        js.configs.recommended,
        {
                files: ['**/*.{ts,tsx}'],
                extends: [...tseslint.configs.recommendedTypeChecked],
                languageOptions: {
                        parserOptions: {
                                projectService: true,
                                tsconfigRootDir: import.meta.dirname,
                        },
                },
                rules: {
                        '@typescript-eslint/no-floating-promises': 'error',
                        '@typescript-eslint/no-explicit-any': 'error',
                        '@typescript-eslint/consistent-type-imports': 'error',
                        '@typescript-eslint/switch-exhaustiveness-check': 'error',
                },
        },
        {
                files: ['src/**/*.tsx'],
                ...react.configs.flat.recommended,
                settings: { react: { version: 'detect' } },
                rules: {
                        ...react.configs.flat.recommended.rules,
                        ...react.configs.flat['jsx-runtime'].rules,
                        'react/prop-types': 'off',
                },
        },
        {
                files: ['src/**/*.{ts,tsx}'],
                plugins: { 'react-hooks': hooks },
                rules: hooks.configs.recommended.rules,
        },
        prettier,
        {
                files: ['**/*.{js,ts,tsx}'],
                plugins: { project: projectStyle },
                rules: {
                        'project/vertical-parameters': 'error',
                        'max-lines': [
                                'error',
                                { max: 600, skipBlankLines: false, skipComments: false },
                        ],
                },
        },
        {
                files: ['tooling/**/*.js'],
                languageOptions: { globals: { process: 'readonly', console: 'readonly' } },
        },
);
