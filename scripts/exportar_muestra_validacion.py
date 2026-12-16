import os, csv
from pathlib import Path
import psycopg2
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parent.parent / ".env")
url = os.getenv("DATABASE_URL")

conn = psycopg2.connect(url)
cur = conn.cursor()

cur.execute("""
    WITH base AS (
        SELECT b.id_encuesta, b.categoria_nps, b.comentario,
               c.categoria AS ia_categoria, c.subcategoria AS ia_subcategoria,
               c.tipo AS ia_tipo, c.sentimiento AS ia_sentimiento,
               c.justificacion AS ia_justificacion
        FROM base_nps b
        JOIN clasificacion_ia c ON c.id_encuesta = b.id_encuesta
        WHERE c.sentimiento IS NOT NULL AND TRIM(b.comentario) <> ''
    ),
    ranked AS (
        SELECT *, ROW_NUMBER() OVER (PARTITION BY categoria_nps ORDER BY RANDOM()) rn
        FROM base
    )
    SELECT id_encuesta, categoria_nps, comentario,
           ia_categoria, ia_subcategoria, ia_tipo, ia_sentimiento, ia_justificacion
    FROM ranked
    WHERE rn <= 20
    ORDER BY categoria_nps, id_encuesta;
""")
rows = cur.fetchall()
cur.close(); conn.close()

salida = Path(__file__).resolve().parent.parent / "muestra_validacion.csv"
with salida.open("w", newline="", encoding="utf-8-sig") as f:
    w = csv.writer(f)
    w.writerow([
        "id_encuesta", "categoria_nps", "comentario",
        "ia_categoria", "ia_subcategoria", "ia_tipo", "ia_sentimiento", "ia_justificacion",
        "manual_categoria", "manual_sentimiento", "coincide_categoria", "coincide_sentimiento"
    ])
    for r in rows:
        w.writerow(list(r) + ["", "", "", ""])

print(f"✅ Muestra exportada: {len(rows)} filas → {salida}")
print("👉 Abre el CSV en Excel y llena manual_categoria y manual_sentimiento SIN mirar las columnas ia_*")