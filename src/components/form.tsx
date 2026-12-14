"use client";

import { createContext, startTransition, useActionState, useContext, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { useFormStatus } from "react-dom";

export type FormState = { error?: string; ok?: string } | undefined;

/** Estado "enviando" del ActionForm (envía con onSubmit, no con la acción nativa). */
const PendingContext = createContext(false);

export function SubmitButton({
  children, className = "btn btn-primary", pendingText, disabled = false,
}: { children: ReactNode; className?: string; pendingText?: string; disabled?: boolean }) {
  const { pending: nativePending } = useFormStatus();
  const contextPending = useContext(PendingContext);
  const pending = nativePending || contextPending;
  return (
    <button type="submit" className={className} disabled={pending || disabled}>
      {pending ? pendingText ?? "Procesando…" : children}
    </button>
  );
}

/** Formulario con server action y mensajes de error/éxito.
 *  Si la acción devuelve un error, los campos conservan lo que el usuario escribió (para que corrija).
 *  Si sale bien, el formulario vuelve a sus valores iniciales (los nuevos datos guardados).
 *  keepValues: nunca se vacía, ni siquiera tras un envío exitoso. */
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
  const formRef = useRef<HTMLFormElement>(null);
  const submitted = useRef(false);

  useEffect(() => {
    if (isPending || !submitted.current) return;
    submitted.current = false;
    if (!keepValues && !state?.error) formRef.current?.reset();
  }, [isPending, state, keepValues]);

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (isPending) return;
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLElement | null;
    const fd = new FormData(e.currentTarget, submitter);
    submitted.current = true;
    startTransition(() => formAction(fd));
  }
  return (
    <PendingContext.Provider value={isPending}>
      <form ref={formRef} onSubmit={onSubmit} className={className}>
        {state?.error && <p role="alert" className="mb-3 rounded-lg bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">{state.error}</p>}
        {state?.ok && <p role="status" className="mb-3 rounded-lg bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">{state.ok}</p>}
        {children}
      </form>
    </PendingContext.Provider>
  );
}
