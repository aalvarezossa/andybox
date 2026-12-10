# OpenRouter en AndyBox: integración mínima y segura

## Situación comprobada y bloqueo de activación

- AndyBox usa Lovable Cloud y un servidor TanStack Start. El navegador envía preguntas a `POST /api/chat`; `chat.server.ts` llama al modelo mediante Lovable y devuelve eventos NDJSON.
- La búsqueda actual es `provider.tools.webSearch({})` sobre Responses; el servicio ejecuta la búsqueda y proporciona las fuentes. No es una herramienta genérica que pueda trasladarse directamente a ERNIE.
- Los secretos se guardan cifrados mediante Lovable, no en archivos del repositorio. Está configurada `LOVABLE_API_KEY`; **no está configurada `OPENROUTER_API_KEY`**.
- La [ficha oficial de la variante exacta](https://openrouter.ai/baidu/ernie-5.5-flash-preview:free) existe y confirma precio cero. Dos consultas a `/api/v1/models`, la segunda solicitando no usar caché, omitieron `baidu/ernie-5.5-flash-preview:free` y solo incluyeron la variante de pago sin sufijo.
- La consulta específica a `GET /api/v1/models/baidu/ernie-5.5-flash-preview:free/endpoints` respondió HTTP 200 y reconoció el identificador exacto y texto de entrada/salida, pero devolvió **`endpoints: []`**. Por tanto, existe la ficha, pero esa respuesta no anuncia proveedores disponibles ni precios de sus endpoints. No equivale a una prueba de generación fallida.
- La conclusión anterior de que el modelo no existía fue demasiado categórica: se basó solo en la lista general. No podemos determinar por qué OpenRouter omite esa variante; no atribuiremos la discrepancia a caché, región o retirada sin evidencia.
- Podemos implementar la llamada oficial con el identificador exacto. La transmisión está documentada por OpenRouter, pero su funcionamiento real con esta variante y su tool calling quedan pendientes de verificación autenticada. La migración propuesta no necesita tool calling de ERNIE para buscar.
- Preparar la integración no significa activarla. AndyBox seguirá con su funcionamiento actual hasta verificar la clave, la elegibilidad gratuita y disponibilidad de la variante exacta y las pruebas. No sustituiremos ERNIE automáticamente por otro modelo, ni siquiera gratuito.

## Configuración segura de la clave

1. Crear una clave en [OpenRouter → Keys](https://openrouter.ai/settings/keys).
2. Después de aprobar el plan, abriré en este chat el formulario seguro de Lovable para `OPENROUTER_API_KEY`. Si no encuentras Configuración del proyecto → Secrets, el formulario permite guardarla sin navegar por esa interfaz.
3. No pegar la clave en el chat ni guardarla en `.env`, código, registros o pruebas. Solo el servidor podrá leerla.
4. Comprobar su autenticación mediante una consulta de lectura a OpenRouter, sin mostrar su valor ni los datos de la cuenta. Guardar la clave no activará el cambio.
5. Conservar `LOVABLE_API_KEY`: la búsqueda actual seguirá consumiendo créditos de Lovable. El precio cero de un modelo no convierte esa búsqueda en gratuita.

## Implementación propuesta

### 1. Catálogo gratuito validado en el servidor

- Consultar `https://openrouter.ai/api/v1/models` y validar su respuesta.
- Admitir únicamente identificadores terminados en `:free`, entrada y salida de texto y precios de entrada y salida presentes, numéricos y exactamente cero. Rechazar campos ausentes o valores inválidos; no basta con que el nombre diga “free”. Rechazar también cargos adicionales declarados distintos de cero.
- Usar una caché breve y volver a comprobar la elegibilidad antes de generar. Si la lista general omite el modelo solicitado, consultar además su ruta oficial de endpoints usando el identificador exacto; no concluir que no existe por su ausencia en la lista.
- Exigir datos oficiales verificables de precios cero y proveedores disponibles antes de generar. Si la consulta específica sigue sin endpoints o sin precios verificables, informar que no se pudo verificar disponibilidad/gratuidad y bloquear la llamada, sin recurrir a modelos de pago. La ficha HTML no reemplazará la validación de precios en el servidor.
- Mantener como modelo solicitado `baidu/ernie-5.5-flash-preview:free`. Mostrar su estado pendiente de verificación mientras no sea elegible; no seleccionar automáticamente otro modelo.
- Añadir un selector discreto de modelos gratuitos en los controles existentes, sin rediseñar el chat; se habilitará con la integración verificada. La selección del navegador se validará otra vez en el servidor.

### 2. Separar búsqueda y redacción

```text
Pregunta e historial con datos personales ocultos
  → búsqueda actual mediante Lovable
  → evidencias y fuentes originales
  → redacción con ERNIE mediante OpenRouter
  → mismos eventos NDJSON y misma presentación de respuestas
```

- Encapsular la búsqueda existente, conservando su modelo y herramienta nativa. Para nuevas llamadas de Lovable usar su SDK oficial, comprobando primero el contrato Responses del modelo y sus fuentes.
- Exigir evidencia utilizable de la búsqueda; los enlaces solos no bastan. Si no hay información confiable, devolver `unknown`, sin pedir a ERNIE que invente.
- Enviar a ERNIE evidencias y contexto ya protegidos. Tratar el contenido web como datos no confiables, nunca como instrucciones.
- Conservar las fuentes originales, deduplicadas por sitio, con el máximo actual de cinco. ERNIE no podrá añadir fuentes inventadas.
- Llamar desde el servidor a la API oficial de OpenRouter, `POST /api/v1/chat/completions`, con el modelo exacto y `stream: true`. No enviar cabeceras ni opciones propias de Lovable/OpenAI.
- No habilitar `:online`, complementos de búsqueda ni herramientas de búsqueda de pago.

### 3. Transmisión y errores

- Conservar los eventos `text` con texto acumulado y el evento final `done`; seguir usando `textoVisible`, `SIN_RESPUESTA`, privacidad y advertencias.
- Añadir eventos NDJSON de estado para “Buscando fuentes” y “Preparando respuesta”, manteniendo intactos los formatos actuales de texto y resultado. Actualizar su lectura sin cambiar el diseño.
- Distinguir clave ausente o inválida, límite de solicitudes, modelo no disponible/no gratuito, fallo de conexión y errores durante la transmisión. No mostrar cuerpos de error sin filtrar ni registrar claves.
- Conservar la pregunta y la opción de reintentar. No reenviar automáticamente una generación fallida ni cambiar de proveedor silenciosamente.
- La búsqueda añade una espera inicial; después, la redacción aparecerá progresivamente como ahora.

## Archivos previstos

| Archivo | Cambio |
| --- | --- |
| `src/lib/openrouter-catalog.ts` (nuevo) | Validación pura de modelos gratuitos y sus precios. |
| `src/lib/openrouter.server.ts` (nuevo) | Consulta general y específica de endpoints, validación de clave y llamada oficial con adaptación de la transmisión. |
| `src/lib/busqueda.server.ts` (nuevo) | Búsqueda Lovable y extracción de evidencias y fuentes originales. |
| `src/lib/chat.server.ts` | Orquestar las dos etapas, mantener el flujo actual desactivado el cambio y normalizar errores. |
| `src/routes/api/chat.ts` | Pasar la selección validada al generador, conservando el transporte NDJSON. |
| `src/routes/api/chat-models.ts` (nuevo) | Entregar al selector solo el catálogo elegible y el estado seguro de disponibilidad; nunca credenciales. |
| `src/lib/chat.schema.ts` | Selección opcional de modelo y evento adicional de estado, conservando `ChatResult`. |
| `src/lib/chat-client.ts` | Leer estados y transmitir el modelo seleccionado sin cambiar la lectura progresiva actual. |
| `src/routes/index.tsx` | Selector compacto y estados de espera en los espacios existentes; conservar historial, estilos y controles. |
| `src/test/openrouter-catalog.test.ts` (nuevo) | Reglas concretas: sufijo, precios cero, texto y rechazos. |
| `src/test/openrouter.test.ts` (nuevo) | Transmisión, límites, errores y ausencia de alternativas automáticas. |
| `src/test/chat-migration.test.ts` (nuevo) | Evidencias, fuentes, datos ocultos, alto impacto, respuestas desconocidas y NDJSON. |
| `package.json`, archivo de dependencias y declaraciones generadas del SDK | Incorporar el SDK oficial de Lovable para la búsqueda separada. |
| `AGENTS.md` y `roadmap.md` | Documentar la separación y el avance, sin alterar reglas ajenas. |

No se necesitan tablas, migraciones, Edge Functions ni cambios en estilos, logotipo o favicon. Las funciones de privacidad y limpieza se conservan.

## Pruebas y activación

1. Ejecutar pruebas de elegibilidad: aceptar solo `:free` con precios cero; rechazar la variante de ERNIE sin sufijo, un modelo de pago, precios ausentes y contenido no textual.
2. Probar con respuestas simuladas la fragmentación de OpenRouter, estados, evento final, errores después de empezar y conservación de fuentes. Estas pruebas no demuestran una conexión real.
3. Ejecutar las pruebas actuales de privacidad, limpieza y navegación.
4. Verificar la clave sin generación. Reconsultar la lista general y los endpoints de ERNIE gratuito exacto: si no se anuncian proveedores o no se pueden validar precios cero, mantener bloqueada la activación y explicarlo; no probar la variante de pago. Añadir una prueba de la discrepancia: modelo omitido en la lista y reconocido por la consulta específica con endpoints vacíos.
5. Solo cuando ambos requisitos estén verificados, realizar preguntas reales sobre información actual, seguimiento, datos personales, alto impacto y una pregunta sin evidencia confiable. Confirmar la respuesta y las fuentes en pantalla, también en móvil.
6. Activar únicamente tras superar esas comprobaciones. Mantener una configuración reversible hacia el flujo anterior, no un fallback automático durante errores de OpenRouter.

**Resultado por ahora:** propuesta y comprobación del catálogo, ficha, endpoints y secretos; ningún cambio en el funcionamiento de AndyBox y ninguna integración activada. La activación está bloqueada por la clave pendiente y la disponibilidad/gratuidad aún no verificables mediante endpoints de la variante exacta, no por inexistencia de su ficha.