"use client";

import Image, { type StaticImageData } from "next/image";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowRight, BadgeCheck, CreditCard, PenTool, Video } from "lucide-react";
import { LogoMark } from "@/components/ui";
import hero from "@/assets/photos/hero.jpg";
import teacherBoard from "@/assets/photos/teacher-board.jpg";
import studentHeadphones from "@/assets/photos/student-headphones.jpg";
import group from "@/assets/photos/group.jpg";

const SEEN_KEY = "aulalive:onboarded";

function readSeen(): boolean {
  try {
    return localStorage.getItem(SEEN_KEY) === "1";
  } catch {
    return false; // Sin almacenamiento local: se muestra la bienvenida.
  }
}
const noSubscribe = () => () => {};

type Slide = { photo: StaticImageData; icon: typeof Video; kicker: string; title: string; text: string };
const SLIDES: Slide[] = [
  { photo: hero, icon: Video, kicker: "Clases en vivo", title: "Aprendé desde tu celular", text: "Video, audio y pizarra en tiempo real con tu profesor. Sin instalar nada más." },
  { photo: teacherBoard, icon: BadgeCheck, kicker: "Profesores verificados", title: "Los mejores profes de Paraguay", text: "Matemáticas, idiomas, programación, música y mucho más. Elegí por reseñas y precio." },
  { photo: studentHeadphones, icon: PenTool, kicker: "Aula virtual", title: "Pizarra, chat y archivos", text: "Compartí fotos, PDF y notas de voz. Escribí y dibujá en la pizarra junto al profe." },
  { photo: group, icon: CreditCard, kicker: "Pagos seguros", title: "Reservá en segundos", text: "Pagá con QR o tarjeta. Clases individuales o en grupo, al horario que te quede bien." },
];

export function Onboarding({ loggedIn, firstName }: { loggedIn: boolean; firstName: string | null }) {
  const router = useRouter();
  const track = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const home = loggedIn ? "/panel" : "/";
  // null en el servidor; en el navegador, si ya vio la bienvenida.
  const seen = useSyncExternalStore<boolean | null>(noSubscribe, readSeen, () => null);

  useEffect(() => {
    if (seen) router.replace(home);
  }, [seen, home, router]);

  function finish(to: string) {
    try {
      localStorage.setItem(SEEN_KEY, "1");
    } catch {
      // Ignorar: solo afecta a que la bienvenida vuelva a aparecer.
    }
    router.replace(to);
  }

  function goTo(i: number) {
    const el = track.current;
    if (el) el.scrollTo({ left: i * el.clientWidth, behavior: "smooth" });
  }

  function onScroll() {
    const el = track.current;
    if (el) setIndex(Math.round(el.scrollLeft / el.clientWidth));
  }

  const last = index === SLIDES.length - 1;

  if (seen !== false) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-navy-950">
        <LogoMark className="h-16 w-16 animate-pulse" />
      </main>
    );
  }

  return (
    <main className="relative h-dvh overflow-hidden bg-navy-950 text-white">
      <div
        ref={track}
        onScroll={onScroll}
        className="flex h-full snap-x snap-mandatory overflow-x-auto overscroll-x-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {SLIDES.map((s, i) => (
          <section key={s.title} className="relative h-full w-full shrink-0 snap-center" aria-roledescription="diapositiva" aria-label={`${i + 1} de ${SLIDES.length}`}>
            <Image src={s.photo} alt="" fill sizes="100vw" placeholder="blur" preload={i === 0} className="object-cover" />
            <div className="absolute inset-0 bg-gradient-to-b from-navy-950/60 via-navy-950/20 to-navy-950" />
            <div className="absolute inset-x-0 bottom-0 px-6 pb-[calc(env(safe-area-inset-bottom)+16.5rem)]">
              <span className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold backdrop-blur">
                <s.icon className="h-4 w-4 text-coral-400" /> {s.kicker}
              </span>
              <h2 className="mt-4 text-3xl font-extrabold leading-tight">{s.title}</h2>
              <p className="mt-3 max-w-sm text-base text-brand-100">{s.text}</p>
            </div>
          </section>
        ))}
      </div>

      <header className="absolute inset-x-0 top-0 flex items-center justify-between px-5 pt-[calc(env(safe-area-inset-top)+1rem)]">
        <span className="flex items-center gap-2 text-lg font-extrabold">
          <LogoMark className="h-9 w-9" />
          <span>
            Aula<span className="text-coral-400">Live</span>
          </span>
        </span>
        {!last && (
          <button type="button" onClick={() => finish(home)} className="rounded-full bg-white/15 px-4 py-2 text-sm font-semibold backdrop-blur hover:bg-white/25">
            Saltar
          </button>
        )}
      </header>

      <footer className="absolute inset-x-0 bottom-0 px-6 pb-[calc(env(safe-area-inset-bottom)+1.5rem)]">
        <div className="mb-6 flex justify-center gap-2" role="tablist" aria-label="Diapositivas">
          {SLIDES.map((s, i) => (
            <button
              key={s.title}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={`Ir a la diapositiva ${i + 1}`}
              onClick={() => goTo(i)}
              className={`h-2 rounded-full transition-all ${i === index ? "w-7 bg-coral-500" : "w-2 bg-white/40"}`}
            />
          ))}
        </div>
        {!last ? (
          <button type="button" onClick={() => goTo(index + 1)} className="btn btn-accent w-full justify-center py-3.5 text-base">
            Siguiente <ArrowRight className="h-5 w-5" />
          </button>
        ) : loggedIn ? (
          <button type="button" onClick={() => finish("/panel")} className="btn btn-accent w-full justify-center py-3.5 text-base">
            {firstName ? `Ir a mis clases, ${firstName}` : "Ir a mis clases"} <ArrowRight className="h-5 w-5" />
          </button>
        ) : (
          <div className="space-y-3">
            <button type="button" onClick={() => finish("/registro-alumno")} className="btn btn-accent w-full justify-center py-3.5 text-base">
              Crear cuenta gratis <ArrowRight className="h-5 w-5" />
            </button>
            <div className="grid grid-cols-2 gap-3 text-sm font-semibold">
              <button type="button" onClick={() => finish("/login")} className="rounded-xl bg-white/15 py-3 backdrop-blur hover:bg-white/25">
                Ya tengo cuenta
              </button>
              <button type="button" onClick={() => finish("/registro-profesor")} className="rounded-xl bg-white/15 py-3 backdrop-blur hover:bg-white/25">
                Soy profesor
              </button>
            </div>
            <button type="button" onClick={() => finish("/")} className="block w-full text-center text-sm text-brand-200 underline-offset-4 hover:underline">
              Explorar sin cuenta
            </button>
          </div>
        )}
      </footer>
    </main>
  );
}
