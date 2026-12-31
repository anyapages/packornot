// A postcard sequence, never a desk list or a change to the traveller's route.
// Every place shown has a desk, so whoever types one of them gets an answer.
const africa = ["Ghana", "Kenya", "Morocco", "Egypt", "Senegal"];
const europe = ["Ireland", "Italy", "Iceland", "Poland", "Finland"];
const north = ["Mexico", "the US"];
const oceania = ["Australia", "New Zealand"];
const middle = ["Qatar", "Türkiye", "Saudi Arabia"];
const asia = ["Singapore", "Thailand", "Japan"];

export function placeOrder(random) {
  const draw = pool => pool.splice(Math.floor(random() * pool.length), 1)[0];
  const pick = group => draw([...group]);
  const mix = [...asia];
  const stops = [africa, europe, middle, north, oceania];
  const tour = [];
  // Singapore comes first, because the question under it is about Singapore. Other regions
  // separate the three Asian stops, in a different order each visit.
  for (let i = 0; i < 5; i++) {
    if (i === 0) tour.push(mix.shift());
    else if (i % 2 === 0) tour.push(draw(mix));
    tour.push(pick(draw(stops)));
  }
  return tour;
}
