-- Nuevas áreas: consultas con profesionales (psicología y familia, asesoría legal, negocios)
-- y clases prácticas (cocina y belleza). Idempotente: no toca materias que ya existan.
INSERT INTO "Subject" ("id", "slug", "name", "category", "description", "icon", "color", "sortOrder", "active")
SELECT gen_random_uuid(), v.slug, v.name, v.category, v.description, v.icon, v.color,
       (SELECT COALESCE(MAX("sortOrder"), 0) FROM "Subject") + v.n, true
FROM (VALUES
  ('psicologia', 'Psicología', 'Psicología y familia', 'Consultas con psicólogos para ansiedad, estrés, autoestima, duelo y situaciones personales difíciles, para hombres y mujeres, con un enfoque basado en principios y valores.', 'brain', '#7c3aed', 1),
  ('pareja-matrimonio', 'Pareja y matrimonio', 'Psicología y familia', 'Orientación para matrimonios y parejas: comunicación, conflictos, confianza, perdón y proyecto de vida en común, basada en principios y valores.', 'heart', '#e11d48', 2),
  ('noviazgo', 'Noviazgo', 'Psicología y familia', 'Acompañamiento para novios: conocerse, construir una relación sana y prepararse para el matrimonio con principios y valores.', 'heart-handshake', '#db2777', 3),
  ('familia', 'Orientación familiar', 'Psicología y familia', 'Ayuda para familias: crianza, relación entre padres e hijos, adolescentes, límites y convivencia, con principios y valores.', 'house', '#ea580c', 4),
  ('consulta-legal', 'Leyes y trámites', 'Asesoría legal', 'Consultá con abogados sobre leyes, trámites, contratos, herencias y tus derechos. Orientación clara sobre qué hacer y qué pasos seguir.', 'scale', '#334155', 5),
  ('derecho-familia', 'Derecho de familia y divorcios', 'Asesoría legal', 'Divorcio, asistencia alimentaria, régimen de convivencia, tenencia, filiación, bienes gananciales y sucesiones.', 'scale', '#9f1239', 6),
  ('derecho-penal', 'Derecho penal', 'Asesoría legal', 'Denuncias, procesos penales, derechos de la víctima y del imputado. Orientación sobre cada etapa del proceso.', 'gavel', '#1e293b', 7),
  ('ninez-adolescencia', 'Niñez y adolescencia', 'Asesoría legal', 'Derechos de niños, niñas y adolescentes: alimentos, guarda, adopción, régimen de relacionamiento y medidas de protección.', 'baby', '#0891b2', 8),
  ('derecho-laboral', 'Derecho laboral', 'Asesoría legal', 'Despidos, liquidaciones, contratos de trabajo, IPS, horas extra y reclamos laborales.', 'briefcase', '#0f766e', 9),
  ('emprendimiento', 'Crear tu empresa', 'Negocios y emprendimiento', 'Cómo formalizar tu negocio en Paraguay: tipo de empresa, RUC, permisos, plan de negocios y primeros pasos.', 'rocket', '#d97706', 10),
  ('asesoria-financiera', 'Asesoría financiera', 'Negocios y emprendimiento', 'Presupuesto, costos, precios, flujo de caja, financiamiento y finanzas de tu negocio o personales.', 'trending', '#16a34a', 11),
  ('administracion', 'Administración de empresas', 'Negocios y emprendimiento', 'Gestión, organización, marketing, ventas, personal y estrategia para hacer crecer tu negocio.', 'building', '#1d4ed8', 12),
  ('cocina', 'Cocina', 'Cocina y gastronomía', 'Cocina casera, comida paraguaya e internacional, técnicas básicas y menús para toda la familia.', 'chef', '#c2410c', 13),
  ('reposteria', 'Repostería y pastelería', 'Cocina y gastronomía', 'Tortas, postres, pastelería, decoración y recetas para disfrutar en casa o para vender.', 'cake', '#be185d', 14),
  ('rotiseria', 'Rotisería', 'Cocina y gastronomía', 'Empanadas, chipas, milanesas y minutas: recetas, costos y cómo armar tu propia rotisería.', 'sandwich', '#a16207', 15),
  ('maquillaje', 'Maquillaje', 'Belleza', 'Maquillaje social, de novia y para el día a día: técnicas, preparación de la piel y qué productos usar.', 'sparkles', '#c026d3', 16),
  ('asesoria-belleza', 'Asesoría de belleza', 'Belleza', 'Cuidado de la piel, rutinas, elección de productos e imagen personal con asesoramiento a tu medida.', 'brush', '#9d174d', 17)
) AS v(slug, name, category, description, icon, color, n)
ON CONFLICT ("slug") DO NOTHING;
