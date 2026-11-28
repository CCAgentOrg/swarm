"use client";

import { useState } from "react";

/** Copy-to-clipboard button with a short confirmation state. */
export default function CopyButton({ text, label = "copy" }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      className="copybtn"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1600);
        } catch {
          /* clipboard unavailable */
        }
      }}
      aria-label={`Copy ${text} to clipboard`}
    >
      {copied ? "copied ✓" : label}
    </button>
  );
}
