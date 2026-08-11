import type OpenAI from 'openai';

import { getKey } from '@/lib/keys';
import type { OpenAITool } from './tools';

/**
 * OpenRouter agent client (IMPLEMENTATION_GUIDE §4.3).
 *
 * OpenRouter is OpenAI-compatible; we call its /chat/completions endpoint
 * directly with `fetch`. We deliberately do NOT use the `openai` SDK at runtime:
 * it has known React-Native gotchas (incomplete global URL, polyfill needs),
 * and the guide explicitly sanctions a fetch-based path for reliability. We keep
 * the OpenAI-compatible TYPES (message/tool shapes) so the interface is
 * unchanged and swapping the SDK back in is trivial if ever desired.
 *
 * Non-streaming for v1.
 */

const ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions';
const PRIMARY_MODEL = 'google/gemini-2.5-flash';

/** OpenRouter auto-fallback: if the primary is throttled/removed, it tries the next. */
export const FALLBACK_MODELS = [
  PRIMARY_MODEL,
  'anthropic/claude-haiku-4.5',
  'deepseek/deepseek-chat',
];

export type ChatMessage = OpenAI.Chat.Completions.ChatCompletionMessageParam;
export type AssistantMessage = OpenAI.Chat.Completions.ChatCompletionMessage;

export type ChatTurn = {
  message: AssistantMessage;
  finishReason: string | null;
};

type CompletionResponse = {
  model?: string;
  choices?: { message: AssistantMessage; finish_reason: string | null }[];
  error?: { message?: string };
};

/** One model call with tools. Returns the assistant message + finish reason. */
export async function chatCompletion(
  messages: ChatMessage[],
  tools: OpenAITool[],
): Promise<ChatTurn> {
  const apiKey = await getKey('openrouter');
  if (!apiKey) {
    throw new Error('No OpenRouter API key configured (add one in Settings).');
  }

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
      'HTTP-Referer': 'savor.app',
      'X-Title': 'Savor',
    },
    body: JSON.stringify({
      model: PRIMARY_MODEL,
      models: FALLBACK_MODELS, // OpenRouter extension: automatic model fallback
      messages,
      tools,
      tool_choice: 'auto',
      // Cap the completion so OpenRouter reserves only a small credit amount per
      // call (our replies are short: a few tool calls + a one-line confirmation).
      // Without this it reserves the model's full output budget (~16k tokens),
      // which fails on limited/low-balance accounts.
      max_tokens: 2048,
    }),
  });

  const data = (await res.json().catch(() => null)) as CompletionResponse | null;

  if (!res.ok || !data) {
    const detail = data?.error?.message ?? `request failed (${res.status})`;
    throw new Error(`OpenRouter: ${detail}`);
  }

  const choice = data.choices?.[0];
  if (!choice) {
    throw new Error('OpenRouter: empty response (no choices).');
  }

  if (__DEV__) {
    console.log(`[Savor] model=${data.model ?? '?'} finish=${choice.finish_reason}`);
    for (const call of choice.message.tool_calls ?? []) {
      if (call.type === 'function') {
        console.log(`[Savor] tool_call ${call.function.name} ${call.function.arguments}`);
      }
    }
  }

  return { message: choice.message, finishReason: choice.finish_reason };
}
