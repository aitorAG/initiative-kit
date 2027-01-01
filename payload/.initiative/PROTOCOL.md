# Protocolo de iniciativa

Guía para coordinar producto y entrega con OpenChamber, OpenCode y RSC Harness (`@ericrisco/rsc` 5.1.6). Aplica solo los pasos y las consultas que el cambio necesite. Las autorizaciones y los controles nativos aplicables siguen siendo obligatorios; el kit no impone otro workflow.

## Responsabilidades y fuentes

- **Usuario o responsable autorizado:** decide el comportamiento y aprueba explícitamente la revisión de la spec. Autoriza el plan, la ejecución y los pasos sensibles cuando corresponda según Harness y el proyecto.
- **`initiative-pm`:** conduce una iniciativa por Lead de OpenChamber. Investiga, propone alternativas, pide las decisiones que falten, mantiene la spec y hace seguimiento activo de delivery hasta el cierre.
- **`initiative-delivery`:** sesión `ownWork` del Lead en el mismo worktree. Recibe la spec autorizada, coordina el recorrido nativo, resuelve decisiones técnicas dentro del encargo y devuelve evidencia y bloqueos al Lead.
- **Especialistas:** asesoran en una pregunta delimitada. Sus hallazgos y recomendaciones informan a PM o delivery; no deciden producto, no aprueban gates y no reciben por implicación un encargo de implementación.

Leer `.initiative/PROJECT.md` para localizar el Brain, las reglas del repositorio, responsables y el proceso de integración y despliegue. Brain describe producción; la spec versionada describe el cambio acordado; el plan, las tareas y la evidencia nativos describen la ejecución. `control.mjs` registra la coordinación local: un evento o estado anotado no concede permisos ni reemplaza la aprobación real o los controles de Harness.

## Herencia y comprobación del destino

La base común del proyecto debe versionar el kit, incluidos su manifiesto y sus perfiles, junto con el `AGENTS.md` de la raíz. Este debe contener las referencias literales `.initiative/PROTOCOL.md` y `.initiative/PROJECT.md`. Mantener el estado de iniciativa, los secretos y los datos locales fuera de la base común. Actualizar ramas antiguas solo con autorización. Las comprobaciones no instalan ni hacen commits; no instalar ni hacer commit para resolver un bloqueo sin autorización.

Antes de delegar, el PM comprueba lo siguiente. Delivery repite las comprobaciones antes de trabajar o reanudar:

1. **Comprobación local.** Confirma la ruta exacta del destino, su raíz Git, la base efectiva de partida y la presencia de los archivos requeridos, incluido `.initiative/doctor.mjs`, en la raíz correspondiente. Desde fuera del destino, el kit permite inspeccionarlo con `node install.mjs "<raíz-git>" --check-worktree`; añade `--base <ref>` para indicar otra revisión que `HEAD`. Si falta el doctor, declara el bloqueo desde fuera del destino, sin ejecutar un sustituto ni recurrir a perfiles genéricos.
2. **Comprobación Git.** Desde la raíz verificada, `node .initiative/doctor.mjs --base <ref>` compara el kit local con la revisión base efectiva; sin `--base` usa `HEAD`. Repite la comprobación desde la raíz del worktree de destino con su propio `HEAD` (`node .initiative/doctor.mjs`): los archivos presentes en disco no demuestran por sí solos que la revisión los herede.
3. **Comprobación del host.** Solo tras verificar que la carpeta y su configuración son de confianza, ejecuta allí `node .initiative/doctor.mjs --agents`, que comprueba los perfiles con `opencode2` en modo standalone. Comprueba aparte que el servidor efectivo de OpenChamber es V2, que el Lead usa el perfil previsto y que puede abrir `ownWork` con `initiative-delivery` en ese mismo worktree, con los especialistas requeridos disponibles. Verifica en el entorno correspondiente RSC y los demás prerrequisitos de `.initiative/PROJECT.md`, incluidos por separado los recursos de metodología y las skills; si se necesita Brain, verifica desde el host real el acceso de lectura al Brain del producto.

No ejecutes comandos de preparación ni scripts de una fuente o carpeta no confiable. Si falta una comprobación requerida o falla, registra el bloqueo: el PM no delega y delivery no inicia ni reanuda el trabajo ni delega tareas. No uses perfiles genéricos como alternativa. Estas comprobaciones no sustituyen los controles de paso, el plan ni los permisos.

## De la conversación a la entrega

1. **Abrir la iniciativa.** Identificarla por su slug, Lead, rama y worktree propio. En **Brief**, resumir objetivo, alcance, restricciones y enlace a la spec cuando exista. En **Needs you**, mostrar solo decisiones que requieren al usuario; en **Decisions**, conservar las resoluciones y su motivo; en **Activity**, registrar hitos, bloqueos y evidencia relevante. Mantener estas vistas al día sin convertirlas en otra spec ni otro plan. El PM prepara y sigue el siguiente paso autorizado sin esperar instrucciones de rutina.
2. **Definir y aprobar.** Consultar las fuentes de producción que apliquen y recabar asesoría solo si resuelve una incertidumbre concreta. Para ASDD usar la plantilla nativa en `02-DOCS/wiki/sdd/specs/<slug>.md`, enlazada desde `02-DOCS/wiki/index.md`. Mantener una sola spec versionada, con criterios observables (`AC1`, `AC2`…), límites, casos alternativos y evidencia esperada. Mostrar al usuario la revisión exacta y registrar quién la aprobó, qué revisión y cuándo, con referencia a la aprobación. Una respuesta de entrevista, el silencio o un gate verde no equivalen a aprobación. Para cambios pequeños, usar el recorrido nativo FTD si corresponde, con sus artefactos y controles; no convertirlo en un segundo recorrido en paralelo.
3. **Entregar a delivery.** Con la revisión autorizada, el gate de spec aplicable satisfecho y el destino comprobado, iniciar o reusar `initiative-delivery` como `ownWork` bajo el Lead, en ese worktree. Enviar la ruta y revisión exacta, aprobación, evidencia del gate y de las comprobaciones del destino, criterios, referencias de producción y restricciones del perfil. Delivery contrasta las fuentes antes de planificar y deriva el único plan en Harness. El Lead enlaza los artefactos nativos, sin recrearlos. En ASDD, aclarar lagunas antes de `plan`; seguir con `tasks` y `analyze` antes de `implement`. La autorización de la spec permite pasar a planificación; no delegar ni iniciar implementación hasta que se cumplan también los controles de paso aplicables: plan aprobado, tareas preparadas, análisis resuelto y permisos de ejecución o de riesgo cuando correspondan.
4. **Verificar, integrar y desplegar.** Delivery aporta evidencia por criterio y de los controles nativos de tareas, calidad y revisión aplicables. Antes de integrar, comprobar si cambiaron las fuentes de producción consultadas; reconciliar las diferencias y repetir los controles afectados. Seguir los permisos y procedimientos de merge y despliegue del proyecto. Un `ship` o un PR abierto no demuestran despliegue. La entrega exige criterios y controles satisfechos, merge a `main` y despliegue confirmado de esa revisión. Si queda un criterio necesario sin evidencia, mantenerlo abierto o acordar explícitamente una reducción de alcance en la spec.
5. **Cerrar.** Conservar referencias duraderas a la revisión, decisiones y evidencia de despliegue antes de cerrar el worktree. Actualizar Brain después del cierre, según la regla de producción de abajo. Informar en el Lead del resultado comprobado y de cualquier actualización de Brain pendiente.

## Brief reutilizable para especialistas

> **Iniciativa y contexto:** slug, worktree, fase, ruta y revisión de spec o artefacto nativo. **Pregunta:** una decisión o incertidumbre concreta; qué criterio o comportamiento afecta. **Fuentes:** referencias de producción con revisión, restricciones y evidencia local pertinente. **Encargo:** compara solo las opciones relevantes contra estos criterios: [criterios, límites y riesgo]. **Devuelve:** hallazgo y evidencia, recomendación y motivo, incertidumbres y qué habría que comprobar. No modifiques el alcance, los artefactos ni Brain; devuelve la respuesta al solicitante.

| Especialista | Pregunta útil y criterio de evaluación |
| --- | --- |
| `initiative-architecture` | ¿Qué opción respeta las interfaces, dependencias y decisiones vigentes? Comparar compatibilidad, coste de cambio y reversibilidad. |
| `initiative-security` | ¿Qué permisos, límites de confianza o datos condicionan la propuesta? Identificar controles y evidencia defensiva necesaria. |
| `initiative-ux` | ¿Qué flujo, mensajes y estados permiten completar la tarea? Revisar accesibilidad, comprensión y recuperación ante errores. |
| `initiative-domain` | ¿Qué regla, excepción o término del dominio cambia el resultado? Identificar fuente autorizada y casos que distingan las opciones. |
| `initiative-qa` | ¿Qué ejemplos discriminan éxito, error y regresión? Proponer precondiciones, datos y resultados observables por criterio. |
| `initiative-operations` | ¿Qué dependencias y señales condicionan el despliegue o la reversión? Identificar secuencia, responsables y evidencia operativa. |

## Escalado y vuelta a ejecución

- Delivery resuelve los detalles técnicos compatibles con la spec. Si falta una decisión que cambia comportamiento, alcance o aceptación, o aparece una autorización pendiente, la registra en el artefacto nativo pertinente y la devuelve al Lead. Informar qué se bloquea, qué puede seguir, la revisión y el criterio afectados, evidencia, opciones con impacto y una recomendación razonada.
- El Lead plantea en **Needs you** una pregunta que se pueda responder, con la consecuencia de cada opción. Mientras espera, delivery guarda un punto de reanudación: rama y revisión, decisión pendiente, trabajo hecho, comprobaciones y próximo paso condicionado. Puede seguir solo por tramos independientes ya autorizados. No autoaprobar, elegir un valor por defecto, recurrir a autopilot para resolver producto ni avanzar por silencio o vencimiento. Dejar la sesión en espera segura, sin sondeos repetidos.
- Cuando llega la respuesta, el PM registra la resolución en **Decisions**. Si cambia la spec, modifica la misma y pide aprobación explícita de la nueva revisión. Envía la decisión con referencias a la misma sesión de delivery; delivery relee el estado real, comprueba si el contexto quedó obsoleto y revisa el plan, las tareas y los gates afectados antes de reanudar. Cerrar la pregunta en **Needs you** y actualizar **Activity**.

## Matriz de consulta de Brain

| Capa | Cuándo y para qué | Qué conservar en la iniciativa |
| --- | --- | --- |
| Asociación y contexto (`brain_resolve`, `mem_context`) | Al explorar el producto y al recibir la spec, antes de planificar. Resolver por el remoto del producto, o por `.rsc-brain` si no hay remoto. Si no hay asociación inequívoca, pedir el Brain correcto. | Identidad del Brain, alcance de la consulta y limitaciones. |
| Mapa, fijados y correcciones (`mem_context`) | Localizar áreas relevantes y revisar restricciones destacadas o correcciones de personas. Si una página y una corrección chocan, comprobar fuentes y escalar la interpretación si afecta al producto. | Restricciones confirmadas y discrepancias pendientes con sus referencias. |
| Wiki canónica de producción (`mem_search`, `brain_page`) | Buscar páginas de comportamiento, dominio, arquitectura y restricciones; abrir y leer las fuentes relevantes. Volver ante lagunas, contradicciones o reanudación con posible desactualización. Antes de integrar, comprobar las revisiones ya citadas. | Referencias y revisiones en spec o plan; restricciones pertinentes en cada brief, sin recuperar todo Brain por tarea. |
| Memoria o journal de Brain | Consultar de forma dirigida solo si ayuda a localizar decisiones o evidencia de producción. Corroborar los hallazgos con la fuente canónica. | Citar evidencia confirmada; un hallazgo sin corroborar no se convierte en requisito. |
| Trabajo provisional (worktree y Lead) | Leer la spec, artefactos nativos y decisiones de la iniciativa para saber qué cambia respecto a producción. | Borradores, hipótesis, preguntas y progreso quedan aquí, fuera de Brain. |

Si Brain no está disponible, declarar qué no se pudo consultar. Si el dato faltante condiciona el cambio, escalarlo al Lead antes de avanzar en el tramo afectado. Una diferencia intencional aprobada entre producción y la spec es el cambio a construir.

Con iniciativas simultáneas, mantener un Lead y un worktree por iniciativa; evitar edición concurrente del mismo artefacto dentro de un worktree. Coordinar cambios solapados y dependencias entre Leads antes de integrar. Un despliegue ajeno puede cambiar la base: contrastar con producción y `main`, reconciliar y volver a comprobar; si cambia el contrato, escalar al usuario. No usar Brain para comunicar borradores entre iniciativas.

### Actualización solo de producción

**Merge a `main` → despliegue confirmado → cierre del worktree → Brain.** Publicar únicamente el estado efectivamente desplegado, las decisiones relevantes y las referencias a revisión y evidencia. Si hubo despliegues posteriores o cambió la revisión de la página, reconciliar con el estado vigente antes de escribir. Comprobar que quedó aplicado; una propuesta pendiente no actualiza la wiki. Si faltan permisos o falla la escritura, informar que Brain queda desactualizado y conservar el material para el responsable o para reintentar; no repetir el despliegue. Un rollback confirmado también debe reflejarse con el estado de producción resultante y su evidencia.

## Casos de aceptación

| Dado | Cuando | Entonces |
| --- | --- | --- |
| La spec pasa su gate, pero el usuario solo respondió una pregunta. | Se intenta pasar a delivery. | No se entrega como spec autorizada; el Lead pide aprobación de esa revisión. |
| Hay spec autorizada y el análisis aún está pendiente. | Delivery propone repartir implementación. | Espera a que se satisfagan los controles de paso aplicables. |
| Hay una decisión de producto abierta y una tarea independiente autorizada. | Delivery escala al Lead. | La decisión y su impacto aparecen en **Needs you**; solo el tramo independiente puede continuar. La misma sesión puede reanudar el resto tras la respuesta y los controles afectados. |
| Otra iniciativa despliega cambios en una fuente citada. | Delivery se prepara para integrar. | Revisa la nueva base, adapta y comprueba lo afectado; si cambia el resultado acordado, vuelve al Lead. |
| La revisión está mergeada, pero el despliegue no se ha confirmado. | Se revisa el cierre. | No se declara la entrega completada ni se actualiza Brain con ese cambio. |
| El despliegue quedó confirmado, pero la propuesta de Brain sigue pendiente. | El Lead informa el resultado. | Distingue la entrega de la actualización pendiente de Brain y conserva la evidencia para retomarla. |

## Registro local con `control.mjs`

Ejecutar desde la raíz del worktree de la iniciativa. `node .initiative/control.mjs --help` muestra la interfaz. Mantener un único escritor del registro por worktree: el PM en el Lead. Delivery y los especialistas pueden consultar el estado y remitir al Lead las referencias que deban anotarse. Si hay contención, esperar a que termine la operación activa; para un lock confirmado como obsoleto, seguir `--help`.

| Orden | Comando | Quién y cuándo |
| --- | --- | --- |
| 1 | `node .initiative/control.mjs init <slug>` | PM, cuando exista la spec nativa. Crea `.initiative/state/<slug>.json` sin sobrescribir un registro previo. |
| 2 | `node .initiative/control.mjs approve-spec <slug> "<referencia-humana>"` | PM, después de que el responsable haya aprobado explícitamente la revisión vigente. La referencia identifica esa aprobación real. |
| 3 | `node .initiative/control.mjs approve-plan <slug> "<ruta-relativa-plan>" "<referencia-humana>"` | PM, con aprobación vigente de la spec y después de recibir la aprobación real del plan nativo. Usar una ruta relativa al worktree con `/`. |
| 4 | `node .initiative/control.mjs ready <slug> "<referencia-tareas>" "<evidencia-analyze>"` | PM, cuando delivery confirme que las tareas están preparadas y `analyze` está resuelto, con ambas aprobaciones vigentes y sin bloqueo. |
| 5 | `node .initiative/control.mjs check <slug>` | Delivery, antes de iniciar o delegar implementación. Verifica vigencia de spec y plan, registro de aprobaciones, tareas, `analyze`, `ready` y ausencia de bloqueo. Aplicar además los controles y permisos nativos del proyecto. |
| Consulta | `node .initiative/control.mjs status <slug>` | PM o delivery, para leer el registro y saber si la spec sigue vigente. Usar `check` para comprobar el conjunto de condiciones de paso. |

**Bloqueo y reanudación.** El PM ejecuta `node .initiative/control.mjs block <slug> "<pregunta-AC-y-contexto>"` al recibir una decisión bloqueante; no se puede sobrescribir el bloqueo abierto ni registrar aprobaciones mientras siga abierto. Tras resolverlo, o para registrar una revisión de spec, el PM ejecuta `node .initiative/control.mjs resume <slug> "<resolución-humana>" "<referencia>"`. Todo `resume` invalida `ready`: delivery revisa lo afectado y el PM vuelve a registrar `ready` con tareas y evidencia de `analyze` vigentes; delivery repite `check`.

**Cambios y límites.** El hash cubre el archivo completo de la spec, incluidos los metadatos. Si cambia, `resume` vincula la nueva revisión y elimina ambas aprobaciones registradas, así como las referencias de tareas y `analyze`. Volver a aprobar la spec y el plan con respaldo humano real y repetir los pasos afectados. Si cambia solo el plan, hay que volver a aprobarlo y registrar de nuevo `ready` con la evidencia vigente. `control.mjs` comprueba hashes, estados y presencia de referencias declaradas: no autentica al aprobador, no verifica el contenido de la evidencia, no concede permisos ni sustituye ningún control nativo de RSC.

`ready` y `check` requieren un `HEAD` válido y comprueban condiciones del registro de ejecución. Son distintos de las comprobaciones local, Git y del host descritas arriba: no prueban que OpenChamber cargue los perfiles ni que pueda abrir una sesión `ownWork`.
