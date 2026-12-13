"use client";
import { useEffect, useRef, useState } from "react";
import {
  acknowledgeConversation,
  conversationSchema,
  nextConversationRevision,
  type Conversation,
} from "@/lib/conversations";

type Props = { userId: string; companyId: string; eventId: string };
const button =
  "min-h-12 rounded-xl border border-[#140249] px-5 py-4 font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#140249] disabled:opacity-50";
export function ConversationCounter({ userId, companyId, eventId }: Props) {
  const key = `osh:conversations:v1:${userId}:${companyId}:${eventId}`;
  const queue = useRef<Conversation[]>([]);
  const busy = useRef(false);
  const [ready, setReady] = useState(false);
  const [pending, setPending] = useState(0);
  const [last, setLast] = useState<Conversation | null>(null);
  const [counts, setCounts] = useState({
    total: 0,
    relevant: 0,
    spoken: 0,
    interested: 0,
  });
  const [message, setMessage] = useState("Henter telling…");
  function persist(items: Conversation[], latest: Conversation | null) {
    try {
      localStorage.setItem(key, JSON.stringify({ queue: items, last: latest }));
      queue.current = items;
      setPending(items.length);
      setLast(latest);
      return true;
    } catch {
      setMessage(
        "Enheten kan ikke lagre registreringer. Frigjør lagringsplass og prøv igjen.",
      );
      return false;
    }
  }
  useEffect(() => {
    let active = true;
    let releaseLock: (() => void) | undefined;
    let teardown: (() => void) | undefined;
    function initialize() {
      let latest: Conversation | null = null;
      try {
        const stored = JSON.parse(localStorage.getItem(key) ?? "{}");
        const valid = (value: unknown) => {
          const result = conversationSchema.safeParse(value);
          return result.success &&
            result.data.companyId === companyId &&
            result.data.eventId === eventId
            ? result.data
            : null;
        };
        queue.current = Array.isArray(stored.queue)
          ? stored.queue.map(valid).filter(Boolean)
          : [];
        latest = valid(stored.last);
        setLast(latest);
        setPending(queue.current.length);
        setReady(true);
      } catch {
        setMessage(
          "Kunne ikke lese lokal telling. Ikke slett nettleserdata før registreringene er sikret.",
        );
        return;
      }
      async function sync() {
        if (busy.current || !navigator.onLine) {
          if (!navigator.onLine)
            setMessage(
              "Uten nett. Nye registreringer lagres på denne enheten.",
            );
          return;
        }
        busy.current = true;
        try {
          while (active && queue.current.length) {
            const sent = queue.current[0];
            const response = await fetch("/api/conversations", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(sent),
            });
            if (!response.ok)
              throw new Error(
                (await response.json()).error ?? "Kunne ikke lagre.",
              );
            if (!active) return;
            const stored = JSON.parse(localStorage.getItem(key) ?? "{}");
            if (
              !persist(
                acknowledgeConversation(queue.current, sent),
                stored.last ?? null,
              )
            )
              return;
          }
          const response = await fetch(
            `/api/conversations?companyId=${companyId}&eventId=${eventId}`,
            { cache: "no-store" },
          );
          if (!response.ok)
            throw new Error(
              (await response.json()).error ?? "Kunne ikke hente tellingen.",
            );
          const values = await response.json();
          if (active) {
            setCounts(values);
            setMessage(
              "Oppdatert. Tallene viser registrerte standbesøk fra alle ansatte.",
            );
          }
        } catch (error) {
          if (active)
            setMessage(
              error instanceof Error
                ? error.message
                : "Nettfeil. Prøver igjen automatisk.",
            );
        } finally {
          busy.current = false;
        }
      }
      const timer = setInterval(() => void sync(), 3000);
      window.addEventListener("online", sync);
      void sync();
      teardown = () => {
        clearInterval(timer);
        window.removeEventListener("online", sync);
      };
    }
    if (!navigator.locks) {
      setMessage(
        "Nettleseren støtter ikke sikker lokal telling. Bruk en oppdatert nettleser.",
      );
    } else {
      void navigator.locks
        .request(key, { ifAvailable: true }, async (lock) => {
          if (!active) return;
          if (!lock) {
            setMessage(
              "Tellingen er åpen i en annen fane. Bruk den fanen, eller lukk den og last denne siden på nytt.",
            );
            return;
          }
          initialize();
          await new Promise<void>((resolve) => {
            releaseLock = resolve;
          });
        })
        .catch(() => {
          if (active)
            setMessage("Kunne ikke åpne lokal telling. Last siden på nytt.");
        });
    }
    return () => {
      active = false;
      teardown?.();
      releaseLock?.();
    };
    // The component is keyed by account, company and event.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  function save(item: Conversation) {
    if (
      persist(
        [...queue.current.filter((row) => row.id !== item.id), item],
        item,
      )
    )
      setMessage("Lagret på enheten. Synkroniseres automatisk.");
  }
  function add(spoken: boolean, relevant: boolean) {
    save({
      id: crypto.randomUUID(),
      eventId,
      companyId,
      occurredAt: new Date().toISOString(),
      spoken,
      relevant,
      removed: false,
      revision: 1,
    });
  }
  return (
    <section className="grid gap-5 rounded-2xl bg-white p-6 text-[#140249]">
      <h2 className="text-2xl font-bold">Registrer standbesøk</h2>
      <p>Trykk én gang per besøk. «Snakket med» teller også som et besøk.
        «Svært relevant student» teller som både besøk og samtale.</p>
      <div className="grid gap-4 md:grid-cols-3">
        <button className={button} disabled={!ready} onClick={() => add(false, false)}>+ Besøkende</button>
        <button className={button} disabled={!ready} onClick={() => add(true, false)}>+ Snakket med</button>
        <button className={button} disabled={!ready} onClick={() => add(true, true)}>+ Svært relevant student</button>
      </div>
      <p className="text-xl font-bold tabular-nums">
        {counts.total} besøkende · {counts.spoken} snakket med · {counts.relevant} svært relevante
      </p>
      <p>{counts.interested} deltakere har valgt bedriften som interessant ved påmelding.</p>
      <p>{pending} endringer venter på synkronisering.</p>
      <div className="flex flex-wrap gap-3">
        <button
          className={button}
          disabled={!ready || !last || last.removed}
          onClick={() =>
            last && save(nextConversationRevision(last, { removed: true }))
          }
        >
          Angre siste
        </button>
      </div>
      <p role="status" aria-live="polite">
        {message}
      </p>
    </section>
  );
}
