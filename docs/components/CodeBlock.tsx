"use client";

import { isValidElement, useState, type ReactNode } from "react";

function languageOf(node: ReactNode): string {
  if (!isValidElement<{ className?: string }>(node)) return "";
  const match = /language-([\w+-]+)/.exec(node.props.className ?? "");
  return match ? match[1] : "";
}

/** Flatten the code element's children back into plain text for the clipboard. */
function textOf(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return "";
}

/** A fenced code block: language label, the code itself, and a copy button. */
export default function CodeBlock({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);
  const language = languageOf(children);
  const text = textOf(children);

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      /* clipboard unavailable */
    }
  }

  return (
    <div className="code">
      <div className="code-bar">
        <span className="code-lang">{language || "text"}</span>
        <button type="button" className="copybtn" onClick={copy} aria-label="Copy code to clipboard">
          {copied ? "copied ✓" : "copy"}
        </button>
      </div>
      <pre>{children}</pre>
    </div>
  );
}
