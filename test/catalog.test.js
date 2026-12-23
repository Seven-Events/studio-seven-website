const test = require("node:test");
const assert = require("node:assert");
const fx = require("./fixtures/square-catalog.json");
const { buildMenu, loadMenu, settings } = require("../lib/catalog");

const clone = () => JSON.parse(JSON.stringify(fx.objects));

test("groups Square items into the website's coffee categories and flowers, in Square's order", () => {
  const m = buildMenu(fx.objects, fx.counts, "L1", { ...settings, menuOrder: {} }); // Square order, before shop-settings menuOrder
  // Square names are matched ignoring case ("hot drinks", "Cold Drinks", "FRESH FLOWERS" in the fixture); the site shows shop-settings.json's spelling.
  assert.deepEqual(m.coffee.categories.map((c) => c.name), ["Hot drinks", "Cold drinks"]);
  assert.deepEqual(m.coffee.categories[1].items.map((i) => i.n), ["Matcha Latte", "Chai Latte", "Hot Chocolate", "Loose Leaf Tea"]);
  assert.deepEqual(m.coffee.categories[0].items.map((i) => i.n), ["Espresso", "Americano", "Cortado", "Latte", "Cappuccino", "Mocha"]);
  assert.equal(m.flowers.items[0].n, "Market Bunch");
  assert.equal(m.flowers.items[0].img, "/img/sprig.webp");
  assert.equal(m.flowers.items[0].tag, "Bestseller");
  assert.deepEqual(m.merch.items.map((i) => [i.n, i.kind, i.v[0].p]), [["Mug", "merch", 2000]]); // Square's "Merch" category
  assert.ok(!JSON.stringify(m.flowers).includes("Mug"));
  assert.ok(!JSON.stringify(m).includes("Croissant")); // Baking isn't a website category
  assert.ok(!JSON.stringify(m).includes("Lavender Honey Latte")); // "House drinks" is no longer a website category
});

test("no merch categories in shop-settings.json means an empty Merch page, not an error", () => {
  const m = buildMenu(fx.objects, fx.counts, "L1", { ...settings, merchCategories: undefined });
  assert.deepEqual(m.merch.items, []);
  assert.ok(!JSON.stringify(m).includes("Mug")); // in-store only
});

test("modifier lists become choices, with Square's defaults and required flag", () => {
  const latte = buildMenu(fx.objects, fx.counts, "L1").coffee.categories[0].items.find((i) => i.n === "Latte");
  assert.deepEqual(latte.v.map((v) => [v.n, v.p]), [["8 oz", 525], ["12 oz", 585], ["16 oz", 635]]);
  const [milk, adds] = latte.mods;
  assert.equal(milk.req, true); assert.equal(milk.multi, false); assert.equal(milk.o[0].def, true);
  assert.equal(adds.multi, true); assert.equal(adds.max, 4);
});

test("tracked stock at zero, or marked sold out in Square, shows as sold out", () => {
  const objs = clone();
  const bud = objs.find((o) => o.id === "I_bud");
  bud.item_data.variations[0].item_variation_data.location_overrides = [{ location_id: "L1", sold_out: true }];
  const m = buildMenu(objs, [], "L1");
  const dried = m.flowers.items.find((i) => i.n === "Dried Wreath");
  assert.equal(dried.v[0].out, true); // tracked, no count
  assert.equal(m.flowers.items.find((i) => i.n === "Bud Vase Trio").out, true);
});

test("archived, hidden-online, deleted or other-location items are left off", () => {
  const objs = clone();
  objs.find((o) => o.id === "I_esp").item_data.is_archived = true;
  objs.find((o) => o.id === "I_amer").item_data.ecom_visibility = "HIDDEN";
  objs.find((o) => o.id === "I_cort").is_deleted = true;
  Object.assign(objs.find((o) => o.id === "I_latte"), { present_at_all_locations: false, present_at_location_ids: ["L2"] });
  const names = buildMenu(objs, [], "L1").coffee.categories[0].items.map((i) => i.n);
  assert.deepEqual(names, ["Cappuccino", "Mocha"]);
});

test("loadMenu pages through the catalog and asks Square for stock of tracked items only", async () => {
  const calls = [];
  const half = Math.floor(fx.objects.length / 2);
  const call = async (path, body) => {
    calls.push([path, body]);
    if (path.startsWith("/v2/catalog/list")) return path.includes("cursor=") ? { objects: fx.objects.slice(half) } : { objects: fx.objects.slice(0, half), cursor: "c2" };
    if (path.includes("/custom-attributes/")) { const e = new Error("not set"); e.status = 404; throw e; }
    if (path === "/v2/locations/L1") return { location: {} }; // no business hours set in Square
    return { counts: fx.counts };
  };
  const m = await loadMenu({ call, locationId: "L1" });
  assert.equal(calls.length, 5); // catalog x2, stock, then the website settings saved at /admin.html and the opening hours
  assert.equal(m.hours, null);
  assert.deepEqual(m.schedule, { c: [], d: [], cw: [], dw: [] });
  assert.deepEqual(m.delivery, { perKm: 125, maxKm: 35, minFee: 1000, comingSoon: require("../shop-settings.json").delivery.comingSoon === true });
  assert.deepEqual(calls[2][1].catalog_object_ids, ["V_dried_0", "V_dried_1"]);
  assert.equal(m.flowers.items.length, 6);
});

test("photo focus spots come from shop settings by item name, and bad values fall back to centre", () => {
  const settings = require("../shop-settings.json");
  const opts = { ...settings, focus: { "Market Bunch": "30% 70%", "Dried Wreath": "left top" } };
  const m = buildMenu(fx.objects, fx.counts, "L1", opts);
  assert.equal(m.flowers.items.find((i) => i.n === "Market Bunch").focus, "30% 70%");
  assert.equal(m.flowers.items.find((i) => i.n === "Dried Wreath").focus, null);
  assert.equal(buildMenu(fx.objects, fx.counts, "L1", { ...settings, focus: undefined }).flowers.items[0].focus, null);
});

test("every Square photo on an item comes through, in order, for the product page gallery", () => {
  const objs = clone();
  objs.find((o) => o.item_data && o.item_data.name === "Market Bunch").item_data.image_ids = ["IMG_market", "IMG_gone", "IMG_two"];
  objs.push({ type: "IMAGE", id: "IMG_two", image_data: { url: "https://example.com/two.jpg" } });
  const f = buildMenu(objs, fx.counts, "L1").flowers.items[0];
  assert.equal(f.img, "/img/sprig.webp");
  assert.deepEqual(f.imgs, ["/img/sprig.webp", "https://example.com/two.jpg"]);
});

test("a modifier set marked 'Require a selection' in Square stays required when the item says -1 (use the set's rule)", () => {
  const objs = JSON.parse(JSON.stringify(fx.objects));
  const milkList = objs.find((o) => o.id === "ML_MILK").modifier_list_data;
  milkList.min_selected_modifiers = 1; milkList.max_selected_modifiers = 1;
  milkList.modifiers.forEach((m) => { m.modifier_data.on_by_default = m.id === "ML_MILK_1" });
  for (const o of objs) for (const info of (o.item_data && o.item_data.modifier_list_info) || []) {
    if (info.modifier_list_id !== "ML_MILK") continue;
    info.min_selected_modifiers = -1; info.max_selected_modifiers = -1;
    info.modifier_overrides = milkList.modifiers.map((m) => ({ modifier_id: m.id, on_by_default: false, on_by_default_override: "NOT_SET" }));
  }
  const latte = buildMenu(objs, fx.counts, "L1").coffee.categories[0].items.find((i) => i.n === "Latte");
  const milk = latte.mods[0];
  assert.equal(milk.req, true);
  assert.deepEqual(milk.o.map((x) => x.def), [false, true, false, false, false].slice(0, milk.o.length));
  // an item can still switch the default off for itself
  objs.forEach((o) => ((o.item_data && o.item_data.modifier_list_info) || []).forEach((i) => (i.modifier_overrides || []).forEach((x) => { if (x.modifier_id === "ML_MILK_1") x.on_by_default_override = "NO" })));
  assert.equal(buildMenu(objs, fx.counts, "L1").coffee.categories[0].items.find((i) => i.n === "Latte").mods[0].o[1].def, false);
});

test("modifier sets named in requiredChoices are required even when Square sends no rule, and newer Square sets without selection_type still work", () => {
  const objs = JSON.parse(JSON.stringify(fx.objects));
  for (const o of objs) {
    if (o.type === "MODIFIER_LIST") delete o.modifier_list_data.selection_type;
    for (const info of (o.item_data && o.item_data.modifier_list_info) || []) { info.min_selected_modifiers = -1; info.max_selected_modifiers = -1 }
  }
  objs.find((o) => o.id === "ML_MILK").modifier_list_data.max_selected_modifiers = 1;
  const opts = { ...settings, requiredChoices: ["milk"] };
  const [milk, adds] = buildMenu(objs, fx.counts, "L1", opts).coffee.categories[0].items.find((i) => i.n === "Latte").mods;
  assert.equal(milk.req, true); assert.equal(milk.multi, false);
  assert.equal(adds.req, false); assert.equal(adds.multi, true);
  assert.equal(buildMenu(objs, fx.counts, "L1", { ...settings, requiredChoices: [] }).coffee.categories[0].items.find((i) => i.n === "Latte").mods[0].req, false);
});

test("the catalog is read with the Square version that sends modifier-set rules", async () => {
  const versions = [];
  const call = async (path, body, method, f, version) => { if (path.startsWith("/v2/catalog")) versions.push(version); return path.startsWith("/v2/catalog") ? { objects: fx.objects } : { counts: [] } };
  await loadMenu({ call, locationId: "L1" }).catch(() => {});
  assert.ok(versions.length && versions.every((v) => v === "2025-05-21"));
});

test("menuOrder in shop settings sets the drink order, matching names without sizes; unlisted drinks follow in Square's order", () => {
  const opts = { ...settings, menuOrder: { "Hot drinks": ["Mocha", "cortado", "Latte (12oz)"] } };
  const names = buildMenu(fx.objects, fx.counts, "L1", opts).coffee.categories[0].items.map((i) => i.n);
  const square = buildMenu(fx.objects, fx.counts, "L1", { ...settings, menuOrder: {} }).coffee.categories[0].items.map((i) => i.n);
  assert.deepEqual(names.slice(0, 3), ["Mocha", "Cortado", "Latte"]);
  assert.deepEqual(names.slice(3), square.filter((n) => !["Mocha", "Cortado", "Latte"].includes(n)));
});
