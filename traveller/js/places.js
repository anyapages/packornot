// A postcard sequence, never a desk list or a change to the traveller's route.
// South America and Antarctica are travel imagery only. The actual picker uses DESKS.
const africa = ["Ghana", "Kenya", "Morocco", "Egypt", "Senegal"];
const europe = ["Ireland", "Italy", "Iceland", "Poland", "Finland"];
const south = ["Peru", "Chile", "Brazil", "Argentina"];
const north = ["Mexico", "the US"];
const oceania = ["Australia", "New Zealand"];
const asia = ["Singapore", "Thailand", "Japan"];

export function placeOrder(random) {
  const draw = pool => pool.splice(Math.floor(random() * pool.length), 1)[0];
  const pick = group => draw([...group]);
  const mix = [...asia];
  const stops = [africa, europe, south, north, oceania];
  const tour = [];
  // Singapore comes first, because the question under it is about Singapore. Other continents
  // separate the three Asian stops, in a different order each visit.
  for (let i = 0; i < 5; i++) {
    if (i === 0) tour.push(mix.shift());
    else if (i % 2 === 0) tour.push(draw(mix));
    tour.push(pick(draw(stops)));
  }
  tour.push("Antarctica");
  return tour;
}
