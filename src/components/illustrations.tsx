import { Mic, Video, PenTool, MonitorUp, MessageSquare, Users, CheckCircle2, Radio } from "lucide-react";

type PersonProps = {
  skin?: string;
  hair?: string;
  shirt?: string;
  bg?: [string, string];
  hairStyle?: "short" | "long" | "bun" | "curly";
  glasses?: boolean;
  headphones?: boolean;
  className?: string;
};

/** Persona estilizada (busto) para tarjetas de video y avatares grandes. */
export function Person({
  skin = "#f1c7a5",
  hair = "#3b2417",
  shirt = "#5b35f2",
  bg = ["#e8e4ff", "#c9d8ff"],
  hairStyle = "short",
  glasses = false,
  headphones = false,
  className = "",
}: PersonProps) {
  const id = `p${skin.slice(1)}${shirt.slice(1)}${hairStyle}`;
  return (
    <svg viewBox="0 0 200 200" className={className} preserveAspectRatio="xMidYMid slice" aria-hidden>
      <defs>
        <linearGradient id={`${id}-bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={bg[0]} />
          <stop offset="1" stopColor={bg[1]} />
        </linearGradient>
      </defs>
      <rect width="200" height="200" fill={`url(#${id}-bg)`} />
      <circle cx="160" cy="40" r="26" fill="#fff" opacity=".35" />
      {(hairStyle === "long" || hairStyle === "curly") && (
        <path d={hairStyle === "long" ? "M58 92c0-34 18-56 42-56s42 22 42 56v58H58z" : "M52 90c-6-30 16-58 48-58s56 26 48 58c6 16-2 40-10 52H62c-8-12-16-36-10-52z"} fill={hair} />
      )}
      <path d="M30 200c4-38 32-62 70-62s66 24 70 62z" fill={shirt} />
      <path d="M84 132h32v18c0 8-32 8-32 0z" fill={skin} />
      <path d="M86 140c8 6 20 6 28 0" stroke="#000" strokeOpacity=".08" strokeWidth="6" />
      <ellipse cx="100" cy="96" rx="32" ry="38" fill={skin} />
      <ellipse cx="68" cy="100" rx="6" ry="9" fill={skin} />
      <ellipse cx="132" cy="100" rx="6" ry="9" fill={skin} />
      {hairStyle === "short" && <path d="M66 92c-4-30 14-48 36-48 24 0 38 16 34 46-6-14-18-22-36-22-16 0-28 8-34 24z" fill={hair} />}
      {hairStyle === "long" && <path d="M66 96c-2-30 14-50 36-50s36 18 34 48c-10-18-22-26-36-28-10 10-22 22-34 30z" fill={hair} />}
      {hairStyle === "bun" && (
        <>
          <circle cx="100" cy="46" r="14" fill={hair} />
          <path d="M66 94c-4-28 12-46 34-46s38 18 34 46c-8-16-20-24-34-24s-26 8-34 24z" fill={hair} />
        </>
      )}
      {hairStyle === "curly" && <path d="M64 96c-8-34 12-54 36-54s46 20 36 54c-4-12-10-20-18-22-6 6-30 6-36 0-8 2-14 10-18 22z" fill={hair} />}
      <ellipse cx="88" cy="100" rx="3.2" ry="4" fill="#2b1d16" />
      <ellipse cx="112" cy="100" rx="3.2" ry="4" fill="#2b1d16" />
      <path d="M90 116c6 6 14 6 20 0" stroke="#b5533c" strokeWidth="3.2" strokeLinecap="round" fill="none" />
      <ellipse cx="80" cy="110" rx="6" ry="3.5" fill="#ff8f8f" opacity=".35" />
      <ellipse cx="120" cy="110" rx="6" ry="3.5" fill="#ff8f8f" opacity=".35" />
      {glasses && (
        <g stroke="#1c2150" strokeWidth="2.6" fill="none">
          <rect x="76" y="92" width="20" height="15" rx="6" />
          <rect x="104" y="92" width="20" height="15" rx="6" />
          <path d="M96 99h8" />
        </g>
      )}
      {headphones && (
        <g>
          <path d="M62 98c0-30 16-50 38-50s38 20 38 50" stroke="#f4f4fb" strokeWidth="7" fill="none" strokeLinecap="round" />
          <rect x="54" y="90" width="16" height="26" rx="8" fill="#f4f4fb" />
          <rect x="130" y="90" width="16" height="26" rx="8" fill="#f4f4fb" />
        </g>
      )}
    </svg>
  );
}

export const PEOPLE = {
  teacher: { skin: "#e8b48f", hair: "#2a1c14", shirt: "#1c2150", bg: ["#dfe7ff", "#b9cbff"] as [string, string], hairStyle: "short" as const, glasses: true },
  maria: { skin: "#f3cfb3", hair: "#4a2c1c", shirt: "#8f78ff", bg: ["#f3e8ff", "#e0d4ff"] as [string, string], hairStyle: "long" as const, headphones: true },
  luis: { skin: "#d9a07a", hair: "#1d1410", shirt: "#2f6bff", bg: ["#e0f2fe", "#bae6fd"] as [string, string], hairStyle: "short" as const },
  ana: { skin: "#f1c7a5", hair: "#7b4a2a", shirt: "#16a34a", bg: ["#dcfce7", "#bbf7d0"] as [string, string], hairStyle: "bun" as const },
  sofia: { skin: "#c98b63", hair: "#20140e", shirt: "#e11d48", bg: ["#ffe4e6", "#fecdd3"] as [string, string], hairStyle: "curly" as const },
};

/** Composición de la hero: clase en vivo con pizarra, video y chat. */
export function HeroClassMock() {
  return (
    <div className="relative mx-auto w-full max-w-[560px]">
      <div className="absolute -inset-6 -z-10 rounded-[3rem] bg-gradient-to-br from-brand-300/40 via-electric-500/20 to-transparent blur-2xl" />
      <div className="overflow-hidden rounded-3xl border border-white/70 bg-navy-900 shadow-2xl shadow-brand-900/30">
        <div className="flex items-center justify-between px-4 py-2.5 text-[11px] text-white/80">
          <div className="flex items-center gap-2">
            <span className="flex items-center gap-1 rounded-md bg-rose-500 px-2 py-0.5 font-bold text-white">
              <Radio className="h-3 w-3 animate-pulse-dot" /> En vivo
            </span>
            <span>00:32:18</span>
          </div>
          <span className="rounded-md bg-white/10 px-2 py-0.5">Calidad: HD</span>
        </div>
        <div className="grid grid-cols-[1fr_92px] gap-2 px-2 pb-2">
          <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-white">
            <svg viewBox="0 0 400 300" className="absolute inset-0 h-full w-full">
              <rect width="400" height="300" fill="#fbfbff" />
              <text x="190" y="78" fontFamily="Georgia, serif" fontStyle="italic" fontSize="34" fill="#1c2150">a² + b² = c²</text>
              <path d="M220 250 L370 250 L220 130 Z" fill="none" stroke="#1c2150" strokeWidth="3" />
              <path d="M220 236 h14 v14" fill="none" stroke="#1c2150" strokeWidth="2" />
              <text x="200" y="198" fontFamily="Georgia, serif" fontStyle="italic" fontSize="20" fill="#5b35f2">a</text>
              <text x="290" y="275" fontFamily="Georgia, serif" fontStyle="italic" fontSize="20" fill="#2f6bff">b</text>
              <text x="304" y="180" fontFamily="Georgia, serif" fontStyle="italic" fontSize="20" fill="#e11d48">c</text>
              <path d="M24 270 C 60 230, 90 250, 120 210" stroke="#8f78ff" strokeWidth="5" fill="none" strokeLinecap="round" opacity=".6" />
            </svg>
            <div className="absolute bottom-3 left-3 h-[46%] w-[40%] overflow-hidden rounded-xl border-2 border-white shadow-lg">
              <Person {...PEOPLE.teacher} className="h-full w-full" />
              <span className="absolute bottom-1 left-1 rounded bg-black/50 px-1.5 text-[9px] font-semibold text-white">Prof. Carlos</span>
            </div>
          </div>
          <div className="flex flex-col gap-2">
            {[PEOPLE.maria, PEOPLE.luis, PEOPLE.ana].map((p, i) => (
              <div key={i} className="relative flex-1 overflow-hidden rounded-xl">
                <Person {...p} className="h-full w-full" />
              </div>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-center gap-2 border-t border-white/5 px-3 py-2.5">
          {[Mic, Video, PenTool, MonitorUp, MessageSquare, Users].map((I, i) => (
            <span key={i} className={`flex h-8 w-8 items-center justify-center rounded-full ${i === 0 ? "bg-rose-500" : "bg-white/10"} text-white`}>
              <I className="h-3.5 w-3.5" />
            </span>
          ))}
          <span className="ml-2 rounded-lg bg-rose-500 px-3 py-1.5 text-[11px] font-bold text-white">Finalizar</span>
        </div>
      </div>

      <div className="animate-float absolute -left-6 top-24 hidden w-52 rounded-2xl bg-white p-3 shadow-xl sm:block">
        <p className="text-[11px] font-bold text-navy-900">Chat en vivo</p>
        <div className="mt-2 space-y-1.5 text-[11px]">
          <p className="rounded-xl bg-slate-100 px-2.5 py-1.5"><b>Ana:</b> ¡Excelente profe!</p>
          <p className="rounded-xl bg-brand-50 px-2.5 py-1.5"><b>Luis:</b> ¿Puede repetir la fórmula?</p>
        </div>
      </div>
      <div className="animate-float absolute -right-4 -bottom-6 hidden items-center gap-3 rounded-2xl bg-white p-3 pr-4 shadow-xl sm:flex" style={{ animationDelay: "1.5s" }}>
        <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600"><CheckCircle2 className="h-5 w-5" /></span>
        <div>
          <p className="text-[11px] text-slate-500">Pago confirmado · QR</p>
          <p className="text-sm font-bold text-navy-900">Gs. 150.000</p>
        </div>
      </div>
    </div>
  );
}

/** Mockup de celular para la sección de app móvil. */
export function PhoneMock() {
  return (
    <div className="relative mx-auto w-[250px]">
      <div className="rounded-[2.6rem] border-[10px] border-navy-950 bg-white shadow-2xl">
        <div className="mx-auto mt-1 h-5 w-24 rounded-full bg-navy-950" />
        <div className="px-4 pb-4 pt-3">
          <div className="flex items-center gap-1.5">
            <svg viewBox="0 0 40 40" className="h-5 w-5"><path d="M20 5 2 13.5 20 22l18-8.5L20 5Z" fill="#5b35f2" /><path d="M9 18.5v7.2c0 2.6 5 5.3 11 5.3s11-2.7 11-5.3v-7.2L20 24 9 18.5Z" fill="#2f6bff" /></svg>
            <span className="text-sm font-bold text-navy-900">Aula<span className="text-brand-600">Live</span></span>
          </div>
          <p className="mt-4 text-lg font-bold leading-tight text-navy-900">Aprendé en vivo desde tu celular</p>
          <p className="mt-1 text-[11px] text-slate-500">Clases interactivas con los mejores profes.</p>
          <span className="mt-3 inline-block rounded-lg bg-brand-gradient px-3 py-1.5 text-[11px] font-bold text-white">Comenzar →</span>
          <div className="mt-4 h-36 overflow-hidden rounded-2xl">
            <Person {...PEOPLE.maria} className="h-full w-full" />
          </div>
          <div className="mt-3 flex justify-between px-2 text-[9px] font-semibold text-slate-400">
            <span className="text-brand-600">Inicio</span><span>Cursos</span><span>Calendario</span><span>Perfil</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export function Trophy({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 120 120" className={className} aria-hidden>
      <defs>
        <linearGradient id="tr" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffd45c" />
          <stop offset="1" stopColor="#f59e0b" />
        </linearGradient>
      </defs>
      <path d="M30 22h60v18c0 20-13 34-30 34S30 60 30 40z" fill="url(#tr)" />
      <path d="M30 28H16c0 16 8 26 20 28M90 28h14c0 16-8 26-20 28" stroke="#f59e0b" strokeWidth="6" fill="none" strokeLinecap="round" />
      <rect x="52" y="72" width="16" height="16" fill="#f59e0b" />
      <rect x="38" y="88" width="44" height="12" rx="4" fill="#fbbf24" />
      <rect x="32" y="98" width="56" height="10" rx="4" fill="#5b35f2" />
      <path d="M60 32l4 8 9 1.3-6.5 6.3 1.5 9-8-4.3-8 4.3 1.5-9-6.5-6.3 9-1.3z" fill="#fff" opacity=".9" />
    </svg>
  );
}
