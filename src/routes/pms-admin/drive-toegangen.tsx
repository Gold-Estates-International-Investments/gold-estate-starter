import { createFileRoute } from "@tanstack/react-router";
import { DriveAccessPage } from "@/components/pms/drive-access-page";
import { usePmsAuth } from "@/lib/pms/auth";
import { driveApi } from "@/lib/pms/drive-access";
import { isOwnerEmail } from "@/lib/pms/owner";

export const Route = createFileRoute("/pms-admin/drive-toegangen")({
  component: DriveAccessRoute,
});

/** Owner only: the server refuses everyone else as well (src/lib/pms/drive-access.server.ts). */
function DriveAccessRoute() {
  const auth = usePmsAuth();
  if (!isOwnerEmail(auth.session?.user.email))
    return (
      <div className="wrap ap-page">
        <h1 className="ap-h1">Drive-toegangen</h1>
        <p className="ap-intro">Deze pagina is alleen voor de eigenaar.</p>
      </div>
    );
  return <DriveAccessPage api={driveApi} />;
}
