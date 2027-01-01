import { spawnSync } from 'node:child_process';
import { realpathSync } from 'node:fs';
import path from 'node:path';

const expectedAgents = {
  'initiative-pm': 'primary',
  'initiative-delivery': 'primary',
  'initiative-architecture': 'subagent',
  'initiative-security': 'subagent',
  'initiative-domain': 'subagent',
  'initiative-ux': 'subagent',
  'initiative-qa': 'subagent',
  'initiative-operations': 'subagent',
};

export function validateAgentResponse(stdout, rootRealPath) {
  let response;
  try {
    response = JSON.parse(stdout);
  } catch {
    throw new Error('OpenCode V2 no devolvió JSON válido para /api/agent.');
  }

  const directory = response?.location?.directory;
  if (typeof directory !== 'string' || !path.isAbsolute(directory)) {
    throw new Error('La respuesta de OpenCode V2 no contiene una ubicación absoluta (location.directory).');
  }

  let locationRealPath;
  try {
    locationRealPath = realpathSync.native(directory);
  } catch {
    throw new Error('No se pudo resolver la ubicación devuelta por OpenCode V2.');
  }
  if (locationRealPath !== rootRealPath) {
    throw new Error('La ubicación devuelta por OpenCode V2 no coincide con la raíz de destino.');
  }
  if (!Array.isArray(response.data)) {
    throw new Error('La respuesta de OpenCode V2 no contiene una lista de agentes en data.');
  }

  const agents = new Map(response.data.map((agent) => [agent?.id ?? agent?.name, agent]));
  const problems = [];
  for (const [id, expectedMode] of Object.entries(expectedAgents)) {
    const agent = agents.get(id);
    if (!agent) {
      problems.push(`falta ${id}`);
    } else if (agent.hidden === true) {
      problems.push(`${id} está oculto`);
    } else if (agent.mode !== expectedMode && agent.mode !== 'all') {
      problems.push(`${id} debe tener modo ${expectedMode} o all`);
    }
  }
  if (problems.length > 0) {
    throw new Error(`Perfiles de OpenCode V2: ${problems.join('; ')}.`);
  }
}

// El llamador debe haber confirmado que confía en el proyecto antes de ejecutarlo.
export function checkAgents(root) {
  let cwd;
  try {
    cwd = realpathSync.native(root);
  } catch {
    throw new Error('No se pudo resolver la raíz de destino para comprobar los agentes de OpenCode V2.');
  }

  const windows = process.platform === 'win32';
  const args = windows ? [] : ['--standalone', 'api', 'get', '/api/agent'];
  // Windows necesita cmd.exe para el shim .cmd. El destino solo se pasa como cwd.
  const command = windows ? 'opencode2.cmd --standalone api get /api/agent' : 'opencode2';
  const result = spawnSync(command, args, {
    cwd,
    shell: windows,
    windowsHide: true,
    stdio: ['ignore', 'pipe', 'ignore'],
    encoding: 'utf8',
    maxBuffer: 4 * 1024 * 1024,
    timeout: 15_000,
    killSignal: 'SIGKILL',
  });

  if (result.error?.code === 'ETIMEDOUT') {
    throw new Error('La consulta de agentes de OpenCode V2 no terminó en 15 segundos.');
  }
  if (result.error?.code === 'ENOBUFS') {
    throw new Error('La respuesta de /api/agent superó el límite de 4 MiB.');
  }
  if (result.error || result.status !== 0) {
    throw new Error('Falló la consulta de agentes. Comprueba que opencode2 esté en PATH y pueda cargar el destino.');
  }

  validateAgentResponse(result.stdout, cwd);
}
