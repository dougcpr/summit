import { useQuery, useMutation } from "convex/react";
import { useEffect } from "react";
import { api } from "@convex/_generated/api";
import { createFileRoute } from "@tanstack/react-router";
import { GOAL_GRADE } from "../lib/grades";
import { getDateKey } from "../lib/dates";
import { JourneyCalendar } from "../components/analytics/year-calendar";

export const Route = createFileRoute("/journey")({
  component: JourneyPage,
});

function JourneyPage() {
  const ensureCache = useMutation(api.analyticsCache.ensureCache);
  useEffect(() => {
    ensureCache({ goalGrade: GOAL_GRADE });
  }, [ensureCache]);

  const heatmap = useQuery(api.analytics.heatmapData);
  const timeline = useQuery(api.analytics.timelineMilestones, { goalGrade: GOAL_GRADE });
  const trainingData = useQuery(api.analytics.trainingByDate);

  return (
    <div
      className="p-4 pb-2 font-display max-w-lg mx-auto flex flex-col overflow-y-auto"
      style={{ height: "calc(100dvh - 4rem - env(safe-area-inset-bottom))" }}
    >
      {heatmap && trainingData && (
        <JourneyCalendar
          data={heatmap}
          trainingData={trainingData}
          goalDate={timeline ? getDateKey(new Date(timeline.endDate)) : null}
        />
      )}
    </div>
  );
}
