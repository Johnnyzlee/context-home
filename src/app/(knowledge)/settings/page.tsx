import { getTranslations } from "@/lib/i18n/server";
import { LanguageToggle } from "@/components/language-toggle";
import Link from "next/link";
import { Clock3, KeyRound, MonitorCog, ShieldCheck } from "lucide-react";

import { PageHeading } from "@/components/knowledge-ui";
import { ThemeToggle } from "@/components/theme-toggle";
import { requireSession } from "@/lib/auth-server";

export default async function SettingsPage() {
  const tr = await getTranslations();
  await requireSession("owner");

  return (
    <div className="page-stack settings-page">
      <PageHeading
        eyebrow={tr("OWNER SETTINGS")}
        title={tr("Settings")}
        description={tr(
          "Manage appearance preferences and review sign-in and API access policies. Sensitive values are never displayed.",
        )}
      />
      <section className="settings-section">
        <div className="settings-section-heading">
          <MonitorCog aria-hidden="true" />
          <div>
            <h2>{tr("Appearance")}</h2>
            <p>
              {tr("The first visit follows the system theme. A manual change is remembered in this browser.")}
            </p>
          </div>
        </div>
        <div className="knowledge-card settings-row">
          <div>
            <strong>{tr("Color mode")}</strong>
            <span>{tr("Light / Dark")}</span>
          </div>
          <ThemeToggle showLabel />
        </div>
        <div className="knowledge-card settings-row">
          <div>
            <strong>{tr("Interface language")}</strong>
            <span>{tr("Use this language in this browser. Your entries keep their original text.")}</span>
          </div>
          <LanguageToggle />
        </div>
      </section>
      <section className="settings-section">
        <div className="settings-section-heading">
          <ShieldCheck aria-hidden="true" />
          <div>
            <h2>{tr("Access control")}</h2>
            <p>{tr("Only the Owner can sign in. Agents use separate API keys.")}</p>
          </div>
        </div>
        <div className="settings-grid">
          <article className="knowledge-card settings-card">
            <span className="settings-card-icon">
              <KeyRound aria-hidden="true" />
            </span>
            <div>
              <strong>{tr("Agent access")}</strong>
              <p>
                {tr("Manage permissions and revoke individual keys in")}{" "}
                <Link prefetch={false} href="/agents">
                  {tr("Agents")}
                </Link>
                {tr(". Never give an agent your Owner password or browser session.")}
              </p>
            </div>
          </article>
          <article className="knowledge-card settings-card">
            <span className="settings-card-icon">
              <Clock3 aria-hidden="true" />
            </span>
            <div>
              <strong>{tr("Session lifetime")}</strong>
              <p>
                {tr(
                  "Owner logins renew for 400 days on return visits, up to once a day. The local shortcut expires after 12 hours. Signing out clears this browser only.",
                )}
              </p>
            </div>
          </article>
        </div>
      </section>
      <section className="knowledge-card environment-card">
        <div>
          <span className="card-kicker">{tr("HOSTED SETUP")}</span>
          <h2>{tr("Required variables")}</h2>
        </div>
        <div className="environment-list">
          <code>OWNER_PASSWORD</code>
          <code>SESSION_SECRET</code>
          <code>DATABASE_URL</code>
          <code>SITE_ENVIRONMENT</code>
          <code>HOME_DB_ENV</code>
          <code>HOME_DB_ENDPOINT</code>
          <code>HOME_DB_NAME</code>
          <code>HOME_DB_ROLE</code>
        </div>
        <p>
          {tr(
            "The local demo uses temporary data. For a hosted instance, keep credentials in server settings.",
          )}{" "}
          <code>DATABASE_URL</code>{" "}
          {tr(
            "connects the workspace to private storage. Use separate databases and secrets for each environment. The database settings must match the runtime connection.",
          )}
        </p>
      </section>
    </div>
  );
}
