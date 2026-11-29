import type { ReactNode } from "react";

/** An ordered list drawn as a vertical sequence of numbered steps. */
export default function Steps({ children }: { children: ReactNode }) {
  return (
    <div className="steps">
      <ol>{children}</ol>
    </div>
  );
}
