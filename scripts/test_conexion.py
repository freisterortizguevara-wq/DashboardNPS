import os
import psycopg2
from dotenv import load_dotenv

load_dotenv()
url = os.getenv("DATABASE_URL")

try:
    conn = psycopg2.connect(url)
    cur = conn.cursor()
    cur.execute("SELECT version();")
    print("✅ Conexión exitosa:", cur.fetchone()[0])
    cur.close()
    conn.close()
except Exception as e:
    print("❌ Error:", e)