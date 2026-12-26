# Initiative Kit

**De una conversación de producto a un cambio verificable.**

Initiative Kit equipa un repositorio Git con perfiles de OpenCode V2, un protocolo de iniciativa y un registro local de coordinación. El flujo está diseñado para conversar y decidir en un Lead de OpenChamber, ejecutar con los controles nativos de RSC Harness y consultar, cuando esté autorizado, el estado desplegado en RSC Brain.

[**Micrositio**](https://aitorAG.github.io/initiative-kit/) · [Inicio rápido](#inicio-rápido) · [Protocolo](payload/.initiative/PROTOCOL.md) · [Guía de RSC](docs/RSC.md) · [Estado de verificación](#estado-de-verificación)

> **Estado del kit:** instalador y registro probados localmente con una omisión en Windows; gate de RSC probado en un caso positivo y otro negativo. El descubrimiento de perfiles en OpenCode y la delegación en OpenChamber siguen pendientes de demostración.

## Inicio rápido

Necesitas Git, Node.js **20 o posterior** y un repositorio Git de destino. Trabaja desde el directorio del kit y sustituye `<raíz-git>` por la ruta de la raíz del destino (repositorio o worktree con `.git` válido). Ejecuta cada línea por separado:

```sh
node install.mjs "<raíz-git>"
node install.mjs "<raíz-git>" --apply
node install.mjs "<raíz-git>" --check
```

1. **Simula.** La primera llamada no escribe. Revisa el destino, [`payload/`](payload/) y cualquier colisión antes de aplicar.
2. **Aplica.** `--apply` copia el contenido del kit y registra los archivos administrados. Revisa el diff y los archivos nuevos del destino.
3. **Comprueba.** `--check` valida los archivos instalados y admite personalizar `.initiative/PROJECT.md`. Completa ese perfil con comandos, responsables y aprobaciones reales del proyecto.

Para retirar el kit, revisa tus personalizaciones y usa la misma revisión con la que lo instalaste:

```sh
node install.mjs "<raíz-git>" --remove
```

`--remove` retira los archivos intactos que quedaron registrados, conserva `.initiative/PROJECT.md` si se personalizó y detiene la retirada ante otros archivos administrados modificados. RSC, OpenChamber y Brain se gestionan por separado. Si una IA instala el kit, dale la raíz Git de destino y pídele que siga [`AGENTS.md`](AGENTS.md).

## Arquitectura

| Componente | Responsabilidad |
| --- | --- |
| [`initiative-pm`](payload/.opencode/agents/initiative-pm.md) · `primary` | Conduce el Lead, mantiene la spec, pide decisiones de producto y sigue la entrega. |
| [`initiative-delivery`](payload/.opencode/agents/initiative-delivery.md) · `primary` | Recibe la spec autorizada en una sesión `ownWork` del mismo worktree, coordina el recorrido de Harness y aporta evidencia. |
| [Seis especialistas](payload/.opencode/agents/) · `subagent` | Arquitectura, seguridad, dominio, UX, QA y operaciones. Asesoran en preguntas delimitadas, en solo lectura; sus recomendaciones no son aprobaciones. |
| [`PROTOCOL.md`](payload/.initiative/PROTOCOL.md) y [`PROJECT.md`](payload/.initiative/PROJECT.md) | Flujo común y configuración verificable del repositorio: responsables, permisos y reglas de puesta en producción. |
| [`control.mjs`](payload/.initiative/control.mjs) | Registro auxiliar por iniciativa: revisiones, referencias de aprobación, bloqueos y estado de preparación. Consulta `node .initiative/control.mjs --help` desde la raíz del destino. |
| [RSC Harness](docs/RSC.md) y [RSC Brain](https://github.com/ericrisco/rsc-brain/blob/main/DOCS.md) | Harness define los artefactos y controles de ejecución. Brain, si está conectado, describe el producto desplegado. |

## Flujo de una iniciativa

1. **Definir en un Lead.** Una iniciativa tiene su propio worktree. El PM identifica problema, alcance y criterios observables con la persona responsable. Para ASDD, mantiene una única spec nativa en `02-DOCS/wiki/sdd/specs/<slug>.md`, enlazada desde `02-DOCS/wiki/index.md`. Para cambios pequeños aplica el recorrido FTD nativo cuando corresponda.
2. **Aprobar la revisión.** El responsable aprueba la revisión exacta. El gate de RSC comprueba la estructura; una respuesta en la entrevista o un gate verde no equivale a aprobación.
3. **Planificar y ejecutar.** Con la spec autorizada y el gate aplicable satisfecho, delivery sigue los controles nativos: `clarify` si aplica, `plan` → `tasks` → `analyze` → `implement` → `verify` / `review` → `ship`. La implementación requiere también el plan aprobado, las tareas preparadas, el análisis resuelto y las autorizaciones aplicables. Las decisiones que cambian el resultado acordado vuelven al PM.
4. **Entregar y cerrar.** Reúne evidencia por criterio, verifica los controles del proyecto, integra a `main` y confirma el despliegue de esa revisión. Conserva referencias duraderas antes de cerrar el worktree. Solo después se actualiza Brain, cuando corresponda y con autorización; un rollback confirmado también se refleja.

Consulta el [protocolo completo](payload/.initiative/PROTOCOL.md) o la [spec ASDD de ejemplo](examples/piloto.md), ficticia y sin aprobación.

## Preparar las integraciones

El instalador copia archivos; no instala RSC ni configura OpenChamber o el MCP de Brain.

1. **RSC Harness.** En el destino, usa [`@ericrisco/rsc@5.1.6` con target `opencode`](docs/RSC.md). Revisa y aprueba el plan de onboarding antes de aplicarlo; después revisa el diff y ejecuta `doctor`. En OpenCode y Windows no se garantiza el funcionamiento de cada hook.
2. **OpenCode V2.** Usa `opencode2 --version` y comprueba que devuelve **2.6.7**. Desde la raíz del destino ejecuta `opencode2 --standalone api get /api/agent`: `data` debe incluir ambos `primary` y los seis `subagent` de la tabla. No sustituyas `opencode2` por `opencode`; el otro binario puede resolver a una versión que rechace `permissions`.
3. **OpenChamber.** Abre el [proyecto](https://docs.openchamber.dev/projects/) con [servidor OpenCode V2](https://docs.openchamber.dev/opencode-server/), [proveedor y modelo autorizados](https://docs.openchamber.dev/providers/) y [Agent Control Tool](https://docs.openchamber.dev/agent-control-tool/) habilitado. Comprueba la versión efectiva del servidor por separado. En un piloto acotado, verifica que puedes elegir `initiative-pm` en **New lead**, que aparecen los especialistas y que `initiative-delivery` admite `ownWork` en ese mismo worktree. Una consulta local al CLI no demuestra esto. Véase la [guía de Leads](https://docs.openchamber.dev/leads/).
4. **RSC Brain (opcional).** Si ya existe un Brain autorizado, configura su endpoint `/mcp` en [OpenChamber](https://docs.openchamber.dev/mcp/) u [OpenCode V2](https://opencode.ai/docs/mcp-servers/) y completa el [consentimiento OAuth](https://github.com/ericrisco/rsc-brain/blob/main/DOCS.md#connect-your-agent) en el navegador, con el alcance de lectura adecuado. Verifica la asociación y una lectura real desde el host que lo usará (`brain_resolve`, `mem_context`). Sin acceso o asociación, declara la limitación; no aprovisiones ni vincules recursos sin permiso explícito.

Cuando el entorno esté comprobado, elige `initiative-pm` al crear el Lead. Mensaje de ejemplo:

> Quiero que las personas puedan corregir el nombre visible de su cuenta. Aclara quién puede hacerlo, qué cambia y cómo verificaremos el resultado. Presenta la spec para aprobar su revisión antes de entregarla y aplica las autorizaciones del proyecto para integrar o desplegar.

## Seguridad y límites

- El instalador valida la raíz Git, rechaza enlaces simbólicos en las rutas administradas y comprueba colisiones antes de copiar. `--check` verifica archivos; no equivale a probar la integración.
- Los perfiles especialistas declaran lectura bajo solicitud y no reciben autoridad para editar, ejecutar ni aprobar. Las reglas del proyecto y las autorizaciones de ejecución, riesgo, merge y despliegue siguen aplicando.
- `control.mjs` comprueba hashes de spec y plan, estados y presencia de referencias; no autentica al aprobador, no verifica el contenido de la evidencia y no sustituye los controles de Harness. El PM mantiene un único escritor por worktree.
- No incluyas credenciales en el chat, archivos de configuración del kit ni comandos. Los borradores y el progreso viven en el worktree. Brain no se sincroniza automáticamente con esos artefactos.

## Estado de verificación

| Estado | Alcance |
| --- | --- |
| **Probado localmente** | `node --test test/*.test.mjs`: 15 pruebas pasadas y 1 omitida por permisos de symlink en Windows. Cubre instalador y registro local. |
| **Probado en smoke** | `node test/rsc-smoke.mjs`: gate de RSC 5.1.6 con spec válida (salida `0`) e inválida (salida `1`), no el flujo completo. El smoke usa `npx`; consulta la [guía de RSC](docs/RSC.md). |
| **Preparado** | Perfiles V2, protocolo, plantilla de proyecto y pasos de configuración y comprobación. |
| **Pendiente** | Descubrimiento con `opencode2`; piloto Lead → `ownWork` y especialistas en OpenChamber; lectura de Brain desde el host autorizado, si se conecta. |

## Publicación del micrositio

El sitio está en [`docs-site/`](docs-site/) y no necesita compilación. Para publicarlo, selecciona **GitHub Actions** como fuente en **Settings → Pages**. El [workflow](.github/workflows/pages.yml) publica el contenido de `docs-site/` desde `main` en GitHub Pages al cambiar el sitio o el workflow, o mediante ejecución manual desde esa rama.
