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
          Meet companies and discover their people and career opportunities
          through three-minute presentations.
        </p>
        <ul className="mt-4 list-disc space-y-3 pl-5">
          {MARATHON_TRACKS.map((track) => (
            <li key={track.key}>{track.label}</li>
          ))}
        </ul>
      </article>
      <article className="rounded-3xl border border-primary/15 bg-white p-6 text-primary md:p-8">
        <p className="text-sm font-bold uppercase tracking-wider text-[#6d28d9]">
          New for 2027
        </p>
        <h2 className="mt-3 text-2xl font-bold">Case pitch</h2>
        <p className="mt-4 leading-relaxed">
          Go behind the scenes of real projects in presentations of up to ten
          minutes. Explore the challenges, ideas and solutions companies are
          working on, and meet the people bringing them to life.
        </p>
      </article>
    </section>
  );
}
