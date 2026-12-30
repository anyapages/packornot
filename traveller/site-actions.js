// The one read this page gives its own agent. Nothing here is shared with other sites.
import { trip } from "./js/trip.js";

export function registerActions(actions) {
  actions.register({
    name: "get_trip",
    description: "Read the bag and the route on this page, and the exact request to send to each country's desk. Call it before asking a desk.",
    effect: "read",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    execute: () => trip.read(),
  });
}
