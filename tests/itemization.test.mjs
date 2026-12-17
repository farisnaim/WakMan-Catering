import { test } from "node:test";
import assert from "node:assert/strict";
import { serializeItems, parseItems, itemError } from "../lib/itemization.ts";
import { documentTotals } from "../lib/business.mjs";
const item = { item_name: "Nasi", qty: 3, unit_price: 10.25 };
const group = {
  item_name: "Menu",
  members: [item],
  mode: "group",
  fixed: "150",
  pax: "50",
  rate: "12.90",
};
test("mixed sections survive quote to invoice transfer and charge only active prices", () => {
  const entries = [
    item,
    group,
    { ...group, mode: "item" },
    { ...group, mode: "pax" },
  ];
  assert.equal(itemError(entries), "");
  const lines = serializeItems(entries);
  assert.deepEqual(
    lines.map((i) => i.total_price),
    [30.75, 150, 30.75, 645],
  );
  assert.equal(lines[1].members[0].unit_price, 0);
  assert.deepEqual(serializeItems(parseItems(JSON.stringify(lines))), lines);
  assert.deepEqual(documentTotals(lines, 5.5, 100), {
    itemTotal: 856.5,
    subtotal: 862,
    balance: 762,
  });
});
test("reject incomplete sections and retain old invoice field names", () => {
  for (const entry of [
    { ...group, fixed: "-1" },
    { ...group, mode: "item", members: [] },
    { ...group, mode: "pax", pax: 1.5 },
    { ...group, item_name: " " },
  ])
    assert.ok(itemError([entry]));
  assert.deepEqual(
    parseItems([{ description: "Nasi", quantity: 3, price: 10.25 }]),
    [item],
  );
});
