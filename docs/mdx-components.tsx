import Callout from "@/components/Callout";
import Card, { Cards } from "@/components/Card";
import CodeBlock from "@/components/CodeBlock";
import Steps from "@/components/Steps";
import Badge from "@/components/Badge";
import type { MDXComponents } from "mdx/types";
import Link from "next/link";

const isInternal = (href: string) => href.startsWith("/") && !href.startsWith("//");

/**
 * Components available inside every .mdx file, plus the mappings that give
 * plain markdown the site's styling. Required by @next/mdx with the App Router.
 */
const components: MDXComponents = {
  a: ({ href = "", children, ...rest }) => {
    if (isInternal(href)) {
      return (
        <Link href={href} {...rest}>
          {children}
        </Link>
      );
    }
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  },
  // Code fences: a labelled block with a copy button.
  pre: ({ children }) => <CodeBlock>{children}</CodeBlock>,
  // Markdown tables have no wrapper of their own; give them a scroll container.
  table: ({ children }) => (
    <div className="table-wrap">
      <table>{children}</table>
    </div>
  ),
  Callout,
  Card,
  Cards,
  Steps,
  Badge,
};

export function useMDXComponents(): MDXComponents {
  return components;
}
