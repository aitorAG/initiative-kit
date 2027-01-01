import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { run } from '../install.mjs';

function fixture(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'initiative-install-'));
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  const project = path.join(base, 'project');
  const payload = path.join(base, 'payload');
  fs.mkdirSync(project, { recursive: true });
  execFileSync('git', ['init', project], { stdio: 'ignore' });
  fs.mkdirSync(path.join(payload, '.initiative'), { recursive: true });
  fs.mkdirSync(path.join(payload, '.opencode', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(payload, '.initiative', 'PROJECT.md'), 'perfil base\n');
  fs.writeFileSync(path.join(payload, '.initiative', 'PROTOCOL.md'), 'protocolo\n');
  fs.writeFileSync(path.join(payload, '.opencode', 'agents', 'initiative-builder.md'), 'agente\n');
  return { project, payload };
}

const apply = (fixture) => run([fixture.project, '--apply'], { payload: fixture.payload });

test('sin flag solo simula y no crea ni modifica archivos', (t) => {
  const f = fixture(t);
  assert.match(run([f.project], { payload: f.payload }), /Simulación correcta/);
  assert.equal(fs.existsSync(path.join(f.project, '.initiative')), false);
  assert.equal(fs.existsSync(path.join(f.project, '.opencode')), false);
});

test('instala recursivamente e repetir es idempotente', (t) => {
  const f = fixture(t);
  apply(f);
  apply(f);
  assert.equal(fs.readFileSync(path.join(f.project, '.opencode', 'agents', 'initiative-builder.md'), 'utf8'), 'agente\n');
  assert.match(run([f.project, '--check'], { payload: f.payload }), /Instalación correcta/);
});

test('preflight global impide copias parciales ante colisión', (t) => {
  const f = fixture(t);
  fs.mkdirSync(path.join(f.project, '.initiative'), { recursive: true });
  fs.writeFileSync(path.join(f.project, '.initiative', 'PROTOCOL.md'), 'del usuario');
  assert.throws(() => apply(f), /no se copió ningún archivo/);
  assert.equal(fs.existsSync(path.join(f.project, '.opencode', 'agents', 'initiative-builder.md')), false);
});

test('check permite perfil personalizado y remove lo conserva', (t) => {
  const f = fixture(t);
  apply(f);
  const profile = path.join(f.project, '.initiative', 'PROJECT.md');
  fs.writeFileSync(profile, 'perfil del proyecto\n');
  assert.match(run([f.project, '--check'], { payload: f.payload }), /Instalación correcta/);
  assert.match(run([f.project, '--remove']), /conservados: 1/);
  assert.equal(fs.readFileSync(profile, 'utf8'), 'perfil del proyecto\n');
  assert.equal(fs.existsSync(path.join(f.project, '.initiative', 'PROTOCOL.md')), false);
});

test('remove rechaza cambios ajenos y no elimina parcialmente', (t) => {
  const f = fixture(t);
  apply(f);
  fs.writeFileSync(path.join(f.project, '.initiative', 'PROTOCOL.md'), 'modificado');
  assert.throws(() => run([f.project, '--remove']), /no se retiró ningún archivo/);
  assert.equal(fs.existsSync(path.join(f.project, '.opencode', 'agents', 'initiative-builder.md')), true);
});

test('remove rechaza manifest manipulado que incorpora archivo ajeno', (t) => {
  const f = fixture(t);
  apply(f);
  const foreign = path.join(f.project, 'nota-del-usuario.md');
  fs.writeFileSync(foreign, 'no borrar');
  const manifestPath = path.join(f.project, '.initiative', '.initiative-kit-manifest.json');
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  manifest.files.push({ path: 'nota-del-usuario.md', hash: 'cualquiera' });
  fs.writeFileSync(manifestPath, JSON.stringify(manifest));
  assert.throws(() => run([f.project, '--remove'], { payload: f.payload }), /Manifest.*ruta inválida/);
  assert.equal(fs.readFileSync(foreign, 'utf8'), 'no borrar');
  assert.equal(fs.existsSync(path.join(f.project, '.initiative', 'PROTOCOL.md')), true);
});

test('rechaza symlinks del destino y del payload', (t) => {
  const f = fixture(t);
  const elsewhere = path.join(path.dirname(f.project), 'elsewhere');
  fs.mkdirSync(elsewhere);
  fs.symlinkSync(elsewhere, path.join(f.project, '.opencode'), 'junction');
  assert.throws(() => apply(f), /symlinks/);
  fs.rmSync(path.join(f.project, '.opencode'), { recursive: true, force: true });
  fs.symlinkSync(elsewhere, path.join(f.payload, 'escape'), 'junction');
  assert.throws(() => apply(f), /payload contiene un symlink/);
});

test('rechaza destinos que no son raíz Git', (t) => {
  const f = fixture(t);
  fs.rmSync(path.join(f.project, '.git'), { recursive: true });
  assert.throws(() => apply(f), /raíz de un repositorio Git/);
});

test('instala y comprueba worktree Git real con .git file', (t) => {
  const f = fixture(t);
  const main = path.join(path.dirname(f.project), 'main');
  const worktree = path.join(path.dirname(f.project), 'worktree');
  fs.mkdirSync(main);
  execFileSync('git', ['init', main], { stdio: 'ignore' });
  execFileSync('git', ['-C', main, 'config', 'user.email', 'test@example.invalid']);
  execFileSync('git', ['-C', main, 'config', 'user.name', 'Installer test']);
  fs.writeFileSync(path.join(main, 'README.md'), 'test\n');
  execFileSync('git', ['-C', main, 'add', 'README.md']);
  execFileSync('git', ['-C', main, 'commit', '-m', 'initial'], { stdio: 'ignore' });
  execFileSync('git', ['-C', main, 'worktree', 'add', '-b', 'installer-test', worktree], { stdio: 'ignore' });
  assert.equal(fs.lstatSync(path.join(worktree, '.git')).isFile(), true);
  assert.match(run([worktree], { payload: f.payload }), /Simulación correcta/);
  assert.match(run([worktree, '--apply'], { payload: f.payload }), /Instalado/);
  assert.match(run([worktree, '--check'], { payload: f.payload }), /Instalación correcta/);
});

test('rechaza .git file con gitdir inexistente', (t) => {
  const f = fixture(t);
  fs.rmSync(path.join(f.project, '.git'), { recursive: true, force: true });
  fs.writeFileSync(path.join(f.project, '.git'), 'gitdir: ../missing-worktree\n');
  assert.throws(() => apply(f), /raíz de un repositorio Git/);
});

test('check-worktree valida los argumentos y comprueba primero la instalación local', (t) => {
  const f = fixture(t);
  const invoke = (...args) => run([f.project, ...args], { payload: f.payload });
  assert.match(run(['--help']), /--check-worktree \[--base <ref>\]/);
  assert.throws(() => invoke('--check', '--base', 'HEAD'), /--base solo se admite/);
  assert.throws(() => invoke('--base', 'HEAD'), /--base solo se admite/);
  assert.throws(() => invoke('--check-worktree', '--base'), /Indica una referencia Git/);
  assert.throws(() => invoke('--check-worktree', '--base', '--check'), /Indica una referencia Git/);
  assert.throws(() => invoke('--check-worktree', 'HEAD'), /Argumentos adicionales no válidos/);
  assert.throws(() => invoke('--check-worktree', '--base', 'HEAD', 'extra'), /Argumentos adicionales no válidos/);
  assert.throws(() => invoke('--check-worktree'), /Falta .*initiative-kit-manifest\.json/);
  apply(f);
  fs.writeFileSync(path.join(f.project, '.initiative', 'PROTOCOL.md'), 'modificado');
  assert.throws(() => invoke('--check-worktree', '--base', 'HEAD'), /Modificado o no administrado: .initiative\/PROTOCOL.md/);
});

test('apply y check indican las rutas exactas para heredar sin tocar AGENTS.md ni el índice', (t) => {
  const f = fixture(t);
  const agents = path.join(f.project, 'AGENTS.md');
  fs.writeFileSync(agents, 'instrucciones del proyecto\n');
  const results = [apply(f), run([f.project, '--check'], { payload: f.payload })];
  for (const result of results) {
    assert.match(result, /no acredita la herencia/);
    assert.match(result, /Añade manualmente referencias a \.initiative\/PROTOCOL\.md y \.initiative\/PROJECT\.md en AGENTS\.md/);
    assert.match(result, /No versiones \.initiative\/state\//);
    assert.deepEqual(result.split('\n').filter((line) => line.startsWith('- ')), [
      '- .initiative/PROJECT.md',
      '- .initiative/PROTOCOL.md',
      '- .opencode/agents/initiative-builder.md',
      '- .initiative/.initiative-kit-manifest.json',
      '- AGENTS.md',
    ]);
  }
  assert.equal(fs.readFileSync(agents, 'utf8'), 'instrucciones del proyecto\n');
  assert.equal(execFileSync('git', ['-C', f.project, 'ls-files'], { encoding: 'utf8' }), '');
});

test('el manifest nuevo registra hashes LF y admite un checkout con CRLF', (t) => {
  const f = fixture(t);
  const relative = '.initiative/PROTOCOL.md';
  fs.writeFileSync(path.join(f.payload, relative), 'protocolo\r\n');
  apply(f);
  const manifest = JSON.parse(fs.readFileSync(path.join(f.project, '.initiative', '.initiative-kit-manifest.json')));
  const lfHash = createHash('sha256').update('protocolo\n').digest('hex');
  assert.equal(manifest.files.find((item) => item.path === relative).hash, lfHash);
  assert.match(run([f.project, '--check'], { payload: f.payload }), /Instalación correcta/);
  fs.writeFileSync(path.join(f.project, relative), 'protocolo\n');
  assert.match(run([f.project, '--check'], { payload: f.payload }), /Instalación correcta/);
  assert.match(run([f.project, '--remove']), /conservados: 0/);
});

test('check, apply y remove aceptan manifests v1 previos con LF o CRLF', (t) => {
  for (const newline of ['\n', '\r\n']) {
    const f = fixture(t);
    const relative = '.initiative/PROTOCOL.md';
    const installed = path.join(f.project, relative);
    const manifestPath = path.join(f.project, '.initiative', '.initiative-kit-manifest.json');
    apply(f);
    const manifest = JSON.parse(fs.readFileSync(manifestPath));
    manifest.files.find((item) => item.path === relative).hash = createHash('sha256').update(`protocolo${newline}`).digest('hex');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    fs.writeFileSync(installed, newline === '\n' ? 'protocolo\r\n' : 'protocolo\n');
    fs.writeFileSync(path.join(f.payload, relative), 'versión nueva\n');
    assert.match(run([f.project, '--check'], { payload: f.payload }), /Instalación correcta/);
    const oppositeCheckout = fs.readFileSync(installed);
    apply(f);
    assert.equal(fs.readFileSync(installed, 'utf8'), 'versión nueva\n');
    fs.writeFileSync(manifestPath, JSON.stringify(manifest));
    fs.writeFileSync(installed, oppositeCheckout);
    assert.match(run([f.project, '--remove']), /conservados: 0/);
  }
});
