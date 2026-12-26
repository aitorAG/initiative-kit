import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const version = '@ericrisco/rsc@5.1.6';
const root = mkdtempSync(join(tmpdir(), 'rsc-smoke-'));
const home = join(root, 'home');
const cache = join(root, 'npm-cache');
mkdirSync(home);
mkdirSync(cache);

const example = fileURLToPath(new URL('../examples/piloto.md', import.meta.url));
const valid = readFileSync(example, 'utf8');
const invalid = valid.replace(
  /\n## Acceptance criteria\n[\s\S]*?(?=\n## |$)/,
  '\n',
);
const good = join(root, 'piloto.md');
const bad = join(root, 'bad.md');
writeFileSync(good, valid);
writeFileSync(bad, invalid);

const env = {
  ...process.env,
  HOME: home,
  USERPROFILE: home,
  npm_config_cache: cache,
  npm_config_userconfig: join(home, '.npmrc'),
};
const run = (file) => {
  try {
    const command = process.platform === 'win32'
      ? `npx.cmd --yes ${version} spec gate ${file}`
      : null;
    const executable = process.platform === 'win32' ? (process.env.ComSpec || 'cmd.exe') : 'npx';
    const args = process.platform === 'win32'
      ? ['/d', '/s', '/c', command]
      : ['--yes', version, 'spec', 'gate', file];
    const output = execFileSync(executable, args, {
      cwd: root,
      env,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: 0, output };
  } catch (error) {
    return {
      code: error.status ?? 1,
      output: `${error.stdout ?? ''}${error.stderr ?? ''}${error.message ?? ''}`,
    };
  }
};

try {
  const positive = run('piloto.md');
  const negative = run('bad.md');
  const positivePass = positive.code === 0 && positive.output.includes('PASS  piloto.md');
  const negativePass = negative.code === 1 && negative.output.includes('FAIL  bad.md');
  console.log(`RSC ${version} smoke`);
  console.log(`positive: exit ${positive.code}, ${positivePass ? 'PASS' : 'FAIL'}`);
  console.log(`negative: exit ${negative.code}, ${negativePass ? 'PASS' : 'FAIL'}`);
  if (!positivePass || !negativePass) {
    console.log('--- positive output ---');
    console.log(positive.output);
    console.log('--- negative output ---');
    console.log(negative.output);
    process.exitCode = 1;
  }
} finally {
  rmSync(root, { recursive: true, force: true });
}
