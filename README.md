# Claro · NPS Transaccional Q3 2026

Tablero interactivo de NPS y análisis de comentarios con IA para la prueba técnica de Analista de Datos de Experiencia del Cliente.

## 🔗 Tablero en producción
https://dashboardnps.onrender.com  
*(Reemplaza con tu URL real de Render)*

## 📄 Documentación
- `docs/validacion_ia.md` — método de IA y validación
- `docs/RESUMEN_EJECUTIVO.md` — conclusiones y recomendaciones

## Arquitectura
- **Base de datos:** Neon (PostgreSQL gestionado)
- **Backend:** Node.js + Express (`server.js`)
- **Frontend:** HTML/CSS/JS + Chart.js + Leaflet (mapa de Colombia)
- **IA:** Google Gemini (clasificación de comentarios + chat analítico)
- **Despliegue:** Render (Web Service)

## Estructura del proyecto
claro/
├── data/ # Excel original (fuente)
├── db/ # init.sql (esquema)
├── docs/ # Validación IA y resumen ejecutivo
├── notebooks/ # Análisis exploratorio
├── public/ # Tablero (index.html, styles.css, app.js)
├── scripts/ # ETL y clasificación IA
│ ├── cargar_datos.py
│ └── clasificar_ia.py
├── server.js # Backend + APIs + chat
├── render.yaml # Infraestructura como código
└── .env # (local, NO se versiona)

text

## Cómo correr localmente
1. Instalar dependencias Python:
   ```bash
   pip install pandas openpyxl psycopg2-binary python-dotenv google-genai scikit-learn
Instalar dependencias Node:

bash
npm install
Configurar .env con:

text
DATABASE_URL=postgresql://...
GEMINI_API_KEY=AIza...
GEMINI_MODEL=gemini-3.5-flash-lite
Cargar datos a Neon:

bash
python scripts/cargar_datos.py
Clasificar comentarios con IA:

bash
python scripts/clasificar_ia.py --lote 25 --rpm 10
Levantar el servidor:

bash
node server.js
Abrir http://localhost:10000

Endpoints
GET /api/dashboard — KPIs, gráficas y datos IA (filtrable por mes, region, canal, segmento, motivo)

GET /api/filtros — valores únicos para los selectores

GET /api/export — exporta a Excel (SpreadsheetML XML)

POST /api/chat — asistente analítico con Gemini

GET /health — health check

Cálculo del NPS
NPS = % Promotores (9–10) − % Detractores (0–6). Los pasivos (7–8) no suman ni restan.

Validación de IA
Muestra estratificada de 60 comentarios (20 detractores, 20 pasivos, 20 promotores). Concordancia humano vs IA: 100% en categoría y 100% en sentimiento. Ver detalle en docs/validacion_ia.md.

Nota
Los datos son ficticios y fueron creados exclusivamente para esta prueba técnica.

text

---

