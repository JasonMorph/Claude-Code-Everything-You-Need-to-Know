import { pageLiveDeps } from "./live/LiveProvider";
import { openSession, withSession } from "./live/session";
import { mountQuest } from "./mount";

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root");

// The default mount: the Local app on the page's own transport, no slot,
// once the launch code in the address is claimed (live/session.ts).
const deps = pageLiveDeps();
void openSession({
  hash: location.hash,
  forget: () => {
    history.replaceState(null, "", `${location.pathname}${location.search}`);
  },
  fetch: deps.fetch,
  storage: localStorage,
}).then((secret) => {
  mountQuest(root, { live: withSession(deps, secret) });
});
