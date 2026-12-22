import test from "node:test";
import assert from "node:assert/strict";
import { databaseName, productionOrigin, startupHint } from "../deployment.js";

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

test("startup reports actionable categories without echoing driver details", () => {
  const secret = "sensitive-value";
  for (const [error, category] of [
    [
      { code: 8000, message: "bad auth : authentication failed " + secret },
      "AUTH",
    ],
    [{ code: 13 }, "PERMISSIONS"],
    [{ name: "MongoParseError" }, "URI"],
    [{ cause: { code: "ENOTFOUND" } }, "DNS"],
    [{ name: "MongoServerSelectionError" }, "NETWORK"],
    [
      {
        name: "MongoServerSelectionError",
        reason: {
          servers: new Map([
            ["db", { error: new Error("TLS alert " + secret) }],
          ]),
        },
      },
      "TLS",
    ],
    [{ code: 11000 }, "DATA"],
    [{ code: 20 }, "TRANSACTIONS"],
    [{ name: secret, code: secret }, "Unexpected"],
  ]) {
    const hint = startupHint({ message: secret, ...error });
    assert.ok(hint.startsWith(category), hint);
    assert.ok(!hint.includes(secret));
  }
});
