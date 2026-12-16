# Claro · NPS Transaccional Q3 2026

Tablero interactivo de NPS y análisis de comentarios con IA para la prueba técnica de Analista de Datos de Experiencia del Cliente.

## Arquitectura
- **Base de datos:** Neon (PostgreSQL en la nube)
- **Backend:** Node.js + Express (`server.js`)
- **Frontend:** HTML/CSS/JS + Chart.js + Leaflet (mapa de Colombia)
- **IA:** Google Gemini (clasificación de comentarios y chat analítico)
- **Despliegue:** Render (Web Service gratuito)

## Estructura
claro/
├── data/ # Excel original (fuente)
├── db/ # init.sql (esquema)
├── notebooks/ # análisis exploratorio
├── public/ # tablero (index.html, styles.css, app.js)
├── scripts/ # ETL y clasificación IA
│ ├── cargar_datos.py
│ └── clasificar_ia.py
├── server.js # backend + APIs + chat
├── render.yaml # infraestructura como código
└── .env # (local, no se versiona)

text

## Cómo correr localmente
1. `pip install pandas openpyxl psycopg2-binary python-dotenv google-genai`
2. `npm install`
3. Configurar `.env` con `DATABASE_URL`, `GEMINI_API_KEY`, `GEMINI_MODEL`
4. Cargar datos: `python scripts/cargar_datos.py`
5. Clasificar IA: `python scripts/clasificar_ia.py --lote 25 --rpm 10`
6. Levantar: `node server.js` → `http://localhost:10000`

## Endpoints
- `GET /api/dashboard` (filtros: mes, region, canal, segmento, motivo)
- `GET /api/filtros`
- `GET /api/export` (Excel XML)
- `POST /api/chat` (asistente Gemini)
- `GET /health`

## Cálculo del NPS
NPS = % Promotores (9–10) − % Detractores (0–6). Pasivos (7–8) no suman ni restan.

## Validación de IA
Muestra estratificada de 60 comentarios (20 por categoría NPS). Concordancia humano vs IA reportada en `docs/validacion_ia.md`.


