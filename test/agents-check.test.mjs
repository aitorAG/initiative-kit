import test from 'node:test';
import assert from 'node:assert/strict';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { validateAgentResponse } from '../payload/.initiative/agents-check.mjs';

const root = realpathSync.native(fileURLToPath(new URL('..', import.meta.url)));
const otherRoot = fileURLToPath(new URL('.', import.meta.url));

function fixture() {
  return {
    location: { directory: root },
    data: [
      { id: 'initiative-pm', name: 'PM', mode: 'primary' },
      { name: 'initiative-delivery', mode: 'primary' },
      { id: 'initiative-architecture', mode: 'subagent' },
      { id: 'initiative-security', mode: 'subagent' },
      { id: 'initiative-domain', mode: 'subagent' },
      { id: 'initiative-ux', mode: 'subagent' },
      { id: 'initiative-qa', mode: 'subagent' },
      { id: 'initiative-operations', mode: 'subagent' },
      { id: 'build', mode: 'primary' },
    ],
  };
}

function validate(response) {
  validateAgentResponse(JSON.stringify(response), root);
}

test('acepta los ocho perfiles por id o name y admite perfiles adicionales', () => {
  assert.doesNotThrow(() => validate(fixture()));
});

test('acepta el modo all en los perfiles primarios y especialistas', () => {
  const response = fixture();
  for (const agent of response.data) agent.mode = 'all';
  assert.doesNotThrow(() => validate(response));
});

test('rechaza una lista vacía, incompleta o ausente', () => {
  const response = fixture();
  assert.throws(() => validate({ ...response, data: [] }), /falta initiative-pm.*falta initiative-operations/);
  response.data = response.data.filter((agent) => agent.id !== 'initiative-qa');
  assert.throws(() => validate(response), /falta initiative-qa/);
  assert.throws(() => validate({ location: response.location }), /lista de agentes en data/);
});

test('rechaza una ubicación ausente, relativa o de otro directorio', () => {
  const response = fixture();
  assert.throws(() => validate({ data: response.data }), /location.directory/);
  response.location.directory = '.';
  assert.throws(() => validate(response), /ubicación absoluta/);
  response.location.directory = otherRoot;
  assert.throws(() => validate(response), /no coincide con la raíz/);
});

test('rechaza modos incompatibles y perfiles ocultos', () => {
  const response = fixture();
  response.data.find((agent) => agent.id === 'initiative-pm').mode = 'subagent';
  response.data.find((agent) => agent.id === 'initiative-qa').mode = 'primary';
  response.data.find((agent) => agent.id === 'initiative-ux').hidden = true;
  assert.throws(() => validate(response), {
    message: /initiative-pm debe tener modo primary.*initiative-ux está oculto.*initiative-qa debe tener modo subagent/,
  });
});

test('los diagnósticos no reproducen la salida ni los valores inesperados', () => {
  assert.throws(() => validateAgentResponse('secreto-ficticio', root), {
    message: 'OpenCode V2 no devolvió JSON válido para /api/agent.',
  });
  const response = fixture();
  response.data[0].mode = 'secreto-ficticio';
  assert.throws(() => validate(response), {
    message: 'Perfiles de OpenCode V2: initiative-pm debe tener modo primary o all.',
  });
});
