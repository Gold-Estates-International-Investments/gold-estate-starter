import { Link } from "@tanstack/react-router";

const navItems = [
  { label: "Listings", to: "/" },
  { label: "About", to: "/" },
  { label: "Agents", to: "/" },
  { label: "Contact", to: "/" },
];

export function SiteHeader() {
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
      <div className="mx-auto flex h-20 max-w-6xl items-center justify-between px-6">
        <Link to="/" className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-sm bg-primary font-display text-xl font-semibold text-primary-foreground">
            G
          </span>
          <span className="flex flex-col leading-none">
            <span className="font-display text-xl font-semibold tracking-wide text-foreground">
              GOLD ESTATES
            </span>
            <span className="text-[0.625rem] uppercase tracking-[0.3em] text-muted-foreground">
              Platform
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-9 md:flex">
          {navItems.map((item) => (
            <Link
              key={item.label}
              to={item.to}
              className="text-sm font-medium uppercase tracking-wider text-foreground/80 transition-colors hover:text-accent"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <Link
          to="/"
          className="hidden rounded-sm bg-accent px-5 py-2.5 text-sm font-semibold uppercase tracking-wider text-accent-foreground transition-opacity hover:opacity-90 sm:inline-block"
        >
          Book a Viewing
        </Link>
      </div>
    </header>
  );
}
