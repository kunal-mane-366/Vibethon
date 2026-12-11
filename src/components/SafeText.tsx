export function SafeText({
  value,
  className,
  truncate = false,
}: {
  value?: string | null;
  className?: string;
  truncate?: boolean;
}) {
  const text = value ?? "";
  return (
    <span className={`${truncate ? "block max-w-[16rem] truncate" : "break-words"} ${className || ""}`} title={text}>
      {text}
    </span>
  );
}
