import {
  addMessage,
  computeDayTotals,
  getDayById,
  getDayEntries,
  getRecentMessages,
} from '@/db/queries';
import { chatCompletion, type ChatMessage } from './client';
import { buildDayContext, PROMPT_VERSION, SYSTEM_PROMPT } from './prompts';
import { executeTool, TOOL_SCHEMAS } from './tools';

/**
 * The agent tool loop (IMPLEMENTATION_GUIDE §5).
 *
 * Persists the user message, assembles [system, day context, recent history],
 * then calls the model and executes any tool calls until it stops requesting
 * tools. DB writes made by the tools drive the UI via live queries, so this
 * returns only a status — the thread and cards update reactively.
 */

const MAX_TOOL_ROUNDS = 6;

export type RunAgentResult = { ok: boolean; error?: string };

export async function runAgent(dayId: number, userText: string): Promise<RunAgentResult> {
  if (__DEV__) console.log(`[Savor] user="${userText}" prompt=${PROMPT_VERSION}`);
  await addMessage(dayId, 'user', userText);

  try {
    const day = await getDayById(dayId);
    if (!day) return { ok: false, error: 'Day not found.' };

    const [totals, currentEntries, history] = await Promise.all([
      computeDayTotals(dayId),
      getDayEntries(dayId),
      getRecentMessages(dayId, 20),
    ]);

    const messages: ChatMessage[] = [
      { role: 'system', content: SYSTEM_PROMPT },
      { role: 'system', content: buildDayContext(day.date, totals, currentEntries) },
      ...history.map((m) => ({
        role: m.role === 'tool' ? 'assistant' : m.role,
        content: m.content,
      })),
    ] as ChatMessage[];

    let turn = await chatCompletion(messages, TOOL_SCHEMAS);
    let rounds = 0;

    while (
      turn.finishReason === 'tool_calls' &&
      turn.message.tool_calls?.length &&
      rounds < MAX_TOOL_ROUNDS
    ) {
      rounds++;

      // Echo the assistant's tool-call message back into the conversation.
      messages.push({
        role: 'assistant',
        content: turn.message.content ?? '',
        tool_calls: turn.message.tool_calls,
      } as ChatMessage);

      for (const call of turn.message.tool_calls) {
        if (call.type !== 'function') continue;
        const result = await executeTool(call.function.name, call.function.arguments, { dayId });
        if (__DEV__) console.log(`[Savor] tool_result ${call.function.name} → ${JSON.stringify(result)}`);
        messages.push({
          role: 'tool',
          tool_call_id: call.id,
          content: JSON.stringify(result),
        } as ChatMessage);
      }

      turn = await chatCompletion(messages, TOOL_SCHEMAS);
    }

    const finalText =
      turn.message.content?.trim() ||
      (rounds > 0 ? 'Done — updated your log.' : "I didn't catch any food there. Try again?");
    await addMessage(dayId, 'assistant', finalText);
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Something went wrong.';
    await addMessage(dayId, 'assistant', `Sorry — ${message}`);
    return { ok: false, error: message };
  }
}
