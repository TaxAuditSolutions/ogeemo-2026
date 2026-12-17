'use server';

import { ai } from '@/ai/genkit';
import { getCurrentSessionContext } from '@/app/actions';

export interface AuditSummaryInput {
  datasetLabel: string;
  dateRangeLabel: string;
  loadedCount: number;
  analyzedCount: number;
  excludedCount: number;
  firstDigitMad: number;
  firstTwoDigitMad: number;
  verdictLabel: string;
  flaggedFirstDigits: string[];
  flaggedFirstTwoPairs: string[];
  possibleDuplicateGroups: number;
  roundDollarCount: number;
  fullHundredCount: number;
  thresholdCounts: Record<string, number>;
  weekendCount: number;
  missingEvidenceCount: number;
}

function finiteNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

/** Generates a plain-English review from aggregate findings only; no ledger rows are sent. */
export async function generateAuditReviewSummary(input: AuditSummaryInput): Promise<{
  ok: boolean;
  summary?: string;
  error?: string;
}> {
  const session = await getCurrentSessionContext();
  if (!session?.userId) return { ok: false, error: 'Please sign in to generate an AI review summary.' };

  const safeInput = {
    datasetLabel: String(input.datasetLabel || '').slice(0, 80),
    dateRangeLabel: String(input.dateRangeLabel || '').slice(0, 100),
    loadedCount: finiteNumber(input.loadedCount),
    analyzedCount: finiteNumber(input.analyzedCount),
    excludedCount: finiteNumber(input.excludedCount),
    firstDigitMad: finiteNumber(input.firstDigitMad),
    firstTwoDigitMad: finiteNumber(input.firstTwoDigitMad),
    verdictLabel: String(input.verdictLabel || '').slice(0, 80),
    flaggedFirstDigits: (input.flaggedFirstDigits || []).slice(0, 9).map(String),
    flaggedFirstTwoPairs: (input.flaggedFirstTwoPairs || []).slice(0, 5).map(String),
    possibleDuplicateGroups: finiteNumber(input.possibleDuplicateGroups),
    roundDollarCount: finiteNumber(input.roundDollarCount),
    fullHundredCount: finiteNumber(input.fullHundredCount),
    thresholdCounts: input.thresholdCounts || {},
    weekendCount: finiteNumber(input.weekendCount),
    missingEvidenceCount: finiteNumber(input.missingEvidenceCount),
  };

  try {
    const result = await ai.generate({
      model: 'googleai/gemini-3.8-flash',
      system: `You are an accounting analytical-review assistant. Summarize only the supplied aggregate findings.
Write 4 short sections titled: Overview, Review first, Innocent explanations, and Evidence to gather.
Be factual, cautious, and useful to a small-business owner. Never make accusations, never use the word "fraud",
never claim this is a CRA audit or legal/tax advice, and do not invent transactions, vendors, amounts, or causes.
Explain that Benford deviation is a review signal only. If fewer than 300 records were analyzed, say results are indicative only.`,
      prompt: `Aggregate accounting review findings:\n${JSON.stringify(safeInput, null, 2)}`,
      config: { temperature: 0.2 },
    });
    return { ok: true, summary: result.text.trim() || 'No additional review commentary was generated.' };
  } catch (error: any) {
    console.warn('[AI Accounting Audit] Summary generation failed:', error?.message || error);
    return {
      ok: false,
      error: 'The AI summary is unavailable right now. Your deterministic audit results are unaffected.',
    };
  }
}
