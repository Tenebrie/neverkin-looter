import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const simOnly = 'The simulation must stay deterministic and self-contained.';

const restrictImports = (...patterns) => ({
  '@typescript-eslint/no-restricted-imports': ['error', { patterns }],
});

const noThree = {
  regex: '^three(/|$)',
  message: 'Only src/client/render/three.ts may use three.js, so the renderer stays swappable.',
};
const drawOnly = {
  regex: '/(sim|content)/',
  allowTypeImports: true,
  message: 'Renderers only draw. They receive what they need through the Renderer interface.',
};

export default defineConfig(
  globalIgnores(['dist', 'test-results', 'playwright-report']),
  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  // For each file, the last matching import rule replaces the earlier ones.
  { files: ['src/**/*.ts'], rules: restrictImports(noThree) },
  { files: ['src/client/render/**/*.ts'], rules: restrictImports(noThree, drawOnly) },
  { files: ['src/client/render/three.ts'], rules: restrictImports(drawOnly) },
  {
    files: ['src/content/**/*.ts'],
    rules: restrictImports({
      regex: '^[^.]|/(sim|client|server)/',
      allowTypeImports: true,
      message: 'Content is plain data. It may only import types from the engine.',
    }),
  },
  {
    files: ['src/sim/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      ...restrictImports(
        { regex: '^[^.]', message: `${simOnly} No packages.` },
        {
          regex: '/(client|server|content)/',
          message: `${simOnly} No client or server code, and content is passed in as data.`,
        },
      ),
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
