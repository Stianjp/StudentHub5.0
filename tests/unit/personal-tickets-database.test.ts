import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import { it,expect } from "vitest";
it("reserves once, enforces opening/capacity/interests and cancels only unused own tickets",async()=>{
 const db=new PGlite();
 try {
 await db.exec(`create role anon;create role authenticated;create role service_role;
 create schema auth;create function auth.uid() returns uuid language sql as $$select null::uuid$$;create function public.is_admin(uuid) returns boolean language sql as $$select false$$;
 create table events(id uuid primary key,is_active boolean,student_registration_open boolean,ticket_limit integer);
 create table students(id uuid primary key,user_id uuid,full_name text,email text,phone text);
 create table event_companies(event_id uuid,company_id uuid,unique(event_id,company_id));
 create table event_tickets(id uuid primary key default gen_random_uuid(),event_id uuid,student_id uuid,attendee_name text,attendee_email text,attendee_phone text,ticket_number text unique,status text,checked_in_at timestamptz,updated_at timestamptz,unique(event_id,student_id));`);
 await db.exec(readFileSync("supabase/migrations/20261130205034_osh_personal_tickets.sql","utf8"));
 const user=crypto.randomUUID(),user2=crypto.randomUUID(),student=crypto.randomUUID(),event=crypto.randomUUID(),company=crypto.randomUUID();
 await db.query("insert into events values($1,true,false,1)",[event]);
 await db.query("insert into students values($1,$2,'Test','test@example.org',null),(gen_random_uuid(),$3,'Two','two@example.org',null)",[student,user,user2]);
 await db.query("insert into event_companies values($1,$2)",[event,company]);
 const reserve=(u=user,ids=[company])=>db.query<{id:string;status:string;ticket_number:string}>("select (reserve_personal_ticket($1,$2,$3)).*",[u,event,ids]);
 await expect(reserve()).rejects.toThrow("ikke åpen");
 await db.query("update events set student_registration_open=true where id=$1",[event]);
 await expect(reserve(user,[])).rejects.toThrow("Velg minst");
 await expect(reserve(user,[crypto.randomUUID()])).rejects.toThrow("Velg minst");
 const first=(await reserve()).rows[0];
 expect((await reserve()).rows[0].id).toBe(first.id);
 await expect(reserve(user2)).rejects.toThrow("fullt");
 await expect(db.query("select cancel_personal_ticket($1,$2)",[user2,first.id])).rejects.toThrow();
 await db.query("select cancel_personal_ticket($1,$2)",[user,first.id]);
 const renewed=(await reserve()).rows[0];expect(renewed.id).toBe(first.id);expect(renewed.ticket_number).not.toBe(first.ticket_number);
 await db.query("update event_tickets set status='checked_in',checked_in_at=now() where id=$1",[first.id]);
 await expect(db.query("select cancel_personal_ticket($1,$2)",[user,first.id])).rejects.toThrow();
 } finally {await db.close();}
},15000);
