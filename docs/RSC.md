# RSC Harness 5.1.6 en OpenCode

Guía para el primer uso del kit. La versión fijada es `@ericrisco/rsc@5.1.6`, descargada del registro oficial de npm. Su integridad publicada es `sha512-LQ49ymemPk7byZuOqAaPlSOcomzqR8E3hw+cNqWOJLc5kNWvFUpc6BAnpVgwe9AE8986KKMhAmsDNgyDM1jDYw==` y requiere Node `>=18`. El requisito del kit es OpenCode V2 `2.6.7`; no se ha probado la integración completa con OpenCode ni con OpenChamber.

## Qué instala realmente

RSC es un CLI que prepara un harness local para asistentes. No es un agente autónomo, no sustituye OpenCode, no ejecuta por sí solo el plan de desarrollo y no es RSC Brain. El onboarding puede crear `.rsc/skills/<id>/`, archivos de instrucciones o comandos para el target seleccionado, `02-DOCS/`, `.rsc.json` y controles/hooks cuando el plan los selecciona y el target los soporta.

La instalación es por proyecto. `npx` obtiene el paquete temporalmente; no hace falta instalación global. Las skills se comparten desde `.rsc/skills`, y se cargan progresivamente. La wiki local `02-DOCS/wiki/` es la opción predeterminada; Brain es una integración aparte.

## Instalación segura en OpenCode

Trabaja en la raíz del proyecto que se equipa, no en el clon del catálogo. Usa la versión y target explícitos:

```text
npx --yes @ericrisco/rsc@5.1.6 onboard --technical-level technical --project-kind software --goal "<objetivo acordado>" --software-scope small --target opencode
```

Si las respuestas no están acordadas, ejecuta el onboarding interactivo y retransmite las preguntas al usuario; no inventes respuestas. La primera pasada no escribe: muestra el plan y su SHA-256. Cada componente queda como `Selected`, `Deferred` o `Excluded`. Solo después de la aceptación explícita del usuario repite el mismo comando con `--accept-plan <SHA256>`.

Después revisa el diff y ejecuta:

```text
npx --yes @ericrisco/rsc@5.1.6 doctor
```

Recarga OpenCode para que reconozca nuevas skills o instrucciones. Para ASDD, la sintaxis exacta es:

```text
npx --yes @ericrisco/rsc@5.1.6 spec gate [ruta\a\spec.md ...]
```

Sin rutas busca `02-DOCS/wiki/sdd/specs/`. Sale con `0` si las specs pasan y `1` si una falla. El gate comprueba estructura/completitud y algunas claims de estado; no demuestra que la intención sea correcta ni sustituye la revisión humana.

## Límites y autorizaciones

- La spec nativa vive en `02-DOCS/wiki/sdd/specs/<slug>.md` y se enlaza desde `02-DOCS/wiki/index.md`.
- Los estados de la plantilla son `draft`, `clarified` y `planned`. La aprobación se registra explícitamente en el documento; no se inventa `status: approved`.
- El flujo local es `specify`/revisión, `clarify` si aplica, `plan` → `tasks` → `analyze` → `implement` y `verify`/`review` → `ship`. Una spec aprobada no autoriza saltar planificación, análisis, configuración, constitución o controles de riesgo.
- El plan y las tareas son artefactos nativos derivados por Harness; no se crea un workpackage paralelo ni se adivinan paths. Deben tomarse de la salida de las fases `plan` y `tasks` instaladas.
- RSC no sincroniza automáticamente el Brain MCP de este flujo. El protocolo del kit indica consultar Brain antes de planificar y comprobar las fuentes citadas antes de integrar cuando corresponda. Brain se actualiza solo después del merge a `main`, el despliegue confirmado y el cierre del worktree.
- La documentación oficial declara que los guards duros funcionan solo en Claude Code y que OpenCode 2 y Windows tienen menos pruebas reales. En OpenCode/Windows no se promete que cada hook funcione: `doctor`, el diff y los controles nativos son evidencia necesaria.
- RSC no instala modelos, no concede permisos de merge o despliegue y no elimina los costes de proveedores externos.

## Fuentes consultadas

- npm Registry: `https://registry.npmjs.org/@ericrisco/rsc/5.1.6`
- README y CLI del tarball oficial `@ericrisco/rsc@5.1.6`.
- `skills/specify/references/spec-template.md`, `scripts/spec-gate.js` y `scripts/lib/spec-gate.js` del paquete.
- [Protocolo de iniciativa del kit](../payload/.initiative/PROTOCOL.md): flujo de entrega, aprobaciones y reglas de consulta y actualización de Brain.
