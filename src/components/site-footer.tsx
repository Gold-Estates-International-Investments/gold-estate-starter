import { Link } from "@tanstack/react-router";

const footerNav = {
  Explore: ["Listings", "New Developments", "Luxury Rentals", "Open Houses"],
  Company: ["About Us", "Our Agents", "Careers", "Press"],
  Support: ["Contact", "Privacy", "Terms", "Sitemap"],
};

export function SiteFooter() {
  return (
    <footer className="border-t border-border bg-primary text-primary-foreground">
      <div className="mx-auto max-w-6xl px-6 py-16">
        <div className="grid gap-12 md:grid-cols-[1.5fr_1fr_1fr_1fr]">
          <div>
            <Link to="/" className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-sm bg-accent font-display text-xl font-semibold text-accent-foreground">
                G
              </span>
              <span className="font-display text-xl font-semibold tracking-wide">GOLD ESTATES</span>
            </Link>
            <p className="mt-5 max-w-xs text-sm leading-relaxed text-primary-foreground/70">
              A new platform for distinguished property. Curated listings, trusted agents, and a
              seamless path home.
            </p>
          </div>

          {Object.entries(footerNav).map(([title, items]) => (
            <div key={title}>
              <h3 className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">
                {title}
              </h3>
              <ul className="mt-5 space-y-3">
                {items.map((item) => (
                  <li key={item}>
                    <Link
                      to="/"
                      className="text-sm text-primary-foreground/70 transition-colors hover:text-primary-foreground"
                    >
                      {item}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-14 flex flex-col items-center justify-between gap-4 border-t border-primary-foreground/15 pt-8 text-xs text-primary-foreground/60 sm:flex-row">
          <p>© {new Date().getFullYear()} Gold Estates Platform. All rights reserved.</p>
          <p className="uppercase tracking-[0.2em]">A new platform — coming soon</p>
        </div>
      </div>
    </footer>
  );
}
