import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const simOnly = 'Game rules and content must stay deterministic and self-contained.';

const restrictImports = (...patterns) => ({
    '@typescript-eslint/no-restricted-imports': ['error', { patterns }],
});

const noThree = {
    regex: '^three(/|$)',
    message: 'Only src/client/render/three/ may use three.js, so the renderer stays swappable.',
};
const drawOnly = {
    regex: '/(sim|content|net|server)/',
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

const fileNames = {
    rules: {
        'no-index': {
            create: (context) => ({
                Program(node) {
                    if (!/(^|\/)index\.\w+$/.test(context.filename)) return;
                    context.report({
                        node,
                        message: 'Name files after what is inside, not index.',
                    });
                },
            }),
        },
        'camel-case': {
            create: (context) => ({
                Program(node) {
                    const name = context.filename.split('/').at(-1);
                    if (/^[a-z][a-zA-Z0-9]*(\.(test|spec))?\.(ts|mjs)$/.test(name)) return;
                    context.report({ node, message: `Name files in camelCase, unlike ${name}.` });
                },
            }),
        },
    },
};

// Editors keep one ESLint process running, which never hears about files that were added or renamed
// outside of it. It then takes everything imported from them for an error. `npm run lint` starts
// afresh, so these rules still count there.
const isEditor = process.argv.some((argument) => argument.includes('eslintServer'));
const needsFreshTypes = ['argument', 'assignment', 'call', 'member-access', 'return'];

export default defineConfig(
    globalIgnores(['logs', 'dist', 'test-results', 'playwright-report']),
    {
        files: ['**/*.ts'],
        extends: [tseslint.configs.recommendedTypeChecked],
        languageOptions: {
            parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
        },
    },
    {
        files: ['{src,tests,scripts}/**/*.{ts,mjs}'],
        plugins: { files: fileNames },
        rules: { 'files/camel-case': 'error', 'files/no-index': 'error' },
    },
    {
        files: ['**/*.ts'],
        rules: isEditor
            ? Object.fromEntries(
                  needsFreshTypes.map((name) => [`@typescript-eslint/no-unsafe-${name}`, 'off']),
              )
            : {},
    },
    // For each file, the last matching import rule replaces the earlier ones.
    { files: ['src/**/*.ts'], rules: restrictImports(noThree) },
    {
        files: ['src/client/**/*.ts'],
        rules: restrictImports(noThree, {
            regex: '/server/',
            message: 'Clients only talk to the server through src/net.',
        }),
    },
    {
        files: ['src/net/**/*.ts'],
        rules: restrictImports({
            regex: '^[^.]|/(client|server|content)/',
            message: 'src/net is shared by client and server, so it may only build on src/sim.',
        }),
    },
    {
        files: ['src/server/**/*.ts'],
        rules: restrictImports(noThree, {
            regex: '/client/|/objectLooks\\.ts$',
            message: 'The server never loads client code or visuals.',
        }),
    },
    { files: ['src/client/render/**/*.ts'], rules: restrictImports(noThree, drawOnly) },
    { files: ['src/client/render/three/**/*.ts'], rules: restrictImports(drawOnly) },
    {
        files: ['src/sim/**/*.ts'],
        ignores: ['**/*.test.ts'],
        rules: {
            ...restrictImports(noPackages, {
                regex: '/(client|server|net|content)/',
                message: `${simOnly} No networking, client or server code, and content is passed in.`,
            }),
            ...deterministic,
        },
    },
    {
        files: ['src/content/**/*.ts'],
        ignores: ['**/*.test.ts'],
        rules: {
            ...restrictImports(noPackages, {
                regex: '/(client|server|net)/|/sim/(?!api\\.ts$)|/objectLooks\\.ts$',
                message:
                    'Content may only use the engine through src/sim/api.ts, and never visuals.',
            }),
            ...deterministic,
        },
    },
    {
        files: ['src/content/objectLooks.ts'],
        rules: restrictImports({
            regex: '.',
            allowTypeImports: true,
            message: 'Looks are plain data, so they may only import types.',
        }),
    },
);
