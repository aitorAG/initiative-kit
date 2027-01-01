import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const PROTOCOL = '.initiative/PROTOCOL.md';
const PROJECT = '.initiative/PROJECT.md';
const MANIFEST = '.initiative/.initiative-kit-manifest.json';
const MANAGED = [
  '.initiative/control.mjs',
  '.initiative/doctor.mjs',
  '.initiative/agents-check.mjs',
  PROTOCOL,
  PROJECT,
  ...['architecture', 'delivery', 'domain', 'operations', 'pm', 'qa', 'security', 'ux']
    .map((role) => `.opencode/agents/initiative-${role}.md`),
];
const REQUIRED = [...MANAGED, MANIFEST, 'AGENTS.md'];

function git(root, args, failure) {
  const env = { ...process.env, GIT_NO_LAZY_FETCH: '1' };
  for (const name of ['GIT_DIR', 'GIT_COMMON_DIR', 'GIT_WORK_TREE', 'GIT_OBJECT_DIRECTORY', 'GIT_ALTERNATE_OBJECT_DIRECTORIES']) {
    delete env[name];
  }
  const result = spawnSync('git', ['--no-replace-objects', '-C', root, ...args], { env });
  if (result.error) throw new Error(`${failure} No se pudo ejecutar Git (${result.error.code}).`);
  if (result.status !== 0) throw new Error(failure);
  return result.stdout;
}

function projectRoot(target) {
  const failure = 'El destino debe ser la raíz de un repositorio Git con .git válido.';
  let root;
  try {
    root = fs.realpathSync(target);
    const marker = fs.lstatSync(path.join(root, '.git'));
    if (!marker.isDirectory() && !marker.isFile()) throw new Error(failure);
  } catch {
    throw new Error(failure);
  }
  const top = git(root, ['rev-parse', '--show-toplevel'], failure).toString('utf8').replace(/\r?\n$/, '');
  if (path.relative(root, top) !== '') throw new Error(failure);
  return root;
}

function readLocalFile(root, relative) {
  const parts = relative.split('/');
  let current = root;
  let prefix = '';
  try {
    for (const [index, part] of parts.entries()) {
      current = path.join(current, part);
      prefix = path.posix.join(prefix, part);
      const stat = fs.lstatSync(current);
      if (stat.isSymbolicLink()) throw new Error(`No se permiten enlaces simbólicos: ${prefix} (ruta requerida: ${relative}).`);
      const regular = index === parts.length - 1 ? stat.isFile() : stat.isDirectory();
      if (!regular) throw new Error(`Tipo de entrada local no válido: ${prefix} (ruta requerida: ${relative}).`);
    }
    return fs.readFileSync(current);
  } catch (error) {
    if (error.code === 'ENOENT') throw new Error(`Falta el archivo local ${relative}.`);
    if (error.code) throw new Error(`No se pudo leer el archivo local ${relative} (${error.code}).`);
    throw error;
  }
}

function toLF(bytes) {
  // Latin-1 preserves every byte except the CR in CRLF, even for invalid UTF-8.
  return bytes.toString('latin1').replace(/\r\n/g, '\n');
}

function digest(bytes) {
  return createHash('sha256').update(bytes, 'latin1').digest('hex');
}

function checkManifest(bytes, blobs) {
  let manifest;
  try {
    manifest = JSON.parse(bytes.toString('utf8'));
  } catch {
    throw new Error(`${MANIFEST}: JSON inválido.`);
  }
  if (manifest?.version !== 1 || !Array.isArray(manifest.files)) {
    throw new Error(`${MANIFEST}: se esperaba un manifiesto v1 con una lista de archivos.`);
  }

  const recorded = new Map();
  for (const record of manifest.files) {
    if (!MANAGED.includes(record?.path)) throw new Error(`${MANIFEST}: contiene una ruta fuera del kit.`);
    if (recorded.has(record.path)) throw new Error(`${MANIFEST}: ruta duplicada: ${record.path}.`);
    if (typeof record.hash !== 'string' || !/^[a-f0-9]{64}$/.test(record.hash)) {
      throw new Error(`${MANIFEST}: hash SHA-256 inválido para ${record.path}.`);
    }
    recorded.set(record.path, record.hash);
  }
  for (const relative of MANAGED) {
    const expected = recorded.get(relative);
    if (!expected) throw new Error(`${MANIFEST}: falta la ruta ${relative}.`);
    if (relative === PROJECT) continue;

    const bytes = blobs.get(relative);
    const lf = toLF(bytes);
    const hashes = [digest(bytes), digest(lf), digest(lf.replace(/\n/g, '\r\n'))];
    if (!hashes.includes(expected)) throw new Error(`${MANIFEST}: el hash no coincide con ${relative}.`);
  }
}

export function checkInheritance(target, ref = 'HEAD') {
  const root = projectRoot(target);
  if (typeof ref !== 'string' || !ref.trim() || ref.includes('\0')) throw new Error('La referencia de base no es válida.');
  const sha = git(root, ['rev-parse', '--verify', '--end-of-options', `${ref}^{commit}`],
    `No se pudo resolver ${JSON.stringify(ref)} a un commit local.`).toString('ascii').trim();
  const tree = git(root, ['ls-tree', '--full-tree', '-z', sha, '--', ...REQUIRED],
    `No se pudo consultar el árbol del commit ${sha}.`).toString('utf8');
  const entries = new Map();
  for (const entry of tree.split('\0').filter(Boolean)) {
    const [metadata, relative] = entry.split('\t');
    entries.set(relative, metadata.split(' '));
  }

  const blobs = new Map();
  for (const relative of REQUIRED) {
    const entry = entries.get(relative);
    if (!entry) throw new Error(`Falta ${relative} en el commit ${sha}. Debe estar versionado en la base elegida.`);
    const [mode, type, oid] = entry;
    if (!['100644', '100755'].includes(mode) || type !== 'blob') {
      throw new Error(`${relative} no es un archivo regular en el commit ${sha}.`);
    }
    const bytes = git(root, ['cat-file', 'blob', oid], `No se pudo leer ${relative} del commit ${sha}.`);
    if (toLF(readLocalFile(root, relative)) !== toLF(bytes)) {
      throw new Error(`El archivo local ${relative} difiere del commit ${sha}.`);
    }
    blobs.set(relative, bytes);
  }

  checkManifest(blobs.get(MANIFEST), blobs);
  const instructions = blobs.get('AGENTS.md').toString('utf8');
  for (const relative of [PROTOCOL, PROJECT]) {
    if (!instructions.includes(relative)) throw new Error(`AGENTS.md debe referenciar ${relative}.`);
  }
  return sha;
}

async function main(args) {
  const usage = 'Uso: node .initiative/doctor.mjs [--base <ref>] [--agents]';
  if (args.length === 1 && ['-h', '--help'].includes(args[0])) {
    console.log(usage);
    return;
  }

  let ref;
  let agents = false;
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--base' && ref === undefined && args[index + 1] && !args[index + 1].startsWith('--')) {
      ref = args[++index];
    } else if (arg === '--agents' && !agents) {
      agents = true;
    } else {
      throw new Error(`Argumento no válido: ${arg}.\n${usage}`);
    }
  }

  const root = process.cwd();
  const sha = checkInheritance(root, ref);
  if (agents) {
    const { checkAgents } = await import('./agents-check.mjs');
    await checkAgents(root);
  }
  const scope = 'archivos del kit, manifiesto v1 y referencias de AGENTS.md';
  console.log(`Herencia verificada para ${sha}. Alcance: ${scope}${agents ? ' y catálogo local de agentes' : ''}.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
