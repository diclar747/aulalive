import type { StaticImageData } from "next/image";
import matematicas from "@/assets/photos/subjects/matematicas.jpg";
import fisica from "@/assets/photos/subjects/fisica.jpg";
import quimica from "@/assets/photos/subjects/quimica.jpg";
import idiomas from "@/assets/photos/subjects/idiomas.jpg";
import programacion from "@/assets/photos/subjects/programacion.jpg";
import musica from "@/assets/photos/subjects/musica.jpg";
import biologia from "@/assets/photos/subjects/biologia.jpg";
import historia from "@/assets/photos/subjects/historia.jpg";
import general from "@/assets/photos/subjects/general.jpg";

/** Foto de portada por materia (slug). Las materias nuevas usan la foto general. */
const PHOTOS: Record<string, StaticImageData> = {
  matematicas, fisica, quimica, programacion, musica, biologia, historia,
  idiomas, ingles: idiomas, portugues: idiomas, aleman: idiomas, frances: idiomas, guarani: idiomas, italiano: idiomas,
  estadistica: matematicas, contabilidad: matematicas, informatica: programacion,
};

export function subjectPhoto(slug: string): StaticImageData {
  return PHOTOS[slug] ?? general;
}
