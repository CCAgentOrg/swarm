import type { ReactNode } from "react";
import Link from "next/link";

/** A grid of {@link Card}s. */
export function Cards({ children }: { children: ReactNode }) {
  return <div className="cards">{children}</div>;
}

/** A titled box; with `href` the whole card becomes a link. */
export default function Card({
  title,
  href,
  children,
}: {
  title: string;
  href?: string;
  children?: ReactNode;
}) {
  const body = (
    <>
      <strong className="card-title">{title}</strong>
      {children ? <div className="card-body">{children}</div> : null}
    </>
  );
  if (!href) return <div className="card">{body}</div>;
  return (
    <Link className="card card-link" href={href}>
      {body}
    </Link>
  );
}
