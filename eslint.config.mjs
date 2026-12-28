import { defineConfig, globalIgnores } from 'eslint/config';
import tseslint from 'typescript-eslint';

const simOnly = 'Game rules and content must stay deterministic and self-contained.';

const noTools = {
    regex: '/(workshopKit|workshop|soundLibrary|numberWorkshop|riftWorkshop)/',
    message:
        'The game never depends on the workshops for items, sounds, numbers and rifts, tools for making it.',
};
const restrictImports = (...patterns) => ({
    '@typescript-eslint/no-restricted-imports': ['error', { patterns: [noTools, ...patterns] }],
});

/** For the workshops, which may use the game and the kit. */
const restrictToolImports = (pattern) => ({
    '@typescript-eslint/no-restricted-imports': ['error', { patterns: [noThree, pattern] }],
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

/** What single things in content look like lies with them, but only the renderer in three.js may load it. */
const clientParts = ['src/content/**/*Effect.ts', 'src/content/**/*Shape.ts'];
const isClientPart = '(Effect|Shape)\\.ts$';
const noClientParts = {
    regex: isClientPart,
    message:
        'Skills, items and actors never know their effects and shapes, as the server loads them too. The client finds those by name.',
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

const safePowers = [
    "CallExpression[callee.name='pow']",
    "CallExpression[callee.property.name='pow'][callee.object.name!='Math']:not([callee.object.callee.property.name='max'])",
].map((selector) => ({
    selector,
    message:
        'In a shader, a power of less than 0 is invalid, and the glow spreads it into a black square. Write `x.max(0).pow(y)`.',
}));
const throughDiscard = [
    'CallExpression[callee.property.name=/^(dispose|removeFromParent)$/]',
    // Without anything to remove, it is a `remove` of our own.
    "CallExpression[callee.property.name='remove'][arguments.length>0]",
].map((selector) => ({
    selector,
    message:
        'three.js remembers what it has drawn until it is told that it is gone. Use `discardObject`, or `setAside` for what comes back, see `discardObject.ts`.',
}));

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

/** What scripts use without importing it: of Node, and of the browser for what they run in a page. */
const SCRIPT_GLOBALS = [
    ...['process', 'console', 'Buffer', 'URL', 'URLSearchParams', 'fetch', 'performance'],
    ...[
        'setTimeout',
        'clearTimeout',
        'setInterval',
        'clearInterval',
        'setImmediate',
        'structuredClone',
    ],
    ...[
        'AbortController',
        'AbortSignal',
        'TextEncoder',
        'TextDecoder',
        'WebSocket',
        'Blob',
        'FormData',
    ],
    ...['window', 'document', 'location', 'history', 'localStorage', 'navigator', 'Image'],
    ...[
        'requestAnimationFrame',
        'cancelAnimationFrame',
        'getComputedStyle',
        'HTMLElement',
        'Event',
    ],
    ...['ImageData', 'queueMicrotask', 'innerWidth', 'innerHeight'],
];

export default defineConfig(
    globalIgnores(['logs', 'dist', 'test-results', 'playwright-report', '.venv', 'models']),
    {
        files: ['**/*.ts'],
        extends: [tseslint.configs.recommendedTypeChecked],
        languageOptions: {
            parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
        },
    },
    {
        // Nothing checks their types, so at least their names.
        files: ['**/*.mjs'],
        languageOptions: {
            globals: Object.fromEntries(SCRIPT_GLOBALS.map((name) => [name, 'readonly'])),
        },
        rules: {
            'no-undef': 'error',
            'no-unused-vars': [
                'error',
                { ignoreRestSiblings: true, varsIgnorePattern: '^_', argsIgnorePattern: '^_' },
            ],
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
    // All workshops are made of the parts in the kit, which knows none of them.
    {
        files: ['src/workshopKit/**/*.ts'],
        rules: restrictToolImports({
            regex: '/(server|terminal|content|workshop|soundLibrary|numberWorkshop|riftWorkshop)/',
            message: 'The kit is for every workshop, so it knows nothing of what they are about.',
        }),
    },
    {
        files: ['src/workshop/**/*.ts'],
        rules: restrictToolImports({
            regex: '/(server|terminal|soundLibrary|numberWorkshop|riftWorkshop)/',
            message:
                'The item workshop only talks to the server through src/net, and shares parts with others in src/workshopKit.',
        }),
    },
    {
        files: ['src/soundLibrary/**/*.ts'],
        rules: restrictToolImports({
            regex: '/(server|terminal|workshop|numberWorkshop|riftWorkshop)/',
            message:
                'The sound library only talks to the server through src/net, and shares parts with others in src/workshopKit.',
        }),
    },
    {
        // It runs the whole game in a frame.
        files: ['src/riftWorkshop/**/*.ts'],
        rules: restrictToolImports({
            regex: '/(server|terminal|workshop|soundLibrary|numberWorkshop)/',
            message:
                'The rift workshop only talks to the server through src/net, and shares parts with others in src/workshopKit.',
        }),
    },
    {
        // It names things as the item workshop's catalogue does, and has nothing to say to a server.
        files: ['src/numberWorkshop/**/*.ts'],
        rules: restrictToolImports({
            regex: '/(server|terminal|net|soundLibrary|riftWorkshop)/',
            message: 'The number workshop only shows what was measured.',
        }),
    },
    {
        files: ['src/net/**/*.ts'],
        rules: restrictImports({
            regex: '^[^.]|/(client|server|content|terminal)/',
            message: 'src/net is shared by client and server, so it may only build on src/sim.',
        }),
    },
    {
        files: ['src/server/**/*.ts'],
        rules: restrictImports(noThree, noClientParts, {
            regex: '/client/',
            message: 'The server never loads client code.',
        }),
    },
    {
        files: ['src/terminal/**/*.ts'],
        ignores: ['**/*.test.ts'],
        rules: restrictImports({
            regex: '^[^.]|/(client|server|net|content)/',
            message:
                'Client and server share src/terminal, so it may only build on src/sim. Names come from the content they pass in.',
        }),
    },
    { files: ['src/client/render/**/*.ts'], rules: restrictImports(noThree, drawOnly) },
    {
        files: ['src/client/render/three/**/*.ts', ...clientParts],
        rules: restrictImports({
            ...drawOnly,
            regex: `/(sim|net|server)/|/content/(?!.*${isClientPart})`,
        }),
    },
    {
        files: ['src/client/render/three/**/*.ts', ...clientParts],
        rules: { 'no-restricted-syntax': ['error', ...safePowers, ...throughDiscard] },
    },
    {
        files: ['src/client/render/three/discardObject.ts'],
        rules: { 'no-restricted-syntax': ['error', ...safePowers] },
    },
    {
        files: ['src/sim/**/*.ts'],
        ignores: ['**/*.test.ts'],
        rules: {
            ...restrictImports(noPackages, {
                regex: '/(client|server|net|content|terminal)/',
                message: `${simOnly} No networking, client or server code, and content is passed in.`,
            }),
            ...deterministic,
        },
    },
    {
        files: ['src/content/**/*.ts'],
        ignores: ['**/*.test.ts', ...clientParts],
        rules: {
            ...restrictImports(noPackages, noClientParts, {
                regex: '/(client|server|net|terminal)/|/sim/(?!api\\.ts$)',
                message: 'Content may only use the engine through src/sim/api.ts.',
            }),
            ...deterministic,
        },
    },
);
