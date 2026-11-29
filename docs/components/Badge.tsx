import type { ReactNode } from "react";

/** A small inline label, e.g. an HTTP method or a status tag. */
export default function Badge({
  children,
  tone = "neutral",
}: {
  children: ReactNode;
  tone?: "neutral" | "ok" | "warn" | "bad" | "get" | "post";
}) {
  return <span className={`badge ${tone}`}>{children}</span>;
}
