# Instrucciones para la IA instaladora

Este archivo guía la adopción del kit en otro repositorio. Empieza por [`README.md`](README.md); usa [`docs/RSC.md`](docs/RSC.md) para RSC y [`.initiative/PROTOCOL.md`](payload/.initiative/PROTOCOL.md) como referencia del flujo de una iniciativa.

## 1. Inspecciona antes de modificar

- Identifica la raíz Git de destino y comprueba que es el repositorio que el usuario quiere preparar. Lee sus instrucciones (`AGENTS.md` y equivalentes), el estado Git y las reglas de rama, worktrees y aprobaciones. Revisa la configuración efectiva de OpenCode/OpenChamber y qué instalación de RSC, perfiles, MCP o archivos `.initiative/` existen ya. Evita mostrar datos privados de la configuración.
- Comprueba Git, Node.js 20 o posterior y `opencode2 --version` (debe indicar **2.6.7**). Usa únicamente `opencode2` para las comprobaciones locales de OpenCode; otro binario puede rechazar `permissions`. Consulta [`docs/RSC.md`](docs/RSC.md) para la adopción de RSC `@ericrisco/rsc@5.1.6`; el requisito de OpenCode del kit es V2. Verifica aparte que el servidor efectivo de OpenChamber sea V2 y exponga las funciones requeridas. La versión local no demuestra que el Lead, `ownWork` o MCP funcionen en OpenChamber.
- Desde el kit ejecuta `node install.mjs "<raíz-git>"` sin opciones. Revisa su salida y las rutas de destino. Antes de cambiar nada, identifica requisitos ausentes y choques con archivos, perfiles, configuración o normas existentes; conserva el trabajo del usuario. Si un conflicto requiere decidir qué reemplazar o cambiar de alcance, presenta las opciones y espera esa decisión.
- En destinos con instalaciones anteriores, actualiza desde la misma revisión del kit que usarás para las comprobaciones. Revisa las colisiones y los archivos nuevos antes de aplicar cambios.

## 2. Aplica y prepara el entorno autorizado

- Si el destino es inequívoco, la simulación es satisfactoria y la instalación está autorizada, usa `node install.mjs "<raíz-git>" --apply`. Completa `.initiative/PROJECT.md` con datos confirmados por las fuentes del proyecto o por el usuario. Marca lo desconocido como pendiente; no inventes comandos, permisos o evidencias de despliegue.
- Solo con permiso, incorpora al `AGENTS.md` de la raíz del destino un bloque como este, conservando las instrucciones existentes:

  ```md
  ## Antes de delegar una iniciativa

  Lee `.initiative/PROTOCOL.md` y `.initiative/PROJECT.md` por esas rutas literales,
  desde la raíz del worktree de la iniciativa. Si falta alguno, detente e informa
  de la ruta faltante antes de delegar.
  ```

- El instalador copia `payload/`. Prepara RSC por separado según [`docs/RSC.md`](docs/RSC.md). Para OpenChamber, usa su documentación de [instalación](https://docs.openchamber.dev/install/), [servidor OpenCode](https://docs.openchamber.dev/opencode-server/), [proveedores y agentes](https://docs.openchamber.dev/providers/) y [Agent Control Tool](https://docs.openchamber.dev/agent-control-tool/). Conserva la configuración ajena al kit y utiliza los modelos aprobados en el destino.
- Configura Brain solo si está autorizado: identifica la instancia y el Brain del producto, comprueba el alcance y sigue las guías oficiales enlazadas en el README. En OpenChamber, verifica el servidor en **Settings → MCP**; si lo configuras desde OpenCode V2, sigue su documentación MCP. Pide al usuario que complete el consentimiento OAuth en el navegador con acceso de lectura al Brain correcto. Nunca aprovisiones una instancia o un Brain, ni asocies un repositorio o crees un `.rsc-brain`, sin permiso explícito. Si no hay asociación, solicita que indiquen cuál corresponde. No pidas ni copies secretos en el chat, la configuración o los comandos.
- Si Brain está conectado, confirma la resolución del producto y haz una lectura de prueba desde el host que lo utilizará (por ejemplo, `brain_resolve` y `mem_context`). Si no está disponible, indícalo. Brain describe producción; mantén el trabajo en curso y sus artefactos en el worktree. El onboarding no requiere escritura en Brain.

## 3. Comprueba la instalación y prepara la base

- Ejecuta `node install.mjs "<raíz-git>" --check` desde el kit. Comprueba la instalación local y admite personalizar `PROJECT.md`; no comprueba la herencia en otro worktree.
- Revisa estado Git, diff y archivos nuevos. Versiona solo con autorización y por rutas explícitas: `.initiative/PROJECT.md`, `.initiative/PROTOCOL.md`, `.initiative/control.mjs`, `.initiative/doctor.mjs`, `.initiative/agents-check.mjs`, `.initiative/.initiative-kit-manifest.json`, los ocho `.opencode/agents/initiative-*.md` y `AGENTS.md`. Incluye solo las skills, la metodología y la configuración necesarias tras revisarlas. Excluye secretos y estado por iniciativa. Evita `git add .` y los commits automáticos.
- Antes de crear un worktree, exige que los archivos estén en un commit efectivo de la base elegida y que ese commit esté disponible en el remoto si se va a clonar. Desde el kit, ejecuta `node install.mjs "<raíz-git>" --check-worktree [--base <ref>]` para contrastar los archivos con el commit. Tras crear el worktree, ejecuta `node .initiative/doctor.mjs [--base <ref>]` desde su raíz (`HEAD` por defecto). Los corchetes indican un argumento opcional. `ready` y `check` de `control.mjs` requieren un `HEAD` Git con los archivos del kit íntegros; no validan el host.

## 4. Valida las integraciones y entrega

- Desde la raíz del destino, y solo si confías en su configuración, ejecuta `node .initiative/doctor.mjs --agents`. Usa `opencode2` para comprobar ambos perfiles `primary` y los seis subagentes del README; no prueba OpenChamber.
- En OpenChamber, comprueba que `initiative-pm` se puede seleccionar al crear un Lead, que están disponibles los perfiles especialistas y que se puede usar `initiative-delivery` en una sesión `ownWork` del mismo worktree. Usa una comprobación autorizada y acotada, sin implementar ni desplegar una iniciativa real. Ejecuta por separado el `doctor` de RSC y comprueba los recursos externos requeridos, incluido Brain si se configuró.
- Para validar el propio kit, ejecuta `node --test test/*.test.mjs` y, si están cubiertos sus requisitos, el smoke opcional `node test/rsc-smoke.mjs` desde la carpeta del kit.
- Informa del destino y del resultado de cada comprobación: **preparado** cuando se copiaron archivos o se dejó configuración, **probado** cuando se ejecutó y se observó el resultado, y **pendiente** cuando falta acceso, consentimiento, una dependencia o una prueba. Indica cómo iniciar el Lead, qué revisar en `.initiative/PROJECT.md` y cómo retirar el kit con `--remove`. No presentes una simulación o inspección de archivos como prueba de la integración.
