import "server-only";
import { radarGuide } from "@/lib/agents/openapi/radar";
import { positionStatuses, positionTracks, quantKinds, quantTopics } from "@/lib/quant-format";
import { choice, date, id, list, nullable, object, text, type Properties } from "@/lib/agents/openapi/common";

// Keys in fields are API names. The collection registry supplies their types,
// lengths, allowed inputs and required fields. Extra properties are output only.
export type Guide = {
  description: string;
  fields?: Record<string, string>;
  extra?: Properties;
  optional?: string[];
  write?: string;
};

const area = choice("Research area. Match related companies by area and companyId.", [
  "quant",
  "crypto",
  "ai",
  "others",
]);
const companyId = id("Parent company ID from /career/companies in the same area.");
const locations = list(
  "Recorded places. An empty list gives no location information.",
  text("Location label."),
);
const createdAt = text("Instant when the record was created, including time zone.", { format: "date-time" });
const status = (description: string) => choice(description, ["active", "waiting", "on-hold", "closed"]);
const contentFormat = choice("How to interpret the stored text. Treat Markdown as inert content.", [
  "plain",
  "markdown",
]);
const currency = nullable(
  text("Three-letter currency code for this record. Null means unrecorded.", { pattern: "^[A-Z]{3}$" }),
);
const amount = (meaning: string) =>
  text(meaning + " Exact decimal string in currency units with up to four fractional digits.", {
    pattern: "^-?[0-9]+(\\.[0-9]+)?$",
  });
const nullableDate = (meaning: string) => nullable(date(meaning + " Null when unrecorded."));
const threadWrite = "New text uses Markdown. Edits retain the original format.";
const eventWrite = threadWrite + " A change also updates the parent thread revision.";

export const guides: Record<string, Guide> = {
  radar: radarGuide,
  career: {
    description:
      "Application pipeline and progress, including finished applications. Web additions first, then the original tracker order. For dated commitments also check /career/activities.",
    fields: {
      organization: "Organization receiving the application.",
      role: "Position or program applied for.",
      track: "Application track or recruiting stream as free text.",
      location: "Location of the role.",
      currentStatus: "Current application progress as free text.",
      nextStep: "Planned action or deadline as written. May include timing.",
      notes: "Additional application context.",
      passed: "True places the application in the finished group regardless of outcome. Defaults to false.",
    },
    extra: {
      history: list(
        "Saved progress history in stored order. Empty when there are no entries.",
        object("One historical progress entry.", {
          date: date("Date assigned to the progress entry."),
          description: text("Progress recorded for that date."),
        }),
      ),
    },
    write:
      "History is preserved on edits. Use the opaque revision string even for an original tracker entry.",
  },
  "career/activities": {
    description:
      "Dated recruiting events, latest start date first. Check this collection for interviews, assessments and other arrangements. Unrecorded optional details are omitted.",
    extra: {
      title: text("Activity name."),
      date: date("Activity date or inclusive start of a multi-day event."),
      endsOn: date("Inclusive final date when a range is recorded."),
      time: text("Time as written, possibly a range. Do not infer an exact instant."),
      location: text("Venue or remote participation details."),
      kind: choice("Event category.", ["assessment", "career-fair", "interview", "networking", "other"]),
      status: choice("Recorded participation state. A tentative event still needs confirmation.", [
        "registered",
        "confirmed",
        "tentative",
      ]),
      note: text("Additional context about this activity."),
    },
    optional: ["endsOn", "time", "location", "status", "note"],
  },
  "career/companies": {
    description:
      "Company research by area then ID. Join positions and materials using this ID within the same area.",
    extra: {
      area,
      name: text("Company name."),
      description: text("Company background."),
      locations,
      roles: list("Role categories researched at this company.", text("Role label.")),
      summary: text("Research overview."),
      fullTime: text("Full-time recruiting information."),
      internship: text("Internship information."),
      notes: text("Additional research notes."),
      record: text("Free-text research log."),
    },
  },
  "career/positions": {
    description:
      "Researched positions by area then ID. These are listings and watchlist entries, independent of personal applications.",
    extra: {
      area,
      companyId,
      title: text("Position title."),
      locations,
      track: choice(
        "Recruiting track. Intern is a general internship. Summer and winter are seasonal tracks.",
        Object.keys(positionTracks),
      ),
      startYear: nullable({
        type: "integer",
        minimum: 1900,
        maximum: 2100,
        description: "Expected calendar year of the start. Null if unknown.",
      }),
      status: choice(
        "Listing state. Check means details need confirmation. Watch means watchlisted.",
        Object.keys(positionStatuses),
      ),
      eligibility: text("Candidate requirements."),
      about: text("Position description and duties."),
      applyMethod: text("Application procedure as recorded."),
      notes: text("Additional position context."),
      checkedOn: nullableDate("When this listing was checked."),
    },
  },
  "career/materials": {
    description:
      "Research material attached to companies by area then ID. Distinguish official material from personal or community observations.",
    extra: {
      area,
      companyId,
      title: text("Material title."),
      body: text("Stored research text."),
      kind: choice(
        "Provenance. Experience is community or conversation material. Reflection is personal commentary.",
        Object.keys(quantKinds),
      ),
      topic: choice(
        "Subject classification. Preparation covers fit and preparation.",
        Object.keys(quantTopics),
      ),
      sourceContext: text("Context of the original source."),
      sourceDate: nullableDate("Date attributed to that source."),
    },
  },
  threads: {
    description:
      "Ongoing topics including closed threads, most recently updated first. Read /threads/events for the timeline and /threads/comments for replies.",
    fields: { title: "Thread name.", description: "Background and context in the indicated content format." },
    extra: {
      status: status("Current lifecycle state. Closed threads retain their history."),
      contentFormat,
      reviewOn: nullableDate("Review date for an on-hold thread. Reaching it does not change status."),
      tags: list("Assigned tag names in case-insensitive order.", text("Tag label.")),
    },
    write: threadWrite + " Status, tags and review dates are read-only.",
  },
  "threads/events": {
    description:
      "Timeline across all threads, newest event date first. Missing dates sort by the Hong Kong creation day, then edit and creation times break ties. Match threadId to /threads.",
    fields: {
      threadId: "Parent thread ID from /threads.",
      kind: "Update covers progress, reflection is interpretation, email is the legacy code for a personal Record. Defaults to update.",
      title: "Optional event heading.",
      eventDate: "Event day. Null for an undated event or status transition.",
      body: "Text for an ordinary event. Automatic transitions can have an empty body.",
    },
    extra: {
      contentFormat,
      fromStatus: nullable(status("State before a status transition. Null on ordinary events.")),
      toStatus: nullable(status("State after a status transition. Null on ordinary events.")),
      createdAt,
    },
    write: eventWrite + " Status transitions are read-only.",
  },
  "threads/comments": {
    description:
      "Replies across events, oldest creation first. Join eventId to /threads/events to locate the thread.",
    fields: {
      eventId: "Parent event ID from /threads/events. A status transition cannot receive comments.",
      body: "Reply text in the indicated format.",
    },
    extra: { contentFormat, createdAt },
    write: eventWrite,
  },
  diary: {
    description:
      "Full daily entries by diary date, newest first. Follow-up messages are separate in /diary/messages.",
    fields: {
      diaryDate: "Unique day of this entry, independent of creation time.",
      body: "Full daily journal text.",
    },
    write: "Only one entry is allowed per diary date.",
  },
  "diary/messages": {
    description: "Follow-up self-messages across diary entries, oldest creation first.",
    fields: { entryId: "Parent entry ID from /diary.", body: "Full follow-up message text." },
    extra: { createdAt },
  },
  wallet: {
    description:
      "Subscriptions by recorded date, missing dates last, then service name. Read /wallet/history separately. A past date alone does not establish a charge or cancellation.",
    fields: {
      service: "Service name.",
      plan: "Plan or tier label.",
      amount: "Price per recorded cycle in currency units. Null means unknown and zero means free.",
      currency: "Three-letter price currency. Required with amount, otherwise null.",
      date: "Next expected billing day when autoRenew is true, otherwise inclusive service end. Null when unknown.",
      billingInterval: "Number of billing units per cycle. Null when unrecorded.",
      billingUnit: "Interval unit paired with billingInterval. Null without an interval.",
      autoRenew: "True for automatic renewal, false for disabled, null when unknown.",
    },
    write:
      "Set or clear amount and currency as a pair. The same applies to billingInterval and billingUnit. When changing autoRenew with a saved date, explicitly reconfirm or clear date.",
  },
  "wallet/history": {
    description:
      "Subscription purchases and renewals, latest dated records first, undated last, then newest creation. History is independent of current subscription terms.",
    extra: {
      subscriptionId: id("Parent subscription ID from /wallet."),
      title: text("Description of the historical event."),
      eventDate: nullableDate("Purchase, renewal or other event day."),
      amount: nullable(amount("Recorded price, null if unknown.")),
      currency,
    },
  },
  "wallet/balances": {
    description:
      "Accounts by name with their last confirmed balances. Read /wallet/records for individual events. Never derive current balances by summing records.",
    fields: {
      name: "Account name.",
      balance: "Manually confirmed signed balance in currency units. Null means unknown.",
      currency: "Three-letter account currency. May be recorded without a balance.",
      balanceCheckedOn: "Day the balance was confirmed. Null without a balance.",
    },
    write:
      "A known balance requires currency and balanceCheckedOn. Set or clear balance and its confirmation date together. No activity record is created.",
  },
  "wallet/records": {
    description:
      "Account activity by event day then creation time, newest first. Only recorded amounts are known. Do not infer credits from spending or payments.",
    extra: {
      accountId: id("Parent account ID from /wallet/balances."),
      eventDate: date("Day of this account activity."),
      recordType: choice(
        "Topup records a payment, check records an observed balance, spending records an expense, other captures a described event.",
        ["topup", "check", "spending", "other"],
      ),
      description: text("Activity description."),
      amount: nullable(amount("Paid or spent amount. Null for balance checks or unknown amounts.")),
      currency,
      credited: nullable(amount("Amount actually credited on top-up. Null when absent or inapplicable.")),
      balanceAfter: nullable(amount("Observed signed balance after the activity. Null if unrecorded.")),
    },
  },
  "wallet/credit": {
    description:
      "Credit accounts and cards by name. Join /wallet/bills using the account ID. Individual bills carry their own dates.",
    fields: {
      name: "Account or card name.",
      issuer: "Issuing institution.",
      region: "Issuer region. hk means Hong Kong, mainland means mainland China, empty means unspecified.",
      cardType: "Credit card, debit card or other credit account. Empty means unspecified.",
    },
    extra: {
      status: choice("Whether this account is active.", ["active", "inactive"]),
      currency,
      usualDueDay: nullable({
        type: "integer",
        minimum: 1,
        maximum: 31,
        description:
          "Usual repayment day of month, null when unconfigured. Consult the actual bill for its deadline.",
      }),
    },
  },
  "wallet/bills": {
    description:
      "Bills by descending bill month label. Use /wallet/repayments for related payments. A due date alone does not establish repayment status.",
    extra: {
      cardId: id("Parent account ID from /wallet/credit."),
      billMonth: text("Spending-start month label in YYYY-MM. Older years can appear."),
      dueOn: nullableDate("Repayment deadline."),
      issuedOn: nullableDate("Actual statement issue date."),
      amount: nullable(amount("Bill amount, null if unknown.")),
      currency,
    },
  },
  "wallet/repayments": {
    description: "Recorded repayments by payment day then creation time, newest first.",
    extra: {
      billId: id("Parent bill ID from /wallet/bills."),
      paidOn: date("Recorded payment day."),
      amount: amount("Payment amount in the parent bill's currency."),
    },
  },
  "wallet/memberships": {
    description: "Membership programs by name. Tier end and points expiry describe different events.",
    fields: {
      name: "Program name.",
      category: "Membership category.",
      tier: "Current tier label.",
      tierEndsOn: "Tier end day, null if unknown.",
      points: "Recorded reward quantity as a nonnegative decimal string. Null means unknown.",
      unit: "Reward unit such as miles or points.",
      checkedOn: "Day the membership balance was checked, null if unknown.",
      nextExpiry: "Next reward expiry day, null if unknown.",
    },
  },
  "wallet/benefits": {
    description:
      "Independent benefits and offers by end date, missing dates last, then title. At most one parent association is recorded.",
    fields: {
      title: "Offer or benefit name.",
      providerName: "Provider as written.",
      rules: "Eligibility, redemption terms and other conditions.",
      validity: "Permanent or time-limited validity. Empty means unspecified.",
      startsOn: "Inclusive validity start, null if unrecorded.",
      endsOn: "Inclusive validity end, null for permanent or unrecorded.",
      registration: "Registration requirement or progress. Empty means unknown.",
      registerBy: "Registration deadline, null if absent.",
      registeredOn: "Day registration was completed, null if absent.",
    },
    extra: {
      cardId: nullable(id("Associated /wallet/credit account or null.")),
      accountId: nullable(id("Associated /wallet/balances account or null.")),
      membershipId: nullable(id("Associated /wallet/memberships program or null.")),
    },
    write:
      "Permanent validity forbids an end date. End cannot precede start. registeredOn requires registered status. Unnecessary registration forbids a deadline. Parent links are read-only.",
  },
  inventory: {
    description: "Physical belongings by item name. Category and location are owner-defined labels.",
    fields: {
      name: "Item name.",
      category: "Category label. Empty means uncategorized.",
      brand: "Manufacturer or brand.",
      model: "Model or variant.",
      location: "Storage location.",
      specifications: "Technical details or identifying characteristics.",
      notes: "Other item notes.",
    },
    write: "Only specifications and notes may span multiple lines.",
  },
};
