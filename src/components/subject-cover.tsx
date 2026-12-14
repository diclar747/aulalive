import Image from "next/image";
import { ownSubjectPhoto } from "@/lib/subject-photos";
import { SubjectIcon } from "./ui";

/**
 * Portada de una materia: su foto propia o, si todavía no tiene, una portada con su color e ícono.
 * Así nunca se repite la misma foto en varias materias.
 */
export function SubjectCover({
  slug, icon, color, alt, sizes, className = "", preload = false,
}: { slug: string; icon: string; color: string; alt: string; sizes: string; className?: string; preload?: boolean }) {
  const photo = ownSubjectPhoto(slug);
  if (photo) {
    return (
      <Image
        src={photo}
        alt={alt}
        placeholder="blur"
        sizes={sizes}
        {...(preload ? { preload: true } : {})}
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }
  return (
    <div
      role={alt ? "img" : undefined}
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      className={`relative flex h-full w-full items-center justify-center overflow-hidden ${className}`}
      style={{ background: `linear-gradient(140deg, ${color} 0%, ${color}d9 40%, #0b1440 100%)` }}
    >
      <span className="absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/10" />
      <span className="absolute -bottom-14 -left-8 h-40 w-40 rounded-full bg-black/10" />
      <SubjectIcon icon={icon} className="absolute -bottom-6 -right-4 h-40 w-40 rotate-[-12deg] text-white/10" />
      <SubjectIcon icon={icon} className="relative h-16 w-16 text-white drop-shadow-lg" />
    </div>
  );
}
