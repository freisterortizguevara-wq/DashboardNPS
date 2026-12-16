import os
from pathlib import Path
import pandas as pd
import psycopg2
from psycopg2.extras import execute_values
from dotenv import load_dotenv

# Cargar .env desde la raíz
load_dotenv(Path(__file__).resolve().parent.parent / ".env")
DATABASE_URL = os.getenv("DATABASE_URL")
if not DATABASE_URL:
    raise SystemExit("❌ DATABASE_URL no encontrada en .env")

# 1. Leer el Excel
RUTA_EXCEL = Path(__file__).resolve().parent.parent / "data" / "Prueba_Tecnica_Analista_Datos_Experiencia.xlsx"
df = pd.read_excel(RUTA_EXCEL, sheet_name="Base_NPS")

df["Fecha"] = pd.to_datetime(df["Fecha"])
df["Comentario"] = df["Comentario"].fillna("").astype(str).str.strip()
df["Calificación_NPS"] = pd.to_numeric(df["Calificación_NPS"], errors="coerce").astype(int)

# Limpiar espacios en columnas categóricas
for col in ["Mes", "Región", "Segmento", "Canal", "Motivo_Contacto"]:
    df[col] = df[col].astype(str).str.strip()

# Crear etiqueta NPS
def categoria_nps(x):
    if x >= 9: return "Promotor"
    if x >= 7: return "Pasivo"
    return "Detractor"

df["Categoria_NPS"] = df["Calificación_NPS"].apply(categoria_nps)

print(f"📊 Registros leídos: {len(df)}")
print("Distribución NPS:", df["Categoria_NPS"].value_counts().to_dict())

# 2. Conectar a Neon y ejecutar el esquema
conn = psycopg2.connect(DATABASE_URL)
cur = conn.cursor()

with open(Path(__file__).resolve().parent.parent / "db" / "init.sql", encoding="utf-8") as f:
    cur.execute(f.read())
conn.commit()
print("✅ Tablas creadas/verificadas en Neon")

# 3. Insertar registros (idempotente con ON CONFLICT)
registros = [
    (
        row["ID_Encuesta"], row["Fecha"].to_pydatetime(), row["Mes"],
        row["Región"], row["Segmento"], row["Canal"],
        row["Motivo_Contacto"], int(row["Calificación_NPS"]),
        row["Comentario"], row["Categoria_NPS"]
    )
    for _, row in df.iterrows()
]

sql_insert = """
    INSERT INTO base_nps
    (id_encuesta, fecha, mes, region, segmento, canal,
     motivo_contacto, calificacion_nps, comentario, categoria_nps)
    VALUES %s
    ON CONFLICT (id_encuesta) DO UPDATE SET
        calificacion_nps = EXCLUDED.calificacion_nps,
        categoria_nps    = EXCLUDED.categoria_nps,
        comentario       = EXCLUDED.comentario;
"""

execute_values(cur, sql_insert, registros, page_size=200)
conn.commit()

# Verificar
cur.execute("SELECT COUNT(*) FROM base_nps;")
total = cur.fetchone()[0]
print(f"✅ Total registros en base_nps: {total}")

# Verificar NPS total desde la BD
cur.execute("""
    SELECT
        ROUND(100.0 * SUM(CASE WHEN categoria_nps='Promotor' THEN 1 ELSE 0 END) / COUNT(*), 1) AS pct_prom,
        ROUND(100.0 * SUM(CASE WHEN categoria_nps='Detractor' THEN 1 ELSE 0 END) / COUNT(*), 1) AS pct_det
    FROM base_nps;
""")
prom, det = cur.fetchone()
print(f"📈 NPS Total calculado en BD: {round(prom - det, 1)} (Prom {prom}% - Det {det}%)")

cur.close()
conn.close()
print("🎉 Carga completa")