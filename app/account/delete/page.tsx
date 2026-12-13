"use client";
import { useState } from "react";
import Link from "next/link";
export default function Page() {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return (
    <main className="mx-auto grid max-w-xl gap-5 bg-white p-8 text-[#140249]">
      <h1 className="text-3xl font-bold">Slett Oslo Student Hub-konto</h1>
      <p>
        Sletting fjerner din personlige konto, profil og billetter. Bedriftens
        profil og fakturagrunnlag beholdes. Du må være innlogget.
      </p>
      <Link className="underline" href="/auth/sign-in?next=%2Faccount%2Fdelete">
        Logg inn
      </Link>
      <form
        className="grid gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (!confirm("Slette kontoen permanent?")) return;
          const data = new FormData(e.currentTarget);
          setBusy(true);
          try {
            const r = await fetch("/api/account", {
              method: "DELETE",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ confirmation: data.get("confirmation") }),
            });
            const result = await r.json();
            setMessage(r.ok ? "Kontoen er slettet." : result.error);
          } catch {
            setMessage("Nettfeil. Prøv igjen.");
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Skriv DELETE for å bekrefte
          <input
            className="min-h-12 w-full rounded border border-[#140249] p-3"
            name="confirmation"
            required
            pattern="DELETE"
            autoComplete="off"
          />
        </label>
        <button
          className="min-h-12 rounded bg-[#140249] p-3 text-white"
          disabled={busy}
        >
          Slett min konto permanent
        </button>
      </form>
      <p role="status">{message}</p>
      <p>
        Hvis du ikke får logget inn, kan du be om sletting på{" "}
        <a className="underline" href="mailto:stian@oslostudenthub.no">
          stian@oslostudenthub.no
        </a>
        .
      </p>
    </main>
  );
}
