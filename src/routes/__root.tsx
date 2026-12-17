import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
  useRouterState,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportVibeError } from "../lib/vibe-error-reporting";
import { SiteHeader } from "../components/site-header";
import { SiteFooter } from "../components/site-footer";
import { ConsentBanner } from "../components/consent-banner";
import { NavProgress } from "../components/nav-progress";
import { LocaleHint } from "../components/locale-hint";
import { initVisitor } from "../lib/interest";
import { PageBoostBlock } from "../components/page-boost";
import { getPageBoost } from "../lib/page-boost.functions";
import { guidesPath, listingsPath, localeHome, useI18n, useLocale } from "../i18n";

/**
 * Page not found: in the visitor's language, with the site's header and footer and a way back
 * (old addresses of the previous site are redirected before they ever get here).
 */
function NotFoundComponent() {
  const { queryClient } = Route.useRouteContext();
  return (
    <QueryClientProvider client={queryClient}>
      <SiteHeader />
      <NotFoundBody />
      <SiteFooter />
      <ConsentBanner />
    </QueryClientProvider>
  );
}

function NotFoundBody() {
  const { t, locale } = useI18n();
  const home = localeHome(locale.code);
  const links = [
    { href: home, label: t.notFound.home },
    { href: listingsPath(locale.code), label: t.notFound.listings },
    { href: guidesPath(locale.code), label: t.notFound.guides },
    { href: `${home}#talk`, label: t.notFound.contact },
  ];
  return (
    <main id="top" className="not-found wrap">
      <p className="label">404</p>
      <h1>{t.notFound.title}</h1>
      <p className="listings-intro">{t.notFound.text}</p>
      <ul className="not-found-links">
        {links.map((l) => (
          <li key={l.href}>
            <a className="btn btn-line" href={l.href}>
              {l.label}
            </a>
          </li>
        ))}
      </ul>
    </main>
  );
}

function ErrorComponent(props: ErrorComponentProps) {
  const { reset } = props;
  // The upgraded router passes `error` as unknown: narrow it first.
  const error =
    props.error instanceof Error ? props.error : new Error(String(props.error ?? "Unknown error"));
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportVibeError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  // The approved "Top 3" addition of this page, if any (db/pms/081); never blocks the page.
  loader: async ({ location }) => {
    const path = location.pathname;
    if (
      path.startsWith("/pms-admin") ||
      /^\/[a-z-]+\/(lp|vragenlijst)\//.test(path) ||
      path.startsWith("/api")
    )
      return { boost: null };
    const boost = await getPageBoost({ data: { path } }).catch(() => null);
    return { boost };
  },
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Gold Estates — Property in Spain & Dubai" },
      {
        name: "description",
        content:
          "Gold Estates sells, develops and builds property on the Spanish coasts and in Dubai.",
      },
      { name: "author", content: "Gold Estates" },
      { property: "og:title", content: "Gold Estates — Property in Spain & Dubai" },
      {
        property: "og:description",
        content:
          "Gold Estates sells, develops and builds property on the Spanish coasts and in Dubai.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    // Lets CSS hide scroll-reveal content only when JavaScript runs.
    scripts: [{ children: "document.documentElement.classList.add('js')" }],
    links: [
      { rel: "icon", type: "image/svg+xml", href: "/favicon.svg" },
      { rel: "icon", href: "/favicon.ico", sizes: "32x32" },
      { rel: "apple-touch-icon", href: "/apple-touch-icon.png" },
      // Open Sans is self-hosted (src/fonts.css): the main text font is fetched at once.
      {
        rel: "preload",
        href: "/fonts/open-sans-normal-latin.woff2",
        as: "font",
        type: "font/woff2",
        crossOrigin: "anonymous",
      },
      {
        rel: "stylesheet",
        href: appCss,
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  const locale = useLocale();
  return (
    <html lang={locale.htmlLang} suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { queryClient } = Route.useRouteContext();
  // The PMS (/pms-admin) has its own layout without the public header and footer.
  const isPms = useRouterState({
    select: (s) => s.location.pathname.startsWith("/pms-admin"),
  });
  // Campaign landing pages (/nl/lp/…, /nl-be/vragenlijst/…): no menu and no footer, only the page itself.
  const isLanding = useRouterState({
    // Also the personal application page for new team members (/aanmelden/<token>).
    select: (s) =>
      /^\/[a-z-]+\/(lp|vragenlijst)\//.test(s.location.pathname) ||
      s.location.pathname.startsWith("/aanmelden/"),
  });
  const isApplication = useRouterState({
    select: (s) => s.location.pathname.startsWith("/aanmelden/"),
  });
  // Arrived through a mail link: favourites and search profile come back (src/lib/interest.ts).
  useEffect(() => {
    if (!isPms) void initVisitor();
    // Once per page load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // The upgrade infers this as never on the root route: type it explicitly.
  const boost =
    (Route.useLoaderData() as { boost?: import("../lib/page-boost.server").PageBoost | null })
      ?.boost ?? null;

  return (
    <QueryClientProvider client={queryClient}>
      <NavProgress />
      {!isPms && !isLanding && <SiteHeader />}
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <Outlet />
      {!isPms && !isLanding && <PageBoostBlock boost={boost} />}
      {!isPms && !isLanding && <SiteFooter />}
      {/* The application page for new team members runs no tracking: no banner, no hints. */}
      {!isPms && !isApplication && <ConsentBanner />}
      {!isPms && !isApplication && <LocaleHint />}
    </QueryClientProvider>
  );
}
