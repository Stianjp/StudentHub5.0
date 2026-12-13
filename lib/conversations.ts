import { z } from "zod";
export const conversationSchema = z.object({
  id: z.string().uuid(),
  eventId: z.string().uuid(),
  companyId: z.string().uuid(),
  occurredAt: z.string().datetime(),
  spoken: z.boolean().optional(),
  relevant: z.boolean(),
  removed: z.boolean(),
  revision: z.number().int().min(1).max(1000000),
});
export type Conversation = z.infer<typeof conversationSchema>;
export function nextConversationRevision(
  item: Conversation,
  change: { relevant?: boolean; removed?: boolean },
): Conversation {
  return { ...item, ...change, revision: item.revision + 1 };
}
export function acknowledgeConversation(
  queue: Conversation[],
  sent: Conversation,
) {
  return queue.filter(
    (item) => item.id !== sent.id || item.revision !== sent.revision,
  );
}
