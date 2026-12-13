import { NextResponse } from "next/server";
// Public registration cannot bypass account ownership, interest selection or capacity checks.
export async function POST() {
 return NextResponse.json({message:"Logg inn i Oslo Student Hub for å hente billett.",url:"https://student.oslostudenthub.no/student/events"},{status:410});
}
