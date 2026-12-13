"use client";
import Image from "next/image";
import { useEffect, useState, useRef } from "react";
type Data = {
  tickets: { id: string; attendee_name: string; status: string; qr: string }[];
  requests: {
    id: string;
    quantity: number;
    status: string;
    unit_price_ore: number;
  }[];
  options: { id: string; name: string; price: number; max: number }[];
};
const btn =
  "min-h-12 rounded-xl bg-[#140249] px-4 py-3 text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#140249] disabled:opacity-50";
const field =
  "min-h-12 w-full rounded-lg border border-[#140249] bg-white p-3 text-[#140249]";
export function PartnerTickets({
  companyId,
  eventId,
}: {
  companyId: string;
  eventId: string;
}) {
  const [data, setData] = useState<Data>({
    tickets: [],
    requests: [],
    options: [],
  });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const requestId = useRef<string | null>(null);
  const [optionId, setOptionId] = useState("");
  const [quantity, setQuantity] = useState(1);
  const option = data.options.find((o) => o.id === optionId);
  async function refresh() {
    const r = await fetch(
      `/api/partner-tickets?companyId=${companyId}&eventId=${eventId}`,
      { cache: "no-store" },
    );
    const value = await r.json();
    if (!r.ok) throw new Error(value.error);
    setData(value);
  }
  useEffect(() => {
    void refresh().catch((e) => setMessage(e.message));
  }, [companyId, eventId]); // eslint-disable-line react-hooks/exhaustive-deps
  async function submit(payload: object) {
    setBusy(true);
    try {
      const r = await fetch("/api/partner-tickets", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...payload, companyId, eventId }),
      });
      const value = await r.json();
      if (!r.ok) throw new Error(value.error);
      requestId.current = null;
      await refresh();
      setMessage(
        value.emailSent === false
          ? "Billetten er lagret, men e-posten ble ikke sendt. Gjenta utstedelsen med samme e-post for å prøve igjen."
          : "Lagret.",
      );
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Kunne ikke lagre.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="grid gap-6 rounded-2xl bg-white p-6 text-[#140249]">
      <p role="status">{message}</p>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          const f = new FormData(e.currentTarget);
          void submit({
            action: "issue",
            name: f.get("name"),
            email: f.get("email"),
          });
        }}
      >
        <h2 className="text-xl font-bold">Utsted ansattbillett</h2>
        <label>
          Fullt navn
          <input
            className={field}
            name="name"
            autoComplete="name"
            required
            minLength={2}
          />
        </label>
        <label>
          E-post
          <input
            className={field}
            name="email"
            type="email"
            autoComplete="email"
            required
          />
        </label>
        <button className={btn} disabled={busy}>
          Utsted innenfor godkjent kvote
        </button>
      </form>
      <form
        className="grid gap-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (!option) return;
          const f = new FormData(e.currentTarget);
          requestId.current ??= crypto.randomUUID();
          void submit({
            action: "request",
            id: requestId.current,
            addonId: option.id,
            quantity,
            expectedUnitPrice: option.price,
            billingReference: f.get("reference"),
          });
        }}
      >
        <h2 className="text-xl font-bold">Be om ekstra billetter</h2>
        <p>
          OSH må godkjenne før kvoten økes. Godkjente tillegg faktureres
          bedriften.
        </p>
        <label>
          Billettype
          <select
            className={field}
            value={optionId}
            onChange={(e) => {
              setOptionId(e.target.value);
              requestId.current = null;
            }}
            required
          >
            <option value="">Velg billettype</option>
            {data.options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name} — {(o.price / 100).toLocaleString("nb-NO")} kr eks.
                mva.
              </option>
            ))}
          </select>
        </label>
        <label>
          Antall
          <input
            className={field}
            type="number"
            min={1}
            max={option?.max ?? 100}
            value={quantity}
            onChange={(e) => {
              setQuantity(Number(e.target.value));
              requestId.current = null;
            }}
            required
          />
        </label>
        <label>
          Ordre-/fakturareferanse
          <input className={field} name="reference" maxLength={300} />
        </label>
        <p>
          Sum:{" "}
          {(((option?.price ?? 0) * quantity) / 100).toLocaleString("nb-NO")} kr
          eks. mva.
        </p>
        <button className={btn} disabled={busy || !option}>
          Send til OSH for godkjenning
        </button>
      </form>
      <section>
        <h2 className="text-xl font-bold">Forespørsler</h2>
        {data.requests.map((r) => (
          <p key={r.id}>
            {r.quantity} billetter · {r.status} ·{" "}
            {(r.quantity * r.unit_price_ore) / 100} kr eks. mva.
          </p>
        ))}
      </section>
      <section className="grid gap-4">
        <h2 className="text-xl font-bold">Bedriftens billetter</h2>
        {data.tickets.map((t) => (
          <article key={t.id}>
            <h3 className="font-bold">{t.attendee_name}</h3>
            <p>{t.status}</p>
            {t.status !== "cancelled" && (
              <>
                <Image
                  unoptimized
                  src={t.qr}
                  width={280}
                  height={280}
                  alt={`QR-billett for ${t.attendee_name}`}
                  className="max-w-full"
                />
                <a className="underline" href={t.qr} download="osh-billett.png">
                  Lagre billett
                </a>
              </>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
