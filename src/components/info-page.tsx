import type { ReactNode } from "react";

export function InfoPage({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <div className="bg-surface">
      <div className="bg-navy-900 text-white">
        <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
          <h1 className="text-4xl font-extrabold tracking-[-0.03em] sm:text-5xl">{title}</h1>
          {subtitle && <p className="mt-3 text-lg text-brand-100">{subtitle}</p>}
        </div>
      </div>
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6">
        <div className="card space-y-4 p-8 text-sm leading-relaxed text-slate-600 [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-navy-900 [&_li]:ml-5 [&_li]:list-disc">
          {children}
        </div>
      </div>
    </div>
  );
}
