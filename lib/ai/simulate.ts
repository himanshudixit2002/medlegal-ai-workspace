import type { ModelCaller } from "./validator";

/**
 * Demo mode: returns bad output on both attempts without calling Claude, so the
 * validate, retry, and fallback path can be shown on demand.
 */
export const simulateBadOutput: ModelCaller = async (repair) =>
  repair
    ? {
        // Parses, but breaks the schema: unknown urgency, text confidence, missing fields.
        text: JSON.stringify({
          specialty: "Orthopedics",
          urgency: "critical",
          timeline: [],
          key_findings: [],
          contradictions: [],
          confidence_score: "high",
        }),
        stopReason: "end_turn",
      }
    : {
        // Cut off mid-string, so it doesn't parse.
        text: '{"specialty": "Orthopedics", "urgency": "high", "timeline": [{"event": "Initial evalu',
        stopReason: "end_turn",
      };
