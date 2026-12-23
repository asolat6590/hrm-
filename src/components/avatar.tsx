const PALETTE = [
  "from-brand-400 to-brand-600",
  "from-emerald-400 to-teal-600",
  "from-amber-400 to-orange-600",
  "from-pink-400 to-rose-600",
  "from-sky-400 to-indigo-600",
  "from-violet-400 to-fuchsia-600",
];

export function Avatar({
  name,
  size = "md",
}: {
  name: string;
  size?: "md" | "lg";
}) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  const hash = [...name].reduce((a, c) => a + c.charCodeAt(0), 0);
  const cls = size === "lg" ? "size-14 text-lg" : "size-10 text-sm";
  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br font-semibold text-white shadow-md ${cls} ${PALETTE[hash % PALETTE.length]}`}
    >
      {initials}
    </span>
  );
}
