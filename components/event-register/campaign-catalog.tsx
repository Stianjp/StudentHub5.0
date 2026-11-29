import type { TableRow } from "@/lib/types/database";
import { addonOption, formatNok, type EventAddon } from "@/lib/event-order";

export function CampaignCatalog({
  packages,
  addons,
}: {
  packages: TableRow<"event_registration_packages">[];
  addons: EventAddon[];
}) {
  return (
    <section className="space-y-8" aria-labelledby="packages-title">
      <div>
        <h2 id="packages-title" className="text-3xl font-bold text-primary">
          Company packages
        </h2>
        <p className="mt-3 text-ink">
          All prices are in NOK, excluding VAT. Registration opens later; no
          bookings or purchases can be made yet.
        </p>
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        {packages.map((pkg) => (
          <article
            key={pkg.id}
            className="rounded-3xl border border-primary/20 bg-white p-6 text-primary shadow-sm"
          >
            <h3 className="text-2xl font-bold">{pkg.public_name}</h3>
            <p className="mt-3 text-2xl font-extrabold">
              {pkg.price_ore == null
                ? "Price to be announced"
                : formatNok(pkg.price_ore)}
              <span className="block text-sm font-normal">excl. VAT</span>
            </p>
            <ul className="mt-5 space-y-3">
              {pkg.description
                ?.split("\n")
                .filter(Boolean)
                .map((line) => (
                  <li key={line} className="text-base leading-relaxed">
                    {line}
                  </li>
                ))}
            </ul>
            <h4 className="mt-6 text-lg font-bold">Optional extras</h4>
            <ul className="mt-3 space-y-3">
              {addons
                .filter(
                  (a) =>
                    a.is_active &&
                    !a.exclusive_group &&
                    addonOption(pkg, a).price_ore !== null,
                )
                .map((a) => (
                  <li key={a.id} className="text-sm leading-relaxed">
                    <span className="font-semibold">{a.name}</span>:{" "}
                    {formatNok(addonOption(pkg, a).price_ore!)}
                    {a.kind === "attendee_ticket" ? " per extra person" : ""}
                    {a.code === "width" ? " (maximum one metre)" : ""}
                    {a.code === "pitch"
                      ? ". One combined fee if either format is approved; no fee if neither is approved."
                      : ""}
                  </li>
                ))}
            </ul>
          </article>
        ))}
      </div>
      <section className="rounded-3xl border border-primary/20 bg-white p-6 text-primary">
        <h3 className="text-2xl font-bold">Sponsor pizza for students</h3>
        <p className="mt-3">
          Available with every package. Choose one sponsorship level when
          registration opens.
        </p>
        <ul className="mt-4 flex flex-wrap gap-4">
          {addons
            .filter((a) => a.is_active && a.exclusive_group === "pizza")
            .map((a) => (
              <li
                className="rounded-xl bg-primary/5 px-5 py-3 font-bold"
                key={a.id}
              >
                {formatNok(a.unit_price_ore!)}
              </li>
            ))}
        </ul>
      </section>
    </section>
  );
}
