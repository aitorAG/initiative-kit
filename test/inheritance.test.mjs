import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const installer = fileURLToPath(new URL('../install.mjs', import.meta.url));
const manifest = '.initiative/.initiative-kit-manifest.json';
const project = '.initiative/PROJECT.md';
const protocol = '.initiative/PROTOCOL.md';
const doctor = '.initiative/doctor.mjs';
const agents = '.opencode/agents';
const qa = `${agents}/initiative-qa.md`;
const state = '.initiative/state/demo.json';
const references = ['# Instrucciones', `- [Protocolo](${protocol})`, `- [Proyecto](${project})`];
const profiles = [
  'architecture', 'delivery', 'domain', 'operations', 'pm', 'qa', 'security', 'ux',
].map((role) => `initiative-${role}.md`);

function fixture(t) {
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'initiative inheritance '));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const hooks = path.join(temp, 'empty hooks');
  fs.mkdirSync(hooks);
  const env = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));
  Object.assign(env, {
    GIT_CONFIG_GLOBAL: path.join(temp, 'empty global config'),
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_COUNT: '1',
    GIT_CONFIG_KEY_0: 'core.hooksPath',
    GIT_CONFIG_VALUE_0: hooks,
    GIT_TEMPLATE_DIR: hooks,
    GIT_AUTHOR_NAME: 'Initiative Fixture',
    GIT_AUTHOR_EMAIL: 'fixture@example.invalid',
    GIT_COMMITTER_NAME: 'Initiative Fixture',
    GIT_COMMITTER_EMAIL: 'fixture@example.invalid',
  });

  function run(cwd, executable, args, succeeds = true) {
    const result = spawnSync(executable, args, { cwd, env, encoding: 'utf8' });
    assert.ifError(result.error);
    assert.ok(Number.isInteger(result.status), `${executable} terminó con señal ${result.signal}`);
    assert.equal(result.status === 0, succeeds,
      `${executable} ${args.join(' ')} (${cwd}) → ${result.status}\n${result.stdout}${result.stderr}`);
    return succeeds ? result.stdout.trim() : `${result.stdout}${result.stderr}`;
  }

  return {
    temp,
    git: (cwd, ...args) => run(cwd, 'git', args),
    install: (cwd, succeeds, ...args) => run(cwd, process.execPath, [installer, cwd, ...args], succeeds),
    doctor: (cwd, succeeds, ...args) => run(cwd, process.execPath, [doctor, ...args], succeeds),
    control: (cwd, ...args) => run(cwd, process.execPath, ['.initiative/control.mjs', ...args]),
  };
}

function snapshot(root, git) {
  function files(directory) {
    return fs.readdirSync(directory, { withFileTypes: true })
      .filter(({ name }) => name !== '.git')
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((entry) => {
        const file = path.join(directory, entry.name);
        return [entry.name, entry.isDirectory() ? files(file) : fs.readFileSync(file)];
      });
  }

  return {
    files: files(root),
    head: git(root, 'rev-parse', 'HEAD'),
    refs: git(root, 'for-each-ref'),
    index: fs.readFileSync(path.resolve(root, git(root, 'rev-parse', '--git-path', 'index'))),
    worktrees: git(root, 'worktree', 'list', '--porcelain'),
    config: git(root, 'config', '--local', '--list'),
  };
}

test('hereda la instalación confirmada en worktrees y clones sin reinstalar', async (t) => {
  const f = fixture(t);
  const root = path.join(f.temp, 'source repo');
  fs.mkdirSync(root);
  f.git(root, 'init', '-b', 'main');
  f.git(root, 'config', 'core.autocrlf', 'false');
  const spec = '02-DOCS/wiki/sdd/specs/demo.md';
  fs.mkdirSync(path.dirname(path.join(root, spec)), { recursive: true });
  fs.writeFileSync(path.join(root, spec), '# Demo\n');
  fs.writeFileSync(path.join(root, '.gitattributes'), '* text=auto\n');
  f.git(root, 'add', '--', '.gitattributes', spec);
  f.git(root, 'commit', '-m', 'Repositorio inicial');
  const old = f.git(root, 'rev-parse', 'HEAD');

  fs.writeFileSync(path.join(root, 'AGENTS.md'), `${references.join('\n')}\n`);
  f.install(root, true, '--apply');
  f.install(root, true, '--check');
  const installed = JSON.parse(fs.readFileSync(path.join(root, manifest), 'utf8')).files.map(({ path }) => path);
  for (const file of [doctor, protocol, project, ...profiles.map((name) => `${agents}/${name}`)]) {
    assert.ok(installed.includes(file), `Falta ${file} en el manifiesto`);
  }
  assert.ok(!installed.includes(state));

  function verify(cwd, succeeds, { args = [], withDoctor = true, problem } = {}) {
    const before = snapshot(cwd, f.git);
    const outputs = [f.install(cwd, succeeds, '--check-worktree', ...args)];
    if (withDoctor) outputs.push(f.doctor(cwd, succeeds, ...args));
    for (const output of outputs) {
      if (problem) assert.ok(output.includes(problem), output);
    }
    assert.deepEqual(snapshot(cwd, f.git), before, 'La comprobación cambió archivos o el estado Git');
  }

  verify(root, false);
  f.git(root, 'add', '--', 'AGENTS.md', manifest, ...installed);
  verify(root, false);
  f.git(root, 'commit', '-m', 'Instalación confirmada del kit');
  const good = f.git(root, 'rev-parse', 'HEAD');
  f.control(root, 'init', 'demo');
  assert.ok(fs.existsSync(path.join(root, state)));
  verify(root, true);

  const linked = path.join(f.temp, 'good worktree');
  const outdated = path.join(f.temp, 'old worktree');
  const clone = path.join(f.temp, 'local clone');
  f.git(root, 'worktree', 'add', '--detach', linked, good);
  f.git(root, 'worktree', 'add', '--detach', outdated, old);
  f.git(f.temp, 'clone', '--config', 'core.autocrlf=true', '--', root, clone);

  await t.test('un worktree separado y un clon con checkout CRLF conservan los ocho perfiles', () => {
    assert.ok(fs.lstatSync(path.join(linked, '.git')).isFile());
    assert.doesNotMatch(f.git(clone, 'show', `${good}:${protocol}`), /\r\n/);
    assert.match(fs.readFileSync(path.join(clone, protocol), 'utf8'), /\r\n/);
    f.install(clone, true, '--check');
    for (const cwd of [linked, clone]) {
      assert.equal(f.git(cwd, 'rev-parse', 'HEAD'), good);
      assert.equal(f.git(cwd, 'status', '--porcelain'), '');
      assert.deepEqual(fs.readdirSync(path.join(cwd, agents)).sort(), profiles);
      assert.ok(!fs.existsSync(path.join(cwd, state)));
      verify(cwd, true);
      verify(cwd, true, { args: ['--base', cwd === linked ? 'main' : good] });
    }
  });

  await t.test('rechaza un checkout y una base anteriores a la instalación', () => {
    assert.equal(f.git(outdated, 'rev-parse', 'HEAD'), old);
    assert.ok(!fs.existsSync(path.join(outdated, doctor)));
    verify(outdated, false, { withDoctor: false });
    verify(linked, false, { args: ['--base', old], problem: old });
  });

  await t.test('rechaza checkout incompleto, personalización sin confirmar y archivo eliminado', () => {
    f.git(linked, 'sparse-checkout', 'set', '--no-cone', '/*', `!/${qa}`);
    try {
      assert.ok(!fs.existsSync(path.join(linked, qa)));
      assert.equal(f.git(linked, 'status', '--porcelain'), '');
      verify(linked, false, { args: ['--base', good], problem: qa });
    } finally {
      f.git(linked, 'sparse-checkout', 'disable');
    }

    const profile = path.join(linked, project);
    const original = fs.readFileSync(profile);
    fs.appendFileSync(profile, '\nPerfil personalizado sin confirmar.\n');
    try {
      f.install(linked, true, '--check');
      verify(linked, false, { problem: project });
    } finally {
      fs.writeFileSync(profile, original);
    }

    fs.unlinkSync(path.join(linked, qa));
    verify(linked, false, { problem: qa });
  });

  await t.test('rechaza AGENTS.md confirmado si falta cualquiera de las dos referencias', () => {
    for (const missing of [protocol, project]) {
      fs.writeFileSync(path.join(clone, 'AGENTS.md'), `${references.filter((line) => !line.includes(missing)).join('\n')}\n`);
      f.git(clone, 'add', '--', 'AGENTS.md');
      f.git(clone, 'commit', '-m', `Omitir referencia a ${missing}`);
      assert.equal(f.git(clone, 'status', '--porcelain'), '');
      verify(clone, false, { problem: missing });
    }
  });
});
