import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { describe,it,expect } from "vitest";
describe("conversation RLS and retry ordering",()=>{
 it("allows approved members only and ignores old retries",async()=>{
  const db=new PGlite();
  try {
   await db.exec(`create role authenticated; create role service_role; create schema auth; create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql as $$select nullif(current_setting('test.uid',true),'')::uuid$$; create function public.is_admin(uuid) returns boolean language sql as $$select false$$; grant usage on schema auth to authenticated; create table public.company_users(company_id uuid,user_id uuid,approved_at timestamptz); create table public.event_companies(event_id uuid,company_id uuid,unique(event_id,company_id)); grant select on public.company_users,public.event_companies to authenticated;`);
   await db.exec(readFileSync("supabase/migrations/20261130204749_stand_conversations.sql","utf8"));
   const user="11111111-1111-4111-8111-111111111111",event="22222222-2222-4222-8222-222222222222",company="33333333-3333-4333-8333-333333333333",id="44444444-4444-4444-8444-444444444444";
   await db.exec(`insert into auth.users values('${user}'); insert into company_users values('${company}','${user}',now()); insert into event_companies values('${event}','${company}'); set role authenticated; set test.uid='${user}';`);
   const save=(revision:number,relevant:boolean)=>db.query(`select save_stand_conversation($1,$2,$3,now(),$4,false,$5)`,[id,event,company,relevant,revision]);
   await save(1,false); await save(2,true); await save(1,false);
   expect((await db.query<{relevant:boolean;revision:number}>("select relevant,revision from stand_conversations")).rows).toEqual([{relevant:true,revision:2}]);
   await db.query("select save_stand_conversation(gen_random_uuid(),$1,$2,now(),false,false,1,false)",[event,company]);
   await db.query("select save_stand_conversation(gen_random_uuid(),$1,$2,now(),false,false,1,true)",[event,company]);
   expect((await db.query("select stand_conversation_metrics($1,$2) as counts",[company,event])).rows)
     .toEqual([{counts:{total:3,spoken:2,relevant:1}}]);
   await expect(db.exec(`update stand_conversations set event_id='55555555-5555-4555-8555-555555555555'`)).rejects.toThrow();
   await db.exec("reset role; update company_users set approved_at=null; set role authenticated;");
   expect((await db.query("select * from stand_conversations")).rows).toEqual([]);
   await expect(save(3,false)).rejects.toThrow();
  } finally { await db.close(); }
 },15000);
});
