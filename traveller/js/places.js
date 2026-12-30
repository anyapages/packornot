import { DESKS, the } from "./trip.js";

// Mexico is the only Latin American desk. Keep it apart from the US.
const regions = [
  ["egypt", "ghana", "kenya", "morocco", "nigeria", "rwanda", "senegal", "tunisia"],
  ["china", "india", "japan", "malaysia", "qatar", "thailand", "uae", "vietnam"],
  ["finland", "iceland", "ireland", "italy", "poland", "united_kingdom"],
  ["united_states", "mexico"],
  ["australia", "new_zealand"],
];
const cities = { united_kingdom: "London", uae: "Dubai", new_zealand: "Auckland" };

export function placeOrder(random) {
  const pools = regions.map(group => group.filter(id => DESKS[id]));
  const draw = list => list.splice(Math.floor(random() * list.length), 1)[0];
  const names = [];
  let previous;
  // Take one place from each region in turn.
  for (let round = 0; round < 3; round++) {
    const remaining = pools.filter(pool => pool.length);
    while (remaining.length) {
      const choices = remaining.filter(pool => pool !== previous);
      if (!choices.length) break;
      previous = draw(choices);
      remaining.splice(remaining.indexOf(previous), 1);
      const id = draw(previous);
      names.push(cities[id] || the(id));
    }
  }
  names.splice(-1, 0, "Antarctica");
  return names;
}
