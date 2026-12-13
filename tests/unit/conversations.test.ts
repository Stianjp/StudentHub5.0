import { describe,it,expect } from "vitest";
import { acknowledgeConversation,nextConversationRevision,conversationSchema } from "@/lib/conversations";
const item={id:"11111111-1111-4111-8111-111111111111",eventId:"22222222-2222-4222-8222-222222222222",companyId:"33333333-3333-4333-8333-333333333333",occurredAt:"2026-11-30T12:00:00.000Z",relevant:false,removed:false,revision:1};
describe("offline conversation corrections",()=>{
 it("retains a correction made while the original request was in flight",()=>{
  const corrected=nextConversationRevision(item,{relevant:true});
  expect(acknowledgeConversation([corrected],item)).toEqual([corrected]);
  expect(acknowledgeConversation([corrected],corrected)).toEqual([]);
 });
 it("undo preserves the same registration identity",()=>{
  expect(nextConversationRevision(item,{removed:true})).toMatchObject({id:item.id,removed:true,revision:2});
 });
 it("rejects invalid scope and revisions",()=>{
  expect(conversationSchema.safeParse({...item,companyId:"someone-else"}).success).toBe(false);
  expect(conversationSchema.safeParse({...item,revision:0}).success).toBe(false);
 });
});
