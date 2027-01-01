import fs from 'node:fs';
import path from 'node:path';
import { isUtf8 } from 'node:buffer';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const MANIFEST = '.initiative/.initiative-kit-manifest.json';
const PROJECT_PROFILE = '.initiative/PROJECT.md';
const here = path.dirname(fileURLToPath(import.meta.url));

function normalizeText(data) {
  if (data.includes(0) || !isUtf8(data)) return data;
  return data.toString('utf8').replace(/\r\n/g, '\n');
}

function digest(data) {
  return createHash('sha256').update(data).digest('hex');
}

function matchesHash(data, hash) {
  if (!hash) return false;
  const normalized = normalizeText(data);
  if (digest(normalized) === hash) return true;
  // Los manifests v1 anteriores registraban los bytes del checkout que los generó.
  return typeof normalized === 'string'
    && (digest(data) === hash || digest(normalized.replace(/\n/g, '\r\n')) === hash);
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
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch (error) {
    throw new Error(`No se pudo leer ${MANIFEST}. Revisa que sea un archivo JSON válido.`, { cause: error });
  }
  if (parsed?.version !== 1 || !Array.isArray(parsed.files)) {
    throw new Error(`Manifest de instalación inválido: ${MANIFEST}. Revisa su versión y la lista de archivos.`);
  }
  for (const record of parsed.files) {
    if (typeof record?.path !== 'string' || path.posix.isAbsolute(record.path) || record.path.split('/').includes('..') || typeof record.hash !== 'string' || !isManagedPath(record.path)) {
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
  if (!fs.statSync(requested, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`El destino no es un directorio existente: ${requested}. Indica la raíz Git del proyecto.`);
  }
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
  if (!manifest) throw new Error(`Falta ${MANIFEST}. Simula la instalación y aplica el kit con --apply si corresponde.`);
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
    if (relative === PROJECT_PROFILE) continue;
    if (!matchesHash(fs.readFileSync(destination), recorded.get(relative))) issues.push(`Modificado o no administrado: ${relative}`);
  }
  for (const relative of recorded.keys()) {
    if (!files.some((file) => file.relative === relative)) issues.push(`Ya no está en payload: ${relative}`);
  }
  if (issues.length) {
    throw new Error(`Comprobación fallida:\n- ${issues.join('\n- ')}\nRevisa los archivos indicados antes de volver a ejecutar la comprobación.`);
  }
  return files;
}

function inheritanceGuidance(paths) {
  const versionable = paths.filter((relative) => !relative.startsWith('.initiative/state/'));
  return `Esta operación es local y no acredita la herencia en worktrees.
Revisa estas rutas del proyecto y versiónalas en la base elegida con autorización:
- ${[...versionable, MANIFEST, 'AGENTS.md'].join('\n- ')}
Añade manualmente referencias a .initiative/PROTOCOL.md y .initiative/PROJECT.md en AGENTS.md, conservando sus instrucciones existentes.
No versiones .initiative/state/. Cuando las rutas estén en un commit de la base, comprueba la herencia con node install.mjs "<directorio>" --check-worktree [--base <ref>].`;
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
    const hash = digest(normalizeText(content));
    let preserve = false;
    if (fs.existsSync(destination)) {
      const stat = fs.statSync(destination);
      if (!stat.isFile()) conflicts.push(`${source.relative} (no es archivo)`);
      else {
        const current = fs.readFileSync(destination);
        const recorded = old.get(source.relative);
        const unchanged = matchesHash(current, recorded);
        if (source.relative === PROJECT_PROFILE && old.has(source.relative)) preserve = !unchanged;
        else if (digest(normalizeText(current)) !== hash && !unchanged) {
          conflicts.push(`${source.relative} (diferencia existente)`);
        }
      }
    }
    plan.push({ source, destination, content, hash, preserve });
  }
  if (conflicts.length) throw new Error(`Preflight rechazado; no se copió ningún archivo:\n- ${conflicts.join('\n- ')}`);
  if (!write) return `Simulación correcta: se instalarían ${plan.length} archivos en ${root}. No se escribió ningún archivo.`;
  const records = [];
  for (const item of plan) {
    fs.mkdirSync(path.dirname(item.destination), { recursive: true });
    assertNoSymlink(root, item.destination);
    if (!item.preserve) fs.writeFileSync(item.destination, item.content, { flag: 'w' });
    const recorded = old.get(item.source.relative);
    // Si cambió la plantilla, el hash previo sigue siendo la única referencia para el perfil personalizado.
    const hash = item.preserve && !matchesHash(item.content, recorded) ? recorded : item.hash;
    records.push({ path: item.source.relative, hash });
  }
  const manifestPath = path.join(root, MANIFEST);
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
  fs.writeFileSync(manifestPath, `${JSON.stringify({ version: 1, files: records }, null, 2)}\n`);
  return `Instalado ${records.length} archivos en ${root}.\n${inheritanceGuidance(records.map((item) => item.path))}`;
}

function remove(root) {
  const manifest = loadManifest(root);
  if (!manifest) throw new Error('No hay una instalación registrada para retirar.');
  const deletions = [];
  const retained = [];
  for (const item of manifest.files) {
    const destination = path.join(root, ...item.path.split('/'));
    assertNoSymlink(root, destination);
    if (!fs.existsSync(destination)) continue;
    if (!fs.statSync(destination).isFile()) throw new Error(`Preflight rechazado; no se retiró ningún archivo: ${item.path} ya no es archivo.`);
    const unchanged = matchesHash(fs.readFileSync(destination), item.hash);
    if (item.path === PROJECT_PROFILE && !unchanged) retained.push(item.path);
    else if (unchanged) deletions.push(destination);
    else throw new Error(`Preflight rechazado; no se retiró ningún archivo: ${item.path} fue modificado.`);
  }
  for (const file of deletions) fs.unlinkSync(file);
  fs.unlinkSync(path.join(root, MANIFEST));
  return `Retirado. Eliminados: ${deletions.length}; conservados: ${retained.length}${retained.length ? ` (${retained.join(', ')})` : ''}.`;
}

function usage() {
  return `Uso: node install.mjs <directorio> [--apply|--check|--remove]
     node install.mjs <directorio> --check-worktree [--base <ref>]

  (sin flag)        simula la instalación recursiva de payload/; no escribe archivos
  --apply           instala payload/ recursivamente; no sobrescribe diferencias
  --check           comprueba los archivos instalados; permite personalizar .initiative/PROJECT.md
  --check-worktree  comprueba primero la instalación local y después su herencia desde la base (HEAD por defecto)
  --remove          elimina archivos instalados intactos según el manifest propio; conserva PROJECT.md modificado

--apply y --check solo actúan localmente y no acreditan herencia. El instalador no escribe en Git.
El destino debe ser la raíz de un repositorio Git existente. No se siguen symlinks.`;
}

async function checkWorktree(root, ref, localResult) {
  const { checkInheritance } = await import('./payload/.initiative/doctor.mjs').catch((error) => {
    throw new Error(`No se pudo cargar el verificador del kit (payload/.initiative/doctor.mjs). Usa una copia completa del kit.\n${error.message}`);
  });
  const sha = checkInheritance(root, ref);
  return `${localResult}\nHerencia del kit comprobada en ${sha}.`;
}

export function run(args, options = {}) {
  if (args.length === 1 && ['-h', '--help'].includes(args[0])) return usage();
  if (!args[0] || args[0].startsWith('-')) throw new Error(`Indica el directorio de destino.\n${usage()}`);
  const mode = args[1] ?? '--dry-run';
  if (!['--dry-run', '--apply', '--check', '--check-worktree', '--remove'].includes(mode)) {
    throw new Error(`Flag no válido: ${mode}. --base solo se admite después de --check-worktree.\n${usage()}`);
  }
  let ref = 'HEAD';
  if (mode === '--check-worktree' && args.length > 2) {
    if (args[2] !== '--base' || args.length > 4) throw new Error(`Argumentos adicionales no válidos.\n${usage()}`);
    if (!args[3]?.trim() || args[3].startsWith('-')) {
      throw new Error('Indica una referencia Git después de --base, por ejemplo --base main.');
    }
    ref = args[3];
  } else if (args.length > 2) throw new Error(`Argumentos adicionales no válidos. --base solo se admite con --check-worktree.\n${usage()}`);
  const root = projectRoot(args[0]);
  const payload = options.payload ?? path.join(here, 'payload');
  if (mode === '--remove') return remove(root);
  if (!fs.statSync(payload, { throwIfNoEntry: false })?.isDirectory()) {
    throw new Error(`No existe payload/: ${payload}. Usa una copia completa del kit.`);
  }
  if (mode === '--check' || mode === '--check-worktree') {
    const files = check(root, payload);
    const localResult = `Instalación correcta (${files.length} archivos); PROJECT.md puede personalizarse.`;
    if (mode === '--check-worktree') return checkWorktree(root, ref, localResult);
    return `${localResult}\n${inheritanceGuidance(files.map((item) => item.relative))}`;
  }
  return apply(root, payload, mode === '--apply');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { console.log(await run(process.argv.slice(2))); }
  catch (error) { console.error(error.message); process.exitCode = 1; }
}
