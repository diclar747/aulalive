"use client";

import { createContext, startTransition, useActionState, useContext, type FormEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

export type FormState = { error?: string; ok?: string } | undefined;

/** Estado "enviando" para formularios que no usan la acción nativa (keepValues). */
const PendingContext = createContext(false);

export function SubmitButton({ children, className = "btn btn-primary", pendingText }: { children: ReactNode; className?: string; pendingText?: string }) {
  const { pending: nativePending } = useFormStatus();
  const contextPending = useContext(PendingContext);
  const pending = nativePending || contextPending;
  return (
    <button type="submit" className={className} disabled={pending}>
      {pending ? pendingText ?? "Procesando…" : children}
    </button>
  );
}

/** Formulario con server action y mensajes de error/éxito.
 *  keepValues: no vacía los campos al enviar (útil si hay error y el usuario debe corregir). */
export function ActionForm({
  action,
  children,
  className = "",
  keepValues = false,
}: {
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  children: ReactNode;
  className?: string;
  keepValues?: boolean;
}) {
  const [state, formAction, isPending] = useActionState(action, undefined);
  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    const fd = new FormData(e.currentTarget);
    startTransition(() => formAction(fd));
  }
  return (
    <PendingContext.Provider value={keepValues && isPending}>
      <form {...(keepValues ? { onSubmit } : { action: formAction })} className={className}>
        {state?.error && <p className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.error}</p>}
        {state?.ok && <p className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">{state.ok}</p>}
        {children}
      </form>
    </PendingContext.Provider>
  );
}
