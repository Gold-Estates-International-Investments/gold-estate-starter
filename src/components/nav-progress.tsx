import { useRouterState } from "@tanstack/react-router";
import { useEffect, useState } from "react";

/**
 * Thin gold bar at the top while the next page loads (after a click on a card or link), so a
 * click always shows that something happens, also on phones where nothing preloads on hover.
 */
export function NavProgress() {
  const loading = useRouterState({ select: (s) => s.status === "pending" || s.isLoading });
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    if (loading) {
      setVisible(true);
      return;
    }
    const id = window.setTimeout(() => setVisible(false), 250);
    return () => window.clearTimeout(id);
  }, [loading]);
  if (!visible) return null;
  return (
    <div
      className={`nav-progress${loading ? "" : " is-done"}`}
      role="progressbar"
      aria-hidden="true"
    />
  );
}
