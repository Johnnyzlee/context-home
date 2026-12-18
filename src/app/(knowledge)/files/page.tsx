import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { Download, FileText, LockKeyhole, Share2, Upload } from "lucide-react";
import { PageHeading } from "@/components/knowledge-ui";
import { FilePicker } from "@/components/file-picker";
import { requireSession } from "@/lib/auth-server";
import { AccessError } from "@/lib/agents/policy";
import { getTranslations } from "@/lib/i18n/server";
import { fileLibrary, changeFileAccess, uploadPrivateFile } from "@/lib/private-files";
import "./files.css";

async function save(data: FormData) {
  "use server";
  await requireSession("owner");
  try {
    if (data.get("operation") === "upload") await uploadPrivateFile(data);
    else await changeFileAccess(data);
  } catch (error) {
    if (!(error instanceof AccessError)) throw error;
    redirect("/files?error=1");
  }
  revalidatePath("/files");
  revalidatePath("/agents", "layout");
  redirect("/files?saved=1");
}

export default async function FilesPage({ searchParams }: PageProps<"/files">) {
  await requireSession("owner");
  const tr = await getTranslations();
  const library = await fileLibrary().catch(() => null);
  const { error, saved } = await searchParams;
  const time = new Intl.DateTimeFormat(tr.locale, {
    timeZone: "Asia/Hong_Kong",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  return (
    <div className="page-stack files-library">
      <PageHeading
        eyebrow={tr("Personal library")}
        title={tr("Files")}
        description={tr(
          "Keep frequently used documents close. Share one file with one agent for up to an hour.",
        )}
        actions={
          <span className="count-chip">
            {library?.files.length ?? 0} {tr("files")}
          </span>
        }
      />
      {!library ? (
        <p role="alert">{tr("File storage is unavailable. Check your database and migrations.")}</p>
      ) : (
        <>
          {error && (
            <p className="notice-banner" role="alert">
              {tr("Could not save. Check the file, permissions and connection, then try again.")}
            </p>
          )}
          {saved && (
            <p role="status" className="helper-text">
              {tr("Changes saved.")}
            </p>
          )}
          <details className="file-upload knowledge-card">
            <summary>
              <Upload size={16} />
              {tr("Upload file")} <span>PDF · JPG · PNG · TXT · 3 MiB</span>
            </summary>
            <form action={save} className="file-options">
              <FilePicker />
              <input
                name="description"
                placeholder={tr("Private description (optional)")}
                aria-label={tr("Private description (optional)")}
                maxLength={200}
              />
              <button className="diary-button diary-button-primary" name="operation" value="upload">
                {tr("Upload")}
              </button>
            </form>
            <p className="helper-text">
              {tr(
                "Files are stored in the workspace database without end-to-end encryption. Use fictional files in the demo.",
              )}
            </p>
          </details>
          {library.files.length ? (
            <section className="knowledge-card" aria-label={tr("File index")}>
              {library.files.map((file) => {
                const grants = library.grants.filter(
                  (g) => g.file === file.id && library.agents.some((a) => a.id === g.agent),
                );
                const recipients = library.agents.filter((a) => !grants.some((g) => g.agent === a.id));
                return (
                  <article className="private-file" key={file.id}>
                    <div className="file-item">
                      <span className="file-icon">
                        <FileText aria-hidden="true" />
                      </span>
                      <div className="file-info">
                        <a href={"/api/files/" + file.id} download>
                          {file.name}
                          <Download aria-hidden="true" size={14} />
                        </a>
                        <span>{file.description}</span>
                        <small>
                          {file.bytes > 1023 ? Math.ceil(file.bytes / 1024) + " KB" : file.bytes + " B"} ·{" "}
                          {file.created.toISOString().slice(0, 10)}
                        </small>
                      </div>
                      <span className="file-access">
                        {grants.length ? <Share2 /> : <LockKeyhole />}
                        {grants.length ? tr("Shared temporarily") : tr("Owner only")}
                      </span>
                    </div>
                    {grants.map((g) => (
                      <form key={g.agent} action={save} className="file-options">
                        <input type="hidden" name="file" value={file.id} />
                        <input type="hidden" name="recipient" value={g.agent} />
                        <strong>{library.agents.find((a) => a.id === g.agent)?.name}</strong>
                        <span>
                          {tr("Until")} {time.format(g.expires)} {tr("HKT")}
                        </span>
                        <button
                          className="diary-button diary-button-secondary"
                          name="operation"
                          value="revoke"
                        >
                          {tr("Revoke")}
                        </button>
                      </form>
                    ))}
                    <details className="file-manage">
                      <summary>{tr("Share or remove")}</summary>
                      {recipients.length > 0 ? (
                        <form className="file-options" action={save}>
                          <input type="hidden" name="file" value={file.id} />
                          <select
                            aria-label={tr("Choose an agent")}
                            name="recipient"
                            required
                            defaultValue=""
                          >
                            <option disabled value="">
                              {tr("Choose an agent")}
                            </option>
                            {recipients.map((a) => (
                              <option key={a.id} value={a.id + ":" + a.revision}>
                                {a.name}
                              </option>
                            ))}
                          </select>
                          <button
                            className="diary-button diary-button-primary"
                            name="operation"
                            value="share"
                          >
                            {tr("Share for 1 hour")}
                          </button>
                        </form>
                      ) : (
                        <p className="helper-text">{tr("No other active agent keys.")}</p>
                      )}
                      <p className="helper-text">
                        {tr(
                          "The selected agent can download this file. Revoking access cannot recall copies.",
                        )}
                      </p>
                      <form className="file-options" action={save}>
                        <input type="hidden" name="file" value={file.id} />
                        <label>
                          <input type="checkbox" name="confirm" value="yes" required />{" "}
                          {tr("Delete this file permanently")}
                        </label>
                        <button
                          className="diary-button diary-button-secondary"
                          name="operation"
                          value="delete"
                        >
                          {tr("Delete")}
                        </button>
                      </form>
                    </details>
                  </article>
                );
              })}
            </section>
          ) : (
            <p className="helper-text">{tr("Upload a document to access it here.")}</p>
          )}
          <p className="helper-text">
            {tr("Only you can see new files. Agents receive no documents in their snapshots.")}
          </p>
        </>
      )}
    </div>
  );
}
