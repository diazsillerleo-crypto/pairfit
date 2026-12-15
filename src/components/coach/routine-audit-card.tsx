import { auditRoutine, type Routine } from "@/engine/audit";
import { LIBRARY_BY_ID } from "@/engine/library";
import type { Exercise, Experience, Muscle } from "@/engine/types";
import { AuditCard } from "./audit-card";

export function RoutineAuditCard({
  routine,
  custom,
  experience,
  priorityMuscles,
  sessionMinutes,
}: {
  routine: Routine;
  custom: Exercise[];
  experience: Experience;
  priorityMuscles: Muscle[];
  sessionMinutes: number;
}) {
  const byId: Record<string, Exercise> = { ...LIBRARY_BY_ID, ...Object.fromEntries(custom.map((c) => [c.id, c])) };
  const lookup = (id: string) => byId[id];
  const audit = auditRoutine(routine, { experience, priorityMuscles, sessionMinutes, lookup });
  return <AuditCard findings={audit.findings} passes={audit.passes} lookup={lookup} />;
}
