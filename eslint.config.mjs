import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const simOnly = 'The simulation must stay deterministic and self-contained.';

export default defineConfig(
  globalIgnores(['dist', 'test-results', 'playwright-report']),
  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    files: ['src/sim/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { regex: '^[^.]', message: `${simOnly} No packages.` },
            { regex: '/(client|server)/', message: `${simOnly} No client or server code.` },
          ],
        },
      ],
      'no-restricted-globals': [
        'error',
        ...['Date', 'performance', 'setTimeout', 'setInterval', 'crypto'].map((name) => ({
          name,
          message: `${simOnly} Time is counted in ticks.`,
        })),
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: `${simOnly} Use createRng.` },
      ],
    },
  },
);
