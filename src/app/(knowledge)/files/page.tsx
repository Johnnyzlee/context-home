import { File, FileText, Folder, LockKeyhole } from "lucide-react";

import { PageHeading } from "@/components/knowledge-ui";
import { knowledgeFiles } from "@/content/files";
import { requireSession } from "@/lib/auth-server";

export default async function FilesPage() {
  await requireSession("owner");

  return (
    <div className="page-stack">
      <PageHeading
        eyebrow="PRIVATE STORAGE"
        title="Files"
        description="An index of private files. Real files must be served through protected routes, never from the public directory."
        actions={<span className="count-chip">{knowledgeFiles.length} entries</span>}
      />
      {knowledgeFiles.length > 0 ? (
        <>
          <section className="knowledge-card file-table-card" aria-label="File index">
            <div className="file-table-heading">
              <span>Name</span><span>Access</span><span>Size</span><span>Updated</span>
            </div>
            <div className="file-table-body">
              {knowledgeFiles.map((file) => {
                const FileIcon = file.kind === "Folder" ? Folder : file.kind === "Markdown" ? FileText : File;

                return (
                  <article className="file-row" key={file.name}>
                    <div className="file-primary">
                      <span className="file-icon"><FileIcon aria-hidden="true" /></span>
                      <div><strong>{file.name}</strong><span>{file.description}</span></div>
                    </div>
                    <div className="file-access">
                      <LockKeyhole aria-hidden="true" />
                      <span>Owner</span>
                    </div>
                    <span className="file-secondary">{file.size}</span>
                    <time className="file-secondary" dateTime={file.updated}>{file.updated}</time>
                  </article>
                );
              })}
            </div>
          </section>
          <p className="helper-text">Real uploads and downloads must use authenticated routes.</p>
        </>
      ) : (
        <div className="knowledge-card empty-state">
          <File aria-hidden="true" />
          <h3>No private files</h3>
          <p>Private file entries will appear here after they are added through protected storage.</p>
        </div>
      )}
    </div>
  );
}
