# Mi Diario — guía para Claude

PWA personal de diario: cada día, ánimo, lo que pasó (a mano con S Pen en hoja con renglones/cuadros, con teclado o por voz del teclado), lo mejor del día, para mañana y etiquetas. Racha, calendario de ánimo, recuerdos, buscar y PDF. Se usa en una tablet Samsung (principal, a lápiz) y en el celular. Independiente de las otras apps: no compartas código en tiempo de ejecución ni datos.

## Privacidad: reglas que no se rompen

- **El repositorio y el sitio son públicos.** Nunca pongas en el código, commits o issues nada de lo que la persona escribe, su nombre ni sus respaldos.
- Las apps comparten el mismo sitio (mismo origen): las llaves empiezan con `midiario.` y la base IndexedDB es `midiario-v1`. Nunca leas ni borres llaves de otra app.
- Datos **solo cifrados** (`src/lib/vault.ts`), con patrón (PBKDF2) y opcionalmente huella (passkey con PRF). Sin cifrar solo tema y apariencia (`midiario.theme`, `midiario.look`), el aviso de instalación y, para Val Q, `midiario.dias` (`src/lib/share.ts`: **solo las fechas** de los días escritos a tiempo de los últimos 30 días, `{v, at, days: {fecha: 1}}`; nunca texto, ánimo ni etiquetas). Val Q lo lee para marcar solo su «Diario del día». Se borra con «¿Olvidaste tu patrón?».
- Sin analítica ni librerías externas: la única conexión a internet es la sincronización cifrada (abajo). La voz es la del teclado del sistema; lo escrito a mano no se busca por palabras (necesitaría internet).
- **Sincronización celular ↔ tablet** (`src/lib/sync.ts`, `src/lib/syncSetup.ts`, pedido de la persona): con un código de sincronización (5 palabras + número, guardado solo dentro de los datos cifrados), el estado se cifra en el dispositivo (PBKDF2 + AES-GCM, llave derivada del código) y se guarda en Supabase (`atusufrroqtbbuffzjrw`) por funciones `put_blob`/`get_blob` que no permiten listar. El servidor solo ve texto ilegible. Un dispositivo recién vinculado nunca pisa la nube: si ya tiene datos propios, pregunta cuáles se quedan y guarda una copia cifrada para «Deshacer» (14 días). Antes de subir siempre mira la nube; si los dos cambiaron, se juntan (`src/lib/merge.ts`, con la última versión en común guardada cifrada en `<app>.sync-base`). Única llamada a internet permitida; la llave pública (publishable) puede estar en el código, la secreta nunca.
- **Widget (app «Rachas»)** (`src/lib/widget.ts`): solo racha, montaña y la pregunta del día (el widget ya no muestra caritas; «hace un año» solo dice que escribiste). **Nunca el texto ni las hojas.**
- **Rojo, el asistente de voz de la laptop** (pedido de la persona, 30/11/2026; `src/lib/rojo.ts`): solo en la laptop (nunca en el celular ni en la tablet), el mismo resumen del widget se manda también a `http://127.0.0.1:8765/apps`, el asistente que corre en esa misma computadora. No sale a internet y no agrega datos: es exactamente lo que ya recibe Rachas. Mientras la app está abierta se repite cada minuto (por si Rojo se prendió después); si Rojo está apagado, no pasa nada. Chrome pide un permiso una vez para el sitio; `/rojo.html` del sitio raíz ayuda a darlo.

## Reglas del producto

- Español de Bolivia, cálido y **sin culpa**.
- **El día cambia a las 00:00** (`appDay`, pedido de la persona). Guardar el día antes de medianoche vale 100 %; si se te pasó, «ayer» todavía cuenta de 00:00 a 03:59 (`graceDay`, `inTimeFor`) y vale 75 %. Un día escrito después de su plazo queda en el diario pero **no cuenta** para la racha. Hoy sin escribir no corta.
- **Hoja a mano** (`src/components/Ink.tsx`): solo el lápiz escribe (la palma no raya, el dedo desplaza) salvo «Escribir con el dedo»; la presión cambia el grosor; la tinta se guarda como trazos enteros en una hoja virtual de 1000 × 1414.
- **Etiquetas**: cada una nueva queda guardada como botón (`settings.tags`); se sugieren si aparecen en lo escrito.
- **Para mañana como lista** (1.5, `Entry.todo`, `src/components/DayExtras.tsx`): hasta 8 cosas (`TODO_MAX`). Al día siguiente salen arriba («✅ Para hoy») para marcarlas con ✓ (se guardan en el día en que las anotaste) y lo que falta se pasa a mañana con un toque (`carryTodo`). `tomorrow` (texto) se sigue llenando solo con `todoText` para las versiones viejas; si una versión vieja cambia ese texto, gana el texto (`todoOf`).
- **¿Qué soñaste?** (1.5, `Entry.dream`, `noDream`): va en el día en que te levantas; en la mañana sale arriba de todo. Se puede buscar. «No soñé / no me acuerdo» solo no cuenta como día escrito.
- **Cápsula del tiempo** (1.5, `AppState.capsules`): una carta para tu yo del futuro que se abre sola en 3, 6 o 12 meses (`capsuleState`). Cerrada no se puede leer ni buscar; ese día sale arriba en «Mi día». Los domingos, si no escribiste ninguna en la semana, la tarjeta te lo recuerda (`capsuleNudge`). El borrador vive solo en memoria (nunca sin cifrar).
- **Pasar mi diario**: el respaldo de otro dispositivo se junta día por día sin borrar nada (`mergeEntries`).
- Aviso de la noche a la hora elegida (22:30 por defecto). Botones de 48 px o más.

## Reglas técnicas

- Fechas siempre en `America/La_Paz` (`src/lib/dates.ts`).
- Reglas en `src/lib/engine.ts`, funciones puras con pruebas en `tests/`.
- Estado `schema: 1` validado en `src/lib/sanitize.ts`. Si cambias el formato, sube `schema` y migra. Un campo nuevo opcional (como `todo`, `dream` o `capsules`) no lo cambia. Nunca pierdas un día.
- **Versiones viejas en el otro dispositivo** (`src/lib/compat.ts`): una versión que no conoce un campo lo borra al sincronizar. Al recibir datos, `keepNewFields` recupera de lo local `todo`, `dream` y `noDream`, y junta las cápsulas de los dos lados (`mergeCapsules`); por eso `capsules` se guarda aunque quede vacía. «Pasar mi diario» también junta las cápsulas. Si agregas otro campo, agrégalo ahí.
- Antes de entregar: `npm run check`. Se publica copiando el build (`BASE_PATH=/diario/ npx vite build`) a la carpeta `diario/` del repositorio del sitio raíz.
