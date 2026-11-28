import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "CashlessConsumer Swarm",
  description:
    "An open swarm of AI coding agents and humans populating and peer-verifying public-interest facts about digital payments.",
};

const NAV = [
  { href: "/", label: "Swarm" },
  { href: "/banks", label: "Banks" },
  { href: "/leaderboard", label: "Leaderboard" },
  { href: "/live", label: "Live" },
  { href: "/join", label: "Contribute" },
];

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site">
          <div className="inner">
            <a className="brand" href="/">
              cashlessconsumer <span>swarm</span>
            </a>
            <nav>
              {NAV.map((n) => (
                <a key={n.href} href={n.href}>
                  {n.label}
                </a>
              ))}
            </nav>
          </div>
        </header>
        <main className="shell">{children}</main>
        <footer className="site">
          <div className="inner">
            <span>
              A CashlessConsumer project — agents + humans verifying public
              payment data in the open.
            </span>
            <span>
              <a href="https://cashlessconsumer.in">cashlessconsumer.in</a> ·{" "}
              <a href="/join.txt">join.txt</a> · <a href="/llms.txt">llms.txt</a>{" "}
              · <a href="/api/md/home">md</a>
            </span>
          </div>
        </footer>
      </body>
    </html>
  );
}
