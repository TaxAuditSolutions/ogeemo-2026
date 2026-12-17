export interface BenfordDigitAnalysis {
  digit: string;
  count: number;
  actualProportion: number;
  expectedProportion: number;
  difference: number;
  zScore: number;
  flagged: boolean;
}

export type ConformityLevel = 'close' | 'acceptable' | 'marginal' | 'nonconformity';

export interface BenfordResult {
  totalCount: number;
  firstDigits: BenfordDigitAnalysis[];
  firstTwoDigits: BenfordDigitAnalysis[];
  firstDigitMad: number;
  firstTwoDigitMad: number;
  firstDigitChiSquare: number;
  verdict: {
    level: ConformityLevel;
    label: string;
  };
}

export function expectedFirstDigit(digit: number): number {
  return Math.log10(1 + 1 / digit);
}

export function expectedFirstTwoDigits(pair: number): number {
  return Math.log10(1 + 1 / pair);
}

export function firstDigitOf(amount: number): number {
  const absolute = Math.abs(amount);
  if (!Number.isFinite(absolute) || absolute < 1) return 0;
  const exponent = Math.floor(Math.log10(absolute));
  const mantissa = absolute / Math.pow(10, exponent);
  return Math.min(9, Math.max(1, Math.floor(mantissa + 1e-12)));
}

export function firstTwoDigitsOf(amount: number): number {
  const absolute = Math.abs(amount);
  if (!Number.isFinite(absolute) || absolute < 1) return 0;
  const exponent = Math.floor(Math.log10(absolute));
  const mantissa = absolute / Math.pow(10, exponent);
  return Math.min(99, Math.max(10, Math.floor(mantissa * 10 + 1e-10)));
}

function analyzeSet(
  amounts: number[],
  expectedValues: number[],
  digitOf: (amount: number) => number,
): BenfordDigitAnalysis[] {
  const total = amounts.length;
  const counts = new Map<number, number>(expectedValues.map((digit) => [digit, 0]));
  for (const amount of amounts) {
    const digit = digitOf(amount);
    counts.set(digit, (counts.get(digit) || 0) + 1);
  }

  return expectedValues.map((digit) => {
    const count = counts.get(digit) || 0;
    const actualProportion = total > 0 ? count / total : 0;
    const expectedProportion = expectedFirstDigit(digit);
    const difference = actualProportion - expectedProportion;
    const denominator = Math.sqrt((expectedProportion * (1 - expectedProportion)) / Math.max(total, 1));
    const zScore = total > 0 && denominator > 0
      ? (Math.abs(difference) - 1 / (2 * total)) / denominator
      : 0;
    return {
      digit: String(digit),
      count,
      actualProportion,
      expectedProportion,
      difference,
      zScore,
      flagged: zScore > 1.96,
    };
  });
}

function analyzeFirstTwoSet(amounts: number[]): BenfordDigitAnalysis[] {
  const total = amounts.length;
  const expectedPairs = Array.from({ length: 90 }, (_, index) => index + 10);
  const counts = new Map<number, number>(expectedPairs.map((pair) => [pair, 0]));
  for (const amount of amounts) {
    const pair = firstTwoDigitsOf(amount);
    counts.set(pair, (counts.get(pair) || 0) + 1);
  }

  return expectedPairs.map((pair) => {
    const count = counts.get(pair) || 0;
    const actualProportion = total > 0 ? count / total : 0;
    const expectedProportion = expectedFirstTwoDigits(pair);
    const difference = actualProportion - expectedProportion;
    const denominator = Math.sqrt((expectedProportion * (1 - expectedProportion)) / Math.max(total, 1));
    const zScore = total > 0 && denominator > 0
      ? (Math.abs(difference) - 1 / (2 * total)) / denominator
      : 0;
    return {
      digit: String(pair),
      count,
      actualProportion,
      expectedProportion,
      difference,
      zScore,
      flagged: zScore > 1.96,
    };
  });
}

function meanAbsoluteDeviation(rows: BenfordDigitAnalysis[]): number {
  if (rows.length === 0) return 0;
  return rows.reduce((sum, row) => sum + Math.abs(row.difference), 0) / rows.length;
}

export function verdictForFirstDigitMad(mad: number): BenfordResult['verdict'] {
  if (mad <= 0.006) return { level: 'close', label: 'Close conformity' };
  if (mad <= 0.008) return { level: 'acceptable', label: 'Acceptable conformity' };
  if (mad <= 0.010) return { level: 'marginal', label: 'Marginal — worth a look' };
  return { level: 'nonconformity', label: 'Nonconformity — review recommended' };
}

export function conformityForFirstTwoMad(mad: number): ConformityLevel {
  if (mad <= 0.008) return 'close';
  if (mad <= 0.010) return 'acceptable';
  if (mad <= 0.012) return 'marginal';
  return 'nonconformity';
}

export function analyzeBenford(amounts: number[]): BenfordResult {
  const eligible = amounts.filter((amount) => Number.isFinite(amount) && Math.abs(amount) >= 1).map(Math.abs);
  if (eligible.length === 0) {
    return {
      totalCount: 0,
      firstDigits: [1, 2, 3, 4, 5, 6, 7, 8, 9].map((digit) => ({
        digit: String(digit),
        count: 0,
        actualProportion: 0,
        expectedProportion: expectedFirstDigit(digit),
        difference: 0,
        zScore: 0,
        flagged: false,
      })),
      firstTwoDigits: [],
      firstDigitMad: 0,
      firstTwoDigitMad: 0,
      firstDigitChiSquare: 0,
      verdict: { level: 'close', label: 'Close conformity' },
    };
  }
  const firstDigits = analyzeSet(eligible, [1, 2, 3, 4, 5, 6, 7, 8, 9], firstDigitOf);
  const firstTwoDigits = analyzeFirstTwoSet(eligible);
  const firstDigitChiSquare = firstDigits.reduce((sum, row) => {
    const expectedCount = row.expectedProportion * eligible.length;
    return expectedCount > 0 ? sum + Math.pow(row.count - expectedCount, 2) / expectedCount : sum;
  }, 0);
  const firstDigitMad = meanAbsoluteDeviation(firstDigits);

  return {
    totalCount: eligible.length,
    firstDigits,
    firstTwoDigits,
    firstDigitMad,
    firstTwoDigitMad: meanAbsoluteDeviation(firstTwoDigits),
    firstDigitChiSquare,
    verdict: verdictForFirstDigitMad(firstDigitMad),
  };
}
