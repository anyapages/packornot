// Real places and real distances. The Earth is a sphere here, as on the page.
const RAD = Math.PI / 180;
const EARTH_KM = 6371;

/** A place on a unit sphere: y is north, and the map's left edge is at 180 degrees west. */
export function onSphere({ lat, lon }) {
  const a = lat * RAD;
  const b = lon * RAD;
  return [Math.cos(a) * Math.sin(b), Math.sin(a), Math.cos(a) * Math.cos(b)];
}

/** The place a point on that sphere stands for. */
export function placeOf([x, y, z]) {
  return { lat: Math.asin(Math.max(-1, Math.min(1, y))) / RAD, lon: Math.atan2(x, z) / RAD };
}

/** The shortest way over the surface, in kilometres. */
export function kilometres(from, to) {
  const a = onSphere(from);
  const b = onSphere(to);
  return EARTH_KM * Math.acos(Math.min(1, Math.max(-1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));
}

/** Where the sun is overhead at this moment, good to about a degree. */
export function sunPlace(date = new Date()) {
  const day = (Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()) - Date.UTC(date.getUTCFullYear(), 0, 1)) / 864e5;
  const turn = (2 * Math.PI * (day - 81)) / 364;
  const minutes = 9.87 * Math.sin(2 * turn) - 7.53 * Math.cos(turn) - 1.5 * Math.sin(turn);
  const hours = date.getUTCHours() + date.getUTCMinutes() / 60 + minutes / 60;
  return { lat: 23.44 * Math.sin(turn), lon: (12 - hours) * 15 };
}
