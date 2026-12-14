import { ACTIVITIES, activityIcon } from "../../lib/activities";

export const TRAINING_ICON = "#1e3a8a"; // tailwind blue-900 — navy for training icons

const order = (type: string) => {
  const i = ACTIVITIES.findIndex((a) => a.type === type);
  return i === -1 ? ACTIVITIES.length : i;
};

// One icon for a single activity, two side by side, and a 2x2 grid for three or four
// so a busy day reads as busy. Bold outlines read better than fills at calendar sizes.
export function TrainingIcons({
  types,
  size,
  color = TRAINING_ICON,
}: {
  types: string[];
  size: number;
  color?: string;
}) {
  const icons = [...types]
    .sort((a, b) => order(a) - order(b))
    .slice(0, 4)
    .map((type) => ({ type, Icon: activityIcon(type) }));

  if (icons.length === 1) {
    const { Icon } = icons[0];
    return <Icon size={size} weight="bold" className="opacity-85" style={{ color }} />;
  }

  if (icons.length === 2) {
    const pairSize = Math.round(size * 0.7);
    return (
      <span className="flex items-center opacity-85" style={{ color, gap: 1 }}>
        {icons.map(({ type, Icon }) => (
          <Icon key={type} size={pairSize} weight="bold" />
        ))}
      </span>
    );
  }

  const gridSize = Math.round(size * 0.6);
  return (
    <span className="grid grid-cols-2 place-items-center opacity-85" style={{ color, gap: 0 }}>
      {icons.map(({ type, Icon }) => (
        <Icon key={type} size={gridSize} weight="bold" />
      ))}
    </span>
  );
}
