import { useState } from "react";
import { count, daysAgo, localDay } from "../services/dates";
import type { StudySession } from "../types/api";

const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "short" });
const fullDay = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long",
  day: "numeric",
  month: "long",
});
const period = new Intl.DateTimeFormat("pt-BR", {
  day: "numeric",
  month: "short",
});

export function StudyActivity({ sessions }: { sessions: StudySession[] }) {
  const [selected, setSelected] = useState(6);
  const [hovered, setHovered] = useState<number | null>(null);
  const dailyMinutes = new Map<string, number>();
  for (const session of sessions) {
    const day = localDay(new Date(session.studied_at));
    dailyMinutes.set(
      day,
      (dailyMinutes.get(day) ?? 0) + session.duration_minutes,
    );
  }
  const days = Array.from({ length: 7 }, (_, index) => {
    const date = daysAgo(6 - index);
    return { date, minutes: dailyMinutes.get(localDay(date)) ?? 0 };
  });
  const peak = Math.max(...days.map((day) => day.minutes));
  const step = Math.max(5, Math.ceil(peak / 20) * 5);
  const activeIndex = hovered ?? selected;
  const activeDate = daysAgo(6 - activeIndex);
  const activeMinutes = dailyMinutes.get(localDay(activeDate)) ?? 0;
  const total = days.reduce((sum, day) => sum + day.minutes, 0);

  return (
    <figure
      className="study-chart"
      aria-label="Minutos de estudo nos últimos sete dias"
    >
      <figcaption className="chart-caption">
        <span>
          Últimos 7 dias · {period.formatRange(daysAgo(6), daysAgo(0))}
        </span>
        <strong>{count(total)} min no período</strong>
      </figcaption>
      <div className="chart-axis-title" aria-hidden="true">
        min
      </div>
      <div className="chart-grid">
        <div className="chart-scale" aria-hidden="true">
          {[4, 3, 2, 1, 0].map((tick) => (
            <span key={tick}>{count(tick * step)}</span>
          ))}
        </div>
        <ol className="chart-columns" onPointerLeave={() => setHovered(null)}>
          {days.map(({ date, minutes }, index) => (
            <li key={localDay(date)}>
              <button
                type="button"
                className="chart-day"
                data-active={activeIndex === index}
                aria-pressed={selected === index}
                aria-label={`${fullDay.format(date)}, ${count(minutes)} min`}
                onPointerEnter={(event) => {
                  if (event.pointerType === "mouse") setHovered(index);
                }}
                onClick={() => {
                  setHovered(null);
                  setSelected(index);
                }}
              >
                <span className="chart-track" aria-hidden="true">
                  <span
                    className="chart-bar"
                    style={{ height: `${(minutes / (step * 4)) * 100}%` }}
                  />
                </span>
                <span aria-hidden="true">
                  {weekday.format(date).replace(".", "")}
                </span>
              </button>
            </li>
          ))}
        </ol>
      </div>
      <output className="chart-reading">
        <span>{fullDay.format(activeDate)}</span>
        <strong>{count(activeMinutes)} min</strong>
      </output>
    </figure>
  );
}
