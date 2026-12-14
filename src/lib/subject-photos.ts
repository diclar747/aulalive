import type { StaticImageData } from "next/image";
import matematicas from "@/assets/photos/subjects/matematicas.jpg";
import fisica from "@/assets/photos/subjects/fisica.jpg";
import quimica from "@/assets/photos/subjects/quimica.jpg";
import ingles from "@/assets/photos/subjects/ingles.jpg";
import portugues from "@/assets/photos/subjects/portugues.jpg";
import aleman from "@/assets/photos/subjects/aleman.jpg";
import frances from "@/assets/photos/subjects/frances.jpg";
import guarani from "@/assets/photos/subjects/guarani.jpg";
import italiano from "@/assets/photos/subjects/italiano.jpg";
import programacion from "@/assets/photos/subjects/programacion.jpg";
import musica from "@/assets/photos/subjects/musica.jpg";
import biologia from "@/assets/photos/subjects/biologia.jpg";
import historia from "@/assets/photos/subjects/historia.jpg";
import lengua from "@/assets/photos/subjects/lengua.jpg";
import geografia from "@/assets/photos/subjects/geografia.jpg";
import filosofia from "@/assets/photos/subjects/filosofia.jpg";
import estadistica from "@/assets/photos/subjects/estadistica.jpg";
import contabilidad from "@/assets/photos/subjects/contabilidad.jpg";
import economia from "@/assets/photos/subjects/economia.jpg";
import informatica from "@/assets/photos/subjects/informatica.jpg";
import arte from "@/assets/photos/subjects/arte.jpg";
import apoyoEscolar from "@/assets/photos/subjects/apoyo-escolar.jpg";
import ingreso from "@/assets/photos/subjects/ingreso.jpg";
import general from "@/assets/photos/subjects/general.jpg";

/** Foto de portada por materia (slug): una distinta para cada una (fotos de Unsplash, licencia libre).
 *  Las materias que se creen después desde el panel usan la foto general. */
const PHOTOS: Record<string, StaticImageData> = {
  matematicas, fisica, quimica, ingles, portugues, aleman, frances, guarani, italiano,
  programacion, musica, biologia, historia, lengua, geografia, filosofia, estadistica,
  contabilidad, economia, informatica, arte, "apoyo-escolar": apoyoEscolar, ingreso,
};

export function subjectPhoto(slug: string): StaticImageData {
  return PHOTOS[slug] ?? general;
}

/** Foto propia de la materia, o undefined si todavía no tiene (para no repetir la foto general). */
export function ownSubjectPhoto(slug: string): StaticImageData | undefined {
  return PHOTOS[slug];
}
