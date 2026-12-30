import { useSession } from "../../sessionContext";
import { BusinessWorkspace } from "../../business/workspace/BusinessWorkspace";

export default function BusinessPage() {
  const { session } = useSession();
  return session ? <BusinessWorkspace key={session.user.id} session={session} /> : null;
}
