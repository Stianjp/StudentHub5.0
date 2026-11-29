import { it, expect } from "vitest";
import { formatEventTiming } from "@/lib/event-dates";
import {
  validatePitchRequest,
  SC27_PUBLISHING_UNTIL,
  SC27_TIMING,
} from "@/lib/student-connect-2027";
import {
  hasJobPublishingAccessForRegistration,
  hasThesisPublishingAccessForRegistration,
  hasLeadDetailsAccessForRegistration,
} from "@/lib/company-benefits";

it("uses the provisional timing until exact dates exist", () => {
  expect(formatEventTiming(null, SC27_TIMING)).toBe("Mid or late October 2027");
  expect(formatEventTiming("2027-10-20T08:00:00Z", SC27_TIMING)).toContain(
    "20 October 2027",
  );
});
it("validates tracks and case descriptions without requiring both formats", () => {
  expect(
    validatePitchRequest({
      marathonTrack: "it-technology",
      caseTitle: "",
      caseDescription: "",
    }).marathonTrack,
  ).toBe("it-technology");
  expect(() =>
    validatePitchRequest({
      marathonTrack: "made-up",
      caseTitle: "",
      caseDescription: "",
    }),
  ).toThrow();
  expect(() =>
    validatePitchRequest({
      marathonTrack: "",
      caseTitle: "A project",
      caseDescription: "short",
    }),
  ).toThrow();
});
it("uses explicit approved entitlements, with publishing expiring at the Oslo year boundary", () => {
  const grant = {
    package: "platinum",
    catalog_version: 2,
    benefits_approved: true,
    publishing_until: SC27_PUBLISHING_UNTIL,
    can_publish_jobs: true,
    can_publish_thesis: true,
    can_view_leads: true,
  };
  const last = Date.parse("2027-12-31T22:59:59Z");
  expect(hasJobPublishingAccessForRegistration(grant, last)).toBe(true);
  expect(hasThesisPublishingAccessForRegistration(grant, last)).toBe(true);
  expect(hasJobPublishingAccessForRegistration(grant, last + 1000)).toBe(false);
  expect(
    hasJobPublishingAccessForRegistration(
      { ...grant, benefits_approved: false },
      last,
    ),
  ).toBe(false);
  expect(
    hasLeadDetailsAccessForRegistration({ ...grant, benefits_approved: false }),
  ).toBe(false);
  expect(
    hasLeadDetailsAccessForRegistration({
      ...grant,
      package: "silver",
      can_view_leads: false,
    }),
  ).toBe(false);
  expect(
    hasJobPublishingAccessForRegistration(
      { ...grant, package: "standard", can_publish_jobs: false },
      last,
    ),
  ).toBe(false);
  expect(
    hasJobPublishingAccessForRegistration({ package: "gold" }, last + 1000),
  ).toBe(true);
});
