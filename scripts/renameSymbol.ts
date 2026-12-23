import { readFileSync } from 'node:fs';
import { dirname, relative } from 'node:path';
import ts from 'typescript';

// Renames through TypeScript itself, as editors do, so it finds exactly the uses of one symbol, whatever
// else has the same name.

export interface Place {
    path: string;
    line: number;
}

export interface RenamePlan {
    /** The new text of every file that changes, by its path. */
    files: Map<string, string>;
    count: number;
    /** Where the old name is left in comments and texts, which TypeScript knows nothing about. */
    mentions: Place[];
}

/** Opens the project of a `tsconfig.json`, with other texts for some of its files if given. */
export function openProject(
    config: string,
    changed: ReadonlyMap<string, string> = new Map(),
): ts.LanguageService {
    const { config: json, error } = ts.readConfigFile(config, (path) => ts.sys.readFile(path)) as {
        config: unknown;
        error?: ts.Diagnostic;
    };
    if (error) throw new Error(ts.flattenDiagnosticMessageText(error.messageText, '\n'));
    const root = dirname(config);
    const { fileNames, options } = ts.parseJsonConfigFileContent(json, ts.sys, root);
    return ts.createLanguageService({
        getScriptFileNames: () => fileNames,
        getScriptVersion: () => '0',
        getScriptSnapshot: (path) => {
            const text = changed.get(path) ?? ts.sys.readFile(path);
            return text === undefined ? undefined : ts.ScriptSnapshot.fromString(text);
        },
        getCurrentDirectory: () => root,
        getCompilationSettings: () => options,
        getDefaultLibFileName: ts.getDefaultLibFilePath,
        fileExists: (path) => ts.sys.fileExists(path),
        readFile: (path) => ts.sys.readFile(path),
        readDirectory: (...given) => ts.sys.readDirectory(...given),
        directoryExists: (path) => ts.sys.directoryExists(path),
        getDirectories: (path) => ts.sys.getDirectories(path),
    });
}

const getOwnFiles = (project: ts.LanguageService): ts.SourceFile[] =>
    (project.getProgram()?.getSourceFiles() ?? []).filter(
        ({ fileName }) => !fileName.includes('/node_modules/'),
    );

const getLine = (file: ts.SourceFile, position: number): number =>
    file.getLineAndCharacterOfPosition(position).line + 1;

/** Where something is declared: `getStats` at the top of a file, or `SkillDef.windup` inside of it. */
function findDeclarations(project: ts.LanguageService, symbol: string) {
    const path = symbol.split('.');
    const found: { file: ts.SourceFile; position: number }[] = [];
    const nameOf = (node: ts.Node): ts.Node | undefined => (node as ts.NamedDeclaration).name;
    for (const file of getOwnFiles(project)) {
        const visit = (node: ts.Node, depth: number): void => {
            const name = nameOf(node);
            const isNamed =
                name !== undefined && (ts.isIdentifier(name) || ts.isStringLiteral(name));
            const isImport = ts.isImportSpecifier(node) || ts.isImportClause(node);
            if (isImport || (isNamed && name.text !== path[depth])) return;
            if (isNamed && depth === path.length - 1) {
                found.push({ file, position: name.getStart(file) });
                return;
            }
            // Not into code, whose names are its own business.
            if (ts.isBlock(node)) return;
            ts.forEachChild(node, (child) => visit(child, isNamed ? depth + 1 : depth));
        };
        ts.forEachChild(file, (child) => visit(child, 0));
    }
    return found;
}

/** Works out how to rename a symbol everywhere, without changing any file. */
export function planRename(
    project: ts.LanguageService,
    symbol: string,
    wanted: string,
    /** Part of the path of the file that declares it, if several do. */
    within = '',
): RenamePlan {
    if (!/^[A-Za-z_$][\w$]*$/.test(wanted)) throw new Error(`${wanted} can't be a name`);
    const declared = findDeclarations(project, symbol).filter(({ file }) =>
        file.fileName.includes(within),
    );
    const [first, ...others] = declared;
    if (!first) throw new Error(`Nothing declares ${symbol}${within && ` in ${within}`}`);
    const locate = ({ file, position }: typeof first) =>
        `${file.fileName}:${getLine(file, position)}`;
    if (others.length > 0)
        throw new Error(
            `Several declare ${symbol}, so say in which file:\n${declared.map(locate).join('\n')}`,
        );
    const { file, position } = first;
    const locations =
        project.findRenameLocations(file.fileName, position, false, false, {
            // So that `{ windup }` becomes `{ windupTime: windup }`.
            providePrefixAndSuffixTextForRename: true,
        }) ?? [];
    if (locations.length === 0) throw new Error(`TypeScript can't rename ${symbol}`);

    const files = new Map<string, string>();
    // From the end, so that the places before stay where they are.
    for (const { fileName, textSpan, prefixText = '', suffixText = '' } of [...locations].sort(
        (a, b) => b.textSpan.start - a.textSpan.start,
    )) {
        const text = files.get(fileName) ?? readFileSync(fileName, 'utf8');
        const [start, end] = [textSpan.start, textSpan.start + textSpan.length];
        const changed = `${prefixText}${wanted}${suffixText}`;
        files.set(fileName, text.slice(0, start) + changed + text.slice(end));
    }

    const old = symbol.split('.').at(-1) ?? symbol;
    const mentions = getOwnFiles(project).flatMap(({ fileName, text }) => {
        const lines = (files.get(fileName) ?? text).split('\n');
        const isMention = new RegExp(`(//|^\\s*/?\\*|['"\`]).*\\b${old.replaceAll('$', '\\$')}\\b`);
        return lines.flatMap((line, index) =>
            isMention.test(line) ? [{ path: fileName, line: index + 1 }] : [],
        );
    });
    return { files, count: locations.length, mentions };
}

/**
 * Where a project has errors in its types. After a rename, those are places that TypeScript didn't know
 * to belong to it, such as in an object that only later becomes part of another.
 */
export const findErrors = (project: ts.LanguageService): Place[] =>
    getOwnFiles(project).flatMap((file) =>
        project
            .getSemanticDiagnostics(file.fileName)
            .map(({ start = 0 }) => ({ path: file.fileName, line: getLine(file, start) })),
    );

export const formatPlace = ({ path, line }: Place, root: string): string =>
    `${relative(root, path)}:${line}`;
