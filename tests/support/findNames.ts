import { dirname } from 'node:path';
import ts from 'typescript';

/** A name written in code, where a type of `src/sim/names.ts` says which record it is a key of. */
export interface WrittenName {
    path: string;
    line: number;
    record: string;
    name: string;
}

/** Which record a type names a key of, if it is one of `src/sim/names.ts`. */
function getRecord(checker: ts.TypeChecker, type: ts.Type | undefined): string | undefined {
    if (!type) return undefined;
    const parts = type.isUnion() ? type.types : [type];
    for (const part of parts) {
        const property = part.getProperty('nameOf');
        if (!property) continue;
        const named = checker.getNonNullableType(checker.getTypeOfSymbol(property));
        if (named.isStringLiteral()) return named.value;
    }
    return undefined;
}

/** Which record the keys of an object are keys of. */
function getRecordOfKeys(checker: ts.TypeChecker, type: ts.Type | undefined): string | undefined {
    if (!type) return undefined;
    const known = checker.getNonNullableType(type);
    const parts = known.isUnionOrIntersection() ? [known, ...known.types] : [known];
    for (const part of parts)
        for (const { keyType } of checker.getIndexInfosOfType(part)) {
            const record = getRecord(checker, keyType);
            if (record !== undefined) return record;
        }
    return undefined;
}

/**
 * Finds every name written in some files of a project: as a value, as a key, or to look something up. A
 * name that is put together or that comes from a variable of type `string` can't be seen.
 */
export function findNames(
    config: string,
    isWanted: (path: string) => boolean,
    /** Other texts for some of the files. */
    changed: ReadonlyMap<string, string> = new Map(),
): WrittenName[] {
    const { config: json } = ts.readConfigFile(config, (path) => ts.sys.readFile(path)) as {
        config: unknown;
    };
    const parsed = ts.parseJsonConfigFileContent(json, ts.sys, dirname(config));
    const host = ts.createCompilerHost(parsed.options);
    const read = host.readFile.bind(host);
    host.readFile = (path) => changed.get(path) ?? read(path);
    const program = ts.createProgram(
        parsed.fileNames.filter((path) => isWanted(path)),
        parsed.options,
        host,
    );
    const checker = program.getTypeChecker();
    const found: WrittenName[] = [];

    for (const file of program.getSourceFiles()) {
        if (!isWanted(file.fileName)) continue;
        const add = (node: ts.Node, name: string, record: string | undefined) => {
            if (record === undefined) return;
            const { line } = file.getLineAndCharacterOfPosition(node.getStart(file));
            found.push({ path: file.fileName, line: line + 1, record, name });
        };
        const visit = (node: ts.Node): void => {
            if (ts.isPropertyAccessExpression(node)) {
                // Methods such as `toString` aren't names.
                if (!ts.isCallExpression(node.parent) || node.parent.expression !== node)
                    add(
                        node,
                        node.name.text,
                        getRecordOfKeys(checker, checker.getTypeAtLocation(node.expression)),
                    );
            } else if (ts.isObjectLiteralExpression(node)) {
                const record = getRecordOfKeys(checker, checker.getContextualType(node));
                for (const { name } of node.properties)
                    if (name && (ts.isIdentifier(name) || ts.isStringLiteral(name)))
                        add(name, name.text, record);
            } else if (ts.isStringLiteralLike(node)) {
                const { parent } = node;
                const isKey = ts.isElementAccessExpression(parent);
                const isLookup =
                    ts.isBinaryExpression(parent) &&
                    parent.operatorToken.kind === ts.SyntaxKind.InKeyword;
                const isCompared =
                    ts.isBinaryExpression(parent) &&
                    [
                        ts.SyntaxKind.EqualsEqualsEqualsToken,
                        ts.SyntaxKind.ExclamationEqualsEqualsToken,
                    ].includes(parent.operatorToken.kind);
                const typeOf = (other: ts.Node) => checker.getTypeAtLocation(other);
                if (isKey)
                    add(node, node.text, getRecordOfKeys(checker, typeOf(parent.expression)));
                else if (isLookup)
                    add(node, node.text, getRecordOfKeys(checker, typeOf(parent.right)));
                else if (isCompared) {
                    const other = parent.left === node ? parent.right : parent.left;
                    add(node, node.text, getRecord(checker, typeOf(other)));
                } else if (ts.isExpression(node))
                    add(node, node.text, getRecord(checker, checker.getContextualType(node)));
            }
            ts.forEachChild(node, visit);
        };
        visit(file);
    }
    return found;
}
