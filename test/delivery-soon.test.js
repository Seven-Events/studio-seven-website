// While delivery.comingSoon is true in shop-settings.json, the server takes no delivery orders.
const test = require("node:test");
const assert = require("node:assert");
require("../shop-settings.json").delivery.comingSoon = true;
const fx = require("./fixtures/square-catalog.json");
const { buildMenu } = require("../lib/catalog");
const { buildSquareOrder } = require("../lib/order");
const { quoteDelivery } = require("../lib/delivery");

const menu = buildMenu(fx.objects, fx.counts, "L1");
const NOW = new Date("2027-05-03T14:00:00Z");
const cust = { name: "Sam", phone: "(705) 555-0142" };
const flowers = [{ id: "I_market", v: "V_market_0", q: 1 }];

test("the menu tells the website delivery is coming soon", () => {
  assert.equal(menu.delivery.comingSoon, true);
});

test("delivery isn't quoted or ordered, even if the browser asks for it", async () => {
  await assert.rejects(quoteDelivery("12 King St E, Omemee", null, { fetch: () => { throw new Error("no lookups"); } }), /coming soon/);
  assert.throws(() => buildSquareOrder({ cart: flowers, customer: cust, fulfillment: { flowers: "delivery", address: "12 King St E, Omemee" }, menu, delivery: { km: 5, fee: 1000 }, locationId: "L1", now: NOW }), /coming soon/);
});

test("pickup still works", () => {
  const o = buildSquareOrder({ cart: flowers, customer: cust, fulfillment: { flowers: "pickup" }, menu, locationId: "L1", now: NOW });
  assert.equal(o.fulfillments[0].type, "PICKUP");
});
