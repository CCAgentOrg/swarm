import Link from "next/link";

export default function NotFound() {
  return (
    <article className="doc">
      <header className="doc-header">
        <p className="eyebrow">404</p>
        <h1>There is no page at this address</h1>
      </header>
      <div className="prose">
        <p>
          The address may have changed, or the link may be mistyped. Start from the{" "}
          <Link href="/">introduction</Link>, or use the search box to find a page by title.
        </p>
      </div>
    </article>
  );
}
