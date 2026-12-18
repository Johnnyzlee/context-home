import { CircleCheck, RotateCcw, Pencil } from "lucide-react";
import { toggleCompletion } from "@/app/(knowledge)/schedule/actions";
import { ScheduleForm, ScheduleMenu } from "@/components/schedule-form";
import { ScheduleDateEditor } from "@/components/schedule-date-editor";
import { PlanningText } from "@/components/planning-text";
import type { ScheduleItem } from "@/lib/schedule-format";

export function ScheduleActions({
  entry,
  completed,
  available,
  past = false,
}: {
  entry: ScheduleItem;
  completed: boolean;
  available: boolean;
  past?: boolean;
}) {
  const key = (
    <>
      <input type="hidden" name="id" value={entry.id} />
      <input type="hidden" name="kind" value={entry.kind} />
      <input type="hidden" name="revision" value={entry.revision} />
    </>
  );
  const title = (
    <p className="schedule-subject">
      <PlanningText>{entry.title}</PlanningText>
    </p>
  );
  return (
    <div className="schedule-completion-controls">
      {available && (!past || completed) && (
        <form action={toggleCompletion} className="schedule-completion-form">
          {key}
          <input type="hidden" name="operation" value={completed ? "undo" : "complete"} />
          <button className="schedule-completion-button" type="submit">
            {completed ? (
              <>
                <RotateCcw />
                Undo completion
              </>
            ) : (
              <>
                <CircleCheck />
                Mark completed
              </>
            )}
          </button>
        </form>
      )}
      <a className="schedule-completion-button" href={"/schedule/" + entry.id + "/edit"}>
        <Pencil size={13} />
        Edit
      </a>
      <ScheduleMenu
        id={entry.id}
        date={
          entry.kind === "one-off" ? (
            <ScheduleForm mode="date">
              {key}
              {title}
              <ScheduleDateEditor entry={entry} />
            </ScheduleForm>
          ) : null
        }
        remove={
          <ScheduleForm mode="delete">
            {key}
            {title}
            <p>
              This permanently removes{" "}
              {entry.kind === "recurring" ? "the entire weekly pattern" : "this entry"}, its notes and links.
            </p>
          </ScheduleForm>
        }
      />
    </div>
  );
}
