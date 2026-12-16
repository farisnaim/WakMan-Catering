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

export function documentTotals(items, delivery = 0, deposit = 0) {
  const sen = (value) => Math.round(Number(value || 0) * 100);
  const lines = items.reduce(
    (sum, item) => sum + Math.round(Number(item.qty) * sen(item.unit_price)),
    0,
  );
  const total = lines + sen(delivery);
  return {
    itemTotal: lines / 100,
    subtotal: total / 100,
    balance: (total - sen(deposit)) / 100,
  };
}
