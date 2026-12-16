export function phoneMY(value) {
  const local = value
    .trim()
    .replace(/[\s()-]/g, "")
    .replace(/^\+?60/, "0");
  return /^01\d{8,9}$/.test(local) ? "+6" + local : null;
}
export function estimate(price, qty, min) {
  const sen = Math.round(Number(price) * 100);
  return Number.isSafeInteger(qty) &&
    qty >= Math.max(1, min) &&
    qty <= 100000 &&
    sen > 0 &&
    Number.isSafeInteger(qty * sen)
    ? qty * sen
    : null;
}
export function todayMY() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kuala_Lumpur",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}
export function rm(sen) {
  return new Intl.NumberFormat("ms-MY", {
    style: "currency",
    currency: "MYR",
  }).format(sen / 100);
}
