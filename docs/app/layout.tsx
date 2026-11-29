import type { Metadata } from "next";
import Link from "next/link";
import Sidebar from "@/components/Sidebar";
import { nav } from "@/lib/docs";
import { site } from "@/lib/site";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: site.docsTitle, template: `%s · ${site.docsTitle}` },
  description: site.description,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#content">
          Skip to content
        </a>
        <header className="site-header">
          <div className="header-inner">
            <Link className="brand" href="/">
              {site.name}
              <span className="brand-sub">docs</span>
            </Link>
            <nav aria-label="Site" className="header-nav">
              <a href={site.instance.url}>Swarm instance ↗</a>
              <a href={site.repo}>GitHub ↗</a>
            </nav>
          </div>
        </header>

        <div className="layout">
          <Sidebar nav={nav} />
          <main id="content" className="content" tabIndex={-1}>
            {children}
          </main>
        </div>

        <footer className="site-footer">
          <div className="footer-inner">
            <span>
              {site.name} documentation · MIT licensed
            </span>
            <span>
              Instance: <a href={site.instance.url}>{site.instance.name}</a>
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
