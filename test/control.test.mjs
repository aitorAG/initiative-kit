import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../payload/.initiative/control.mjs', import.meta.url));

async function fixture(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), 'initiative-control-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, '02-DOCS/wiki/sdd/specs'), { recursive: true });
  await writeFile(path.join(root, '02-DOCS/wiki/sdd/specs/demo.md'), '# Demo\n');
  return root;
}

function run(root, ...args) {
  return spawnSync(process.execPath, [cli, ...args], { cwd: root, encoding: 'utf8' });
}

test('initializa sin sobrescribir y rechaza slug inválido', async (t) => {
  const root = await fixture(t);
  assert.notEqual(run(root, 'init', '../demo').status, 0);
  assert.equal(run(root, 'init', 'demo').status, 0);
  assert.notEqual(run(root, 'init', 'demo').status, 0);
});

test('--help documenta interfaz y termina correctamente', async (t) => {
  const root = await fixture(t);
  const result = run(root, '--help');
  assert.equal(result.status, 0);
  assert.match(result.stdout, /approve-plan <slug> <ruta-relativa-plan> <referencia-humana>/);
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

test('rechaza spec y plan que escapan mediante symlink y respeta lock', async (t) => {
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
  assert.notEqual(run(root, 'init', 'demo').status, 0);
  await rm(path.join(root, '02-DOCS/wiki/sdd/specs/demo.md'));
  await writeFile(path.join(root, '02-DOCS/wiki/sdd/specs/demo.md'), '# Demo');
  assert.equal(run(root, 'init', 'demo').status, 0);
  assert.equal(run(root, 'approve-spec', 'demo', 'D-1').status, 0);
  await symlink(path.join(outside, 'external.md'), path.join(root, 'plan.md'));
  assert.notEqual(run(root, 'approve-plan', 'demo', 'plan.md', 'D-2').status, 0);
  const lock = path.join(root, '.initiative/state/demo.json.lock');
  await writeFile(lock, 'held');
  assert.notEqual(run(root, 'resume', 'demo', 'resuelto', 'D-3').status, 0);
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
