import { MARATHON_TRACKS } from "@/lib/student-connect-2027";

export function StudentConnect2027Program() {
  return (
    <section className="grid gap-6 md:grid-cols-2" aria-label="New for 2027">
      <article className="rounded-3xl border border-primary/15 bg-white p-6 text-primary md:p-8">
        <p className="text-sm font-bold uppercase tracking-wider text-[#6d28d9]">
          New for 2027
        </p>
        <h2 className="mt-3 text-2xl font-bold">Career marathon</h2>
        <p className="mt-4 leading-relaxed">
          Three minutes to introduce your company, your people and the
          opportunities you offer. Three subject tracks, with up to ten
          companies in each.
        </p>
        <ul className="mt-4 list-disc space-y-3 pl-5">
          {MARATHON_TRACKS.map((track) => (
            <li key={track.key}>{track.label}</li>
          ))}
        </ul>
        <p className="mt-4 text-sm">
          Companies choose one track. Participation is confirmed by OSH, subject
          to capacity.
        </p>
      </article>
      <article className="rounded-3xl border border-primary/15 bg-white p-6 text-primary md:p-8">
        <p className="text-sm font-bold uppercase tracking-wider text-[#6d28d9]">
          New for 2027
        </p>
        <h2 className="mt-3 text-2xl font-bold">Case pitch</h2>
        <p className="mt-4 leading-relaxed">
          Take students behind the scenes of a real project. You have up to ten
          minutes to share a compelling challenge, an exciting solution or work
          happening at your company.
        </p>
        <p className="mt-4 leading-relaxed">
          Tell us about your project when company registration opens. OSH
          reviews every proposal and selects the cases for the programme.
          Applying does not guarantee a presentation slot.
        </p>
      </article>
    </section>
  );
}
