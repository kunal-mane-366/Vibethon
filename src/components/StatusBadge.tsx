const STYLES: Record<string, string> = {
  AVAILABLE: "bg-emerald-100 text-emerald-800",
  RESERVED: "bg-blue-100 text-blue-800",
  OCCUPIED: "bg-red-100 text-red-800",
  CLEANING: "bg-orange-100 text-orange-800",
  PENDING: "bg-amber-100 text-amber-800",
  CONFIRMED: "bg-blue-100 text-blue-800",
  CHECKED_IN: "bg-indigo-100 text-indigo-800",
  SEATED: "bg-red-100 text-red-800",
  COMPLETED: "bg-emerald-100 text-emerald-800",
  CANCELLED: "bg-stone-200 text-stone-700",
  NO_SHOW: "bg-rose-100 text-rose-800",
  WAITING: "bg-amber-100 text-amber-800",
};

export function StatusBadge({ value }: { value: string }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold tracking-wide ${STYLES[value] || "bg-cream-200 text-forest-800"}`}>
      {value.replaceAll("_", " ")}
    </span>
  );
}
