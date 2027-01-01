#!/usr/bin/env node
import { createHash } from 'node:crypto';
import { lstat, mkdir, open, readFile, realpath, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { checkInheritance } from './doctor.mjs';

const root = await realpath(process.cwd());
const slugPattern = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const help = `Uso: node .initiative/control.mjs <acción> <slug> [args]

Acciones:
  init <slug>
      Vincula la spec nativa y crea .initiative/state/<slug>.json sin sobrescribir.
  approve-spec <slug> <referencia-humana>
      Registra referencia declarada y hash SHA-256 de la spec actual.
  approve-plan <slug> <ruta-relativa-plan> <referencia-humana>
      Registra referencia declarada, ruta y hash SHA-256 del plan. Requiere spec aprobada.
  ready <slug> <referencia-tareas> <evidencia-analyze>
      Registra tareas y analyze después de ambas aprobaciones y verifica la herencia del kit.
  block <slug> <pregunta-AC-y-contexto>
      Registra una pregunta abierta. No permite pisar un bloqueo existente.
  resume <slug> <resolución-humana> <referencia>
      Resuelve un bloqueo o registra una revisión de spec. Invalida ready.
  status <slug>
      Imprime el registro y el estado de vigencia de la spec.
  check <slug>
      Verifica la herencia del kit, aprobaciones, hashes, tareas/analyze y ausencia de bloqueo.
  --help
      Muestra esta ayuda (exit 0).

La spec está en 02-DOCS/wiki/sdd/specs/<slug>.md. El registro auxiliar declara evidencia;
no autentica personas, no autoaprueba, no concede permisos y no sustituye RSC.
La comprobación de herencia requiere un kit íntegro versionado en HEAD: verifica los archivos
del kit, el manifiesto y las referencias de AGENTS.md. No comprueba el host de ejecución.
El lock exclusivo vive junto al estado como <slug>.json.lock. Si el proceso muere dejando
un lock obsoleto, comprueba que no haya un controlador activo para esa iniciativa y elimina
manualmente solo ese archivo lock; después vuelve a ejecutar el comando.`;

function fail(message) {
  throw new Error(message);
}

function validateSlug(slug) {
  if (!slugPattern.test(slug ?? '')) fail('Slug inválido; use minúsculas, números y guiones.');
}

function assertInside(candidate, label) {
  const relative = path.relative(root, candidate);
  if (relative === '..' || relative.startsWith(`..${path.sep}`) || path.isAbsolute(relative)) {
    fail(`${label} sale de la raíz del repositorio.`);
  }
}

async function checkedPath(candidate, label, mustExist = true) {
  const resolved = path.resolve(candidate);
  assertInside(resolved, label);
  let cursor = root;
  const segments = path.relative(root, resolved).split(path.sep).filter(Boolean);
  for (const segment of segments) {
    cursor = path.join(cursor, segment);
    try {
      const info = await lstat(cursor);
      if (info.isSymbolicLink()) {
        const target = await realpath(cursor);
        assertInside(target, label);
      }
    } catch (error) {
      if (error.code !== 'ENOENT' || mustExist) throw error;
      break;
    }
  }
  if (mustExist) assertInside(await realpath(resolved), label);
  return resolved;
}

function safeRelative(value, label) {
  if (!value || path.isAbsolute(value) || value.includes('\\')) fail(`${label} debe ser una ruta relativa dentro del repositorio.`);
  const resolved = path.resolve(root, value);
  assertInside(resolved, label);
  return resolved;
}

async function hashFile(file, label) {
  const safe = await checkedPath(file, label);
  return createHash('sha256').update(await readFile(safe)).digest('hex');
}

function nonempty(value, label) {
  const text = value.trim();
  if (!text) fail(`${label} no puede estar vacío.`);
  return text;
}

function append(state, type, data) {
  state.history.push({ at: new Date().toISOString(), type, ...data });
}

async function atomicSave(file, state) {
  const temporary = `${file}.${process.pid}.tmp`;
  const handle = await open(temporary, 'wx');
  try {
    await handle.writeFile(`${JSON.stringify(state, null, 2)}\n`);
    await handle.close();
    await rename(temporary, file);
  } catch (error) {
    await handle.close().catch((closeError) => {
      if (closeError.code !== 'EBADF') throw closeError;
    });
    await rm(temporary, { force: true });
    throw error;
  }
}

async function withLock(lockPath, operation) {
  const handle = await open(lockPath, 'wx').catch((error) => {
    if (error.code === 'EEXIST') fail(`Iniciativa ocupada por lock: ${path.relative(root, lockPath)}. Si es obsoleto, sigue las instrucciones de --help.`);
    throw error;
  });
  try {
    return await operation();
  } finally {
    await handle.close();
    await rm(lockPath, { force: true });
  }
}

async function main(args) {
  if (args.length === 1 && (args[0] === '--help' || args[0] === '-h')) {
    console.log(help);
    return;
  }
  const [action, slug, ...rest] = args;
  if (!action || !slug) fail(help);
  validateSlug(slug);
  const statePath = path.join(root, '.initiative', 'state', `${slug}.json`);
  const lockPath = `${statePath}.lock`;
  const specPath = path.join(root, '02-DOCS', 'wiki', 'sdd', 'specs', `${slug}.md`);

  await checkedPath(path.dirname(statePath), 'Directorio de estado', false);
  if (action === 'init') {
    if (rest.length) fail('init no acepta argumentos adicionales.');
    const specHash = await hashFile(specPath, 'Spec');
    await mkdir(path.dirname(statePath), { recursive: true });
    await checkedPath(path.dirname(statePath), 'Directorio de estado');
    return withLock(lockPath, async () => {
      const state = {
        slug,
        spec: path.relative(root, specPath).split(path.sep).join('/'),
        specHash,
        approvals: {},
        tasks: null,
        analyze: null,
        ready: false,
        block: null,
        history: [{ at: new Date().toISOString(), type: 'init', specHash }],
      };
      const handle = await open(statePath, 'wx');
      try { await handle.writeFile(`${JSON.stringify(state, null, 2)}\n`); }
      finally { await handle.close(); }
      console.log(`Iniciativa inicializada: ${slug}`);
    });
  }

  return withLock(lockPath, async () => {
    await checkedPath(statePath, 'Registro de estado');
    const state = JSON.parse(await readFile(statePath, 'utf8'));
    if (state.slug !== slug) fail('El registro no coincide con el slug solicitado.');
    const currentHash = await hashFile(specPath, 'Spec').catch((error) => {
      if (error.code === 'ENOENT') return null;
      throw error;
    });
    const specCurrent = currentHash !== null && currentHash === state.specHash;
    const requireSpecCurrent = () => {
      if (!specCurrent) fail('La spec cambió o no existe; ejecute resume con la resolución humana correspondiente.');
    };

    if (action === 'approve-spec') {
      if (!rest.length) fail('Uso: approve-spec <slug> <referencia-humana>');
      requireSpecCurrent();
      if (state.block) fail('No se puede aprobar durante un bloqueo; resuélvalo primero.');
      state.approvals.spec = { reference: nonempty(rest.join(' '), 'Referencia humana'), hash: currentHash };
      append(state, 'approve-spec', state.approvals.spec);
    } else if (action === 'approve-plan') {
      if (rest.length < 2) fail('Uso: approve-plan <slug> <ruta-relativa-plan> <referencia-humana>');
      requireSpecCurrent();
      if (state.block) fail('No se puede aprobar durante un bloqueo; resuélvalo primero.');
      if (!state.approvals.spec || state.approvals.spec.hash !== currentHash) fail('approve-plan requiere spec aprobada vigente.');
      const planPath = safeRelative(rest[0], 'Plan');
      const planHash = await hashFile(planPath, 'Plan');
      const reference = nonempty(rest.slice(1).join(' '), 'Referencia humana');
      const previous = state.approvals.plan;
      if (previous && (previous.path !== rest[0] || previous.hash !== planHash)) {
        state.tasks = null;
        state.analyze = null;
        state.ready = false;
      }
      state.approvals.plan = { path: path.relative(root, planPath).split(path.sep).join('/'), reference, hash: planHash };
      append(state, 'approve-plan', state.approvals.plan);
    } else if (action === 'ready') {
      if (rest.length !== 2) fail('Uso: ready <slug> <referencia-tareas> <evidencia-analyze>');
      requireSpecCurrent();
      if (state.block) fail('No se puede marcar ready durante un bloqueo.');
      if (!state.approvals.spec || !state.approvals.plan) fail('ready requiere aprobaciones de spec y plan.');
      if (await hashFile(safeRelative(state.approvals.plan.path, 'Plan'), 'Plan') !== state.approvals.plan.hash) fail('El plan aprobado cambió; vuelva a aprobarlo.');
      const tasks = nonempty(rest[0], 'Referencia de tareas');
      const analyze = nonempty(rest[1], 'Evidencia de analyze');
      checkInheritance(root);
      state.tasks = tasks;
      state.analyze = analyze;
      state.ready = true;
      append(state, 'ready', { tasks: state.tasks, analyze: state.analyze });
    } else if (action === 'block') {
      if (!rest.length) fail('Uso: block <slug> <pregunta-AC-y-contexto>');
      if (state.block) fail('Ya existe un bloqueo; resuélvalo con resume antes de registrar otra pregunta.');
      state.block = nonempty(rest.join(' '), 'Pregunta de bloqueo');
      state.ready = false;
      append(state, 'block', { question: state.block });
    } else if (action === 'resume') {
      if (rest.length < 2) fail('Uso: resume <slug> <resolución-humana> <referencia>');
      if (currentHash === null) fail('No se puede resumir: la spec no existe.');
      const resolution = nonempty(rest.slice(0, -1).join(' '), 'Resolución humana');
      const reference = nonempty(rest.at(-1), 'Referencia');
      const changed = currentHash !== state.specHash;
      if (changed) {
        state.specHash = currentHash;
        state.approvals = {};
        state.tasks = null;
        state.analyze = null;
      }
      state.block = null;
      state.ready = false;
      append(state, 'resume', { resolution, reference, specChanged: changed, specHash: currentHash });
    } else if (action === 'status') {
      if (rest.length) fail('status no acepta argumentos adicionales.');
      console.log(JSON.stringify({ ...state, specCurrent }, null, 2));
      return;
    } else if (action === 'check') {
      if (rest.length) fail('check no acepta argumentos adicionales.');
      requireSpecCurrent();
      if (state.block) fail(`Iniciativa bloqueada: ${state.block}`);
      if (!state.approvals.spec || state.approvals.spec.hash !== currentHash) fail('Falta aprobación vigente de spec.');
      if (!state.approvals.plan) fail('Falta aprobación de plan.');
      if (await hashFile(safeRelative(state.approvals.plan.path, 'Plan'), 'Plan') !== state.approvals.plan.hash) fail('El plan aprobado cambió.');
      if (!state.tasks || !state.analyze || !state.ready) fail('Faltan tareas o evidencia de analyze; ready no está satisfecho.');
      checkInheritance(root);
      console.log('OK: aprobaciones, plan, tareas y analyze registrados; sin bloqueo ni deriva.');
      return;
    } else fail(`Acción desconocida: ${action}.\n${help}`);

    await atomicSave(statePath, state);
    console.log(`Registrado: ${action} (${slug})`);
  });
}

main(process.argv.slice(2)).catch((error) => {
  console.error(`Error: ${error.message}`);
  process.exitCode = 1;
});
