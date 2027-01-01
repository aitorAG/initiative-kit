import test from 'node:test';
import assert from 'node:assert/strict';
import { appendFile, mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const installer = fileURLToPath(new URL('../install.mjs', import.meta.url));
const baseEnv = Object.fromEntries(Object.entries(process.env).filter(([name]) => !/^GIT_/i.test(name)));

function options(root) {
  return {
    cwd: root,
    encoding: 'utf8',
    env: { ...baseEnv, GIT_CONFIG_NOSYSTEM: '1', GIT_CONFIG_GLOBAL: path.join(root, '.git', 'unused-global-config') },
  };
}

function git(root, ...args) {
  return execFileSync('git', args, options(root));
}

async function fixture(t, { versioned = true } = {}) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'initiative-control-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  git(root, 'init', '--quiet', '--template=');
  git(root, 'config', '--local', 'user.name', 'Control fixture');
  git(root, 'config', '--local', 'user.email', 'control-fixture@example.invalid');
  git(root, 'config', '--local', 'core.hooksPath', '.git/disabled-hooks');
  git(root, 'config', '--local', 'core.autocrlf', 'false');
  execFileSync(process.execPath, [installer, root, '--apply'], options(root));
  await writeFile(path.join(root, 'AGENTS.md'), '# Iniciativas\n\nSigue [el protocolo](.initiative/PROTOCOL.md) y consulta [el perfil del proyecto](.initiative/PROJECT.md).\n');
  if (versioned) {
    git(root, 'add', '--', '.initiative', '.opencode', 'AGENTS.md');
    git(root, 'commit', '--quiet', '-m', 'Install initiative kit fixture');
  }
  await mkdir(path.join(root, '02-DOCS/wiki/sdd/specs'), { recursive: true });
  await writeFile(path.join(root, '02-DOCS/wiki/sdd/specs/demo.md'), '# Demo\n');
  return root;
}

function run(root, ...args) {
  const result = spawnSync(process.execPath, [path.join(root, '.initiative/control.mjs'), ...args], options(root));
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  return result;
}

test('inicializa sin sobrescribir y rechaza slug inválido', async (t) => {
  const root = await fixture(t);
  assert.notEqual(run(root, 'init', '../demo').status, 0);
  assert.equal(run(root, 'init', 'demo').status, 0);
  assert.notEqual(run(root, 'init', 'demo').status, 0);
});

test('--help documenta interfaz y termina correctamente', async (t) => {
  const root = await fixture(t);
  const result = run(root, '--help');
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /approve-plan <slug> <ruta-relativa-plan> <referencia-humana>/);
  assert.match(result.stdout, /kit íntegro versionado en HEAD/);
  assert.match(result.stdout, /lock obsoleto/);
});

test('solo check habilita un flujo con evidencia y conserva historial', async (t) => {
  const root = await fixture(t);
  assert.equal(run(root, 'init', 'demo').status, 0);
  assert.notEqual(run(root, 'check', 'demo').status, 0);
  assert.equal(run(root, 'approve-spec', 'demo', 'decisión humana D-1').status, 0);
  await writeFile(path.join(root, 'plan.md'), 'Plan v1\n');
  assert.notEqual(run(root, 'approve-plan', 'demo', 'plan.md', '   ').status, 0);
  assert.notEqual(run(root, 'approve-plan', 'demo', '../escape.md', 'D-2').status, 0);
  assert.equal(run(root, 'approve-plan', 'demo', 'plan.md', 'decisión humana D-2').status, 0);
  assert.equal(run(root, 'ready', 'demo', 'tareas T1,T2', 'analyze A1: resuelto').status, 0);
  assert.equal(run(root, 'check', 'demo').status, 0);
  assert.equal(run(root, 'block', 'demo', 'AC2: aclarar resultado esperado').status, 0);
  assert.notEqual(run(root, 'block', 'demo', 'AC3: otra pregunta').status, 0);
  assert.notEqual(run(root, 'approve-plan', 'demo', 'plan.md', 'D-5').status, 0);
  assert.notEqual(run(root, 'check', 'demo').status, 0);
  assert.equal(run(root, 'resume', 'demo', 'AC2 resuelto por PM', 'D-3').status, 0);
  assert.notEqual(run(root, 'check', 'demo').status, 0);
  assert.equal(run(root, 'ready', 'demo', 'tareas T1,T2', 'analyze A1: repetido').status, 0);
  const state = JSON.parse(await readFile(path.join(root, '.initiative/state/demo.json'), 'utf8'));
  assert.deepEqual(state.history.map((entry) => entry.type), ['init', 'approve-spec', 'approve-plan', 'ready', 'block', 'resume', 'ready']);
  assert.equal(state.history.at(-2).reference, 'D-3');
});

test('reaprobar plan modificado invalida tareas y analyze', async (t) => {
  const root = await fixture(t);
  await writeFile(path.join(root, 'plan.md'), 'Plan v1');
  assert.equal(run(root, 'init', 'demo').status, 0);
  assert.notEqual(run(root, 'approve-plan', 'demo', 'plan.md', 'D-1').status, 0);
  assert.equal(run(root, 'approve-spec', 'demo', 'D-2').status, 0);
  assert.equal(run(root, 'approve-plan', 'demo', 'plan.md', 'D-3').status, 0);
  assert.equal(run(root, 'ready', 'demo', 'T1', 'A1').status, 0);
  await writeFile(path.join(root, 'plan.md'), 'Plan v2');
  assert.equal(run(root, 'approve-plan', 'demo', 'plan.md', 'D-4').status, 0);
  const state = JSON.parse(await readFile(path.join(root, '.initiative/state/demo.json'), 'utf8'));
  assert.equal(state.ready, false);
  assert.equal(state.tasks, null);
  assert.equal(state.analyze, null);
});

test('registra aprobaciones sin HEAD pero ready exige herencia versionada', async (t) => {
  const root = await fixture(t, { versioned: false });
  await writeFile(path.join(root, 'plan.md'), 'Plan v1\n');
  for (const args of [['init', 'demo'], ['approve-spec', 'demo', 'D-1'], ['approve-plan', 'demo', 'plan.md', 'D-2']]) {
    const result = run(root, ...args);
    assert.equal(result.status, 0, result.stderr);
  }
  const statePath = path.join(root, '.initiative/state/demo.json');
  const before = await readFile(statePath, 'utf8');
  const ready = run(root, 'ready', 'demo', 'T1', 'A1');
  assert.equal(ready.status, 1);
  assert.match(ready.stderr, /HEAD/);
  assert.equal(await readFile(statePath, 'utf8'), before);
});

test('bloquea check y otro ready si el kit deriva tras marcar ready', async (t) => {
  const root = await fixture(t);
  await writeFile(path.join(root, 'plan.md'), 'Plan v1\n');
  for (const args of [
    ['init', 'demo'], ['approve-spec', 'demo', 'D-1'], ['approve-plan', 'demo', 'plan.md', 'D-2'],
    ['ready', 'demo', 'T1', 'A1'], ['check', 'demo'],
  ]) {
    const result = run(root, ...args);
    assert.equal(result.status, 0, result.stderr);
  }
  const statePath = path.join(root, '.initiative/state/demo.json');
  const before = await readFile(statePath, 'utf8');
  await appendFile(path.join(root, '.initiative/PROTOCOL.md'), '\nProtocolo alterado.\n');
  for (const args of [['check', 'demo'], ['ready', 'demo', 'T2', 'A2']]) {
    const result = run(root, ...args);
    assert.equal(result.status, 1);
    assert.match(result.stderr, /PROTOCOL\.md/);
    assert.equal(result.stdout, '');
    assert.equal(await readFile(statePath, 'utf8'), before);
  }
});

test('rechaza spec y plan que escapan mediante symlink', async (t) => {
  const root = await fixture(t);
  const outside = await mkdtemp(path.join(os.tmpdir(), 'initiative-outside-'));
  t.after(() => rm(outside, { recursive: true, force: true }));
  await writeFile(path.join(outside, 'external.md'), '# External');
  await rm(path.join(root, '02-DOCS/wiki/sdd/specs/demo.md'));
  try {
    await symlink(path.join(outside, 'external.md'), path.join(root, '02-DOCS/wiki/sdd/specs/demo.md'));
  } catch (error) {
    if (error.code === 'EPERM') return t.skip('La plataforma no permite crear symlinks sin privilegios.');
    throw error;
  }
  const init = run(root, 'init', 'demo');
  assert.equal(init.status, 1);
  assert.match(init.stderr, /Spec sale de la raíz/);
  await rm(path.join(root, '02-DOCS/wiki/sdd/specs/demo.md'));
  await writeFile(path.join(root, '02-DOCS/wiki/sdd/specs/demo.md'), '# Demo');
  assert.equal(run(root, 'init', 'demo').status, 0);
  assert.equal(run(root, 'approve-spec', 'demo', 'D-1').status, 0);
  await symlink(path.join(outside, 'external.md'), path.join(root, 'plan.md'));
  const approval = run(root, 'approve-plan', 'demo', 'plan.md', 'D-2');
  assert.equal(approval.status, 1);
  assert.match(approval.stderr, /Plan sale de la raíz/);
});

test('respeta el lock de un controlador activo', async (t) => {
  const root = await fixture(t);
  assert.equal(run(root, 'init', 'demo').status, 0);
  const lock = path.join(root, '.initiative/state/demo.json.lock');
  await writeFile(lock, 'held');
  const result = run(root, 'resume', 'demo', 'resuelto', 'D-3');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /ocupada por lock/);
});

test('resume tras cambio de spec invalida aprobaciones', async (t) => {
  const root = await fixture(t);
  assert.equal(run(root, 'init', 'demo').status, 0);
  await writeFile(path.join(root, '02-DOCS/wiki/sdd/specs/demo.md'), '# Demo revisada\n');
  assert.notEqual(run(root, 'check', 'demo').status, 0);
  assert.equal(run(root, 'resume', 'demo', 'cambio aprobado', 'D-4').status, 0);
  const state = JSON.parse(await readFile(path.join(root, '.initiative/state/demo.json'), 'utf8'));
  assert.deepEqual(state.approvals, {});
  assert.equal(state.ready, false);
});
