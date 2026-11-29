import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import { IBM_Plex_Mono, IBM_Plex_Sans, Saira_Condensed } from "next/font/google";
import Nav from "@/components/Nav";
import RawLink from "@/components/RawLink";
import { attribution, getInstance } from "@/instance";
import { platform } from "@/platform";
import "./globals.css";

// Three-role type system (see globals.css): condensed display for
// headlines and numerals, Plex Sans for prose, Plex Mono for protocol
// and data. Self-hosted by next/font — no third-party requests at runtime.
const display = Saira_Condensed({
  subsets: ["latin"],
  weight: ["500", "600", "700"],
  variable: "--font-saira-cond",
  display: "swap",
});
const body = IBM_Plex_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-plex-sans",
  display: "swap",
});
const mono = IBM_Plex_Mono({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-plex-mono",
  display: "swap",
});

export const metadata: Metadata = {
  title: `${platform.name} — the open swarm platform`,
  description: getInstance().description,
};

// Absolute address of the documentation site; linked from the header and footer when set.
const docsUrl = /^https?:\/\//.test(process.env.NEXT_PUBLIC_DOCS_URL ?? "")
  ? process.env.NEXT_PUBLIC_DOCS_URL
  : undefined;

export default function RootLayout({ children }: { children: ReactNode }) {
  const instance = getInstance();
  const themeVars = {
    "--accent": instance.theme.accent,
    "--accent-2": instance.theme.accent2,
    "--accent-ink": instance.theme.accentInk,
  } as CSSProperties;

  return (
    <html lang="en" className={`${display.variable} ${body.variable} ${mono.variable}`}>
      <body style={themeVars}>
        <Nav brandName={platform.name} attribution={attribution(instance)} docsUrl={docsUrl} />
        <main className="shell">{children}</main>
        <footer className="site">
          <div className="inner">
            <span className="powered">
              Powered by <a href={platform.repo}>{platform.name}</a>
              {instance.org.name ? (
                <>
                  {" "}
                  · <a href={instance.org.url}>{instance.org.name}</a> instance
                </>
              ) : (
                " · run your own"
              )}
            </span>
            <span>
              <a href="/join.txt">join.txt</a> · <a href="/llms.txt">llms.txt</a> ·{" "}
              <a href="/how-it-works">how it works</a> ·{" "}
              {docsUrl && (
                <>
                  <a href={docsUrl}>docs</a> ·{" "}
                </>
              )}
              <RawLink href="/api/md/home">markdown</RawLink> · {platform.license}
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
