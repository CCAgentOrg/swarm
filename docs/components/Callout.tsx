import type { ReactNode } from "react";

type Tone = "note" | "warn" | "danger";

const TITLES: Record<Tone, string> = {
  note: "Note",
  warn: "Important",
  danger: "Caution",
};

/** A highlighted aside. Use sparingly — one per screen reads best. */
export default function Callout({
  type = "note",
  title,
  children,
}: {
  type?: Tone;
  title?: string;
  children: ReactNode;
}) {
  return (
    <aside className={`callout ${type}`} role={type === "danger" ? "alert" : "note"}>
      <p className="callout-title">{title ?? TITLES[type]}</p>
      <div className="callout-body">{children}</div>
    </aside>
  );
}
