// Runs every check, even if one fails, and prints output only for failures.
// These run in parallel, so a performance budget must run on its own afterwards.
import { spawn } from 'node:child_process';

const checks = ['typecheck', 'typecheck:sim', 'lint', 'format:check', 'test', 'build', 'smoke'];

const run = (name) =>
    new Promise((resolve) => {
        const start = Date.now();
        let output = '';
        const child = spawn('npm', ['run', '--silent', name]);
        child.stdout.on('data', (chunk) => (output += chunk));
        child.stderr.on('data', (chunk) => (output += chunk));
        child.on('error', (error) => (output += error.message));
        child.on('close', (code) => {
            const seconds = ((Date.now() - start) / 1000).toFixed(1);
            console.log(`${code === 0 ? 'ok  ' : 'FAIL'} ${name} (${seconds}s)`);
            resolve({ name, ok: code === 0, output });
        });
    });

const failures = (await Promise.all(checks.map(run))).filter((result) => !result.ok);
for (const { name, output } of failures) console.error(`\n--- ${name} ---\n${output}`);
process.exitCode = failures.length > 0 ? 1 : 0;
