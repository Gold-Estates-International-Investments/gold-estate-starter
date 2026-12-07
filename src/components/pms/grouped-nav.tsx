import { Link } from "@tanstack/react-router";
import { usePmsAuth } from "@/lib/pms/auth";
import { navBadges, usePulse } from "@/lib/pms/pulse";
import { PMS_GROUPS, PMS_NAV, navGroup } from "./nav";

/**
 * Every PMS section in five groups (Overzicht, Leads & aanvragen, Aanbod, Groei, Beheer),
 * with a count where something waits: red for a problem, grey for open work.
 * Used as the fixed sidebar on a laptop and inside the "Menu" panel on a phone.
 */
export function GroupedNav({ variant }: { variant: "side" | "panel" }) {
  const auth = usePmsAuth();
  const pulse = usePulse(auth.isAdmin);
  const badges = navBadges(pulse.data);
  const allowed = PMS_NAV.filter((n) => (!n.adminOnly || auth.isAdmin) && !n.soon);

  return (
    <nav className={`pms-gnav is-${variant}`} aria-label="Onderdelen">
      {PMS_GROUPS.map((g) => {
        const items = navGroup(allowed, g.key);
        if (!items.length) return null;
        return (
          <div key={g.key} className="pms-gnav-group">
            <div className="pms-gnav-head">{g.label}</div>
            {items.map((item) => {
              const b = badges[item.key];
              return (
                <div key={item.key}>
                  <Link
                    to={item.to}
                    activeOptions={{ exact: Boolean(item.exact) }}
                    activeProps={{ className: "is-active", "aria-current": "page" }}
                    className={`pms-gnav-link motion-${item.motion}`}
                  >
                    <item.icon className="pms-ico" aria-hidden="true" />
                    <span className="flex-1 truncate">{item.label}</span>
                    {b ? (
                      <span
                        className={`pms-gnav-badge${b.alert ? " is-alert" : ""}`}
                        aria-label={b.alert ? `${b.label} vraagt aandacht` : `${b.label} open`}
                      >
                        {b.label}
                      </span>
                    ) : null}
                  </Link>
                  {item.children?.length ? (
                    <div className="pms-gnav-sub">
                      {item.children
                        .filter((c) => c.to !== item.to)
                        .map((c) => (
                          <Link
                            key={c.to}
                            to={c.to}
                            activeOptions={{ exact: Boolean(c.exact) }}
                            activeProps={{ className: "is-active", "aria-current": "page" }}
                            className="pms-gnav-sublink"
                          >
                            {c.label}
                          </Link>
                        ))}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
}
