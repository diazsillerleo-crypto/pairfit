import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";
import { z } from "zod";
import { numbersIn, type ParsedDay } from "@/engine/routine-text";
import type { Exercise } from "@/engine/types";
import { DEFAULT_MODEL } from "@/lib/ai/plan-coach";

const readingSchema = z.object({
  days: z.array(
    z.object({
      name: z.string(),
      weekday: z.number().int().nullable(),
      exercises: z.array(
        z.object({
          text: z.string(),
          exerciseId: z.string().nullable(),
          sets: z.number().int(),
          repMin: z.number().int(),
          repMax: z.number().int(),
        }),
      ),
    }),
  ),
});

const SYSTEM = `You turn a workout routine that a person typed or pasted into structured data. You only transcribe; you never coach.
Rules:
- Keep every day and every exercise in the order written. Do not add, drop, merge or reorder anything.
- Copy sets and reps exactly as written. A single rep count like "3x10" means repMin = repMax = 10. Holds in seconds ("20-45 s") go in repMin/repMax as seconds.
- If a line gives several set counts (for example a regular column and a "first week back" or deload column), use the regular one.
- weekday: 0 Sunday, 1 Monday ... 6 Saturday, taken only from the text. Use null when the text doesn't say.
- exerciseId: the id from the list that is the same exercise. Use null when nothing in the list is clearly the same movement. Never pick something merely similar.
- name: the day's label without the weekday (e.g. "Upper"), at most 30 characters.
- text: the exercise as written.`;

export type ReadFailure = "no_key" | "refused" | "error";

export async function readRoutineWithCoach(text: string, pool: Exercise[]): Promise<{ ok: true; days: ParsedDay[] } | { ok: false; reason: ReadFailure }> {
  if (!process.env.ANTHROPIC_API_KEY) return { ok: false, reason: "no_key" };
  const client = new Anthropic({ timeout: 90_000, maxRetries: 1 });
  const list = pool.map((e) => `${e.id}: ${e.name}`).join("\n");
  let response;
  try {
    response = await client.messages.parse({
      model: process.env.ANTHROPIC_MODEL || DEFAULT_MODEL,
      max_tokens: 8000,
      system: SYSTEM,
      messages: [{ role: "user", content: `Exercise list (id: name):\n${list}\n\nThe routine:\n<routine>\n${text}\n</routine>` }],
      output_config: { format: zodOutputFormat(readingSchema), effort: "low" },
    });
  } catch (e) {
    console.error("routine reading failed", (e as Error).message);
    return { ok: false, reason: "error" };
  }
  if (response.stop_reason === "refusal") return { ok: false, reason: "refused" };
  const out = response.parsed_output;
  if (!out) return { ok: false, reason: "error" };
  const ids = new Set(pool.map((e) => e.id));
  const written = numbersIn(text);
  const days: ParsedDay[] = out.days
    .map((d) => ({
      name: d.name.trim().slice(0, 30) || "Day",
      weekday: d.weekday !== null && d.weekday >= 0 && d.weekday <= 6 ? d.weekday : null,
      exercises: d.exercises.slice(0, 15).map((e) => {
        const id = e.exerciseId && ids.has(e.exerciseId) ? e.exerciseId : null;
        return {
          text: e.text.trim().slice(0, 80),
          exerciseId: id,
          match: id ? ("coach" as const) : ("none" as const),
          sets: e.sets,
          repMin: Math.min(e.repMin, e.repMax),
          repMax: Math.max(e.repMin, e.repMax),
          // The coach must not invent numbers: flag any that aren't in the text.
          unsure: ![e.sets, e.repMin, e.repMax].every((n) => written.has(n)),
        };
      }),
    }))
    .filter((d) => d.exercises.length)
    .slice(0, 7);
  return { ok: true, days };
}
