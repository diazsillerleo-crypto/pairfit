import gluteTemplate from "@/data/templates/glute-priority-beginner-4day.json";
import type { Experience, Muscle, PlannedSession } from "./types";

export interface PlanTemplate {
  id: string;
  name: string;
  experience: Experience;
  priorityMuscles: Muscle[];
  sessions: PlannedSession[];
}

export const TEMPLATES: PlanTemplate[] = [gluteTemplate as PlanTemplate];
