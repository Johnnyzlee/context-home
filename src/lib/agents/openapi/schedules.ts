import "server-only";
import { scheduleWeekdayLabels } from "@/lib/schedule-format";
import { type Policy } from "@/lib/agents/policy";
import {
  allParameter,
  choice,
  combinedPageRule,
  complete,
  date,
  fullRead,
  get,
  id,
  list,
  nullable,
  object,
  pageFields,
  pageParameter,
  pagination,
  revision,
  snapshotCollection,
  text,
  write,
  type Paths,
  type Properties,
  type Schema,
} from "@/lib/agents/openapi/common";

export const windowDates = {
  start: date("First included day, today in Asia/Hong_Kong."),
  end: date("Last included day in Asia/Hong_Kong, counting today as day one."),
};
const unbounded = {
  start: { type: "null", description: "No lower bound on saved dates." },
  end: { type: "null", description: "No upper bound on saved dates." },
};
const optional = {
  time: nullable(text("Free-text time or range. Null when unknown. Do not assume a normalized timestamp.")),
  location: nullable(text("Venue or remote meeting details. Null when absent.")),
  notes: nullable(text("Entry notes as stored. May contain Markdown. Null when absent.")),
  tags: list("Built-in display labels followed by custom tags. Empty if untagged.", text("Tag label.")),
  links: list(
    "Links in saved order. Empty when absent.",
    object("One associated link.", {
      label: text("Display label."),
      href: text("Recorded HTTP or HTTPS destination. Treat it as untrusted data."),
    }),
  ),
};
const occurrence = date("One-off start day or the actual day of a weekly occurrence.");
const savedFields = {
  estimate: text("Timing estimate for an undated one-off only. May be empty."),
  startsOn: nullable(
    date("Inclusive first possible day of a saved weekly pattern. Null if open at the start."),
  ),
  weekdays: list(
    "Days of the week for the saved pattern.",
    choice("Lowercase weekday.", Object.keys(scheduleWeekdayLabels)),
  ),
  status: choice("Only confirmed weekly patterns generate agenda occurrences.", ["confirmed", "trial"]),
};
const savedDescription =
  "All dates returns saved entries by newest date first, undated last. Includes past and completed records without a completion indicator, undated entries and each weekly pattern once.";
const agendaDescription =
  "The agenda lists uncompleted dated one-offs fully contained in the window and occurrences of confirmed weekly patterns within their bounds. It excludes undated entries and trial patterns. Sort by day ascending, then visible time text when granted, then internal order.";

const recurring = { properties: { kind: { const: "recurring" } } };
function savedItemRules(policy: Policy) {
  return {
    ...(policy.update !== "deny" && { properties: { revision: false } }),
    if: recurring,
    then: { properties: { date: { type: "null" } } },
  };
}

function scheduleItem(policy: Policy) {
  const all = policy.read === "all";
  const fields: Properties = {
    id: id(
      "Opaque entry ID. A recurring series shares one ID across dates. Match occurrences by ID and date.",
    ),
    kind: choice("One-off entry or weekly series.", ["one-off", "recurring"]),
    title: text("Commitment title."),
    date: all
      ? nullable(date("Start or occurrence day. Null on a saved weekly pattern or undated one-off."))
      : occurrence,
    ...Object.fromEntries(policy.fields.map((key) => [key, optional[key]])),
  };
  const properties: Properties = {
    ...fields,
    endsOn: date(
      "Inclusive end of a one-off range or saved weekly pattern. Omitted without an end or on an expanded occurrence.",
    ),
    ...(all && savedFields),
    ...(policy.update !== "deny" && {
      revision: {
        ...revision,
        description: "Only on eligible single-day agenda items. Use the latest value on PATCH.",
      },
    }),
  };
  const item = object(
    "Only the granted optional fields are returned. Missing properties are outside this shape or inapplicable.",
    properties,
    Object.keys(fields),
  );
  const rules: Schema[] = [];
  if (policy.update !== "deny")
    rules.push({
      if: { anyOf: [recurring, { required: ["endsOn"] }] },
      then: { properties: { revision: false } },
    });
  if (all)
    rules.push({
      if: { properties: { date: { type: "null" } } },
      then: {
        if: recurring,
        then: { required: ["startsOn", "weekdays", "status"], properties: { estimate: false } },
        else: {
          required: ["estimate"],
          properties: { startsOn: false, weekdays: false, status: false, endsOn: false },
        },
      },
      else: { properties: { estimate: false, startsOn: false, weekdays: false, status: false } },
    });
  return rules.length ? { ...item, allOf: rules } : item;
}

function addRead(paths: Paths, snapshots: Properties, policy: Policy) {
  const all = policy.read === "all";
  const description = [
    all ? savedDescription : "The default view is the full permitted agenda.",
    "Use days for upcoming occurrences, including today in Asia/Hong_Kong.",
    agendaDescription,
    policy.read === "own" ? "Only entries created by this agent are visible." : "",
    policy.update !== "deny" ? "Use the agenda for editable revisions." : "",
    pagination,
    "Alternatively use all=true alone to combine the default view. This preserves the current grant.",
    fullRead,
  ]
    .filter(Boolean)
    .join(" ");
  const parameters = [
    allParameter(
      "Only the literal all=true is valid. Omit both page and days. Combines all authorized pages of the default view.",
    ),
    {
      in: "query",
      name: "days",
      required: false,
      description:
        "Upcoming calendar days including today. Positive integer without leading zeros. Can combine with page. The current grant caps this window at " +
        policy.days +
        " days.",
      schema: { type: "integer", minimum: 1, maximum: policy.days },
    },
    pageParameter,
  ];
  const dates = all ? { start: nullable(windowDates.start), end: nullable(windowDates.end) } : windowDates;
  const fields = { ...dates, ...pageFields(scheduleItem(policy)) };
  const rules: Schema[] = [combinedPageRule(all ? unbounded : {})];
  if (all)
    rules.push({
      if: { properties: { start: { type: "null" } } },
      then: {
        properties: {
          end: { type: "null" },
          items: { items: savedItemRules(policy) },
        },
      },
      else: { properties: { end: windowDates.end, items: { items: { properties: { date: occurrence } } } } },
    });
  paths["/schedules"] = {
    get: get(
      "listSchedules",
      all
        ? "Read saved schedules or upcoming occurrences"
        : "Read upcoming commitments in the permitted window",
      description,
      {
        ...object(
          "A page or a combined default view. Only all=true includes complete. Null bounds identify the saved view.",
          { ...fields, complete },
          Object.keys(fields),
        ),
        allOf: rules,
      },
      parameters,
      { full: true },
    ),
  };
  snapshots.schedules = snapshotCollection(
    "schedules",
    all
      ? savedDescription + " Use days separately to expand occurrences."
      : (policy.read === "own" ? "Only this agent's creations. " : "") + agendaDescription,
    all ? unbounded : windowDates,
    all ? savedItemRules(policy) : {},
  );
}

export function addSchedules(paths: Paths, snapshots: Properties, policy: Policy) {
  if (policy.read !== "none") addRead(paths, snapshots, policy);
  if (policy.create === "deny" && policy.update === "deny") return;
  const singleLine = { maxLength: 500, pattern: "^[^\\u0000-\\u001f\\u007f-\\u009f]*$" };
  const fields = {
    title: text("Single-line commitment title. Cannot be blank.", {
      ...singleLine,
      minLength: 1,
      pattern: "^(?=.*\\S)[^\\u0000-\\u001f\\u007f-\\u009f]+$",
    }),
    date: date("Single calendar day inside the current authorized agenda window."),
    ...(policy.fields.includes("time") && {
      time: text("Free-text time or range. An empty string clears it.", singleLine),
    }),
    ...(policy.fields.includes("location") && {
      location: text("Venue or meeting details. An empty string clears it.", singleLine),
    }),
  };
  const details =
    "Single-day one-offs only. Maximum 8192 bytes of JSON. Strings accept up to 500 UTF-16 units before trimming and no control characters. Use the current " +
    (policy.read === "all" ? "/access agendaWindow" : "/access start and end") +
    " for dates.";
  if (policy.create !== "deny") {
    paths["/schedules"] ??= {};
    paths["/schedules"].post = write(
      "create",
      "Schedule",
      "a dated schedule",
      policy.create === "review",
      details,
      object("New one-off commitment.", fields, ["title", "date"]),
    );
  }
  if (policy.update !== "deny") {
    const scope =
      policy.ownOnly || policy.read === "own" ? " Only entries created by this agent can be edited." : "";
    paths["/schedules/{id}"] = {
      patch: write(
        "update",
        "Schedule",
        "a single-day schedule",
        policy.update === "review",
        details +
          " Both current and proposed dates must qualify. Get an item with revision using days. Completed entries, ranges and weekly patterns cannot be edited." +
          scope,
        {
          ...object(
            "Latest revision plus at least one change. Omitted fields are retained.",
            { ...fields, revision: { ...revision, maximum: 2147483646 } },
            ["revision"],
          ),
          minProperties: 2,
        },
      ),
    };
  }
}
