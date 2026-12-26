import type { Branch } from '../src/terminal/branches.ts';
import { execFile } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, symlinkSync } from 'node:fs';
import { basename, extname, join, relative } from 'node:path';
import { promisify } from 'node:util';

// What `npm run play` does with commits: finds them, checks them out in a worktree of its own and
// builds them. Names always reach git as arguments, never through a shell.

const runFile = promisify(execFile);

/** Said to whoever asked for something that can't be played. */
export class PlayError extends Error {}

/** A commit that is checked out and built. */
export interface Build {
    commit: string;
    /** Its short hash and subject, and when it was made. */
    title: string;
    /** The folder with the client. */
    dist: string;
    /** What its server understands. Older ones listen at one port, and take no commands. */
    knowsPort: boolean;
    knowsTerminal: boolean;
    /** Whether it saves. In older ones, what happens is lost. */
    knowsSave: boolean;
}

/** The last lines of what a tool printed, which say what went wrong. */
const getEnd = (error: unknown): string => {
    const {
        stdout = '',
        stderr = '',
        message = '',
    } = error as Partial<Record<'stdout' | 'stderr' | 'message', string>>;
    const printed = `${stdout}\n${stderr}`.trim() || message;

    return printed
        .replace(/\u001b\[\d*m/g, '')
        .split('\n')
        .slice(-12)
        .join('\n');
};

export function createPlayBuilds({
    repo,
    place,
    build = (cwd, dist) =>
        runFile('node_modules/.bin/rsbuild', ['build', '--dist-path', dist], { cwd }),
}: {
    /** Where the commits come from, and the packages, logs and reports. */
    repo: string;
    /** The worktree to play from, made if it is missing. */
    place: string;
    /** Builds the client of the checked out commit. */
    build?: (cwd: string, dist: string) => Promise<unknown>;
}) {
    const git = async (cwd: string, ...args: string[]) =>
        (await runFile('git', args, { cwd })).stdout.trim();
    let count = 0;

    const checkOut = async (commit: string) => {
        if (existsSync(place)) await git(place, 'checkout', '--detach', '--force', commit);
        else await git(repo, 'worktree', 'add', '--detach', place, commit);
        // The same packages, and reports and stats land where the other tools look for them.
        for (const name of ['node_modules', 'logs'])
            if (!existsSync(join(place, name))) symlinkSync(join(repo, name), join(place, name));
    };

    /** What the server of a commit understands, without checking it out. */
    const readServer = async (commit: string) => {
        const main = await git(repo, 'show', `${commit}:src/server/main.ts`).catch(() => '');
        return {
            knowsPort: main.includes("'--port'"),
            knowsTerminal: main.includes("'--terminal'"),
            knowsSave: main.includes("'--save'"),
        };
    };

    return {
        /** The branches, those with the latest commits first. */
        async list(): Promise<Branch[]> {
            const lines = await git(
                repo,
                'for-each-ref',
                '--sort=-committerdate',
                '--format=%(committerdate:unix) %(refname:short)',
                'refs/heads',
            );
            return lines
                .split('\n')
                .filter(Boolean)
                .map((line) => {
                    const [seconds = '', name = ''] = line.split(' ');
                    return { name, committedAt: Number(seconds) * 1000 };
                });
        },

        /** The commit that a name stands for, and what its server understands. */
        async find(name: string) {
            const commit = await git(
                repo,
                'rev-parse',
                '--verify',
                '--quiet',
                '--end-of-options',
                `${name}^{commit}`,
            ).catch(() => {
                throw new PlayError(`There is no branch or commit "${name}"`);
            });
            const title = await git(
                repo,
                'log',
                '-1',
                '--date=format:%d %b %H:%M',
                '--format=%h %s (%cd, %cr)',
                commit,
            );
            return { commit, title, ...(await readServer(commit)) };
        },

        /**
         * Checks a commit out and builds it, in a folder of its own, so that pages can go on loading the
         * last one. If that fails, `last` is checked out again.
         */
        async prepare(found: Omit<Build, 'dist'>, last?: Pick<Build, 'commit'>): Promise<Build> {
            const dist = join(
                place,
                'dist',
                `${found.commit.slice(0, 10)}-${process.pid}-${++count}`,
            );
            try {
                await checkOut(found.commit);
                await build(place, relative(place, dist));
                if (!existsSync(join(dist, 'index.html'))) throw new Error('It has no page');
                return { ...found, dist };
            } catch (error) {
                rmSync(dist, { recursive: true, force: true });
                if (last) await checkOut(last.commit);
                throw new PlayError(`${found.title} doesn't build:\n${getEnd(error)}`);
            }
        },

        /** Checks out again what is being played, after a build that wasn't used. */
        async goBack({ commit }: Pick<Build, 'commit'>, unused: Build): Promise<void> {
            rmSync(unused.dist, { recursive: true, force: true });
            await checkOut(commit);
        },

        discard({ dist }: Build): void {
            rmSync(dist, { recursive: true, force: true });
        },
    };
}

/** The page of a build, which runs this script before anything else. */
export function readPage({ dist }: Pick<Build, 'dist'>, script: string, name = 'index'): string {
    const page = readFileSync(join(dist, `${name}.html`), 'utf8');
    return page.replace('<head>', () => `<head><script>${script}</script>`);
}

/** Every page that a build has, by its address. A new tool needs no line here. */
export const readPages = (build: Pick<Build, 'dist'>, script: string): Map<string, string> =>
    new Map(
        readdirSync(build.dist)
            .filter((file) => extname(file) === '.html')
            .map((file) => basename(file, '.html'))
            .map((name) => [name === 'index' ? '/' : `/${name}`, readPage(build, script, name)]),
    );
