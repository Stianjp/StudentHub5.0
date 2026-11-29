import { REGISTRATION_STUDENT_FIELDS } from "@/lib/event-registration-options";

export const ALL_STUDENT_FIELDS = "All study fields";
export const SHARED_AREA = "Flere fagområder";
export type AddonOption = { price_ore: number | null; max_quantity: number };
export type EventAddon = {
  code?: string | null;
  package_options?: Record<string, AddonOption> | null;
  max_quantity?: number;
  exclusive_group?: string | null;
  capacity?: number | null;
  id: string;
  event_id: string;
  name: string;
  description: string | null;
  unit: string;
  unit_price_ore: number | null;
  is_active: boolean;
  sort_order: number;
  kind: "item" | "attendee_ticket";
};
export type OrderPackage = {
  package_key?: string;
  id: string;
  public_name: string;
  price_ore?: number | null;
  included_quantities?: Record<string, number> | unknown;
};
export type OrderLine = {
  code?: string | null;
  conditional?: boolean;
  id: string;
  name: string;
  unit: string;
  included: number;
  extra: number;
  unitPriceOre: number;
  kind: "item" | "attendee_ticket";
};
export type OrderSnapshot = {
  version: 1 | 2;
  pendingTotalOre?: number;
  packageId: string;
  packageName: string;
  packagePriceOre: number;
  lines: OrderLine[];
  totalOre: number;
};
export function suggestArea(fields: string[]): string | null {
  const unique = [...new Set(fields)];
  if (unique.includes(ALL_STUDENT_FIELDS) || unique.length > 1)
    return SHARED_AREA;
  return unique.length === 1 && unique[0] !== "Other" ? unique[0] : null;
}
export function matchesStudentField(fields: string[], field: string) {
  return (
    !field || fields.includes(ALL_STUDENT_FIELDS) || fields.includes(field)
  );
}
export function validStudentFields(fields: string[]) {
  return (
    fields.length > 0 &&
    fields.every(
      (field) =>
        field === ALL_STUDENT_FIELDS ||
        (REGISTRATION_STUDENT_FIELDS as readonly string[]).includes(field),
    ) &&
    new Set(fields).size === fields.length &&
    (!fields.includes(ALL_STUDENT_FIELDS) || fields.length === 1)
  );
}
export function includedQuantities(value: unknown): Record<string, number> {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const entries = Object.entries(value);
  if (
    entries.some(
      ([, n]) =>
        typeof n !== "number" || !Number.isSafeInteger(n) || n < 0 || n > 10000,
    )
  )
    throw new Error("Invalid included quantities.");
  return Object.fromEntries(entries);
}
export function addonOption(pkg: OrderPackage, addon: EventAddon): AddonOption {
  if (addon.package_options && Object.keys(addon.package_options).length) {
    return (
      addon.package_options[pkg.package_key ?? ""] ?? {
        price_ore: null,
        max_quantity: 0,
      }
    );
  }
  return {
    price_ore: addon.unit_price_ore,
    max_quantity: addon.max_quantity ?? 10000,
  };
}
export function buildOrder(
  pkg: OrderPackage,
  addons: EventAddon[],
  quantities: Record<string, number>,
): OrderSnapshot {
  if (!Number.isSafeInteger(pkg.price_ore) || pkg.price_ore! < 0)
    throw new Error("This package has no valid price.");
  const included = includedQuantities(pkg.included_quantities);
  const isV2 = addons.some((a) => a.code || a.package_options);
  const groups = new Map<string, number>();
  for (const [id, quantity] of Object.entries(quantities)) {
    if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > 10000)
      throw new Error("Choose a valid quantity between 0 and 10000.");
    if (
      quantity > 0 &&
      !addons.some(
        (a) =>
          a.id === id &&
          a.is_active &&
          addonOption(pkg, a).price_ore !== null &&
          quantity <= addonOption(pkg, a).max_quantity,
      )
    )
      throw new Error("This add-on is no longer available.");
  }
  for (const addon of addons) {
    if (!addon.exclusive_group) continue;
    const count =
      (groups.get(addon.exclusive_group) ?? 0) + (quantities[addon.id] ?? 0);
    if (count > 1) throw new Error("Choose only one sponsorship level.");
    groups.set(addon.exclusive_group, count);
  }
  const lines = addons
    .filter(
      (a) =>
        (a.is_active && addonOption(pkg, a).price_ore !== null) ||
        (included[a.id] ?? 0) > 0,
    )
    .sort((a, b) => a.id.localeCompare(b.id))
    .map((a) => ({
      id: a.id,
      name: a.name,
      unit: a.unit,
      included: included[a.id] ?? 0,
      extra: quantities[a.id] ?? 0,
      unitPriceOre: addonOption(pkg, a).price_ore ?? 0,
      ...(isV2
        ? { code: a.code ?? null, conditional: a.code === "pitch" }
        : {}),
      kind: a.kind,
    }));
  const totalOre =
    pkg.price_ore! +
    lines.reduce(
      (sum, line) =>
        sum + (line.conditional ? 0 : line.extra * line.unitPriceOre),
      0,
    );
  if (!Number.isSafeInteger(totalOre))
    throw new Error("Order total is too large.");
  return {
    version: isV2 ? 2 : 1,
    ...(isV2
      ? {
          pendingTotalOre: lines.reduce(
            (sum, line) =>
              sum + (line.conditional ? line.extra * line.unitPriceOre : 0),
            0,
          ),
        }
      : {}),
    packageId: pkg.id,
    packageName: pkg.public_name,
    packagePriceOre: pkg.price_ore!,
    lines,
    totalOre,
  };
}
export function readOrder(value: unknown): OrderSnapshot | null {
  if (
    !value ||
    typeof value !== "object" ||
    !("version" in value) ||
    (value.version !== 1 && value.version !== 2)
  )
    return null;
  return value as OrderSnapshot;
}
export function formatNok(ore: number) {
  return new Intl.NumberFormat("nb-NO", {
    style: "currency",
    currency: "NOK",
  }).format(ore / 100);
}
export function orderTicketAllowance(order: OrderSnapshot) {
  return order.lines
    .filter((l) => l.kind === "attendee_ticket")
    .reduce((sum, l) => sum + l.included + l.extra, 0);
}
