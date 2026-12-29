// Runs something on another computer of the user's, with the code as it is here, committed or not.
//   npm run remote -- npm run test:game
//   npm run remote -- npx playwright test briar --workers 6
//   npm run remote -- --status                    who is there, and what they are doing
//   npm run remote -- --add <name>                sets up another computer, together with `lendComputer.sh` there
//   npm run remote -- --needs mac <command>       only on a Mac. Also linux, graphics or a computer's name
//   npm run remote -- --bring <there>=<here> ...  copies a file or folder back afterwards, from a path in our folder there
//   npm run remote -- --called <name> ...         what the job is called there, instead of its command
// Takes the fastest computer that is free, or waits for the first to be. Whole checks have a computer to themselves, and
// single tests run beside them. Copies what changed over SSH, runs the command there and shows what it says, and
// ends as it ended. If that computer goes away meanwhile, it starts once more on another. If none is there, it
// says so and ends with 3. What git ignores stays here, such as characters, keys and sounds. `remoteBox.sh` keeps the
// command to our folder there, and `lendComputer.sh` lets the owner of a computer lend it and take it back.
//
// The addresses are not in the repository. Each computer is an SSH configuration ~/.ssh/entailorment_<name>.conf for the
// host `entailorment-<name>`. With the port of `lendComputer.sh` in it, the computer is there only while that runs.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { lookup } from 'node:dns';
import {
    appendFileSync,
    existsSync,
    mkdirSync,
    readFileSync,
    readdirSync,
    writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import { homedir, hostname } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import {
    describeCaller,
    describeHelper,
    fitWorkers,
    getJobSize,
    getKeyCode,
    hasAll,
    makeListener,
    needsGraphics,
    orderHelpers,
    readAnswer,
    readOffer,
    readRuns,
} from './helperChoice.ts';
import { getMainCheckout } from './mainCheckout.ts';

const root = resolve(import.meta.dirname, '..');
/** For trying it out: a folder with the configurations of other helpers, which then also keeps their times. */
const TRIED = process.env.ENTAILORMENT_HELPERS;
const CONFIGS = TRIED ?? join(homedir(), '.ssh');
/** In the main checkout, so that every worktree knows which computer is fast. */
const RUNS = join(TRIED ?? join(getMainCheckout(root), 'logs'), 'remoteRuns.jsonl');
const NOT_THERE = 3;
/** Where `--add` offers a key. */
const OFFER_PORT = 5598;
/** How long to wait for an answer, in milliseconds. */
const ANSWER_TIME = 2000;
/** How long a big job waits for its turn, in seconds. */
const LONGEST_WAIT = 1500;

const say = (text) => console.error(text);
const quote = (word) => `'${word.replaceAll("'", `'\\''`)}'`;

const command = process.argv.slice(2);
const options = { needs: [], bring: [], called: undefined, add: undefined, status: false };
while (command[0]?.startsWith('--')) {
    const option = command.shift();
    if (option === '--status') options.status = true;
    else if (option === '--add') options.add = command.shift() ?? '';
    else if (option === '--needs') options.needs.push(command.shift());
    else if (option === '--bring') options.bring.push(command.shift());
    else if (option === '--called') options.called = command.shift();
    else {
        say(`There is no option ${option}.`);
        process.exit(2);
    }
}
if (command.length === 0 && !options.status && options.add === undefined) {
    say('Say what to run there, such as: npm run remote -- npm run test:game');
    process.exit(2);
}

const checkout = basename(root);
// It becomes part of a path in which files are deleted.
if (!/^[a-z][\w-]*$/i.test(checkout)) throw new Error(`Can't copy a folder called ${checkout}`);
const git = (...words) => spawnSync('git', words, { cwd: root, encoding: 'utf8' }).stdout.trim();

const running = new Set();
const start = (program, words, stdio) => {
    const child = spawn(program, words, { stdio });
    running.add(child);
    child.on('close', () => running.delete(child));
    return child;
};
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => {
        // Without its connection, a job there ends.
        for (const child of running) child.kill();
        process.exit(130);
    });
}

const getConfig = (name) => join(CONFIGS, `entailorment_${name}.conf`);
const getHost = (name) => `entailorment-${name}`;
// Only errors, as ssh otherwise says the address when it closes a connection. A connection that is lost ends
// within half a minute, rather than being waited for forever.
const getSshArgs = (name) => [
    ...['-F', getConfig(name), '-o', 'LogLevel=ERROR', '-o', 'StrictHostKeyChecking=accept-new'],
    ...['-o', 'ServerAliveInterval=5', '-o', 'ServerAliveCountMax=6'],
];

// Brings our own side along under the name of this checkout, so that others with another version don't mind.
const INSTALL = `root=\${ENTAILORMENT_ROOT:-$HOME/entailorment-agent}; box=$root/boxes/$1.sh; mkdir -p "$root/boxes" &&
cat >"$box.$$" && mv -f "$box.$$" "$box" && exec bash "$box" ask`;

/** Asks a computer what it has and does. Undefined if it doesn't answer in time. */
const askHelper = (name) =>
    new Promise((done) => {
        const ask = ['bash', '-c', INSTALL, 'install', checkout].map(quote).join(' ');
        const words = [...getSshArgs(name), getHost(name), ask];
        const child = start('ssh', words, ['pipe', 'pipe', 'ignore']);
        const timer = setTimeout(() => child.kill('SIGKILL'), ANSWER_TIME);
        let text = '';
        child.stdout.on('data', (chunk) => (text += chunk));
        child.stdin.on('error', () => {});
        child.stdin.end(readFileSync(join(import.meta.dirname, 'remoteBox.sh')));
        child.on('close', (code) => {
            clearTimeout(timer);
            done(code === 0 ? readAnswer(name, text) : undefined);
        });
    });

const copyOnce = (helper, words) =>
    new Promise((done) => {
        const shell = ['ssh', ...getSshArgs(helper.name)].join(' ');
        const args = ['-a', '-e', shell, ...words];
        start('rsync', args, ['ignore', 'inherit', 'inherit']).on('close', (code) =>
            done(code === 0),
        );
    });

/** Twice if need be, as it also fails when a file goes away meanwhile, and others work here too. */
const copy = async (helper, words) =>
    (await copyOnce(helper, words)) || (await copyOnce(helper, words));

const copyCode = async (helper) => {
    const there = `${getHost(helper.name)}:${helper.root}/checkouts/${checkout}`;
    const ignored = readFileSync(join(root, '.gitignore'), 'utf8')
        .split('\n')
        .filter((line) => line && !line.startsWith('#'));
    const excluded = ['.git', ...ignored].map((pattern) => `--exclude=${pattern}`);
    // A worktree has only a pointer to the history, which means nothing there.
    // What git keeps about each worktree here changes all the time, and means nothing there either.
    const history = resolve(root, git('rev-parse', '--git-common-dir'));
    return (
        (await copy(helper, ['--delete', ...excluded, `${root}/`, `${there}/`])) &&
        (await copy(helper, [
            ...['--delete', '--exclude=/worktrees', '--exclude=*.lock'],
            ...[`${history}/`, `${there}/.git/`],
        ]))
    );
};

const bringBack = async (helper) => {
    for (const pair of options.bring) {
        const [there, here] = [pair.slice(0, pair.indexOf('=')), pair.slice(pair.indexOf('=') + 1)];
        const from = `${getHost(helper.name)}:${helper.root}/${there}`;
        if (!(await copy(helper, [from, here]))) return false;
    }
    return true;
};

const size = getJobSize(command);
const needs = [...options.needs, ...(needsGraphics(command) ? ['graphics'] : [])];
const title = (options.called ?? command.join(' ')).replaceAll(/\s+/g, ' ').slice(0, 200);

/** One line with the name of whoever works in this checkout, if somebody wrote one down. */
const NAME_FILE = join(root, 'logs/developer.txt');
const caller = describeCaller(
    existsSync(NAME_FILE) ? readFileSync(NAME_FILE, 'utf8') : '',
    git('rev-parse', '--abbrev-ref', 'HEAD'),
    git('status', '--porcelain') !== '',
);

const writeRun = (run) => {
    mkdirSync(dirname(RUNS), { recursive: true });
    appendFileSync(RUNS, `${JSON.stringify({ at: new Date().toISOString(), ...run })}\n`);
};

/**
 * Asks a computer for its turn, and waits for it at most so many seconds. `answer` settles with `ready`, or with
 * why not: `busy`, `closing` or `gone`. After `ready`, `run` does the job and settles with its code, or with
 * undefined if the computer went away or was taken back.
 */
const takeTurn = (helper, longest) => {
    const id = randomBytes(6).toString('hex');
    const graphics = needs.includes('graphics') ? 'graphics' : 'none';
    const words = [
        ...['bash', `${helper.root}/boxes/${checkout}.sh`, 'job', id, size, `${longest}`],
        ...[graphics, caller, title],
        ...fitWorkers(command, helper),
    ];
    // With a terminal of its own, the command there ends when this one is stopped.
    const child = start(
        'ssh',
        ['-tt', ...getSshArgs(helper.name), getHost(helper.name), words.map(quote).join(' ')],
        ['pipe', 'pipe', 'inherit'],
    );
    child.stdin.on('error', () => {});
    let settleAnswer, settleEnd;
    const answer = new Promise((done) => (settleAnswer = done));
    const end = new Promise((done) => (settleEnd = done));
    const listen = makeListener(id, (message) => {
        const [word, code, seconds] = message.split(' ');
        if (word === 'ended') settleEnd({ code: Number(code), seconds: Number(seconds) });
        else if (word === 'takenBack') settleEnd(undefined);
        else settleAnswer(word);
    });
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => process.stdout.write(listen(chunk)));
    const closed = new Promise((done) => child.on('close', done));
    closed.then(() => {
        settleAnswer('gone');
        settleEnd(undefined);
    });
    const giveUp = () => child.kill();
    const run = async () => {
        const isCopied = await copyCode(helper);
        if (isCopied) child.stdin.write('go\n');
        const ended = isCopied ? await end : undefined;
        if (!ended || (ended.code === 0 && !(await bringBack(helper)))) {
            giveUp();
            return undefined;
        }
        child.stdin.write('done\n');
        await closed;
        writeRun({ helper: helper.name, command: title, ...ended });
        return ended.code;
    };
    return { helper, answer, run, giveUp };
};

/** The first of these computers whose turn we get, or undefined. */
const findTurn = async (helpers) => {
    const runs = existsSync(RUNS) ? readRuns(readFileSync(RUNS, 'utf8')) : [];
    const ordered = orderHelpers(helpers, runs, title);
    for (const helper of ordered) {
        if (size === 'big' && helper.isTurnTaken) continue;
        const turn = takeTurn(helper, 0);
        if ((await turn.answer) === 'ready') return turn;
        turn.giveUp();
    }
    if (size === 'small') return undefined;
    say(`Waiting for the first to be free: ${ordered.map(({ name }) => name).join(', ')}.`);
    const turns = ordered.map((helper) => takeTurn(helper, LONGEST_WAIT));
    const first = await new Promise((done) => {
        const answers = turns.map(async (turn) => {
            if ((await turn.answer) === 'ready') done(turn);
        });
        Promise.all(answers).then(() => done(undefined));
    });
    for (const turn of turns) if (turn !== first) turn.giveUp();
    return first;
};

const names = existsSync(CONFIGS)
    ? readdirSync(CONFIGS).flatMap(
          (file) => /^entailorment_([a-z\d]+)\.conf$/i.exec(file)?.[1] ?? [],
      )
    : [];
const askAll = (some) => Promise.all(some.map(askHelper));

/** The code of the job, or 3 if no computer could do it. */
const runJob = async () => {
    const lost = new Set();
    // Once, and once more if a computer goes away.
    while (lost.size < 2) {
        const answers = await askAll(names.filter((name) => !lost.has(name)));
        const able = answers.filter((helper) => helper?.isOpen && hasAll(helper, needs));
        const turn = able.length > 0 ? await findTurn(able) : undefined;
        if (!turn) {
            const wanted = needs.length > 0 ? ` with what this needs (${needs.join(', ')})` : '';
            say(`No other computer${wanted} is ${able.length > 0 ? 'free' : 'there'}.`);
            break;
        }
        say(`Running on ${turn.helper.name}.`);
        const code = await turn.run();
        if (code !== undefined) return code;
        lost.add(turn.helper.name);
        say(`${turn.helper.name} went away or was taken back before the job was done.`);
        if (lost.size < 2) say('Starting it again on another computer.');
    }
    say('Run it here instead.');
    return NOT_THERE;
};

/**
 * Offers a public key to the computer that asks for it first, which says in return how to reach it. Nothing of
 * this is secret. That nobody changed the key on its way shows in its code, which both sides say. For the user
 * to run, as it shows the name of this computer.
 */
const addHelper = (name) => {
    const config = getConfig(name);
    const key = join(CONFIGS, `entailorment_${name}`);
    if (!/^[a-z\d]+$/i.test(name) || existsSync(config)) {
        say(`Give it a new name of letters and digits. ${name ? `${name} doesn't do.` : ''}`);
        process.exitCode = 2;
        return;
    }
    if (!existsSync(key))
        execFileSync('ssh-keygen', [
            '-q',
            '-t',
            'ed25519',
            '-N',
            '',
            '-C',
            'entailorment',
            '-f',
            key,
        ]);
    const offered = readFileSync(`${key}.pub`, 'utf8').trim();
    const server = createServer((request, response) => {
        const offer = readOffer(request.url ?? '');
        if (!offer) {
            response.writeHead(404).end();
            return;
        }
        response.end(`${offered}\n`);
        server.close();
        lookup(offer.address, (error) => {
            // Not every Linux says its name to others.
            const address = error
                ? request.socket.remoteAddress.replace('::ffff:', '')
                : offer.address;
            const lines = [
                ...[`Host ${getHost(name)}`, `HostName ${address}`, `Port ${offer.port}`],
                ...['User remote', `IdentityFile ${key}`, 'IdentitiesOnly yes', 'BatchMode yes'],
            ];
            writeFileSync(config, `${lines.join('\n')}\n`, { mode: 0o600 });
            console.log(`${name} has the key. Compare the code there before you go on.`);
            console.log('Once it says OPEN: npm run remote -- --status');
            process.exit(0);
        });
    });
    server.listen(OFFER_PORT, () => {
        console.log(`On the other computer, in a clone of this repository, type:

  bash scripts/lendComputer.sh --from ${hostname().replace(/\.local$/, '')}.local:${OFFER_PORT}

It shows the code of the key, which must be ${getKeyCode(offered)}. This waits for ten minutes.`);
    });
    setTimeout(() => {
        say('Nobody asked for the key.');
        process.exit(1);
    }, 600_000).unref();
};

if (options.add !== undefined) {
    addHelper(options.add);
} else if (options.status) {
    const answers = await askAll(names);
    if (names.length === 0) console.log('No other computer is set up.');
    names.forEach((name, index) => console.log(describeHelper(name, answers[index]).join('\n')));
} else {
    process.exitCode = await runJob();
}
