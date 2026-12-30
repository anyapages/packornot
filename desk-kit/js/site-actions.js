import { RULES } from "./rules.js";
// The desk's read, for its own page. bridge/bridge-actions.js shares it with other sites.
import { showRoutes } from "./kinds.js";
import { checkPages } from "./live-check.js";
import { checkItemsAction } from "./rules-desk.js";

export function registerActions(actions) {
  const action = checkItemsAction(checkPages);
  actions.register({ ...action, availability: "local-only", callerOrigins: [], async execute(input) {
    const result = await action.execute(input);
    if (typeof document !== "undefined") showChoices(result);
    return result;
  } });
}

// A tap resolves only this item, locally. It never submits the input again.
function showChoices({ routes = [], customs }) {
  document.querySelector("#desk-choices")?.remove();
  if (!customs || !document.querySelector("#ns-input")) return;
  const choices = document.createElement("div");
  choices.id = "desk-choices";
  const link = (href, textContent) => Object.assign(document.createElement("a"), { href, textContent, referrerPolicy: "no-referrer" });
  if (!routes.length) choices.append(link(customs, "Open customs page"));
  showRoutes(choices, routes, { customs, ids: RULES.items.map(item => item.id), airport: RULES.airport.code });
  document.querySelector("#agent-app")?.after(choices);
}
