import "server-only";
import { collectionTitle, fieldName, resources, type Field } from "@/lib/agents/collections";
import { canWrite, type ModuleAccess } from "@/lib/agents/modules";
import {
  allParameter,
  choice,
  combinedPageRule,
  complete,
  date,
  fullRead,
  get,
  id,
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
import { pageSize } from "@/lib/agents/schedules";
import { guides } from "@/lib/agents/openapi/fields";

const decimals: Record<string, string> = {
  amount: "^[0-9]{1,10}(\\.[0-9]{1,4})?$",
  balance: "^-?[0-9]{1,10}(\\.[0-9]{1,4})?$",
  points: "^[0-9]{1,14}(\\.[0-9]{1,4})?$",
};

function valueSchema(path: string, key: string, field: Field, input: boolean): Schema {
  const description = guides[path].fields?.[key];
  if (!description) throw new Error("Undocumented API field: " + path + "/" + key);
  switch (field.kind) {
    case "parent":
      return id(description);
    case "date":
      return input
        ? text(description + " Use a real calendar date from 1900 through 2100.", {
            format: "date",
            pattern: "^(?:19[0-9]{2}|20[0-9]{2}|2100)-[0-9]{2}-[0-9]{2}$",
          })
        : date(description);
    case "flag":
      return { type: "boolean", description };
    case "interval":
      return { type: "integer", minimum: 1, maximum: 999, description };
    case "choice": {
      const values = field.values!;
      return !input && path === "threads/events" && key === "kind"
        ? choice(description + " Status is an automatic lifecycle transition.", [...values, "status"])
        : choice(description, values);
    }
    case "text": {
      if (key === "currency")
        return text(
          description +
            (input ? " Use a supported currency code. Lowercase is normalized to uppercase." : ""),
          { pattern: input ? "^[A-Za-z]{3}$" : "^[A-Z]{3}$" },
        );
      if (Object.hasOwn(decimals, key))
        return text(description + " Use an exact decimal string with up to four fractional digits.", {
          pattern: decimals[key],
        });
      if (!input) return text(description);
      return text(description, {
        maxLength: field.max,
        ...(field.required && { minLength: 1, pattern: "\\S" }),
        ...(path === "inventory" &&
          !["specifications", "notes"].includes(key) && {
            pattern: field.required ? "^(?=.*\\S)[^\\r\\n]+$" : "^[^\\r\\n]*$",
          }),
      });
    }
  }
}

function shape(path: string, fields: [string, Field][], input: boolean): Properties {
  return Object.fromEntries(
    fields.map(([column, field]) => {
      const key = fieldName(column);
      const schema = valueSchema(path, key, field, input);
      return [key, field.nullable ? nullable(schema) : schema];
    }),
  );
}

function record(path: string, fields: [string, Field][], version?: Schema) {
  const guide = guides[path];
  const properties: Properties = { id: id(), ...shape(path, fields, false), ...guide.extra };
  const required = Object.keys(properties).filter((k) => !guide.optional?.includes(k));
  if (version) {
    properties.revision = version;
    if (path !== "threads/events") required.push("revision");
  }
  const item = object("One " + collectionTitle(path) + " record.", properties, required);
  if (path !== "threads/events") return item;
  return {
    ...item,
    if: { properties: { kind: { const: "status" } } },
    then: {
      properties: {
        eventDate: { type: "null" },
        fromStatus: { type: "string" },
        toStatus: { type: "string" },
        ...(version && { revision: false }),
      },
    },
    else: {
      properties: { fromStatus: { type: "null" }, toStatus: { type: "null" } },
      ...(version && { required: ["revision"] }),
    },
  };
}

const inputRules =
  "Maximum 256 KiB. Use well-formed strings without NUL. CR and CRLF normalize to LF. Limits count UTF-16 units after trimming. Clear nullable fields with null and optional free text with an empty string.";

export function addResources(paths: Paths, snapshots: Properties, access: ModuleAccess) {
  for (const [path, spec] of resources()) {
    const level = access[spec.module];
    if (level === "off") continue;
    const guide = guides[path];
    const title = collectionTitle(path);
    const name = path
      .split("/")
      .map((part) => part[0].toUpperCase() + part.slice(1))
      .join("");
    const fields = Object.entries(spec.fields ?? {});
    const editable = canWrite(level) && !!spec.fields;
    const version =
      path === "career"
        ? id(
            "Opaque application revision covering both progress and listing details. Return unchanged on PATCH.",
          )
        : revision;
    const item = record(path, fields, editable ? version : undefined);
    const combinesPages = path === "radar";
    const description = [
      guide.description,
      editable ? "Only records with a revision can be edited." : "Read-only collection.",
      pagination,
      combinesPages
        ? "Use all=true alone to return all pages. " + fullRead
        : "Only the page parameter is accepted.",
    ].join(" ");
    const page = pageFields(item);
    paths["/" + path] = {
      get: get(
        "list" + name,
        "List " + title,
        description,
        combinesPages
          ? {
              ...object(
                "A page or all items. Only all=true includes complete.",
                { ...page, complete },
                Object.keys(page),
              ),
              allOf: [combinedPageRule()],
            }
          : object("One page of " + title + ".", { ...page, items: { ...page.items, maxItems: pageSize } }),
        combinesPages
          ? [allParameter("Only literal all=true is accepted. Omit page."), pageParameter]
          : [pageParameter],
        { full: combinesPages },
      ),
    };
    snapshots[path] = snapshotCollection(
      path,
      title + ". See GET /" + path + " for field meanings and ordering.",
    );
    if (!editable) continue;
    const required = fields.filter(([, field]) => field.required).map(([column]) => fieldName(column));
    const editableFields = fields.filter(([, field]) => field.kind !== "parent");
    const details = [inputRules, guide.write].filter(Boolean).join(" ");
    paths["/" + path].post = write(
      "create",
      name,
      title,
      level === "review",
      details,
      object("New record. Omit optional fields to use their defaults.", shape(path, fields, true), required),
    );
    paths["/" + path + "/{id}"] = {
      patch: write("update", name, title, level === "review", details, {
        ...object(
          "Latest revision plus at least one changed field. Omitted values are retained. Parent associations cannot be changed.",
          { ...shape(path, editableFields, true), revision: version },
          ["revision"],
        ),
        minProperties: 2,
      }),
    };
  }
}
