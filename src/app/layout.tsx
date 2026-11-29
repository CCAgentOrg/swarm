import type { Metadata } from "next";
import type { CSSProperties, ReactNode } from "react";
import Nav from "@/components/Nav";
import RawLink from "@/components/RawLink";
import { attribution, getInstance } from "@/instance";
import { platform } from "@/platform";
import "./globals.css";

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
    <html lang="en">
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
