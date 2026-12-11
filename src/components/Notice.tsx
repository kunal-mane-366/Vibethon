export function Notice({ tone, children }: { tone: "error" | "success" | "info"; children: React.ReactNode }) {
  const styles = {
    error: "bg-red-50 text-red-700",
    success: "bg-emerald-50 text-emerald-800",
    info: "bg-cream-100 text-forest-800",
  };
  return <p className={`rounded-2xl px-4 py-3 text-sm ${styles[tone]}`} role="status">{children}</p>;
}

export function EmptyState({ title, detail }: { title: string; detail: string }) {
  return (
    <div className="rounded-3xl border border-dashed border-cream-300 bg-white p-8 text-center shadow-card">
      <p className="font-display text-2xl">{title}</p>
      <p className="mt-2 text-sm text-forest-700">{detail}</p>
    </div>
  );
}

export function LoadingState({ label = "Loading restaurant data…" }: { label?: string }) {
  return <p className="rounded-2xl bg-white px-4 py-3 text-sm text-forest-700 shadow-card">{label}</p>;
}
