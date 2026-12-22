/** List prices in US dollars per million tokens, from platform.claude.com in December 2026. */
const PRICES: Record<string, { input: number; output: number }> = {
  "claude-sonnet-5-6": { input: 2, output: 10 },
  "claude-sonnet-5-5": { input: 2, output: 10 },
  "claude-sonnet-5": { input: 2, output: 10 },
  "claude-opus-5-6": { input: 4, output: 20 },
  "claude-opus-5-5": { input: 4, output: 20 },
};

/** An estimate that ignores cache discounts, or null for a model with no price here. */
export function estimateCost(model: string | null, input: number, output: number): number | null {
  const price = model ? PRICES[model] : undefined;
  return price ? (input * price.input + output * price.output) / 1_000_000 : null;
}
