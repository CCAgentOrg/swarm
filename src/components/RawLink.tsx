import type { ReactNode } from "react";

/**
 * Plain anchor for raw endpoints (/api/md/*, ledger JSON, protocol files).
 * These are API routes, not app pages, so client-side Link navigation and RSC
 * prefetch don't apply — literal hrefs go through this component to make that
 * intent explicit.
 */
export default function RawLink({
  href,
  className,
  children,
}: {
  href: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <a href={href} className={className}>
      {children}
    </a>
  );
}
