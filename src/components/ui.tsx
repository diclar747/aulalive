import Link from "next/link";
import type { ReactNode } from "react";
import {
  Atom, BookOpen, Calculator, Code2, FlaskConical, Globe2, Music, Palette, Sigma, Dna, Landmark, PenTool, Brain, Heart, HeartHandshake,
  House, Scale, Gavel, Baby, Briefcase, Rocket, TrendingUp, Building, ChefHat, CakeSlice, Sandwich, Sparkles, Brush, type LucideIcon,
} from "lucide-react";
import { initials } from "@/lib/format";

export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  // Libro abierto sobre un mosaico azul, con el punto coral de "en vivo"
  return (
    <svg viewBox="0 0 40 40" className={className} aria-hidden>
      <rect x="1" y="3" width="36" height="36" rx="11" fill="#2639cc" />
      <path d="M8.5 14.5c3.8-1.6 7.4-1.2 10.5 1.2v15.2c-3.1-2.2-6.7-2.7-10.5-1.3V14.5Z" fill="#fff" />
      <path d="M29.5 14.5c-3.8-1.6-7.4-1.2-10.5 1.2v15.2c3.1-2.2 6.7-2.7 10.5-1.3V14.5Z" fill="#dfe6ff" />
      <path d="m16.6 19.4 5.4 3.1-5.4 3.1v-6.2Z" fill="#2639cc" />
      <circle cx="33.5" cy="6.5" r="5.5" fill="#ff5f3a" stroke="#fff" strokeWidth="2" />
    </svg>
  );
}

export function Logo({ dark = false, className = "" }: { dark?: boolean; className?: string }) {
  return (
    <Link href="/" className={`flex items-center gap-2.5 ${className}`} aria-label="AulaLive inicio">
      <LogoMark />
      <span className={`text-[1.35rem] font-extrabold tracking-[-0.03em] ${dark ? "text-white" : "text-navy-900"}`}>
        Aula<span className={dark ? "text-coral-400" : "text-coral-600"}>Live</span>
      </span>
    </Link>
  );
}

const AVATAR_GRADIENTS = [
  "from-brand-600 to-electric-500",
  "from-pink-500 to-orange-400",
  "from-emerald-500 to-teal-400",
  "from-amber-500 to-rose-400",
  "from-sky-500 to-indigo-500",
  "from-fuchsia-500 to-purple-500",
];

export function Avatar({ name, src, size = 40, className = "" }: { name: string; src?: string | null; size?: number; className?: string }) {
  if (src) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- avatares chicos servidos tal cual
      <img src={src} alt="" width={size} height={size} loading="lazy" className={`inline-block shrink-0 rounded-full object-cover ring-2 ring-white ${className}`} style={{ width: size, height: size }} />
    );
  }
  const idx = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_GRADIENTS.length;
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br ${AVATAR_GRADIENTS[idx]} font-bold text-white ring-2 ring-white ${className}`}
      style={{ width: size, height: size, fontSize: size * 0.36 }}
      aria-hidden
    >
      {initials(name)}
    </span>
  );
}

const SUBJECT_ICONS: Record<string, LucideIcon> = {
  calculator: Calculator,
  atom: Atom,
  flask: FlaskConical,
  globe: Globe2,
  code: Code2,
  music: Music,
  palette: Palette,
  sigma: Sigma,
  dna: Dna,
  landmark: Landmark,
  pen: PenTool,
  book: BookOpen,
  brain: Brain,
  heart: Heart,
  "heart-handshake": HeartHandshake,
  house: House,
  scale: Scale,
  gavel: Gavel,
  baby: Baby,
  briefcase: Briefcase,
  rocket: Rocket,
  trending: TrendingUp,
  building: Building,
  chef: ChefHat,
  cake: CakeSlice,
  sandwich: Sandwich,
  sparkles: Sparkles,
  brush: Brush,
};

export function SubjectIcon({ icon, className = "h-5 w-5" }: { icon: string; className?: string }) {
  const I = SUBJECT_ICONS[icon] ?? BookOpen;
  return <I className={className} />;
}

type Tone = "violet" | "blue" | "green" | "amber" | "red" | "gray";
const TONES: Record<Tone, string> = {
  violet: "bg-brand-100 text-brand-700",
  blue: "bg-blue-100 text-blue-700",
  green: "bg-emerald-100 text-emerald-700",
  amber: "bg-amber-100 text-amber-700",
  red: "bg-rose-100 text-rose-700",
  gray: "bg-slate-100 text-slate-600",
};

export function Badge({ tone = "violet", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`badge ${TONES[tone]}`}>{children}</span>;
}

const STATUS_TONE: Record<string, Tone> = {
  PENDING_PAYMENT: "amber", CONFIRMED: "blue", IN_PROGRESS: "violet", COMPLETED: "green", CANCELLED: "gray",
  NO_SHOW: "red", DISPUTED: "red", REFUNDED: "gray", EXPIRED: "gray",
  CREATED: "amber", PAID: "green", FAILED: "red",
  REQUESTED: "amber", IN_REVIEW: "blue", APPROVED: "green", REJECTED: "red", IN_PROCESS: "violet",
  DRAFT: "gray", SUBMITTED: "amber", SUSPENDED: "red", NEEDS_UPDATE: "amber", ACTIVE: "green", BLOCKED: "red",
};

export const STATUS_LABEL: Record<string, string> = {
  PENDING_PAYMENT: "Pendiente de pago", CONFIRMED: "Confirmada", IN_PROGRESS: "En curso", COMPLETED: "Completada",
  CANCELLED: "Cancelada", NO_SHOW: "No asistió", DISPUTED: "En disputa", REFUNDED: "Reembolsada", EXPIRED: "Expirada",
  CREATED: "Creada", PAID: "Pagado", FAILED: "Rechazado",
  REQUESTED: "Solicitado", IN_REVIEW: "En revisión", APPROVED: "Aprobado", REJECTED: "Rechazado", IN_PROCESS: "En proceso",
  DRAFT: "Borrador", SUBMITTED: "Enviado", SUSPENDED: "Suspendido", NEEDS_UPDATE: "Requiere actualización",
  ACTIVE: "Activo", BLOCKED: "Bloqueado",
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? "gray"}>{STATUS_LABEL[status] ?? status}</Badge>;
}

export function StatCard({
  label, value, hint, icon, tone = "violet", href,
}: { label: string; value: ReactNode; hint?: ReactNode; icon?: ReactNode; tone?: "violet" | "blue" | "green" | "amber" | "solid"; href?: string }) {
  const toneCls = {
    violet: "bg-brand-50 text-brand-600",
    blue: "bg-blue-50 text-blue-600",
    green: "bg-emerald-50 text-emerald-600",
    amber: "bg-amber-50 text-amber-600",
    solid: "bg-white/20 text-white",
  }[tone];
  const solid = tone === "solid";
  const body = (
    <div className={`h-full p-4 ${solid ? "rounded-[1.1rem] bg-brand-gradient text-white shadow-lg shadow-brand-600/25" : "card"}`}>
      <div className="flex items-start gap-3">
        {icon && <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${toneCls}`}>{icon}</span>}
        <div className="min-w-0">
          <p className={`text-xs font-semibold ${solid ? "text-white/80" : "text-slate-500"}`}>{label}</p>
          <p className="mt-0.5 text-xl font-bold tracking-tight">{value}</p>
          {hint && <p className={`mt-1 text-xs ${solid ? "text-white/80" : "text-slate-500"}`}>{hint}</p>}
        </div>
      </div>
    </div>
  );
  return href ? <Link href={href} className="block transition hover:-translate-y-0.5">{body}</Link> : body;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-navy-900">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
      </div>
      {actions}
    </div>
  );
}

export function EmptyState({ title, text, action }: { title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-200 px-6 py-10 text-center">
      <p className="font-semibold text-navy-900">{title}</p>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-500">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function Stars({ value, className = "" }: { value: number; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-0.5 text-amber-400 ${className}`} aria-label={`${value.toFixed(1)} de 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <svg key={i} viewBox="0 0 20 20" className="h-3.5 w-3.5" fill={i <= Math.round(value) ? "currentColor" : "#e5e7eb"}>
          <path d="M10 1.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L10 14.9l-5.2 2.7 1-5.8L1.5 7.7l5.9-.8L10 1.5z" />
        </svg>
      ))}
    </span>
  );
}
