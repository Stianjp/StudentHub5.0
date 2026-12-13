import { PortalShell } from "@/components/layouts/portal-shell";
import { requireRole } from "@/lib/auth";

const nav = [
  { href: "/admin/ticket-requests", label: "Billettforespørsler" },
  { href: "/admin", label: "Oversikt", exact: true },
  {
    href: "/admin/companies",
    label: "Bedrifter",
    children: [
      { href: "/admin/companies/register", label: "Registrer en bedrift" },
      { href: "/admin/companies/register-event", label: "Registrer bedrift til event" },
      { href: "/admin/companies/overview", label: "Oversikt bedrifter" },
    ],
  },
  {
    href: "/admin/events",
    label: "Events",
    children: [
      { href: "/admin/events/new", label: "Registrer nytt event" },
      { href: "/admin/events/overview", label: "Oversikt over eventer" },
    ],
  },
  { href: "/admin/event-catalog", label: "Pakker og tillegg" },
  { href: "/admin/company-packages", label: "Bedriftspakker" },
  { href: "/admin/students", label: "Studenter" },
  { href: "/admin/leads", label: "Leads", children: [{ href: "/admin/leads/overview", label: "Oversikt" }, { href: "/admin/student-connect-2027-interest", label: "Student Connect 2027" }] },
  {
    href: "/admin/crm",
    label: "CRM",
    children: [
      { href: "/admin/crm", label: "CRM" },
      { href: "/admin/crm/gmail-feasibility", label: "Gmail-spike" },
    ],
  },
  {
    href: "/admin/email",
    label: "E-post",
    children: [
      { href: "/admin/email", label: "Send e-post" },
      { href: "/admin/email/contact-overview", label: "Kontaktoversikt" },
      { href: "/admin/email/contact-overview/new", label: "Opprett ny bedriftsprofil" },
      { href: "/admin/email/groups", label: "Grupper" },
      { href: "/admin/email/templates", label: "Maler" },
    ],
  },
  {
    href: "/admin/forms",
    label: "Skjemaer",
    children: [
      { href: "/admin/forms", label: "Oversikt" },
      { href: "/admin/forms/responses", label: "Svar" },
    ],
  },
  { href: "/admin/tickets", label: "Billetter" },
];

export const dynamic = "force-dynamic";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireRole("admin");

  return (
    <PortalShell
      roleLabel="Admin"
      roleKey="admin"
      title="OSH Admin"
      nav={nav}
      mainClass="admin-scope"
    >
      {children}
    </PortalShell>
  );
}
