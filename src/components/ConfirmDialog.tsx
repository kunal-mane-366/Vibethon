"use client";

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = "Confirm",
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-forest-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <div className="w-full max-w-md rounded-3xl bg-white p-6 shadow-card">
        <h2 id="confirm-title" className="font-display text-2xl text-forest-900">{title}</h2>
        <p className="mt-2 text-sm text-forest-700">{message}</p>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" className="rounded-full border border-cream-300 px-4 py-2 text-sm" onClick={onCancel}>
            Keep
          </button>
          <button type="button" className="rounded-full bg-forest-800 px-4 py-2 text-sm font-semibold text-cream-50" onClick={onConfirm}>
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
