import { useQuery, useMutation } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "@convex/_generated/api";
import { createFileRoute } from "@tanstack/react-router";
import { GOAL_GRADE } from "../lib/grades";
import { Pyramid } from "../components/analytics/pyramid";
import { RecentMonths } from "../components/analytics/recent-months";
import { CONSISTENCY_BLUE_CHANGE_EVENT, getConsistencyBluePreference } from "../lib/preferences";

export const Route = createFileRoute("/analytics")({
  component: AnalyticsPage,
});

const sectionHeading = "text-[10px] uppercase tracking-widest text-muted";

function AnalyticsPage() {
  const ensureCache = useMutation(api.analyticsCache.ensureCache);
  useEffect(() => { ensureCache({ goalGrade: GOAL_GRADE }); }, [ensureCache]);
  const [consistencyBlue, setConsistencyBlue] = useState(getConsistencyBluePreference);

  useEffect(() => {
    const refreshConsistencyBlue = () => setConsistencyBlue(getConsistencyBluePreference());
    window.addEventListener(CONSISTENCY_BLUE_CHANGE_EVENT, refreshConsistencyBlue);
    window.addEventListener("storage", refreshConsistencyBlue);
    return () => {
      window.removeEventListener(CONSISTENCY_BLUE_CHANGE_EVENT, refreshConsistencyBlue);
      window.removeEventListener("storage", refreshConsistencyBlue);
    };
  }, []);

  const heatmap = useQuery(api.analytics.heatmapData);
  const trainingData = useQuery(api.analytics.trainingByDate);
  const progress = useQuery(api.analytics.pyramid, { goalGrade: GOAL_GRADE });
  const isEmpty = heatmap && heatmap.length < 10;

  if (heatmap && isEmpty) {
    return (
      <div
        className="p-4 font-display max-w-lg mx-auto flex items-center justify-center"
        style={{ height: "calc(100dvh - 4rem - env(safe-area-inset-bottom))" }}
      >
        <p className="text-center text-muted">
          Log some more climbs to see your analytics!
        </p>
      </div>
    );
  }

  return (
    <div
      className="p-3 pb-2 font-display max-w-lg mx-auto flex flex-col justify-start gap-[clamp(0.375rem,1.1vh,0.75rem)] overflow-y-auto"
      style={{ height: "calc(100dvh - 4rem - env(safe-area-inset-bottom))" }}
    >
      {progress && (
        <>
          <h2 className={sectionHeading}>Pyramid</h2>
          <div className="px-2 text-border" style={{ fontFamily: "Inter, sans-serif" }}>
            <Pyramid rows={progress.rows} />
          </div>
        </>
      )}

      <h2 className={sectionHeading}>Consistency</h2>
      {heatmap && <RecentMonths data={heatmap} trainingData={trainingData ?? []} singleColor={consistencyBlue} />}
    </div>
  );
}
