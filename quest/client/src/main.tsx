import { pageLiveDeps } from "./live/LiveProvider";
import { LOCAL_SCENE } from "./local/scene";
import { openSession, withSession } from "./live/session";
import { mountQuest } from "./mount";
import { terminalSlots } from "./terminal/slots";

const root = document.getElementById("root");
if (!root) throw new Error("index.html has no #root");

// The default mount: the Local app on the page's own transport, with the
// built-in terminal beside each step (terminal/), the workshop Scene with
// its 3D Pip (local/scene.ts) and the screen transitions, once the launch
// code in the address is claimed (live/session.ts).
const deps = pageLiveDeps();
void openSession({
  hash: location.hash,
  forget: () => {
    history.replaceState(null, "", `${location.pathname}${location.search}`);
  },
  fetch: deps.fetch,
  storage: localStorage,
}).then((secret) => {
  mountQuest(root, {
    live: withSession(deps, secret),
    slots: terminalSlots(),
    scene: LOCAL_SCENE,
    transitions: {},
  });
});
