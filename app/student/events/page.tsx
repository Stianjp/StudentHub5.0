import { createServerSupabaseClient } from "@/lib/supabase/server";
import { PersonalTickets } from "@/components/event/personal-tickets";
export const metadata={title:"Arrangementer og billetter | Oslo Student Hub"};
export default async function StudentEventsPage() {
 const db=await createServerSupabaseClient();
 const [{data:events,error},{data:registrations,error:companiesError},{data:interests,error:interestsError}]=await Promise.all([
  db.from("events").select("id,name,student_registration_open").eq("is_active",true).order("starts_at",{ascending:false}),
  db.from("event_companies").select("event_id,company_id,company:companies(name)"),
  db.from("event_student_interests").select("event_id,company_id"),
 ]);
 if(error || companiesError || interestsError) throw error ?? companiesError ?? interestsError;
 const options=((events??[]) as Array<{id:string;name:string;student_registration_open:boolean}>).map(event=>({id:event.id,name:event.name,open:event.student_registration_open,selected:((interests??[]) as Array<{event_id:string;company_id:string}>).filter(i=>i.event_id===event.id).map(i=>i.company_id),companies:((registrations??[]) as Array<{event_id:string;company_id:string;company:unknown}>).filter(r=>r.event_id===event.id).map(r=>({id:r.company_id,name:(r.company as unknown as {name:string}|null)?.name??"Bedrift"}))}));
 return <div className="grid gap-6"><h1 className="text-3xl font-bold">Arrangementer og billetter</h1><p>Velg interessante bedrifter og hent din personlige billett.</p><PersonalTickets events={options}/></div>;
}
