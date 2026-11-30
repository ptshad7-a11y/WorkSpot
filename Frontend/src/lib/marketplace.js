export const services = [
  ["⚡", "Electrical", "Wiring, repairs & switches"],
  ["🚰", "Plumbing", "Pipes, taps & bathroom"],
  ["🎨", "Painting", "Interior, exterior & polish"],
  ["🧱", "Construction", "Masonry, tiles & renovation"],
  ["🪚", "Carpentry", "Furniture, doors & locks"],
  ["🧹", "Cleaning", "Deep clean & sanitization"],
  ["🌳", "Gardening", "Lawn care, pruning & plants"],
  ["🔧", "Appliances", "Washing machine, fridge & AC"],
];

export function readBookings() {
  try { return JSON.parse(localStorage.getItem("workspot.bookings") || "[]"); }
  catch { return []; }
}

export function saveBooking(booking) {
  const bookings = readBookings();
  bookings.unshift(booking);
  localStorage.setItem("workspot.bookings", JSON.stringify(bookings));
  return bookings;
}
