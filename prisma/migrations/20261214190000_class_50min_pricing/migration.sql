-- Clases de 50 minutos (+10 de receso) y reglas de precio:
-- individual mínimo Gs. 30.000 en múltiplos de Gs. 1.000; grupal = 50% por alumno.
ALTER TABLE "TeacherService" ALTER COLUMN "durationMin" SET DEFAULT 50;

UPDATE "TeacherService" SET "durationMin" = 50 WHERE "durationMin" <> 50;

-- Individuales: precio por clase (la tarifa "por hora" pasa a ser la tarifa de la clase de 50 min)
UPDATE "TeacherService"
SET "priceUnit" = 'PER_CLASS',
    "price" = GREATEST(30000, (ROUND("price" / 1000.0) * 1000)::int)
WHERE "modality" = 'INDIVIDUAL';

-- Grupales: precio por alumno, mínimo Gs. 15.000 (50% de Gs. 30.000), múltiplo de Gs. 500
UPDATE "TeacherService"
SET "priceUnit" = 'PER_PARTICIPANT',
    "price" = GREATEST(15000, (ROUND("price" / 500.0) * 500)::int)
WHERE "modality" = 'GROUP';
