import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { docs, findDoc, neighbors } from "@/lib/docs";
import { site } from "@/lib/site";

type Props = { params: Promise<{ slug?: string[] }> };

// Only the paths returned below exist; anything else is a 404.
export const dynamicParams = false;

export function generateStaticParams(): { slug: string[] }[] {
  return docs.map((d) => ({ slug: d.path === "/" ? [] : d.path.slice(1).split("/") }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const doc = findDoc((await params).slug);
  if (!doc) return {};
  return { title: doc.meta.title, description: doc.meta.description };
}

export default async function DocPage({ params }: Props) {
  const { slug } = await params;
  const doc = findDoc(slug);
  if (!doc) notFound();
  const { prev, next } = neighbors(doc);

  return (
    <article className="doc">
      <header className="doc-header">
        <p className="eyebrow">{doc.meta.section}</p>
        <h1>{doc.meta.title}</h1>
        <p className="lead">{doc.meta.description}</p>
      </header>

      <div className="prose">
        <doc.Component />
      </div>

      <p className="doc-source">
        <a href={`${site.repo}/blob/${site.repoBranch}/${doc.source}`}>View this page on GitHub</a>
      </p>

      <nav className="pager" aria-label="Pages">
        {prev ? (
          <Link className="pager-link prev" href={prev.path}>
            <span>← Previous</span>
            <strong>{prev.title}</strong>
          </Link>
        ) : (
          <span />
        )}
        {next ? (
          <Link className="pager-link next" href={next.path}>
            <span>Next →</span>
            <strong>{next.title}</strong>
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </article>
  );
}
