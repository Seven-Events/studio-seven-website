const test = require("node:test");
const assert = require("node:assert");
// These tests cover delivery as it works once it's running, so switch "coming soon" off here (see test/delivery-soon.test.js).
require("../shop-settings.json").delivery.comingSoon = false;
const { checkout } = require("../lib/checkout");
const { SquareError } = require("../lib/square");
const { buildMenu } = require("../lib/catalog");
const fx = require("./fixtures/square-catalog.json");
const loadMenu = async () => buildMenu(fx.objects, fx.counts, "L1");

process.env.SQUARE_ACCESS_TOKEN = "test"; process.env.SQUARE_LOCATION_ID = "L1";
const input = (extra = {}) => ({ cart: [{ id: "I_latte", v: "V_latte_1", mods: ["ML_MILK_0"], q: 1 }], customer: { name: "Sam", phone: "7055550142" }, fulfillment: { coffeeTime: "asap" }, sourceId: "cnon:card-nonce-ok", idempotencyKey: "0f8fad5b-d9cb-469f-a165-70867728950e", ...extra });

test("creates the order, then charges exactly Square's total", async () => {
  const calls = [];
  const fake = async (path, b) => {
    calls.push([path, b]);
    if (path === "/v2/orders") return { order: { id: "ORD1", total_money: { amount: 593, currency: "CAD" }, fulfillments: [{ type: "PICKUP" }] } };
    return { payment: { id: "PAY1", receipt_url: "https://squareup.com/receipt/x" } };
  };
  const res = await checkout(input({ total: 1 }), { square: fake, loadMenu });
  assert.equal(res.status, 200);
  assert.equal(calls[1][1].amount_money.amount, 593);
  assert.equal(calls[1][1].order_id, "ORD1");
  assert.equal(calls[0][1].order.line_items[0].catalog_object_id, "V_latte_1");
  assert.equal(res.body.orderId, "ORD1");
});

test("a declined card gets a plain-English message", async () => {
  const fake = async (path) => {
    if (path === "/v2/orders") return { order: { id: "ORD1", total_money: { amount: 593, currency: "CAD" } } };
    throw new SquareError([{ code: "CARD_DECLINED", detail: "declined" }], 402);
  };
  const res = await checkout(input(), { square: fake, loadMenu });
  assert.equal(res.status, 402);
  assert.match(res.body.error, /declined/);
});

test("bad carts are refused before anything reaches Square", async () => {
  let called = false;
  const res = await checkout(input({ cart: [{ id: "free-coffee", q: 1 }] }), { square: async () => { called = true; }, loadMenu });
  assert.equal(res.status, 400);
  assert.equal(called, false);
});

test("ordering can be paused", async () => {
  process.env.ORDERS_OPEN = "false";
  const res = await checkout(input(), { square: async () => ({}) });
  delete process.env.ORDERS_OPEN;
  assert.equal(res.status, 503);
});

test("delivery is priced on the server from the address, and an address too far away is refused", async () => {
  const { DeliveryError } = require("../lib/delivery");
  const calls = [];
  const fake = async (path, b) => { calls.push([path, b]); if (path === "/v2/orders") return { order: { id: "O", total_money: { amount: 1, currency: "CAD" } } }; return { payment: {} }; };
  const fl = { cart: [{ id: "I_market", v: "V_market_0", q: 1 }], fulfillment: { flowers: "delivery", address: "12 Kent St W, Lindsay" } };
  const ok = await checkout(input(fl), { square: fake, loadMenu, quoteDelivery: async () => ({ km: 20.1, fee: 2513 }) });
  assert.equal(ok.status, 200);
  assert.equal(calls[0][1].order.service_charges[0].amount_money.amount, 2513);
  const far = await checkout(input(fl), { square: fake, loadMenu, quoteDelivery: async () => { throw new DeliveryError("too far"); } });
  assert.deepEqual([far.status, far.body.error], [400, "too far"]);
});
