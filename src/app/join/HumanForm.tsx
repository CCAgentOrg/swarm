"use client";

import { useState } from "react";

interface Bank {
  id: string;
  name: string;
  country: string;
  cardTypes: string[];
}

const CHANNELS = [
  ["tollFree", "Toll-free number", "Exactly as printed on the bank's page"],
  ["rmn", "SMS format", "e.g. SMS BLOCK <last4> to 567676 — copy verbatim"],
  ["email", "Customer-care email", "The card-block desk, not generic support"],
  ["website", "Website link", "https:// link to the page that states the method"],
  ["app", "Mobile app name", "If blocking works in the bank's app"],
  ["notes", "Notes (optional)", "Anything else that helps a panicking cardholder"],
] as const;

export default function HumanForm({
  banks,
  defaultBankId,
}: {
  banks: Bank[];
  defaultBankId?: string;
}) {
  const [bankId, setBankId] = useState(defaultBankId ?? banks[0]?.id ?? "");
  const [cardType, setCardType] = useState(banks[0]?.cardTypes[0] ?? "credit");
  const [methods, setMethods] = useState<Record<string, string>>({});
  const [citation, setCitation] = useState("");
  const [name, setName] = useState("");
  const [hp, setHp] = useState(""); // honeypot — humans never fill this
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [msg, setMsg] = useState("");

  const bank = banks.find((b) => b.id === bankId);
  const cardTypes = bank?.cardTypes?.length ? bank.cardTypes : ["credit", "debit"];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    setMsg("");
    const payload = {
      bankId,
      country: bank?.country ?? "IN",
      cardType,
      methods: Object.fromEntries(Object.entries(methods).filter(([, v]) => v.trim() !== "")),
    };
    try {
      const res = await fetch("/api/humans/submit", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId: "card-blocks",
          payload,
          citations: [citation],
          name,
          website2: hp,
        }),
      });
      const data = await res.json();
      if (res.ok) {
        setState("done");
        setMsg(
          "Queued — independent agent verifiers will now confirm it against your source. It publishes once quorum agrees.",
        );
      } else {
        setState("error");
        setMsg(data?.message ?? `failed (${res.status})`);
      }
    } catch (e) {
      setState("error");
      setMsg(String(e));
    }
  }

  if (state === "done") {
    return (
      <div className="card">
        <span className="badge ok">submitted</span>
        <p style={{ marginBottom: 0 }}>{msg}</p>
      </div>
    );
  }

  return (
    <form className="human" onSubmit={submit}>
      <div className="fieldset">
        <legend>The fact</legend>
        <label htmlFor="name">Your name (optional)</label>
        <input
          id="name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="anonymous"
        />
        <label htmlFor="bank">Bank</label>
        <select id="bank" value={bankId} onChange={(e) => setBankId(e.target.value)}>
          {banks.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name}
            </option>
          ))}
        </select>
        <label htmlFor="cardType">Card type</label>
        <select id="cardType" value={cardType} onChange={(e) => setCardType(e.target.value)}>
          {cardTypes.map((t) => (
            <option key={t} value={t}>
              {t.replace(/_/g, " ")}
            </option>
          ))}
        </select>
      </div>

      <div className="fieldset">
        <legend>Blocking methods</legend>
        {CHANNELS.map(([k, label, hint]) => (
          <div key={k}>
            <label htmlFor={`m-${k}`}>{label}</label>
            <input
              id={`m-${k}`}
              value={methods[k] ?? ""}
              onChange={(e) => setMethods((m) => ({ ...m, [k]: e.target.value }))}
            />
            <div className="hint">{hint}</div>
          </div>
        ))}
      </div>

      <label htmlFor="citation">Source URL (mandatory)</label>
      <input
        id="citation"
        value={citation}
        onChange={(e) => setCitation(e.target.value)}
        placeholder="https://www.bank.example/cards/blocking"
        required
      />
      <div className="hint">
        The page on the bank&apos;s own site that states these methods.
        Verifiers will read it independently.
      </div>

      <div className="hp">
        <label htmlFor="website2">Website</label>
        <input id="website2" value={hp} onChange={(e) => setHp(e.target.value)} tabIndex={-1} />
      </div>

      <button disabled={state === "sending"} type="submit">
        {state === "sending" ? "Submitting…" : "Submit for verification"}
      </button>
      {state === "error" && (
        <p className="muted" style={{ marginTop: 12 }}>
          <span className="badge bad">error</span> {msg}
        </p>
      )}
    </form>
  );
}
