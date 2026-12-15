# OpenRouter: configuración temporal de AndyBox

## Modelo activo en desarrollo

- Modelo único: `nvidia/nemotron-3.5-super-vl:free`.
- Endpoint: `POST https://openrouter.ai/api/v1/chat/completions`.
- Antes de generar se consulta `/api/v1/models/nvidia/nemotron-3.5-super-vl:free/endpoints`. Solo se permiten los tags de endpoints cuyo identificador coincida exactamente y cuyos precios de entrada y salida sean verificables y cero.
- La solicitud conserva `stream: true`, `provider.allow_fallbacks: false` y `provider.max_price: { prompt: 0, completion: 0 }`; `provider.only` excluye los endpoints no gratuitos. No hay modelos alternativos, reintentos ni router de modelos.
- `OPENROUTER_API_KEY` y `LOVABLE_API_KEY` permanecen en los secretos del servidor.
- La búsqueda nativa de Lovable y sus citas se conservan. Esta etapa sigue consumiendo créditos de Lovable: que la redacción sea gratuita no hace gratuita la búsqueda.
- El contrato NDJSON, la interfaz, el historial y las reglas de privacidad no cambian.

## Recuperación manual de ERNIE

La configuración anterior es `baidu/ernie-5.5-flash-preview:free`, conservada como `ERNIE_MODEL` en `src/lib/openrouter.server.ts`. OpenRouter devolvió HTTP 404 por indisponibilidad de la variante gratuita; no se debe utilizar su variante de pago.

Cuando se autorice su recuperación:

1. Confirmar que la API oficial anuncia endpoints para el identificador exacto de ERNIE con ambos precios cero.
2. Cambiar manualmente `OPENROUTER_MODEL` al valor conservado de `ERNIE_MODEL`, actualizar los mensajes del modelo y las pruebas que exigen el identificador temporal.
3. Mantener la verificación de precios, la lista de proveedores permitidos, los máximos cero y la prohibición de alternativas.
4. Ejecutar las pruebas y verificar respuestas reales con fuentes antes de solicitar autorización para publicar.

No hay restauración automática y estos cambios de desarrollo no publican la aplicación.

## Cambio del 15 de diciembre de 2026

`meta/muse-ember-1.1:free` devolvía HTTP 429 (`limit_source: upstream_provider_shared_pool`, proveedor Google); la cuota diaria de la cuenta no estaba agotada (0 de 50). Se cambió solo el identificador a `nvidia/nemotron-3.5-super-vl:free`. Para volver, asignar `MUSE_EMBER_MODEL` a `OPENROUTER_MODEL`.
