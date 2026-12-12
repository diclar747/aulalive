"use client";

export function ReloadButton() {
  return (
    <button type="button" onClick={() => window.location.reload()} className="btn btn-accent mt-8">
      Reintentar
    </button>
  );
}
