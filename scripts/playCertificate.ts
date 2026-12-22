import { execFileSync } from 'node:child_process';
import { X509Certificate } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { join } from 'node:path';

// A certificate that this computer signs for itself, so that others can open the game over https.
// Browsers warn about it once, and then treat the page as secure, which WebGPU needs.

/** Browsers refuse some that last longer than 825 days. */
const DAYS = 800;
/** One that ends sooner than this is replaced. */
const DAYS_LEFT = 14;

export interface Certificate {
    key: string;
    cert: string;
}

/** The addresses of this computer on the networks that it is in, with tunnels such as a VPN's last. */
export const getAddresses = (): string[] =>
    Object.values(networkInterfaces())
        .flatMap((all = []) => all)
        .filter(({ family, internal }) => family === 'IPv4' && !internal)
        .sort((one, other) => Number(isTunnel(one)) - Number(isTunnel(other)))
        .map(({ address }) => address);

/** Whether there is only one other computer at the end of it. */
const isTunnel = ({ netmask }: { netmask: string }) => netmask === '255.255.255.255';

function isGood(cert: string): boolean {
    const end = Date.parse(new X509Certificate(cert).validTo);
    return end - Date.now() > DAYS_LEFT * 24 * 60 * 60 * 1000;
}

/**
 * The certificate in this folder, made if there is none or it is about to end. It is kept even if the
 * addresses have changed, because browsers remember which one they were told to trust.
 */
export function getCertificate(folder: string, addresses = getAddresses()): Certificate {
    const [keyFile, certFile] = [join(folder, 'key.pem'), join(folder, 'cert.pem')];
    const read = () => ({
        key: readFileSync(keyFile, 'utf8'),
        cert: readFileSync(certFile, 'utf8'),
    });
    if (existsSync(keyFile) && existsSync(certFile)) {
        const known = read();
        if (isGood(known.cert)) return known;
    }
    mkdirSync(folder, { recursive: true, mode: 0o700 });
    const config = join(folder, 'request.cnf');
    const names = ['DNS:localhost', 'IP:127.0.0.1', ...addresses.map((one) => `IP:${one}`)];
    writeFileSync(
        config,
        [
            ...[
                '[req]',
                'distinguished_name = name',
                'x509_extensions = extensions',
                'prompt = no',
            ],
            ...['[name]', 'CN = entailorment'],
            ...['[extensions]', 'basicConstraints = critical, CA:FALSE'],
            ...['keyUsage = critical, digitalSignature', 'extendedKeyUsage = serverAuth'],
            `subjectAltName = ${names.join(', ')}`,
        ].join('\n'),
    );
    const run = (...args: string[]) => execFileSync('openssl', args, { stdio: 'pipe' });
    run('ecparam', '-name', 'prime256v1', '-genkey', '-noout', '-out', keyFile);
    // Only for whoever runs the game.
    chmodSync(keyFile, 0o600);
    run(
        ...['req', '-x509', '-new', '-sha256', '-days', String(DAYS), '-config', config],
        ...['-key', keyFile, '-out', certFile],
    );
    rmSync(config);
    return read();
}
