import { genkit } from 'genkit';
// The current Google AI plugin. The older @genkit-ai/googleai (1.28) sent a tool's result back to Google with a role that
// Gemini 3.8 rejects ("Role 'function' is not supported"), so every Co-Pilot action failed after the model upgrade.
import { googleAI } from '@genkit-ai/google-genai';

// The key is read from the server environment only. A NEXT_PUBLIC_ variable is copied into the browser
// bundle, so a key set there would be public: it is deliberately not used as a fallback.
// Quotes that were accidentally typed into the .env file are removed.
const rawApiKey = process.env.GEMINI_API_KEY?.replace(/^["']|["']$/g, '').trim();

const PLACEHOLDER_KEYS = new Set([
  'MY_GEMINI_API_KEY',
  'YOUR_GEMINI_API_KEY',
  'REPLACE_ME',
  'CHANGEME',
]);

export function hasConfiguredGeminiApiKey(): boolean {
  const current = process.env.GEMINI_API_KEY?.replace(/^["']|["']$/g, '').trim();
  return Boolean(current && !PLACEHOLDER_KEYS.has(current));
}

const apiKey = rawApiKey && !PLACEHOLDER_KEYS.has(rawApiKey) ? rawApiKey : undefined;

if (!apiKey) {
  console.warn(
    '[AI] GEMINI_API_KEY is missing or still set to a placeholder. Configure a valid Gemini API key in Settings > Secrets (or server environment).'
  );
} else {
  // Never print any part of the key: server logs are read by more people than the key should be.
  console.log('[AI] Genkit initialized with a Gemini API key.');
}

export function classifyGeminiError(error: unknown): { status: number; message: string } {
  const raw = error instanceof Error ? error.message : String(error ?? '');
  if (
    /api key not valid|api_key_invalid|invalid api key|permission_denied|403|api key/i.test(raw) ||
    !hasConfiguredGeminiApiKey()
  ) {
    return {
      status: 503,
      message:
        'AI authorization failed because the server GEMINI_API_KEY is missing or invalid. Please check or select a valid Gemini API key in Settings > Secrets.',
    };
  }
  if (/429|resource_exhausted|quota|rate limit/i.test(raw)) {
    return {
      status: 429,
      message: 'The AI service is temporarily rate-limited or out of quota. Please try again in a minute.',
    };
  }
  if (/fetch failed|econnrefused|etimedout|network/i.test(raw)) {
    return {
      status: 503,
      message: 'Could not reach the Google AI service. Please check your network connection and try again.',
    };
  }
  if (/not_found|404/i.test(raw)) {
    return {
      status: 502,
      message: 'The configured AI model is unavailable right now. Please try again later.',
    };
  }
  return {
    status: 500,
    message: 'The AI service could not complete this request right now. Please try again.',
  };
}

export const ai = genkit({
  plugins: [
    ...(apiKey ? [googleAI({ apiKey })] : []),
  ],
});
