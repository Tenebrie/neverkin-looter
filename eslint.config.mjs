import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const simOnly = 'Game rules and content must stay deterministic and self-contained.';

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

const noPackages = { regex: '^[^.]', message: `${simOnly} No packages.` };
const deterministic = {
  'no-restricted-globals': [
    'error',
    ...['Date', 'performance', 'setTimeout', 'setInterval', 'crypto'].map((name) => ({
      name,
      message: `${simOnly} Time is counted in ticks.`,
    })),
  ],
  'no-restricted-properties': [
    'error',
    { object: 'Math', property: 'random', message: `${simOnly} Use the world's rng.` },
  ],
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
    files: ['src/sim/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      ...restrictImports(noPackages, {
        regex: '/(client|server|content)/',
        message: `${simOnly} No client or server code, and content is passed in.`,
      }),
      ...deterministic,
    },
  },
  {
    files: ['src/content/**/*.ts'],
    ignores: ['**/*.test.ts'],
    rules: {
      ...restrictImports(noPackages, {
        regex: '/(client|server)/|/sim/(?!api\\.ts$)|/looks\\.ts$',
        message: 'Content may only use the engine through src/sim/api.ts, and never visuals.',
      }),
      ...deterministic,
    },
  },
  {
    files: ['src/content/looks.ts'],
    rules: restrictImports({
      regex: '.',
      allowTypeImports: true,
      message: 'Looks are plain data, so they may only import types.',
    }),
  },
);
