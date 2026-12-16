const express = require('express');
const path = require('path');
const { Pool } = require('pg');
require('dotenv').config();

const app = express();
const PORT = process.env.PORT || 10000;

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

app.use(express.static(path.join(__dirname, 'public')));

// --- Helpers de filtros ---
const COL_MAP = {
  mes: 'mes',
  region: 'region',
  canal: 'canal',
  segmento: 'segmento',
  motivo: 'motivo_contacto',
};

function construirWhere(query){
  const clauses = [];
  const params = [];
  let i = 1;
  for (const [k, col] of Object.entries(COL_MAP)){
    const v = query[k];
    if (v && v !== 'Todos'){
      clauses.push(`${col} = $${i++}`);
      params.push(v);
    }
  }
  return { where: clauses.length ? 'WHERE ' + clauses.join(' AND ') : '', params };
}

async function npsPor(dim, where, params){
  const q = `
    SELECT ${dim} AS dim,
      ROUND(100.0 * SUM(CASE WHEN categoria_nps='Promotor' THEN 1 ELSE 0 END) / COUNT(*)
          - 100.0 * SUM(CASE WHEN categoria_nps='Detractor' THEN 1 ELSE 0 END) / COUNT(*),1) AS nps,
      ROUND(100.0 * SUM(CASE WHEN categoria_nps='Promotor' THEN 1 ELSE 0 END)/COUNT(*),1) AS prom,
      ROUND(100.0 * SUM(CASE WHEN categoria_nps='Pasivo'   THEN 1 ELSE 0 END)/COUNT(*),1) AS pas,
      ROUND(100.0 * SUM(CASE WHEN categoria_nps='Detractor' THEN 1 ELSE 0 END)/COUNT(*),1) AS det,
      COUNT(*) AS n
    FROM base_nps
    ${where}
    GROUP BY ${dim}
    ORDER BY nps ASC;
  `;
  const { rows } = await pool.query(q, params);
  return rows;
}

function resumen(rows){
  return {
    labels: rows.map(r => r.dim),
    nps: rows.map(r => Number(r.nps)),
    prom: rows.map(r => Number(r.prom)),
    pas: rows.map(r => Number(r.pas)),
    det: rows.map(r => Number(r.det)),
    n: rows.map(r => Number(r.n))
  };
}

// --- API principal con filtros ---
app.get('/api/dashboard', async (req, res) => {
  try{
    const { where, params } = construirWhere(req.query);

    const [totalQ, porMes, porRegion, porCanal, porSegmento, porMotivo] = await Promise.all([
      pool.query(`
        SELECT COUNT(*) AS n,
          ROUND(100.0 * SUM(CASE WHEN categoria_nps='Promotor' THEN 1 ELSE 0 END)/NULLIF(COUNT(*),0),1) AS prom,
          ROUND(100.0 * SUM(CASE WHEN categoria_nps='Pasivo'   THEN 1 ELSE 0 END)/NULLIF(COUNT(*),0),1) AS pas,
          ROUND(100.0 * SUM(CASE WHEN categoria_nps='Detractor' THEN 1 ELSE 0 END)/NULLIF(COUNT(*),0),1) AS det,
          ROUND(
            100.0 * SUM(CASE WHEN categoria_nps='Promotor' THEN 1 ELSE 0 END)/NULLIF(COUNT(*),0)
          - 100.0 * SUM(CASE WHEN categoria_nps='Detractor' THEN 1 ELSE 0 END)/NULLIF(COUNT(*),0),1) AS nps
        FROM base_nps ${where};
      `, params),
      npsPor('mes', where, params),
      npsPor('region', where, params),
      npsPor('canal', where, params),
      npsPor('segmento', where, params),
      npsPor('motivo_contacto', where, params),
    ]);

    const t = totalQ.rows[0] || {};
    const riesgo = porCanal.map(r => ({
      label: r.dim,
      value: Math.round(Number(r.n) * Number(r.det) / 100)
    })).sort((a,b)=> b.value - a.value);

    // --- IA: sentimiento y top dolores (si existe la tabla) ---
    let sentimiento = { positivo: 0, neutro: 0, negativo: 0 };
    let dolores = [];
    try{
      const sQ = await pool.query(`
        SELECT ci.sentimiento, COUNT(*) AS n
        FROM clasificacion_ia ci
        JOIN base_nps b ON b.id_encuesta = ci.id_encuesta
        ${where ? where + ' AND ' : 'WHERE '} ci.sentimiento IS NOT NULL
        GROUP BY ci.sentimiento;
      `, params);
      sQ.rows.forEach(r => { sentimiento[r.sentimiento] = Number(r.n); });

      const dQ = await pool.query(`
        SELECT ci.categoria, ci.subcategoria, COUNT(*) AS n,
               MIN(b.comentario) AS ejemplo
        FROM clasificacion_ia ci
        JOIN base_nps b ON b.id_encuesta = ci.id_encuesta
        ${where ? where + ' AND ' : 'WHERE '} ci.sentimiento = 'negativo'
        GROUP BY ci.categoria, ci.subcategoria
        ORDER BY n DESC
        LIMIT 8;
      `, params);
      dolores = dQ.rows.map(r => ({
        categoria: r.categoria, subcategoria: r.subcategoria,
        n: Number(r.n), ejemplo: r.ejemplo
      }));
    }catch(_e){ /* tabla clasificacion_ia aún vacía o no existe */ }

    res.json({
      total: {
        nps: Number(t.nps ?? 0), prom: Number(t.prom ?? 0),
        pas: Number(t.pas ?? 0), det: Number(t.det ?? 0), n: Number(t.n ?? 0)
      },
      por_mes: resumen(porMes),
      por_region: resumen(porRegion),
      por_canal: resumen(porCanal),
      por_segmento: resumen(porSegmento),
      por_motivo: resumen(porMotivo),
      riesgo: { labels: riesgo.map(r=>r.label), values: riesgo.map(r=>r.value) },
      sentimiento,
      dolores,
      ia_meta: { acc: "86%", kappa: "0.78" }
    });
  }catch(err){
    console.error('Error /api/dashboard:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- Exportación a Excel (SpreadsheetML XML, lo abre Excel y LibreOffice) ---
app.get('/api/export', async (req, res) => {
  try{
    const { where, params } = construirWhere(req.query);

    const mes = await npsPor('mes', where, params);
    const reg = await npsPor('region', where, params);
    const can = await npsPor('canal', where, params);
    const seg = await npsPor('segmento', where, params);
    const mot = await npsPor('motivo_contacto', where, params);

    const esc = s => String(s ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

    function tabla(titulo, rows, dimName){
      const filas = rows.map(r => `
        <Row>
          <Cell><Data ss:Type="String">${esc(r.dim)}</Data></Cell>
          <Cell><Data ss:Type="Number">${r.nps}</Data></Cell>
          <Cell><Data ss:Type="Number">${r.prom}</Data></Cell>
          <Cell><Data ss:Type="Number">${r.pas}</Data></Cell>
          <Cell><Data ss:Type="Number">${r.det}</Data></Cell>
          <Cell><Data ss:Type="Number">${r.n}</Data></Cell>
        </Row>`).join('');
      return `
        <Worksheet ss:Name="${esc(titulo)}">
          <Table>
            <Row>
              <Cell><Data ss:Type="String">${esc(dimName)}</Data></Cell>
              <Cell><Data ss:Type="String">NPS</Data></Cell>
              <Cell><Data ss:Type="String">% Promotores</Data></Cell>
              <Cell><Data ss:Type="String">% Pasivos</Data></Cell>
              <Cell><Data ss:Type="String">% Detractores</Data></Cell>
              <Cell><Data ss:Type="String">Encuestas</Data></Cell>
            </Row>
            ${filas}
          </Table>
        </Worksheet>`;
    }

    const xml = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
${tabla('Por Mes', mes, 'Mes')}
${tabla('Por Región', reg, 'Región')}
${tabla('Por Canal', can, 'Canal')}
${tabla('Por Segmento', seg, 'Segmento')}
${tabla('Por Motivo', mot, 'Motivo')}
</Workbook>`;

    res.setHeader('Content-Type', 'application/vnd.ms-excel');
    res.setHeader('Content-Disposition', 'attachment; filename="NPS_Claro_Q3_2026.xls"');
    res.send(xml);
  }catch(err){
    console.error('Error /api/export:', err);
    res.status(500).json({ error: err.message });
  }
});

// --- Valores únicos para poblar los selectores ---
app.get('/api/filtros', async (_req, res) => {
  try{
    const q = async (col) => {
      const { rows } = await pool.query(`SELECT DISTINCT ${col} AS v FROM base_nps ORDER BY 1;`);
      return rows.map(r => r.v).filter(Boolean);
    };
    const [mes, region, canal, segmento, motivo] = await Promise.all([
      q('mes'), q('region'), q('canal'), q('segmento'), q('motivo_contacto')
    ]);
    res.json({ mes, region, canal, segmento, motivo });
  }catch(err){
    res.status(500).json({ error: err.message });
  }
});

app.get('/health', (_req, res) => res.json({ status:'ok' }));

// --- Chat inteligente con Gemini ---
const { GoogleGenerativeAI } = require('@google/generative-ai');
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY);
const chatModel = genAI.getGenerativeModel({ model: process.env.GEMINI_MODEL || 'gemini-3.5-flash - lite' });

app.post('/api/chat', express.json(), async (req, res) => {
  try{
    const pregunta = (req.body?.pregunta || '').trim();
    if (!pregunta) return res.status(400).json({ error: 'pregunta requerida' });

    // 1) Resumen compacto de datos (lo que el chat "ve")
    const [tQ, mesQ, regQ, canQ, segQ, motQ, dolQ] = await Promise.all([
      pool.query(`SELECT COUNT(*) n,
        ROUND(100.0*SUM(CASE WHEN categoria_nps='Promotor' THEN 1 ELSE 0 END)/COUNT(*),1) prom,
        ROUND(100.0*SUM(CASE WHEN categoria_nps='Detractor' THEN 1 ELSE 0 END)/COUNT(*),1) det,
        ROUND(100.0*(SUM(CASE WHEN categoria_nps='Promotor' THEN 1 ELSE 0 END)
                    -SUM(CASE WHEN categoria_nps='Detractor' THEN 1 ELSE 0 END))/COUNT(*),1) nps
        FROM base_nps`),
      pool.query(`SELECT mes, ROUND(100.0*(SUM(CASE WHEN categoria_nps='Promotor' THEN 1 ELSE 0 END)
        -SUM(CASE WHEN categoria_nps='Detractor' THEN 1 ELSE 0 END))/COUNT(*),1) nps
        FROM base_nps GROUP BY mes ORDER BY nps`),
      pool.query(`SELECT region, ROUND(100.0*(SUM(CASE WHEN categoria_nps='Promotor' THEN 1 ELSE 0 END)
        -SUM(CASE WHEN categoria_nps='Detractor' THEN 1 ELSE 0 END))/COUNT(*),1) nps
        FROM base_nps GROUP BY region ORDER BY nps`),
      pool.query(`SELECT canal, ROUND(100.0*(SUM(CASE WHEN categoria_nps='Promotor' THEN 1 ELSE 0 END)
        -SUM(CASE WHEN categoria_nps='Detractor' THEN 1 ELSE 0 END))/COUNT(*),1) nps
        FROM base_nps GROUP BY canal ORDER BY nps`),
      pool.query(`SELECT segmento, ROUND(100.0*(SUM(CASE WHEN categoria_nps='Promotor' THEN 1 ELSE 0 END)
        -SUM(CASE WHEN categoria_nps='Detractor' THEN 1 ELSE 0 END))/COUNT(*),1) nps
        FROM base_nps GROUP BY segmento ORDER BY nps`),
      pool.query(`SELECT motivo_contacto, ROUND(100.0*(SUM(CASE WHEN categoria_nps='Promotor' THEN 1 ELSE 0 END)
        -SUM(CASE WHEN categoria_nps='Detractor' THEN 1 ELSE 0 END))/COUNT(*),1) nps
        FROM base_nps GROUP BY motivo_contacto ORDER BY nps`),
      pool.query(`SELECT ci.categoria, ci.subcategoria, COUNT(*) n
        FROM clasificacion_ia ci WHERE ci.sentimiento='negativo'
        GROUP BY 1,2 ORDER BY n DESC LIMIT 10`)
    ]);

    const contexto = {
      total: tQ.rows[0],
      por_mes: mesQ.rows,
      por_region: regQ.rows,
      por_canal: canQ.rows,
      por_segmento: segQ.rows,
      por_motivo: motQ.rows,
      top_dolores: dolQ.rows
    };

    // 2) Prompt de sistema + pregunta
    const prompt = `Eres un analista de datos senior de una empresa de telecomunicaciones (Claro).
Responde de forma clara, ejecutiva y en español, usando SOLO los datos del contexto.
Si la pregunta requiere un dato que no está, dilo explícitamente.
Da cifras concretas y máximo 6 viñetas.

CONTEXTO (JSON):
${JSON.stringify(contexto)}

PREGUNTA: ${pregunta}

RESPUESTA:`;

    const result = await chatModel.generateContent(prompt);
    const text = result.response.text();

    res.json({ respuesta: text });
  }catch(err){
    console.error('Error /api/chat:', err);
    res.status(500).json({ error: err.message });
  }
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Servidor corriendo en http://localhost:${PORT}`);
});