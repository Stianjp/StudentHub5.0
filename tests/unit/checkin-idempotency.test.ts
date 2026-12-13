import {beforeEach,describe,it,expect,vi} from "vitest";
const state=vi.hoisted(()=>({role:"admin",ticket:{id:"11111111-1111-4111-8111-111111111111",status:"checked_in",checked_in_at:"2026-12-01T10:00:00Z"} as Record<string,unknown>,update:vi.fn()}));
function query(data:unknown){const builder={select:()=>builder,eq:()=>builder,maybeSingle:async()=>({data,error:null}),update:state.update};return builder;}
vi.mock("@/lib/supabase/server",()=>({createServerSupabaseClient:async()=>({auth:{getUser:async()=>({data:{user:{id:"user"}}})},from:()=>query({role:state.role})})}));
vi.mock("@/lib/supabase/admin",()=>({createAdminSupabaseClient:()=>({from:()=>query(state.ticket)})}));
import {POST} from "@/app/api/checkin/checkin/route";
const body={eventId:"22222222-2222-4222-8222-222222222222",ticketId:"11111111-1111-4111-8111-111111111111"};
const request=(value:unknown)=>new Request("http://localhost/api/checkin/checkin",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(value)});
beforeEach(()=>{state.role="admin";state.ticket={id:body.ticketId,status:"checked_in",checked_in_at:"2026-12-01T10:00:00Z"};state.update.mockReset();});
describe("check-in safety",()=>{
 it("never toggles an already-used ticket when scanned again",async()=>{const response=await POST(request(body));expect(response.status).toBe(200);expect(await response.json()).toMatchObject({action:"already_checked_in",print:null});expect(state.update).not.toHaveBeenCalled();});
 it("rejects cancelled tickets",async()=>{state.ticket={id:body.ticketId,status:"cancelled",checked_in_at:null};expect((await POST(request(body))).status).toBe(409);expect(state.update).not.toHaveBeenCalled();});
 it("requires administrator access",async()=>{state.role="company";expect((await POST(request(body))).status).toBe(403);expect(state.update).not.toHaveBeenCalled();});
 it("rejects malformed IDs and unknown actions",async()=>{expect((await POST(request({...body,ticketId:42}))).status).toBe(400);expect((await POST(request({...body,action:"toggle"}))).status).toBe(400);});
});
