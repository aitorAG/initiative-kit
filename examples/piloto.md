---
type: spec
title: Spec - Piloto de registro de iniciativas
description: Ejemplo ficticio de una spec ASDD; no es una solicitud aprobada ni autoriza implementación.
tags: [sdd, spec, ejemplo]
timestamp: 2026-12-25T00:00:00Z
topic: sdd
slug: piloto-registro-iniciativas
status: draft
---

# Spec - Piloto de registro de iniciativas

> **Ejemplo ficticio. No aprobado.** Enseña la forma de una entrada ASDD; no encarga trabajo ni autoriza cambios.

## Problem & why
Un equipo ficticio pierde el contexto de pequeñas iniciativas entre conversaciones y documentos dispersos. Necesita saber qué se propuso, por qué importa y quién debe decidir antes de pedir implementación.

## Cost of not building it
El equipo duplicará propuestas y puede pedir trabajo sobre una idea descartada. El coste esperado del piloto es coordinación, no una interrupción crítica.

## The cheapest alternative
Una plantilla compartida y una revisión semanal cubrirían el registro básico, pero no darían una cola única ni una señal clara de qué entradas están pendientes.

## Goals
- Dar a cada iniciativa ficticia un registro identificable con motivo, alcance y estado.
- Permitir que una persona revise la cola y distinga propuestas pendientes de iniciativas descartadas.

## Non-goals / out of scope
- No implementar el producto descrito por una iniciativa.
- No conectar servicios externos, notificar por correo ni automatizar aprobaciones.
- No convertir una propuesta en una orden de trabajo por registrarla.

## Users & context
En este ejemplo, una persona del equipo propone una mejora y otra revisa la cola antes de decidir si merece una spec real. Los nombres y datos son ficticios.

## What the user can do
Una persona identificada del equipo puede registrar una propuesta con título, motivo y alcance. Una persona revisora puede marcarla como pendiente o descartada. Ninguna acción equivale a aprobar implementación.

## What result they get
La persona obtiene un registro legible con título, motivo, alcance y estado. La referencia aprobada sería una captura del listado revisada por el usuario; todavía no existe porque esta spec es ficticia y no aprobada.

## What it must respect
Según el [protocolo de iniciativa del kit](../payload/.initiative/PROTOCOL.md#de-la-conversación-a-la-entrega), registrar una propuesta no autoriza la ejecución. Incluso una spec aprobada solo habilita la planificación: antes de implementar, deben cumplirse `plan`, `tasks`, `analyze` y las autorizaciones de ejecución o de riesgo que correspondan. El piloto debe poder revisarse sin servicios externos.

## How it proves it
Un revisor comprobará dos registros, uno pendiente y uno descartado, verificando que conservan los campos obligatorios y que ninguno aparece como aprobado. La evidencia sería la salida del gate y una revisión humana; no se afirma que exista en este ejemplo.

## Behaviour
- Main path: la persona registra una propuesta y la cola muestra sus datos y estado pendiente.
- Edge cases: un título vacío o un alcance ausente se rechazan; repetir una propuesta conserva un único registro identificable.
- Error paths: se muestra qué dato falta sin cambiar una propuesta existente.

## Acceptance criteria
- Given una propuesta con título, motivo y alcance, When la persona la registra, Then la cola muestra un registro pendiente con esos tres datos.
- Given una propuesta pendiente, When la persona revisora la descarta, Then el registro muestra `descartada` y no muestra `aprobada`.
- Given una propuesta sin alcance, When intenta registrarla, Then falla indicando el campo ausente y no crea un registro.

## Points to clarify
- **pregunta abierta** - ¿Qué persona o rol puede cambiar una propuesta pendiente a una decisión final?
- **suposición tomada** - El piloto no usa servicios externos. *Base:* el ejemplo enseña ASDD sin credenciales ni integraciones. *Riesgo:* una decisión futura podría requerir controles adicionales.
- **decisión diferida** - La retención y archivado quedan fuera de este ejemplo.
- **área no formulable** - Podrían aparecer métricas cuando haya uso real; aún no hay una pregunta concreta.
