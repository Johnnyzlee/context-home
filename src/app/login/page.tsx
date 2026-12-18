import { getTranslations } from "@/lib/i18n/server";
import { LanguageToggle } from "@/components/language-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { isDemo, isPreviewEnvironment } from "@/lib/database-config";

type LoginPageProps = {
  searchParams: Promise<{ error?: string }>;
};

const errorMessages: Record<string, string> = {
  invalid: "The password is incorrect. Please try again.",
  config: "Owner sign-in is unavailable.",
};

export default async function LoginPage({ searchParams }: LoginPageProps) {
  const tr = await getTranslations();
  const demo = isDemo();
  const { error } = await searchParams;
  const message = error && Object.hasOwn(errorMessages, error) ? errorMessages[error] : undefined;

  return (
    <main className="login-page">
      <div className="login-theme-control">
        <LanguageToggle />
        <ThemeToggle />
      </div>
      <section className="login-form-panel">
        <div className="login-card" aria-labelledby="login-title">
          <div className="login-card-heading">
            {isPreviewEnvironment() ? (
              <p className="login-preview-label">{tr("Preview · Test workspace")}</p>
            ) : null}
            <h1 id="login-title">{tr("Welcome to Context Home.")}</h1>
            <p>
              {demo
                ? tr("Explore a fictional workspace. Changes reset when the demo restarts.")
                : tr("Sign in to your Personal Workspace. Use a trusted device to stay signed in.")}
            </p>
          </div>

          {message ? (
            <p className="form-message" role="alert">
              {tr(message)}
            </p>
          ) : null}

          {demo ? (
            <a className="primary-button" href="/api/dev-login">
              {tr("Open local demo")}
            </a>
          ) : (
            <form className="login-form" action="/api/login" method="post">
              <input type="hidden" name="role" value="owner" />
              <label htmlFor="password">{tr("Owner password")}</label>
              <input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                minLength={16}
                maxLength={256}
                required
                autoFocus
              />
              <button className="primary-button" type="submit">
                {tr("Enter personal workspace")}
              </button>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}
