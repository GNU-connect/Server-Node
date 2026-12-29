// @ts-check
import eslint from '@eslint/js';
import eslintPluginPrettierRecommended from 'eslint-plugin-prettier/recommended';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/**
 * @param {{ tsconfigRootDir: string, typeChecked?: boolean, rules?: Record<string, unknown> }} options
 */
export function createConfig({ tsconfigRootDir, typeChecked = true, rules = {} }) {
  return tseslint.config(
    { ignores: ['eslint.config.mjs'] },
    eslint.configs.recommended,
    ...(typeChecked ? tseslint.configs.recommendedTypeChecked : tseslint.configs.recommended),
    eslintPluginPrettierRecommended,
    {
      languageOptions: {
        globals: { ...globals.node, ...globals.jest },
        sourceType: 'commonjs',
        parserOptions: typeChecked ? { projectService: true, tsconfigRootDir } : {},
      },
    },
    {
      rules: {
        '@typescript-eslint/no-explicit-any': 'off',
        ...(typeChecked
          ? {
              '@typescript-eslint/no-floating-promises': 'warn',
              '@typescript-eslint/no-unsafe-argument': 'warn',
            }
          : {}),
        'prettier/prettier': ['error', { endOfLine: 'auto' }],
        ...rules,
      },
    },
  );
}
