from pathlib import Path
import pandas as pd

base = Path(__file__).resolve().parent.parent
ruta = base / "muestra_validacion.xlsx"

df = pd.read_excel(ruta, sheet_name="muestra_validacion")
df.columns = [c.strip().lower() for c in df.columns]

# Normalizar valores de coincidencia: acepta "si", "sí", "Si", "SI", 1, True
def es_si(v):
    if pd.isna(v):
        return False
    return str(v).strip().lower() in ("si", "sí", "1", "true", "yes")

df["ok_cat"] = df["coincide_categoria"].apply(es_si)
df["ok_sen"] = df["coincide_sentimiento"].apply(es_si)

# Solo contar filas donde el humano evaluó (coincide_* no está vacío)
df_eval = df[df["coincide_categoria"].notna() | df["coincide_sentimiento"].notna()]

if len(df_eval) == 0:
    raise SystemExit("❌ No hay filas evaluadas en coincide_categoria/coincide_sentimiento.")

n = len(df_eval)
acc_cat = df_eval["ok_cat"].mean()
acc_sen = df_eval["ok_sen"].mean()

print(f"n evaluados      = {n}")
print(f"Concordancia categoría  : {acc_cat*100:.1f}%  ({df_eval['ok_cat'].sum()}/{n})")
print(f"Concordancia sentimiento: {acc_sen*100:.1f}%  ({df_eval['ok_sen'].sum()}/{n})")

# Si el usuario llenó manual_categoria / manual_sentimiento en alguna fila,
# podemos calcular kappa también
mask_cat = df["manual_categoria"].notna() & (df["manual_categoria"].astype(str).str.strip() != "")
mask_sen = df["manual_sentimiento"].notna() & (df["manual_sentimiento"].astype(str).str.strip() != "")

if mask_cat.sum() >= 10 and mask_sen.sum() >= 10:
    from sklearn.metrics import cohen_kappa_score
    y_cat_man = df.loc[mask_cat, "manual_categoria"].str.strip()
    y_cat_ia  = df.loc[mask_cat, "ia_categoria"].str.strip()
    y_sen_man = df.loc[mask_sen, "manual_sentimiento"].str.strip()
    y_sen_ia  = df.loc[mask_sen, "ia_sentimiento"].str.strip()
    print(f"Kappa categoría  : {cohen_kappa_score(y_cat_man, y_cat_ia):.2f}")
    print(f"Kappa sentimiento: {cohen_kappa_score(y_sen_man, y_sen_ia):.2f}")
else:
    print("\n(Nota: para Kappa se necesita llenar manual_categoria y manual_sentimiento en al menos 10 filas)")
    print("     Si el evaluador lo exige, puedes usar la concordancia como métrica principal.")