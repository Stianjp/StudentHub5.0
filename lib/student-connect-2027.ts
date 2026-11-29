// Shared editorial information only. Commercial data belongs to the event catalog.
export const SC27_SLUG = "student-connect-2027";
export const SC27_TIMING = "Mid or late October 2027";
export const SC27_IMAGE = "/event-register/bakgrunn_SC27.jpg";
export const SC27_REGISTER_URL =
  "https://eventregister.oslostudenthub.no/student-connect-2027";
export const SC27_PUBLISHING_UNTIL = "2027-12-31T23:00:00.000Z"; // 1 January, Europe/Oslo
export const MARATHON_TRACKS = [
  { key: "it-technology", label: "IT, mathematical modelling and technology" },
  { key: "construction-energy", label: "Construction and energy" },
  {
    key: "mechanical-electrical-chemistry",
    label: "Mechanical engineering, electrical engineering and chemistry",
  },
] as const;
export type MarathonTrack = (typeof MARATHON_TRACKS)[number]["key"];
export type PitchStatus = "not_requested" | "pending" | "approved" | "rejected";

export type PitchRequest = {
  marathonTrack: string;
  caseTitle: string;
  caseDescription: string;
};
export function validatePitchRequest(input: PitchRequest): PitchRequest {
  const result = {
    marathonTrack: input.marathonTrack.trim(),
    caseTitle: input.caseTitle.trim(),
    caseDescription: input.caseDescription.trim(),
  };
  if (
    result.marathonTrack &&
    !MARATHON_TRACKS.some((t) => t.key === result.marathonTrack)
  )
    throw new Error("Choose a valid career marathon track.");
  if (result.caseTitle || result.caseDescription) {
    if (
      result.caseTitle.length < 3 ||
      result.caseTitle.length > 160 ||
      result.caseDescription.length < 30 ||
      result.caseDescription.length > 5000
    )
      throw new Error(
        "A case application requires a title (3–160 characters) and project description (30–5000 characters).",
      );
  }
  return result;
}
