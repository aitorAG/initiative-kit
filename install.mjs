import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const MANIFEST = '.initiative/.initiative-kit-manifest.json';
const PROJECT_PROFILE = '.initiative/PROJECT.md';
const here = path.dirname(fileURLToPath(import.meta.url));

function digest(data) {
  return createHash('sha256').update(data).digest('hex');
}

function inside(root, candidate) {
  const relative = path.relative(root, candidate);
  return relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}

function assertNoSymlink(root, candidate) {
  if (!inside(root, candidate)) throw new Error(`Ruta fuera del proyecto: ${candidate}`);
  let current = root;
  for (const part of path.relative(root, candidate).split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    try {
      if (fs.lstatSync(current).isSymbolicLink()) throw new Error(`No se permiten symlinks: ${current}`);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      break;
    }
  }
}

function walk(directory, relative = '') {
  const entries = fs.readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
  const files = [];
  for (const entry of entries) {
    const rel = path.posix.join(relative, entry.name);
    const full = path.join(directory, entry.name);
    if (entry.isSymbolicLink()) throw new Error(`El payload contiene un symlink: ${full}`);
    if (entry.isDirectory()) files.push(...walk(full, rel));
    else if (entry.isFile()) files.push({ relative: rel, full });
    else throw new Error(`Tipo de archivo no admitido: ${full}`);
  }
  return files;
}

function loadManifest(project) {
  const file = path.join(project, MANIFEST);
  assertNoSymlink(project, file);
  if (!fs.existsSync(file)) return null;
  const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (parsed.version !== 1 || !Array.isArray(parsed.files)) throw new Error('Manifest de instalación inválido.');
  for (const record of parsed.files) {
    if (typeof record.path !== 'string' || path.posix.isAbsolute(record.path) || record.path.split('/').includes('..') || typeof record.hash !== 'string' || !isManagedPath(record.path)) {
      throw new Error('Manifest contiene una ruta inválida.');
    }
  }
  return parsed;
}

function isManagedPath(relative) {
  return relative.startsWith('.initiative/') || /^\.opencode\/agents\/initiative-[^/]+\.md$/.test(relative);
}

function projectRoot(target) {
  const requested = path.resolve(target);
  if (!fs.statSync(requested).isDirectory()) throw new Error('El destino no es un directorio.');
  const root = fs.realpathSync(requested);
  const git = path.join(root, '.git');
  let gitDirectory;
  try {
    const stat = fs.lstatSync(git);
    if (stat.isDirectory()) gitDirectory = fs.realpathSync(git);
    else if (stat.isFile()) {
      const contents = fs.readFileSync(git, 'utf8');
      const match = /^gitdir: (.+)\r?\n?$/.exec(contents);
      if (!match || match[1].trim() !== match[1]) throw new Error('invalid gitdir');
      gitDirectory = fs.realpathSync(path.resolve(root, match[1]));
      if (!fs.statSync(gitDirectory).isDirectory()) throw new Error('invalid gitdir');
    } else throw new Error('invalid .git');
    if (!fs.statSync(gitDirectory).isDirectory()) throw new Error('invalid gitdir');
  } catch {
    throw new Error('El destino debe ser la raíz de un repositorio Git existente con .git válido.');
  }
  const result = spawnSync('git', ['-C', root, 'rev-parse', '--show-toplevel'], { encoding: 'utf8' });
  if (result.error || result.status !== 0 || !result.stdout.trim() || path.resolve(result.stdout.trim()) !== root) {
    throw new Error('El destino debe ser la raíz de un repositorio Git existente.');
  }
  return root;
}

function check(root, payload) {
  const files = walk(payload);
  const manifest = loadManifest(root);
  if (!manifest) throw new Error('No hay una instalación registrada para comprobar.');
  const recorded = new Map(manifest.files.map((item) => [item.path, item.hash]));
  const issues = [];
  for (const source of files) {
    const relative = source.relative;
    const destination = path.join(root, ...relative.split('/'));
    assertNoSymlink(root, destination);
    if (!fs.existsSync(destination)) {
      issues.push(`Falta ${relative}`);
      continue;
    }
    if (!fs.statSync(destination).isFile()) {
      issues.push(`No es archivo: ${relative}`);
      continue;
    }
    const current = digest(fs.readFileSync(destination));
    if (relative === PROJECT_PROFILE) continue;
    if (recorded.get(relative) !== current) issues.push(`Modificado o no administrado: ${relative}`);
  }
  for (const relative of recorded.keys()) {
    if (!files.some((file) => file.relative === relative)) issues.push(`Ya no está en payload: ${relative}`);
  }
  if (issues.length) throw new Error(`Comprobación fallida:\n- ${issues.join('\n- ')}`);
  return `Instalación correcta (${files.length} archivos); PROJECT.md puede personalizarse.`;
}

function apply(root, payload, write = true) {
  const sources = walk(payload);
  const previous = loadManifest(root);
  const old = new Map((previous?.files ?? []).map((item) => [item.path, item.hash]));
  const plan = [];
  const conflicts = [];
  for (const source of sources) {
    const destination = path.join(root, ...source.relative.split('/'));
    assertNoSymlink(root, destination);
    const content = fs.readFileSync(source.full);
    if (fs.existsSync(destination)) {
      const stat = fs.statSync(destination);
      if (!stat.isFile()) conflicts.push(`${source.relative} (no es archivo)`);
      else {
        const currentHash = digest(fs.readFileSync(destination));
        if (source.relative === PROJECT_PROFILE && old.has(source.relative)) {
          if (currentHash !== old.get(source.relative)) plan.push({ source, destination, content, preserve: true });
          else plan.push({ source, destination, content, preserve: false });
        } else if (currentHash !== digest(content) && currentHash !== old.get(source.relative)) {
          conflicts.push(`${source.relative} (diferencia existente)`);
        } else plan.push({ source, destination, content, preserve: false });
      }
    } else plan.push({ source, destination, content, preserve: false });
  }
  if (conflicts.length) throw new Error(`Preflight rechazado; no se copió ningún archivo:\n- ${conflicts.join('\n- ')}`);
  if (!write) return `Simulación correcta: se instalarían ${plan.length} archivos en ${root}. No se escribió ningún archivo.`;
  const records = [];
  for (const item of plan) {
    fs.mkdirSync(path.dirname(item.destination), { recursive: true });
    assertNoSymlink(root, item.destination);
    if (!item.preserve) fs.writeFileSync(item.destination, item.content, { flag: 'w' });
    records.push({ path: item.source.relative, hash: item.preserve ? old.get(item.source.relative) : digest(item.content) });
  }
  const manifestPath = path.join(root, MANIFEST);
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
  fs.writeFileSync(manifestPath, `${JSON.stringify({ version: 1, files: records }, null, 2)}\n`);
  return `Instalado ${records.length} archivos en ${root}.`;
}

function remove(root, payload) {
  const manifest = loadManifest(root);
  if (!manifest) throw new Error('No hay una instalación registrada para retirar.');
  const deletions = [];
  const retained = [];
  for (const item of manifest.files) {
    const destination = path.join(root, ...item.path.split('/'));
    assertNoSymlink(root, destination);
    if (!fs.existsSync(destination)) continue;
    if (!fs.statSync(destination).isFile()) throw new Error(`Preflight rechazado; no se retiró ningún archivo: ${item.path} ya no es archivo.`);
    const current = digest(fs.readFileSync(destination));
    if (item.path === PROJECT_PROFILE && current !== item.hash) retained.push(item.path);
    else if (current === item.hash) deletions.push(destination);
    else throw new Error(`Preflight rechazado; no se retiró ningún archivo: ${item.path} fue modificado.`);
  }
  for (const file of deletions) fs.unlinkSync(file);
  fs.unlinkSync(path.join(root, MANIFEST));
  return `Retirado. Eliminados: ${deletions.length}; conservados: ${retained.length}${retained.length ? ` (${retained.join(', ')})` : ''}.`;
}

function usage() {
  return `Uso: node install.mjs <directorio> [--apply|--check|--remove]

  (sin flag) simula la instalación recursiva de payload/; no escribe archivos
  --apply   instala payload/ recursivamente; no sobrescribe diferencias
  --check   comprueba los archivos instalados; permite personalizar .initiative/PROJECT.md
  --remove  elimina archivos instalados intactos según el manifest propio; conserva PROJECT.md modificado

El destino debe ser la raíz de un repositorio Git existente. No se siguen symlinks.`;
}

export function run(args, options = {}) {
  if (args.length === 1 && ['-h', '--help'].includes(args[0])) return usage();
  if (args.length < 1 || args.length > 2) throw new Error(usage());
  const mode = args[1] ?? '--dry-run';
  if (!['--dry-run', '--apply', '--check', '--remove'].includes(mode)) throw new Error(`Flag desconocido: ${mode}\n${usage()}`);
  const root = projectRoot(args[0]);
  const payload = options.payload ?? path.join(here, 'payload');
  if (mode === '--remove') return remove(root, payload);
  if (!fs.statSync(payload).isDirectory()) throw new Error(`No existe payload/: ${payload}`);
  if (mode === '--check') return check(root, payload);
  return apply(root, payload, mode === '--apply');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(run(process.argv.slice(2))); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
