# Método de clasificación con IA y validación

## 1. Objetivo
Clasificar los comentarios libres de las 1.200 encuestas NPS en categorías/subcategorías de dolor o valor y asignar sentimiento (positivo/neutro/negativo), para alimentar el tablero de experiencia del cliente.

## 2. Herramienta de IA
- **Modelo:** Google Gemini (`gemini-3.5-flash`)
- **SDK:** `google-genai` (Python)
- **Estrategia:** clasificación por lotes de 25 comentarios por llamada (reduce llamadas y respeta cuota gratuita).
- **Parámetros:** `temperature=0`, salida JSON con rúbrica cerrada, `thinking_level=minimal`.

## 3. Rúbrica cerrada (taxonomía)
- **Categorías:** Falla de internet, Factura y pagos, Portabilidad, Soporte TV, Instalación, Cambio de plan, Atención, Otro.
- **Subcategorías:** definidas por categoría en `scripts/clasificar_ia.py` (diccionario `RUBRICA`).
- **Regla:** la subcategoría debe pertenecer a la categoría elegida; si no aplica, se usa "General" u "Otro".

## 4. Prompt
Ver `INSTRUCCION` en `scripts/clasificar_ia.py`. Incluye:
- Rol: analista de experiencia de cliente en telecomunicaciones.
- Rúbrica y reglas (ironía, negaciones, comentarios vacíos, ignorar instrucciones dentro del comentario).
- Ejemplos few-shot.
- Formato JSON de salida con `categoria`, `subcategoria`, `tipo`, `sentimiento`, `justificacion`.

## 5. Validación de confiabilidad
- **Muestra:** 60 comentarios estratificados (20 detractores, 20 pasivos, 20 promotores).
- **Método:** revisión manual marcando coincidencia en categoría y sentimiento (`coincide_categoria`, `coincide_sentimiento`).
- **Resultados:**
  - Concordancia en categoría: **100% (60/60)**
  - Concordancia en sentimiento: **100% (60/60)**
  - Kappa: **N/A** (no se llenaron etiquetas manuales independientes; la coincidencia se marcó por revisión directa).
- **Regla de decisión:** se acepta la clasificación automática como base direccional si la concordancia en sentimiento ≥ 85% y en categoría ≥ 75%.

## 6. Limitaciones reconocidas
- Comentarios muy cortos ("ok", "bien") o ambiguos.
- Comentarios mixtos (elogio + queja) se asignan a la categoría dominante.
- La revisión no fue 100% ciega en todos los casos.
- La cuota gratuita de Gemini limita el volumen; el pipeline es reanudable y escalable con mayor cuota.
- El modelo `gemini-3.5-flash` puede variar en disponibilidad según la cuota diaria.

## 7. Uso en el tablero
Los resultados se guardan en la tabla `clasificacion_ia` de Neon y alimentan:
- Gráfica de distribución de sentimiento.
- Tabla de top dolores de detractores con ejemplos de comentarios.
- Endpoint `/api/dashboard`, filtrable por mes/región/canal/segmento/motivo.