import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { it,expect } from "vitest";
it("enforces approved membership and quota, and grants an approved extra request only once",async()=>{
 const db=new PGlite();
 try{
 const user=crypto.randomUUID(),admin=crypto.randomUUID(),event=crypto.randomUUID(),company=crypto.randomUUID(),addon=crypto.randomUUID(),request=crypto.randomUUID();
 await db.exec(`create role anon;create role authenticated;create role service_role;create schema auth;create table auth.users(id uuid primary key);create function auth.uid() returns uuid language sql as $$select null::uuid$$;create function public.is_admin(uid uuid) returns boolean language sql as $$select uid='${admin}'::uuid$$;
 create table events(id uuid primary key);create table company_users(company_id uuid,user_id uuid,approved_at timestamptz);create table event_addons(id uuid primary key);
 create table event_companies(id uuid primary key default gen_random_uuid(),event_id uuid,company_id uuid,catalog_version int,benefits_approved boolean,ordered_attendee_tickets int,extra_attendee_tickets int,package text,unique(event_id,company_id));
 create table event_tickets(id uuid primary key default gen_random_uuid(),event_id uuid,company_id uuid,attendee_name text,attendee_email text,ticket_number text,status text);
 insert into auth.users values('${user}'),('${admin}');insert into events values('${event}');insert into event_addons values('${addon}');insert into company_users values('${company}','${user}',now());insert into event_companies(event_id,company_id,catalog_version,benefits_approved,ordered_attendee_tickets,extra_attendee_tickets,package) values('${event}','${company}',2,true,2,0,'standard');`);
 await db.exec(readFileSync("supabase/migrations/20261130205334_partner_ticket_requests.sql","utf8"));
 const issue=(email:string,u=user)=>db.query<{id:string}>("select (issue_partner_ticket($1,$2,$3,'Test Person',$4)).*",[u,event,company,email]);
 await expect(issue("x@example.org",crypto.randomUUID())).rejects.toThrow();
 const first=(await issue("one@example.org")).rows[0];expect((await issue("ONE@example.org")).rows[0].id).toBe(first.id);
 await issue("two@example.org");await expect(issue("three@example.org")).rejects.toThrow("kvoten");
 await db.query("insert into partner_ticket_requests(id,event_id,company_id,requested_by,quantity,unit_price_ore,addon_id) values($1,$2,$3,$4,1,14900,$5)",[request,event,company,user,addon]);
 await expect(db.query("select decide_partner_ticket_request($1,$2,true)",[request,user])).rejects.toThrow("Administrator");
 await db.query("select decide_partner_ticket_request($1,$2,true)",[request,admin]);await db.query("select decide_partner_ticket_request($1,$2,true)",[request,admin]);
 expect((await db.query<{extra_attendee_tickets:number}>("select extra_attendee_tickets from event_companies")).rows[0].extra_attendee_tickets).toBe(1);
 await issue("three@example.org");await expect(issue("four@example.org")).rejects.toThrow("kvoten");
 }finally{await db.close();}
},15000);
