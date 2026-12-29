import test from "node:test";
import assert from "node:assert/strict";

const BASE_URL = (
  process.env.TEST_BASE_URL || "https://buyzone.dhanush12.workers.dev"
).replace(/\/$/, "");

test("E2E: PWA manifest, icons, and service worker return 200", async () => {
  for (const asset of [
    "/",
    "/manifest.json",
    "/icon-192.png",
    "/icon-512.png",
    "/sw.js",
  ]) {
    const res = await fetch(`${BASE_URL}${asset}`);
    assert.equal(res.status, 200, `Expected 200 for ${asset}, got ${res.status}`);
  }

  const manifestRes = await fetch(`${BASE_URL}/manifest.json`);
  const manifest = await manifestRes.json();
  assert.equal(manifest.short_name, "BuyZone");
  assert.ok(manifest.id, "Manifest should have id");
  assert.ok(
    manifest.icons.some((i) => i.sizes === "192x192" && i.type === "image/png"),
    "Manifest must include 192x192 PNG icon"
  );
  assert.ok(
    manifest.icons.some((i) => i.sizes === "512x512" && i.type === "image/png"),
    "Manifest must include 512x512 PNG icon"
  );
});

test("E2E: /api/products returns seeded catalog with all prices under Rs 500", async () => {
  const res = await fetch(`${BASE_URL}/api/products`);
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.ok(Array.isArray(data.products), "products should be an array");
  assert.ok(data.products.length >= 12, `Expected >= 12 products, got ${data.products.length}`);

  for (const p of data.products) {
    assert.ok(
      p.pricePaise < 50000,
      `Product ${p.title} price ${p.pricePaise} is not below Rs 500`
    );
  }
});

test("E2E: sort and price filter query params work", async () => {
  const underRes = await fetch(`${BASE_URL}/api/products?maxPrice=299&sort=price_asc`);
  assert.equal(underRes.status, 200);
  const underData = await underRes.json();
  assert.ok(underData.products.length > 0);

  let prev = 0;
  for (const p of underData.products) {
    assert.ok(p.pricePaise <= 29900, `Expected <= 29900, got ${p.pricePaise}`);
    assert.ok(p.pricePaise >= prev, "Products should be sorted price ascending");
    prev = p.pricePaise;
  }

  const ratingRes = await fetch(`${BASE_URL}/api/products?minRating=4.5`);
  const ratingData = await ratingRes.json();
  for (const p of ratingData.products) {
    assert.ok(p.rating >= 4.5, `Expected rating >= 4.5, got ${p.rating}`);
  }
});

test("E2E security: unauthenticated admin endpoints are blocked", async () => {
  const ovRes = await fetch(`${BASE_URL}/api/admin/overview`);
  assert.equal(ovRes.status, 403);

  const logsRes = await fetch(`${BASE_URL}/api/admin/logs`);
  assert.equal(logsRes.status, 403);

  const exportRes = await fetch(`${BASE_URL}/api/admin/logs/export`);
  assert.equal(exportRes.status, 403);
});

test("E2E security: wrong password login returns 401", async () => {
  const res = await fetch(`${BASE_URL}/api/auth/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: "demo@mykart.dev",
      password: "DefinitelyWrongPassword!",
    }),
  });
  assert.equal(res.status, 401);
});

test("E2E logging: /api/logs/client records events and returns requestId", async () => {
  const res = await fetch(`${BASE_URL}/api/logs/client`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      severity: "INFO",
      category: "USER_ERROR",
      message: "BuyZone automated E2E health check ping",
      path: "/tests/e2e",
    }),
  });
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.match(data.requestId, /^req_/);
});
