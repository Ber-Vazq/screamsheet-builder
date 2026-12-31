import AppShell from "@/components/AppShell";
import { SessionConsole } from "@/components/CampaignDesk";
import { useWorkspace } from "@/lib/workspace";
import { Link } from "wouter";

export default function Session() {
  const { owner, campaign } = useWorkspace();
  return (
    <AppShell>
      <div className="mb-6">
        <h1 className="text-3xl font-bold">Run session</h1>
        <p className="mt-2 text-muted-foreground">
          {[campaign?.name, campaign?.session, campaign?.city]
            .filter(Boolean)
            .join(" · ") || "GM controls"}
        </p>
      </div>
      {owner ? (
        <SessionConsole live />
      ) : (
        <p>
          <Link className="text-primary underline" href="/">
            Unlock your GM library
          </Link>{" "}
          to prepare a session.
        </p>
      )}
    </AppShell>
  );
}
