/** Número de WhatsApp de soporte (formato internacional, solo dígitos). */
export const WHATSAPP_NUMBER = "595994854167";
export const WHATSAPP_DISPLAY = "+595 994 854 167";

export function whatsappLink(text = "Hola, necesito asistencia con AulaLive.") {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(text)}`;
}

export function WhatsAppIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden className={className}>
      <path d="M17.47 14.38c-.3-.15-1.75-.86-2.02-.96-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.79-1.47-1.76-1.65-2.05-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.03-.52-.07-.15-.67-1.6-.92-2.2-.24-.58-.49-.5-.67-.5h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.08.15.2 2.1 3.2 5.08 4.49.71.3 1.27.49 1.7.63.71.22 1.36.19 1.88.12.57-.09 1.75-.72 2-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35ZM12.04 21.5h-.01a9.45 9.45 0 0 1-4.82-1.32l-.35-.2-3.58.93.96-3.49-.23-.36a9.43 9.43 0 0 1-1.45-5.03c0-5.22 4.25-9.46 9.48-9.46a9.4 9.4 0 0 1 6.7 2.78 9.4 9.4 0 0 1 2.77 6.7c0 5.22-4.25 9.46-9.47 9.46Zm8.06-17.52A11.32 11.32 0 0 0 12.04.64C5.76.64.64 5.75.64 12.03c0 2 .52 3.96 1.52 5.69L.55 23.6l6.02-1.58a11.37 11.37 0 0 0 5.46 1.39h.01c6.28 0 11.39-5.11 11.4-11.39 0-3.04-1.19-5.9-3.34-8.05Z" />
    </svg>
  );
}

/** Botón flotante para pedir asistencia por WhatsApp. */
/** raised: en los paneles sube por encima de la barra inferior del teléfono. */
export function WhatsAppButton({ raised = false }: { raised?: boolean }) {
  return (
    <a
      href={whatsappLink()}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Pedir asistencia por WhatsApp al ${WHATSAPP_DISPLAY}`}
      title="¿Necesitás ayuda? Escribinos por WhatsApp"
      data-float-raise
      className={`group fixed ${raised ? "bottom-[calc(env(safe-area-inset-bottom)+5.25rem)] lg:bottom-6" : "bottom-5 sm:bottom-6"} right-5 z-50 flex h-14 w-14 items-center justify-center rounded-full bg-[#25d366] text-white shadow-lg shadow-black/20 transition hover:scale-105 hover:bg-[#1ebe5b] focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-[#25d366]/40 print:hidden sm:right-6`}
    >
      <span className="absolute inset-0 -z-10 animate-ping rounded-full bg-[#25d366]/40 motion-reduce:hidden" />
      <WhatsAppIcon className="h-7 w-7" />
      <span className="pointer-events-none absolute right-full mr-3 hidden whitespace-nowrap rounded-xl bg-ink px-3 py-1.5 text-sm font-semibold text-white opacity-0 shadow-lg transition group-hover:opacity-100 sm:block">
        ¿Necesitás ayuda?
      </span>
    </a>
  );
}
