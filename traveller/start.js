if (new URLSearchParams(location.search).get("demo") === "hotel") {
  const { hotel } = await import("./js/hotel.js");
  hotel();
} else await import("./site.js");
