-- Tabla 1: Encuestas originales
CREATE TABLE IF NOT EXISTS base_nps (
    id_encuesta      VARCHAR(20) PRIMARY KEY,
    fecha            TIMESTAMP,
    mes              VARCHAR(20),
    region           VARCHAR(50),
    segmento         VARCHAR(50),
    canal            VARCHAR(50),
    motivo_contacto  VARCHAR(50),
    calificacion_nps INTEGER CHECK (calificacion_nps BETWEEN 0 AND 10),
    comentario       TEXT,
    categoria_nps    VARCHAR(20)
);

-- Tabla 2: Clasificación de comentarios con IA (Gemini)
CREATE TABLE IF NOT EXISTS clasificacion_ia (
    id_encuesta   VARCHAR(20) PRIMARY KEY REFERENCES base_nps(id_encuesta) ON DELETE CASCADE,
    categoria     VARCHAR(50),
    subcategoria  VARCHAR(80),
    tipo          VARCHAR(20),
    sentimiento   VARCHAR(20),
    justificacion VARCHAR(200),
    modelo_ia     VARCHAR(50)
);

-- Índices para acelerar las consultas del tablero
CREATE INDEX IF NOT EXISTS idx_base_mes    ON base_nps(mes);
CREATE INDEX IF NOT EXISTS idx_base_region ON base_nps(region);
CREATE INDEX IF NOT EXISTS idx_base_canal  ON base_nps(canal);
CREATE INDEX IF NOT EXISTS idx_ia_sent     ON clasificacion_ia(sentimiento);