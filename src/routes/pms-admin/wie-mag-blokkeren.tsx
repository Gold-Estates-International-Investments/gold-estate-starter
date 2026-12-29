import { createFileRoute } from "@tanstack/react-router";
import { BlockersPage } from "@/components/pms/blockers-page";
import { usePmsAuth } from "@/lib/pms/auth";
import { blockersApi } from "@/lib/pms/blockers";
import { isOwnerEmail } from "@/lib/pms/owner";

export const Route = createFileRoute("/pms-admin/wie-mag-blokkeren")({
  component: BlockersRoute,
});

/** Owner only: the server refuses everyone else as well (src/lib/pms/drive-access.server.ts). */
function BlockersRoute() {
  const auth = usePmsAuth();
  if (!isOwnerEmail(auth.session?.user.email))
    return (
      <div className="wrap ap-page">
        <h1 className="ap-h1">Wie mag blokkeren</h1>
        <p className="ap-intro">Deze pagina is alleen voor de eigenaar.</p>
      </div>
    );
  return <BlockersPage api={blockersApi} />;
}
