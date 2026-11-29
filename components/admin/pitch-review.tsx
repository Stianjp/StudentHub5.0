import { createAdminSupabaseClient } from "@/lib/supabase/admin";
import { MARATHON_TRACKS } from "@/lib/student-connect-2027";
import type { TableRow } from "@/lib/types/database";
import { savePitchReview } from "@/app/admin/pitch-actions";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";

export async function PitchReview({
  application,
}: {
  application: TableRow<"event_registration_applications">;
}) {
  const db = createAdminSupabaseClient();
  const [tracks, bookings] = await Promise.all([
    db
      .from("event_pitch_tracks")
      .select("*")
      .eq("event_id", application.event_id),
    db
      .from("event_registration_applications")
      .select("marathon_track")
      .eq("event_id", application.event_id)
      .eq("status", "approved")
      .eq("marathon_status", "approved"),
  ]);
  if (tracks.error) throw tracks.error;
  if (bookings.error) throw bookings.error;
  const options = (
    <>
      <option value="pending">Venter på vurdering</option>
      <option value="approved">Godkjent</option>
      <option value="rejected">Avslått / trukket tilbake</option>
    </>
  );
  return (
    <section className="grid gap-4 rounded-2xl border border-primary/20 bg-white p-6 text-primary">
      <h2 className="text-2xl font-bold">Karrieremaraton og casepitch</h2>
      <ul className="space-y-2">
        {MARATHON_TRACKS.map((track) => (
          <li key={track.key}>
            {track.label}:{" "}
            {
              bookings.data.filter(
                (a: { marathon_track: string | null }) =>
                  a.marathon_track === track.key,
              ).length
            }{" "}
            /{" "}
            {tracks.data.find(
              (t: { track_key: string; capacity: number }) =>
                t.track_key === track.key,
            )?.capacity ?? 10}{" "}
            godkjent
          </li>
        ))}
      </ul>
      <p>
        Samlet pitchtillegg belastes én gang dersom minst ett format godkjennes.
        Ingen kostnad dersom begge avslås. Platinum er kostnadsfritt ved
        godkjenning.
      </p>
      {application.case_title ? (
        <div>
          <h3 className="text-lg font-bold">{application.case_title}</h3>
          <p className="mt-2 whitespace-pre-wrap break-words">
            {application.case_description}
          </p>
        </div>
      ) : (
        <p>Ingen case søkt om.</p>
      )}
      <form action={savePitchReview} className="grid gap-4">
        <input type="hidden" name="applicationId" value={application.id} />
        {application.marathon_track ? (
          <label className="grid gap-2 font-semibold">
            Karrieremaraton:{" "}
            {
              MARATHON_TRACKS.find((t) => t.key === application.marathon_track)
                ?.label
            }
            <Select
              name="marathonStatus"
              defaultValue={application.marathon_status ?? "pending"}
            >
              {options}
            </Select>
          </label>
        ) : (
          <p>Ingen maratonplass ønsket.</p>
        )}
        {application.case_title ? (
          <label className="grid gap-2 font-semibold">
            Casepitch
            <Select
              name="caseStatus"
              defaultValue={application.case_status ?? "pending"}
            >
              {options}
            </Select>
          </label>
        ) : null}
        {application.status === "approved" &&
        (application.marathon_track || application.case_title) ? (
          <Button type="submit">Lagre pitchvurdering</Button>
        ) : (
          <p>
            Bedriftspåmeldingen må godkjennes før pitchplasser kan tildeles.
          </p>
        )}
      </form>
    </section>
  );
}
