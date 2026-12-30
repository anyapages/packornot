// The one read this desk shares with other sites' agents. It is public information, changes
// nothing and keeps nothing, so every site may call it.
import { checkPages } from "../js/live-check.js";
import { checkItemsAction } from "../js/rules-desk.js";

export function registerActions(actions) {
  const action = checkItemsAction(checkPages);
  actions.register({
    ...action, availability: "bridge", callerOrigins: ["*"],
    async execute(args, { requestId }) {
      const result = await action.execute(args);
      // Keep the desk's decisions separate from the answers passed on by the agent.
      const decisions = result.answers.map(({ item, verdict, label, words, url, checkedAt, sha256 }) => ({ item, verdict, label, words, url, checkedAt, sha256 }));
      return { ...result, requestId, decisions };
    },
  });
}
