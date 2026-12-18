import "server-only";
import { pageSize } from "@/lib/agents/schedules";

export type Schema = Record<string, unknown>;
export type Properties = Record<string, Schema>;
export type Paths = Record<string, { get?: object; post?: object; patch?: object }>;

export const text = (description: string, rules: Schema = {}) => ({ type: "string", description, ...rules });
export const date = (description: string) => text(description, { format: "date" });
export const choice = (description: string, values: readonly string[]) => text(description, { enum: values });
export const list = (description: string, items: Schema) => ({ type: "array", description, items });
export const nullable = (schema: Schema) => {
  const { description, ...value } = schema;
  return { description, anyOf: [value, { type: "null" }] };
};
export const object = (description: string, properties: Properties, required = Object.keys(properties)) => ({
  type: "object",
  description,
  properties,
  required,
  additionalProperties: false,
});
export const id = (description = "Opaque record ID. Match only within this collection.") =>
  text(description, { pattern: "^[a-f0-9]{64}$" });
export const revision = {
  type: "integer",
  minimum: 1,
  description: "Current record version. Send the exact value on PATCH. Refresh after changes.",
};
const uuid = text(
  "Lowercase UUID v4 identifying one intended change across all collections for this agent.",
  {
    format: "uuid",
    pattern: "^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$",
  },
);
export const schemaHashHeader = "OpenAPI-SHA256";
export const schemaHash = text(
  "Lowercase SHA-256 of the exact decompressed UTF-8 response bytes of GET /openapi.json for these grants. This identifies the API document, independent of record changes.",
  { pattern: "^[0-9a-f]{64}$" },
);
const schemaHeaders = {
  headers: {
    [schemaHashHeader]: { required: true, schema: schemaHash, description: schemaHash.description },
  },
};

export const complete = {
  type: "boolean",
  const: true,
  description: "All authorized pages were included. Require true after parsing the entire response.",
};

export const pageParameter = {
  in: "query",
  name: "page",
  required: false,
  description:
    "One-based positive integer without leading zeros. Use nextPage with the same filters until null. Omit for page one.",
  schema: { type: "integer", minimum: 1, maximum: 999999, default: 1 },
};

export function allParameter(description: string) {
  return {
    in: "query",
    name: "all",
    required: false,
    description,
    schema: { type: "boolean", enum: [true] },
  };
}

export function combinedPageRule(bounds: Properties = {}) {
  return {
    if: { required: ["complete"] },
    then: { properties: { page: { const: 1 }, nextPage: { type: "null" }, ...bounds } },
    else: { properties: { items: { maxItems: pageSize } } },
  };
}

export function pageFields(item: Schema, snapshot = false) {
  return {
    page: snapshot
      ? { type: "integer", const: 1, description: "Single combined result, starting at page 1." }
      : { type: "integer", minimum: 1, description: "Returned page number. Combined responses start at 1." },
    nextPage: snapshot
      ? { type: "null", description: "Always null. All pages are included." }
      : {
          type: ["integer", "null"],
          minimum: 2,
          description: "Next page to fetch. Null means this collection is complete.",
        },
    items: list(
      snapshot
        ? "All permitted records in the collection's normal order."
        : "Records returned by this request, possibly empty.",
      item,
    ),
  };
}

export function snapshotCollection(
  path: string,
  description: string,
  more: Properties = {},
  itemRules: Schema = {},
) {
  // Only reuse the item definition. A snapshot has no per-page limit or nested complete flag.
  const pointer = "~1" + path.replaceAll("/", "~1");
  const item = {
    ...itemRules,
    $ref: "#/paths/" + pointer + "/get/responses/200/content/application~1json/schema/properties/items/items",
  };
  return object(description, { ...more, ...pageFields(item, true) });
}

export const pagination =
  "Returns up to " +
  pageSize +
  " items per page. Follow nextPage until null. Pages are live and may change between calls.";
export const fullRead =
  "Parse the entire JSON and check complete=true. Above 4 MiB of projected UTF-8 JSON, 413 pagination_required returns no records. On overflow or truncation, use the individual paged reads.";
const json = (schema: Schema) => ({ "application/json": { schema } });
const response = (description: string, schema: Schema) => ({ description, content: json(schema) });
const error = (description: string, ...codes: string[]) =>
  response(
    description,
    object("Public error without private record contents.", {
      error: codes.length
        ? choice("Machine-readable failure code.", codes)
        : text("Machine-readable failure code."),
    }),
  );

const overflow = error(
  "The complete result exceeds 4 MiB. Use paged reads. No partial result is returned.",
  "pagination_required",
);

export function components(hasWrites: boolean, hasReads: boolean) {
  return {
    securitySchemes: {
      agentKey: {
        type: "http",
        scheme: "bearer",
        description:
          "Use this environment's active agent key in Authorization only. Never put it in a URL. Owner cookies do not authenticate API calls.",
      },
    },
    schemas: {
      Receipt: {
        ...object(
          "Historical receipt for this agent. Only applied confirms a committed change.",
          {
            requestId: uuid,
            operation: choice("Change originally submitted.", ["create", "update"]),
            state: choice(
              "pending awaits Owner approval, applied committed, rejected was declined, cancelled was invalidated. Recheck pending receipts before retrying.",
              ["pending", "applied", "rejected", "cancelled"],
            ),
            resource: text("Collection path without the initial slash. Omitted for Schedule receipts."),
            id: id(
              "Target record ID, returned only for an applied receipt. The record may have changed since.",
            ),
          },
          ["requestId", "operation", "state"],
        ),
        if: { properties: { state: { const: "applied" } } },
        then: { required: ["id"] },
        else: { not: { required: ["id"] } },
      },
    },
    responses: {
      Invalid: error(
        "Correct invalid input before retrying. Unknown, malformed or repeated query keys are rejected.",
        "invalid_request",
        ...(hasWrites ? ["invalid_body", "invalid_json", "invalid_idempotency_key", "invalid_schedule"] : []),
      ),
      Unauthorized: error(
        "Missing, invalid, expired, revoked or disabled credential. Check the connection, never fall back to browser login.",
        "unauthorized",
      ),
      Forbidden: error(
        "Outside the authorized scope, date window or field selection.",
        "forbidden",
        "outside_window",
      ),
      Method: error("Only use methods listed for this path.", "method_not_allowed"),
      Missing: error("No eligible record, receipt or route is visible to this identity.", "not_found"),
      Limited: error(
        "60 admitted calls per rolling minute per agent. Back off before retrying." +
          (hasWrites ? " Pending proposals are separately capped at 50. Wait for decisions." : ""),
        "rate_limited",
        ...(hasWrites ? ["review_queue_full"] : []),
      ),
      Unavailable: error(
        "Storage unavailable or busy. Retry reads later. A concurrent full read may encounter a busy identity. Check the receipt after an uncertain write.",
        "unavailable",
      ),
      ...(hasReads && {
        Overflow: overflow,
      }),
      ...(hasWrites && {
        Conflict: error(
          "Stale revision, uniqueness conflict or different request under the same key. Re-read before making a new change.",
          "conflict",
          "idempotency_conflict",
        ),
        TooLarge: error("Request body exceeds the byte limit for this operation.", "too_large"),
        JsonRequired: error("Send UTF-8 JSON with Content-Type application/json.", "json_required"),
      }),
      Other: error(
        "Request failed. Check the error code and authorized operations. Unsupported methods may return HTTP 405.",
      ),
    },
  };
}

const ref = (name: string) => ({ $ref: "#/components/responses/" + name });
const errors = {
  400: ref("Invalid"),
  401: ref("Unauthorized"),
  403: ref("Forbidden"),
  404: ref("Missing"),
  405: ref("Method"),
  429: ref("Limited"),
  503: ref("Unavailable"),
  default: ref("Other"),
};
export function get(
  operationId: string,
  summary: string,
  description: string,
  schema: Schema,
  parameters: Schema[] = [],
  { full, documentHash }: { full?: boolean; documentHash?: boolean } = {},
) {
  return {
    operationId,
    summary,
    description,
    parameters,
    responses: {
      200: { ...response("Success", schema), ...(documentHash && schemaHeaders) },
      ...errors,
      ...(full && { 413: documentHash ? { ...overflow, ...schemaHeaders } : ref("Overflow") }),
    },
  };
}

const receipt = { $ref: "#/components/schemas/Receipt" };
export const getReceipt = get(
  "getRequest",
  "Check a change by its Idempotency-Key",
  "Check after a timeout or pending approval. A 200 lookup can still report pending, rejected or cancelled. Only this agent's own receipts are visible. No query parameters.",
  receipt,
  [{ in: "path", name: "requestId", required: true, description: "Original Idempotency-Key.", schema: uuid }],
);

export function write(
  action: "create" | "update",
  name: string,
  title: string,
  review: boolean,
  details: string,
  body: Schema,
) {
  const edit = action === "update";
  return {
    operationId: action + name,
    summary: (edit ? "Update " : "Create ") + title + (review ? " for Owner approval" : " immediately"),
    description: [
      details,
      review
        ? "New changes await review. Approval rechecks eligibility and revision. Grant or credential changes may cancel proposals."
        : "New valid changes apply immediately.",
      "No query parameters. Check the receipt after a timeout. Retry only the identical path, method and JSON including field order with the original key. A fresh key starts a different change.",
    ].join(" "),
    parameters: [
      {
        in: "header",
        name: "Idempotency-Key",
        required: true,
        description:
          "Use a new lowercase UUID v4 per intended change. Keep it for receipt lookups and identical retries.",
        schema: uuid,
      },
      ...(edit
        ? [
            {
              in: "path",
              name: "id",
              required: true,
              description: "Use the ID of an editable record returned by this collection.",
              schema: id(),
            },
          ]
        : []),
    ],
    requestBody: {
      required: true,
      description: "Send only documented fields in a UTF-8 JSON object.",
      content: json(body),
    },
    responses: {
      200: response("Inspect state. An identical retry returns the existing receipt.", receipt),
      ...(review && { 202: response("Pending Owner approval. Check the receipt later.", receipt) }),
      ...errors,
      409: ref("Conflict"),
      413: ref("TooLarge"),
      415: ref("JsonRequired"),
    },
  };
}
