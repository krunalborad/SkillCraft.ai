import { supabase } from "@/integrations/supabase/client";

export type LearningStats = {
  lessons_completed: number;
  watch_seconds: number;
  courses_started: number;
  certificates: number;
  per_course: { course_slug: string; completed: number }[];
  last_7_days: { day: string; seconds: number }[];
};

// The dashboard can call this to get everything in one request.
export async function fetchLearningStats(): Promise<LearningStats | null> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { data, error } = await (supabase as any).rpc("get_learning_stats");
  if (error) {
    console.error("get_learning_stats failed:", error.message);
    return null;
  }
  return data as LearningStats;
}

export function formatWatchTime(totalSeconds: number): string {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  return `${h}h ${m % 60}m`;
}