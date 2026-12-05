import { unit } from "@/lib/challenges";

export default function ChallengeProgress({
  progress,
  goal,
  goalType,
}: {
  progress: number;
  goal: number;
  goalType: "books" | "pages";
}) {
  const percent = Math.min(100, Math.round((progress / goal) * 100));
  const reached = progress >= goal;

  return (
    <div>
      <div className="flex justify-between text-sm">
        <span>
          {progress} of {goal} {unit(goalType, goal)}
        </span>
        <span className="text-[#8C7D6A]">{percent}%</span>
      </div>
      <div className="mt-1 h-3 overflow-hidden rounded-full bg-[#E8DDCC]">
        <div
          className={`h-full rounded-full ${reached ? "bg-[#65795A]" : "bg-[#8A9A78]"}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      {reached && <p className="mt-1 text-xs text-[#65795A]">Goal reached 🎉</p>}
    </div>
  );
}