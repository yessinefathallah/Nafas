import test from "node:test";
import assert from "node:assert/strict";
import { databaseName, productionOrigin } from "../deployment.js";

test("Atlas uses nafas by default and respects explicit database names", () => {
  const host = "mongodb+srv://cluster.example.org";
  for (const suffix of [
    "",
    "/",
    "/?retryWrites=true&w=majority",
    "?appName=shop",
  ])
    assert.equal(databaseName(host + suffix), "nafas");
  assert.equal(databaseName(host + "/staging?appName=shop"), "staging");
  assert.equal(
    databaseName("mongodb://localhost:27028/test_1?replicaSet=nafas"),
    "test_1",
  );
});
test("Render origin is normalized and a custom domain takes priority", () => {
  const env = { RENDER_EXTERNAL_URL: "https://store.onrender.com/" };
  assert.equal(productionOrigin(env), "https://store.onrender.com");
  assert.equal(
    productionOrigin({ ...env, PUBLIC_URL: "https://shop.example.org/" }),
    "https://shop.example.org",
  );
  for (const PUBLIC_URL of [
    undefined,
    "http://localhost",
    "https://example.org/path",
    "https://a:b@example.org",
  ])
    assert.throws(() => productionOrigin({ PUBLIC_URL }));
});
