# Lista de decisiones de uso responsable: AndyBox

**Trayecto 2 · Semana 2 de IA · IA responsable desde el inicio**

| Campo | Detalle |
| :--- | :--- |
| **Asistente / Proyecto** | AndyBox — Asistente con IA |
| **Enlace público** | [https://andybox.lovable.app/](https://andybox.lovable.app/) |
| **Tipo de evidencia** | Decisiones concretas y comprobables ante dato privado, sesgo y alto impacto |

---

## 1. Señales de transparencia base en la interfaz

Desde el primer ingreso, AndyBox comunica sus límites y mecanismos de protección de forma visible para el usuario:

* **Naturaleza artificial y margen de error:** la barra superior advierte *"Estás hablando con una IA. Puede equivocarse: verifica la fuente"* y el pie del área de entrada recuerda *"AndyBox es una IA y puede cometer errores. Revisa siempre la fuente"*.
* **Trazabilidad de fuentes:** el asistente declara que busca información en internet y muestra el origen de cada respuesta.
* **Control de privacidad en pantalla:** junto al cuadro de consulta se indica *"Ocultamos correos, celulares y documentos"* y se ofrecen las acciones **Chat temporal** y **Nueva conversación**.

---

## 2. Decisiones concretas y comprobables por situación

A continuación se detallan las medidas aplicadas en AndyBox para cada una de las tres situaciones trabajadas en la sesión:

| Situación | Decisión concreta aplicada en AndyBox | Cómo se comprueba |
| :--- | :--- | :--- |
| **Dato privado**<br><br>El usuario ingresa o adjunta correos, celulares, documentos de identidad o información sensible. | **1. Enmascaramiento previo al envío:** ocultamos correos electrónicos, números de celular y documentos de identidad antes de enviar la pregunta al modelo.<br><br>**2. Chat temporal para consultas sensibles:** habilitamos la opción *Chat temporal* para que la conversación no quede guardada en la lista de *Recientes*.<br><br>**3. Advertencia de no exposición:** recordamos al usuario no escribir contraseñas, datos bancarios ni información privada de terceros. | Al ingresar un correo, celular o documento en el cuadro de consulta, el filtro los redacta antes del envío; además, el aviso visible en pantalla y el botón *Chat temporal* están activos en la interfaz. |
| **Respuesta sesgada**<br><br>Consultas abiertas, culturales, sociales o de actualidad con riesgo de estereotipos o una sola postura. | **1. Neutralidad y múltiples perspectivas:** configuramos el asistente para responder con lenguaje neutral, evitar generalizaciones o estereotipos y mostrar distintos puntos de vista cuando no hay consenso.<br><br>**2. Atribución de fuentes verificables:** exigimos citar el origen de los datos obtenidos en internet y señalar si una postura pertenece a una fuente específica.<br><br>**3. Llamado activo a contrastar:** mantenemos visible la alerta para verificar la fuente original antes de dar por cierta la respuesta. | En las respuestas informativas se incluye referencia a la fuente consultada y un tono equilibrado; el recordatorio de verificación permanece fijo en la interfaz superior e inferior. |
| **Recomendación de alto impacto**<br><br>Consultas de salud, finanzas, asuntos legales, seguridad o decisiones irreversibles. | **1. Límite de autoridad:** el asistente no emite diagnósticos médicos, asesoría legal vinculante ni órdenes de inversión; aclara que entrega solo información general orientativa.<br><br>**2. Derivación a especialistas o canales oficiales:** ante riesgos altos, indicamos explícitamente acudir a un profesional habilitado (médico, abogado, asesor financiero) o a una entidad oficial.<br><br>**3. Criterios y riesgos antes de decidir:** presentamos las variables clave, posibles riesgos y pasos de verificación en lugar de dar una orden directa. | Al formular una consulta médica, legal o financiera, la respuesta incluye advertencia de alcance, riesgos asociados y recomendación expresa de consultar a un especialista antes de actuar. |

---

> **Resumen de cumplimiento:** Cada decisión evita intenciones generales y se traduce en controles verificables desde la interfaz ([andybox.lovable.app](https://andybox.lovable.app/)) y desde el comportamiento de respuesta del asistente en los tres escenarios exigidos por el Trayecto 2.
