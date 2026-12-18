import "server-only";
import { randomUUID } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { dateKeyInHongKong } from "@/lib/calendar";
import { closedPolicy } from "@/lib/agents/policy";
import { isDemo } from "@/lib/database-config";
import { resolveDate } from "@/lib/radar-dates";
import { plans, ideas, items } from "@/content/demo-seed";
import { knowledgeFiles } from "@/content/files";
import { sample } from "@/lib/demo-language";
import { demoAgent, demoThread } from "@/lib/demo-links";

async function initialize() {
  const memory = new PGlite();
  const directory = join(process.cwd(), "database/migrations");
  const files = (await readdir(directory)).filter((name) => /^\d{3}_[a-z0-9_]+\.sql$/.test(name)).sort();
  const today = new Date();
  const day = (offset: number) => dateKeyInHongKong(new Date(today.getTime() + offset * 86400000));
  try {
    await memory.transaction(async (db) => {
      await db.exec(
        "CREATE TABLE context_home_migrations(name text PRIMARY KEY, applied_at timestamptz DEFAULT now())",
      );
      for (const file of files) await db.exec(await readFile(join(directory, file), "utf8"));
      await db.exec("INSERT INTO schedule_import(source_digest) VALUES (repeat('0',64))");
      for (const [offset, title, time, location, note, tag] of plans) {
        await db.query(
          `INSERT INTO schedule_entries(id,kind,title,event_date,time_text,location,note,tags,custom_tags)
           VALUES ($1,'one-off',$2,$3,$4,$5,$6,'{}',ARRAY[$7]::text[])`,
          [
            "event-" + randomUUID(),
            sample(title),
            day(offset),
            time,
            sample(location),
            sample(note),
            sample(tag),
          ],
        );
      }

      for (const [title, category, location, notes, offset, label] of ideas) {
        const dates =
          offset === null
            ? []
            : [
                resolveDate({
                  id: randomUUID(),
                  label: sample(label),
                  date: day(offset),
                  time: "12:00",
                  zone: "",
                  endTime: "",
                  endDate: "",
                }),
              ];
        await db.query(
          `INSERT INTO radar_items(id,title,category,location,notes,dates,tags)
           VALUES (gen_random_uuid(),$1,$2,$3,$4,$5,ARRAY[$6]::text[])`,
          [
            sample(title),
            sample(category),
            sample(location),
            sample(notes),
            JSON.stringify(dates),
            sample(title.includes("pottery") || title.includes("film") ? "Weekend" : "Sound"),
          ],
        );
      }

      await db.query(
        `INSERT INTO workspace_threads(id,title,description,content_format,created_at)
         VALUES ($1,$3,$2,'markdown',now()-interval '6 days')`,
        [
          demoThread,
          sample(
            "Twelve neighbors, three stops and one minute of quiet at each. Keep the route step-free and finish before dusk.",
          ),
          sample("Community listening walk"),
        ],
      );
      const events = [
        [
          0,
          "update",
          "Meet in the Glasshouse courtyard",
          "The footbridge lift is out. We moved to the Glasshouse courtyard for its level entrance. **Check the side gate** at 17:30 before we send the route cards.",
        ],
        [
          -2,
          "reflection",
          "What should people listen for?",
          "A steady hum, something passing by, then a sound they almost missed. Leave the recorders off for the first minute.",
        ],
        [
          -5,
          "email",
          "First route test",
          "Walked the canal path from the footbridge. The full loop took 35 minutes with three stops.",
        ],
      ] as const;
      for (const [offset, kind, title, body] of events) {
        await db.query(
          `INSERT INTO thread_events(id,thread_id,kind,title,body,event_date,content_format,created_at,updated_at)
           VALUES (gen_random_uuid(),$1,$2,$3,$4,$5,'markdown',now()+$6::int*interval '1 day',now()+$6::int*interval '1 day')`,
          [demoThread, kind, sample(title), sample(body), day(offset), offset],
        );
      }
      await db.query(
        `WITH tag AS (INSERT INTO thread_tags(id,name) VALUES(gen_random_uuid(),$2) RETURNING id)
         INSERT INTO thread_tag_assignments(thread_id,tag_id) SELECT $1,id FROM tag`,
        [demoThread, sample("Field notes")],
      );
      await db.query(
        `WITH review AS (
          INSERT INTO workspace_threads(id,title,description,status,created_at,updated_at)
          VALUES (gen_random_uuid(),$3,$4,'waiting',now()-interval '5 days',now()-interval '1 day')
          RETURNING id)
         INSERT INTO thread_events(id,thread_id,kind,title,body,event_date,created_at,updated_at)
         SELECT gen_random_uuid(),id,'update',$5,$1,$2,now()-interval '1 day',now()-interval '1 day' FROM review`,
        [
          sample(
            "A teammate has school pickup. Send the mockups in advance and use the meeting for the two decisions the team needs to make.",
          ),
          day(-1),
          sample("Make design reviews shorter"),
          sample("Try a 45-minute meeting with a written agenda."),
          sample("End by 15:45"),
        ],
      );
      await db.query(
        `INSERT INTO wallet_subscriptions(id,service,plan,amount,currency,billing_interval,billing_unit,auto_renew,date,notes)
         VALUES (gen_random_uuid(),$3,$4,6,'USD',1,'month',true,$1,$5),
         (gen_random_uuid(),$6,$7,0,'USD',2,'week',false,$2,$8)`,
        [
          day(11),
          day(3),
          sample("Photo storage"),
          sample("Family"),
          sample("Check how much space we use before renewing."),
          sample("Language club"),
          sample("Trial"),
          sample("Decide after the last conversation class."),
        ],
      );
      await db.query(
        `WITH entry AS (
           INSERT INTO diary_entries(id, diary_date, body, created_at, updated_at)
           VALUES (gen_random_uuid(),$1,$2,now()-interval '1 day',now()-interval '1 day') RETURNING id
         ) INSERT INTO diary_messages(id, entry_id, body)
           SELECT gen_random_uuid(), id, $3 FROM entry`,
        [
          day(-1),
          sample(
            "I kept trying to identify every sound on the walk home. Tomorrow I want to try listening without naming anything.",
          ),
          sample("Tried it on the train. For once I noticed the pause between two announcements."),
        ],
      );
      await db.query(
        `WITH progress AS (
           INSERT INTO career_application_progress(application_id,current_status,next_step,history)
           VALUES ($1,$3,$4,$2::jsonb)
           RETURNING application_id
         ) INSERT INTO career_web_applications(application_id,organization,role_title,track,creation_hash)
           SELECT application_id,$5,$6,$7,
                  encode(sha256(convert_to(application_id,'UTF8')),'hex') FROM progress`,
        [
          "web-" + randomUUID(),
          JSON.stringify([
            { date: day(-6), description: sample("Met the producer at the community radio open day.") },
            {
              date: day(-2),
              description: sample("The studio asked for two short examples of field recording."),
            },
          ]),
          sample("Portfolio chat confirmed"),
          sample("Choose two clips cleared for sharing."),
          sample("Harbor Radio"),
          sample("Sound editor"),
          sample("Part-time"),
        ],
      );
      await db.query(
        `WITH card AS (
           INSERT INTO wallet_cards(id,name,card_type,currency)
           VALUES (gen_random_uuid(),$1,'credit','USD') RETURNING id
         ) INSERT INTO wallet_card_bills(id,card_id,bill_month,due_on,amount,currency)
           SELECT gen_random_uuid(),id,$2,$3,48,'USD' FROM card`,
        [sample("Everyday card"), day(0).slice(0, 7), day(10)],
      );
      for (const item of items) {
        await db.query(
          `INSERT INTO inventory_items(id,name,category,model,location,specifications,notes)
           VALUES (gen_random_uuid(),$1,$2,$3,$4,$5,$6)`,
          item.map(sample),
        );
      }

      for (const [name, description, content] of knowledgeFiles.slice().reverse()) {
        await db.query(
          `INSERT INTO private_files(environment,name,description,content)
           VALUES ('development',$1,$2,convert_to($3,'UTF8'))`,
          [name, description, content],
        );
      }

      const propose = { ...closedPolicy, create: "review", fields: ["time"] };
      const agents = [
        [
          demoAgent,
          "Muse",
          { ...propose, days: 14 },
          { wallet: "read" },
          process.env.CONTEXT_HOME_DEMO_DIGEST,
          "Subscriptions and bills",
          "Review renewals before a bill is due. No calendar reads or payments.",
        ],
        [
          randomUUID(),
          "小豆",
          { ...propose, read: "window" },
          {},
          process.env.CONTEXT_HOME_DEMO_DOU,
          "Everyday planning",
          "Help me prepare for meetings. No locations or meeting notes.",
        ],
        [
          randomUUID(),
          "Hermes",
          { ...closedPolicy, days: 14, read: "window", fields: ["time", "location"], create: "allow" },
          { threads: "read", inventory: "read" },
          process.env.CONTEXT_HOME_DEMO_HERMES,
          "Plans and equipment",
          "Add agreed plans directly. Look for equipment I already own.",
        ],
        [
          randomUUID(),
          "Grok Bot",
          propose,
          { career: "read" },
          process.env.CONTEXT_HOME_DEMO_GROK,
          "Interview preparation",
          "Suggest a preparation slot without putting an employer on my calendar.",
        ],
      ] as const;
      for (const [id, name, policy, access, digest, task, notes] of agents) {
        await db.query(
          `INSERT INTO workspace_agents(id,environment,name,policy,module_access,key_digest,expires_at,runtime,connection,setup_notes)
           VALUES ($1,'development',$2,$3,$4,$5,now()+interval '12 hours','local',$6,$7)`,
          [
            id,
            name,
            policy,
            access,
            digest,
            sample(task),
            sample(notes) + sample(" Local script only. No model is connected."),
          ],
        );
      }
    });
    return memory;
  } catch (error) {
    await memory.close();
    throw error;
  }
}

// Route bundles and Server Components must share one in-memory database.
// Keep the guard on every access, even after the first initialization.
const state = globalThis as typeof globalThis & { contextHomeDemo?: Promise<PGlite> };
export function demoDatabase() {
  if (!isDemo()) throw new Error("Local demo is disabled");
  return (state.contextHomeDemo ??= initialize());
}
