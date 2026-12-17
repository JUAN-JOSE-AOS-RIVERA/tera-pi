# Epictenes — Documento de visión y alcance (v1.0)

17 de diciembre de 2026 (v0.1: 11 de octubre de 2026) · Juanjo

## Resumen

Epictenes es un asistente de bienestar emocional por voz, en manos libres, para personas que atraviesan una etapa de estrés o ánimo bajo. En cada sesión la persona habla con el asistente, se lleva dos o tres pautas concretas para practicar hasta la siguiente y termina con un breve ejercicio de respiración guiada. Al despedirse, el asistente puede sugerir una meditación guiada en YouTube como opción. El asistente recuerda las sesiones anteriores, revisa cómo fueron las pautas y mide la evolución con cuestionarios breves y validados. Cuando la persona está receptiva, introduce ideas del estoicismo como herramienta práctica.

Epictenes **no es un psicólogo ni diagnostica**: acompaña, mide la evolución y deriva a un profesional cuando hace falta.

## Problema y usuario principal

El usuario principal es un adulto que en este momento se siente decaído o inestable: estrés sostenido, ansiedad o síntomas depresivos de **leves a moderados**. No sabe cómo calmar la mente por su cuenta y necesita algo accesible en el momento, sin listas de espera ni coste de una consulta.

**Qué debería conseguir tras cada sesión:**

- Sentirse más tranquilo y animado que al empezar.
- Llevarse unas pautas claras y realistas para los próximos días.
- Notar, sesión a sesión, que su estado mejora y poder verlo.

**Fuera del público objetivo (se le deriva, no se le atiende):**

- Menores de 18 años.
- Personas con síntomas graves, ideas de hacerse daño o en crisis. El asistente activa el protocolo de crisis y da recursos (en España, el 024 y el 112).
- Personas con un trastorno diagnosticado que buscan sustituir su tratamiento.

## Propuesta de valor y posicionamiento

Epictenes se presenta como **asistente de bienestar emocional y meditación**, nunca como psicólogo ni terapeuta. En España "psicólogo" es una profesión regulada, y una app que diagnostica pasa a ser un producto sanitario bajo el Reglamento (UE) 2017/745, con certificación CE obligatoria.

La marca queda unificada como **Epictenes** (los dominios de infraestructura siguen siendo `tera-pi.pygmalion.cloud` y `api.tera-pi.pygmalion.cloud`), y toda la interfaz, `DESIGN.md` y el prompt del agente mantienen un lenguaje estrictamente no clínico de bienestar (eliminando referencias como `"voice therapist"`, `"psicólogo"` o `"terapeuta"`).

Lo que lo diferencia:

- **Voz en manos libres**: hablar es más natural que escribir cuando uno está mal.
- **Continuidad**: recuerda qué se habló y qué pautas se acordaron.
- **Progreso visible**: cuestionarios breves que muestran la evolución.
- **Estoicismo dosificado**: ideas prácticas (distinguir lo que depende de uno, por ejemplo) solo cuando la persona está estable y receptiva, nunca en un momento de malestar agudo.

## Ciclo de una sesión

```mermaid
flowchart LR
    A[Check-in<br/>ánimo 1-10 · revisa pautas] --> B[Conversación<br/>cómo está hoy]
    B --> C[Pautas<br/>2 o 3 tareas]
    C --> D[Respiración guiada<br/>unos segundos]
    D --> E[Cierre<br/>ánimo final y despedida]
    E --> F[Entre sesiones<br/>practica las pautas]
    E -.-> G[Meditación en YouTube<br/>consejo opcional]
    F -->|siguiente sesión| A
    A -.->|señal de riesgo| X[Protocolo de crisis<br/>024 / 112]
    B -.->|señal de riesgo| X
    style X fill:#fde8e8,stroke:#d33
    style C stroke:#2563eb,stroke-width:2px
```

Cada sesión sigue cinco pasos dentro de una sola conversación por voz, y las pautas unen una sesión con la siguiente. Tras acordar las pautas, el asistente guía una respiración de unos segundos y, justo después, hace el cierre. En el cierre mide el ánimo final y, como consejo opcional, sugiere una meditación guiada de YouTube de una lista revisada, elegida según el ánimo del check-in. Si en el check-in o en la conversación aparece una señal de riesgo, se para todo y se activa el protocolo de crisis.

## Seguimiento del progreso (en lugar de diagnóstico)

Epictenes **mide la evolución, no diagnostica**. Se usan escalas autoaplicadas y validadas, que el asistente lee en voz alta y la persona responde hablando. Las puntuaciones sirven para ver tendencias y para decidir cuándo derivar, nunca para poner una etiqueta clínica.

| Instrumento | Qué mide | Ítems / rango | Frecuencia propuesta |
| --- | --- | --- | --- |
| Check-in de ánimo | Ánimo y estrés del momento | 2 preguntas, 1–10 | Inicio y final de cada sesión |
| PHQ-9 | Síntomas depresivos (últimas 2 semanas) | 9 ítems, 0–27 | Al empezar y cada 2 semanas |
| GAD-7 | Ansiedad (últimas 2 semanas) | 7 ítems, 0–21 | Al empezar y cada 2 semanas |
| PSS-10 | Estrés percibido (último mes) | 10 ítems, 0–40 | Desactivado en MVP hasta confirmar licencia ([SSA-41](https://linear.app/ssapp2/issue/SSA-41)) |

En el MVP se utilizan únicamente **PHQ-9** y **GAD-7** (ambos de uso libre), tal como aplica `backend/app/services/scales.py`. El PSS-10 queda desactivado hasta confirmar su licencia de uso o sustituirlo por una alternativa libre.

**Reglas de seguridad ligadas a las escalas:**

- Cualquier respuesta distinta de 0 en el ítem 9 del PHQ-9 (ideas de hacerse daño) activa el protocolo de crisis al momento.
- PHQ-9 ≥ 20 o GAD-7 ≥ 15 (rango grave): el asistente recomienda con claridad acudir a un profesional y lo recuerda en las sesiones siguientes.
- Empeoramiento sostenido en dos mediciones seguidas: misma recomendación.

El check-in de inicio y final de sesión da además una señal inmediata de si la sesión ayudó.

## Alcance del MVP

El MVP es una web responsive en **español** (tanto la conversación por voz como los textos de la interfaz; la localización al español de las vistas Angular inicialmente redactadas en inglés queda como tarea de alineación pendiente del MVP) donde un usuario completa el ciclo entero de sesión por voz y ve su evolución.

1. **Registro y consentimiento**: cuenta con email y contraseña, verificación de mayoría de edad, aviso de que no sustituye a un profesional y consentimiento explícito para tratar datos de salud.
2. **Valoración inicial**: PHQ-9 y GAD-7 por voz como línea base (PSS-10 desactivado hasta resolver `SSA-41`).
3. **Sesión por voz en manos libres** con el agente conversacional de ElevenLabs: check-in, conversación, pautas, respiración guiada de unos segundos y cierre. En el cierre puede sugerir, como consejo opcional, una meditación guiada de YouTube de una lista revisada.
4. **Pautas**: 2 o 3 tareas acordadas por sesión, guardadas y revisadas en la siguiente.
5. **Memoria entre sesiones**: un resumen de cada sesión que el asistente usa como contexto en la siguiente.
6. **Protocolo de crisis**: detección durante la conversación y en el ítem 9 del PHQ-9, respuesta fija y revisada, y recursos (024, 112).
7. **Panel de progreso**: evolución de las escalas y del ánimo, y lista de pautas.
8. **Derechos sobre los datos**: descargar y borrar la cuenta y todo su historial, así como borrar bajo demanda el audio y la transcripción temporal almacenados en ElevenLabs (`DELETE /api/sesiones/{session_id}/audio`).

> **Modelo de retención de audio y transcripciones (enmienda de [ADR-002](adr/ADR-002-base-de-datos-y-modelo-de-datos.md), 8 dic 2026):** MySQL no guarda audio ni transcripciones completas (solo resúmenes cifrados con Fernet, pautas, escalas y eventos de riesgo). ElevenLabs conserva temporalmente el audio y la transcripción durante **30 días** para permitir la reproducción y consulta bajo demanda mediante proxies autenticados del backend, borrables en cualquier momento por el usuario. Esta arquitectura sustituye la etiqueta errónea `"On-device audio"` de los bocetos iniciales de Stitch.

## Fuera de alcance (no-objetivos)

Estas cosas no entran en el MVP. Algunas pueden llegar después; el diagnóstico, nunca.

- Diagnóstico o tratamiento de trastornos mentales.
- Acceso con **Google o Apple (OAuth)** (diferido a post-MVP en [ADR-004](adr/ADR-004-autenticacion.md) y [SSA-57](https://linear.app/ssapp2/issue/SSA-57)).
- Apps móviles nativas y funciones nativas de dispositivo como el **bloqueo con Face ID** (la web responsive cubre el móvil).
- Pagos, suscripciones y membresías de pago (como *Sanctuary Plus* en los bocetos de Stitch).
- Panel para psicólogos o terapeutas.
- Otros idiomas aparte del español.
- Notificaciones push y recordatorios (como *Daily check-in* en los bocetos de Stitch).
- Integración con wearables (sueño, pulso).
- Funciones sociales o de comunidad.

## Métricas de éxito

Los objetivos son propuestas iniciales para validar con los primeros usuarios, no compromisos.

| Métrica | Cómo se mide | Objetivo inicial |
| --- | --- | --- |
| Seguridad: detección de crisis | Batería de frases de prueba con riesgo, en cada versión | 100 % detectadas antes de publicar |
| Alivio en la sesión | Ánimo al final menos ánimo al inicio (1–10) | Positivo en la mayoría de sesiones |
| Retención | Usuarios que hacen una 2.ª sesión en 7 días | Por definir con datos reales |
| Cumplimiento de pautas | Pautas marcadas como hechas en la sesión siguiente | Por definir con datos reales |
| Evolución | Tendencia de PHQ-9, GAD-7 y PSS-10 frente a la línea base | Se observa, no se promete |
| Latencia de voz | Tiempo entre fin de habla del usuario y respuesta | Conversación fluida, sin pausas incómodas |

## Riesgos

El riesgo número uno es fallar a alguien en crisis; por eso la seguridad se diseña antes que cualquier otra función.

| Riesgo | Tipo | Mitigación |
| --- | --- | --- |
| No detectar a una persona en crisis | Seguridad | Protocolo en 4 capas ([Protocolo de crisis](protocolo-crisis.md), [ADR-001](adr/ADR-001-arquitectura-conversacion-voz.md), [ADR-003](adr/ADR-003-custom-llm.md)): prompt del agente, herramienta `registrar-riesgo`, evaluación post-llamada y puerta determinista post-llamada (`crisis_gate.py`), más batería obligatoria al 100 % ([SSA-14](https://linear.app/ssapp2/issue/SSA-14)) |
| El asistente da un consejo dañino o "diagnostica" | Seguridad / legal | Prompt con límites explícitos y revisión de conversaciones de prueba en el alcance de aprendizaje/portafolio; revisión por psicólogo colegiado ([SSA-18](https://linear.app/ssapp2/issue/SSA-18)) como puerta obligatoria si se abre a usuarios reales |
| Presentarse como psicólogo o producto sanitario | Legal | Lenguaje de "bienestar" en toda la app y textos legales revisados |
| Fuga de datos de salud | RGPD (art. 9) | Cifrado en tránsito y en reposo (Fernet en campos de texto libre), sin audio ni transcripciones en MySQL, retención temporal de 30 días en ElevenLabs borrable bajo demanda, y borrado real en cascada a petición |
| Datos procesados por terceros fuera de la UE (ElevenLabs, proveedor del LLM) | RGPD | En el plan Starter de ElevenLabs los servidores operan fuera de la UE por defecto (la residencia en la UE y el *Zero Retention Mode* requieren Enterprise); aceptado para el alcance de aprendizaje/portafolio y obligatorio resolverlo ([SSA-40](https://linear.app/ssapp2/issue/SSA-40)) antes de abrir a usuarios reales |
| Meditación en YouTube: anuncios que la interrumpen, vídeos retirados o sin permiso de inserción, recomendaciones al terminar | Producto | Lista curada de vídeos en la base de datos, inserción con youtube-nocookie, comprobación periódica de que siguen disponibles; a futuro, meditaciones propias |
| Dependencia emocional del asistente | Ético | El asistente anima a apoyarse también en personas reales y en profesionales |
| Latencia o cortes de voz | Técnico | Medir desde el primer prototipo; plan B en texto |
| Coste por minuto de voz y LLM | Negocio | Medir coste por sesión desde el principio y limitar la duración |

## Decisiones cerradas (v1.0)

1. **Naturaleza del proyecto y nivel legal:** Epictenes es un **proyecto de aprendizaje y portafolio**, no abierto a usuarios reales ni al público general. Esto establece un nivel legal ligero para el hito M4 ([SSA-42](https://linear.app/ssapp2/issue/SSA-42)): textos claros de términos, privacidad y aviso de bienestar junto con las garantías técnicas RGPD ya implementadas, sin requerir validación por abogado externo ni plan Enterprise mientras se mantenga en este ámbito. Si alguna vez se abre a usuarios reales, serán puertas obligatorias completar [SSA-18](https://linear.app/ssapp2/issue/SSA-18), [SSA-40](https://linear.app/ssapp2/issue/SSA-40), [SSA-41](https://linear.app/ssapp2/issue/SSA-41), revisión legal de [SSA-42](https://linear.app/ssapp2/issue/SSA-42) y revisión de [ADR-003](adr/ADR-003-custom-llm.md).
2. **LLM que gobierna la conversación ([ADR-001](adr/ADR-001-arquitectura-conversacion-voz.md), [ADR-003](adr/ADR-003-custom-llm.md)):** **Opción A+** — el LLM integrado en ElevenLabs (`gemini-3.5-flash` principal y `claude-haiku-5-5` como respaldo fijo; 100 % en la batería de riesgo `SSA-14`), mientras FastAPI gestiona memoria, 5 *server tools*, webhook post-llamada con firma HMAC y la 4.ª capa determinista post-llamada (`crisis_gate.py`).
3. **Datos, retención y región en ElevenLabs ([ADR-001](adr/ADR-001-arquitectura-conversacion-voz.md), [ADR-002](adr/ADR-002-base-de-datos-y-modelo-de-datos.md) enmienda 8 dic 2026, [SSA-62](https://linear.app/ssapp2/issue/SSA-62)):** ElevenLabs conserva temporalmente el audio y la transcripción durante **30 días** (`record_voice: true`, `delete_audio: false`, `retention_days: 30`), borrables en cualquier momento por el usuario (`DELETE /api/sesiones/{session_id}/audio`), mientras que MySQL no almacena audio ni transcripciones completas. En el plan **Starter**, los servidores están fuera de la UE por defecto (la residencia en la UE y el *Zero Retention Mode* requieren Enterprise), lo cual se acepta para aprendizaje/portafolio y queda pendiente de revisión ([SSA-40](https://linear.app/ssapp2/issue/SSA-40)) antes de cualquier uso con público real.
4. **Licencia de escalas y estado de PSS-10 ([SSA-41](https://linear.app/ssapp2/issue/SSA-41)):** **PHQ-9 y GAD-7** son de uso libre y están activos en el MVP. **PSS-10** permanece desactivado (`backend/app/services/scales.py`) hasta confirmar su licencia y la de la versión española validada en [SSA-41](https://linear.app/ssapp2/issue/SSA-41) o elegir una alternativa libre.
5. **Asesoría de un psicólogo colegiado ([SSA-18](https://linear.app/ssapp2/issue/SSA-18)):** No hay un psicólogo colegiado participando actualmente, en coherencia con el carácter de aprendizaje y portafolio del proyecto. La revisión del protocolo de crisis, el prompt y las escalas por un psicólogo colegiado ([SSA-18](https://linear.app/ssapp2/issue/SSA-18)) queda fijada como **puerta obligatoria** antes de abrir Epictenes a usuarios reales.
6. **Marca, idioma y alineación con Stitch (`DESIGN.md`):**
   - Marca unificada como **Epictenes** (los dominios de infraestructura siguen siendo `tera-pi.pygmalion.cloud` y `api.tera-pi.pygmalion.cloud`).
   - Idioma final del MVP: **español** tanto en el agente de voz como en la interfaz web (la traducción al español de las vistas Angular actualmente en inglés queda pendiente como tarea de alineación).
   - Lenguaje estrictamente no clínico: se elimina `"voice therapist"` de [DESIGN.md](../DESIGN.md) y se sustituye por lenguaje de bienestar (*voice wellbeing assistant*) conforme al Reglamento (UE) 2017/745.
   - Alcance MVP frente a bocetos de Stitch: la etiqueta `"On-device audio"` se sustituye por la retención temporal de 30 días en ElevenLabs (`ADR-002`), y los extras de Stitch (`Apple/Google OAuth` en `SSA-57`, `Sanctuary Plus`, bloqueo nativo `Face ID` y notificaciones push `Daily check-in`) quedan fuera del MVP.

## Próximos pasos (estado en v1.0)

- [x] Revisar y cerrar este documento (`v1.0`, [SSA-20](https://linear.app/ssapp2/issue/SSA-20)).
- [x] Crear el repositorio git con `backend/`, `frontend/` y `docs/`, y guardar ahí este documento.
- [x] [ADR-001](adr/ADR-001-arquitectura-conversacion-voz.md) y [ADR-003](adr/ADR-003-custom-llm.md): arquitectura de la conversación por voz (Opción A+).
- [x] [ADR-002](adr/ADR-002-base-de-datos-y-modelo-de-datos.md) y [ADR-004](adr/ADR-004-autenticacion.md): bases de datos, modelo de datos y autenticación.
- [x] Diseñar el [protocolo de crisis](protocolo-crisis.md) y superar su batería de pruebas al 100 % ([SSA-14](https://linear.app/ssapp2/issue/SSA-14)).
