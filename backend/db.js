import { databaseName } from "./deployment.js";
import { seedDiscounts } from "./coupons.js";
import { fileURLToPath } from "node:url";
import { MongoClient } from "mongodb";
import { mkdir } from "node:fs/promises";
import { spawn } from "node:child_process";
import { setTimeout as wait } from "node:timers/promises";
import { rangeProducts } from "../front/src/data/launches.ts";
export const local = "mongodb://127.0.0.1:27028/nafas?replicaSet=nafas";
export const production = process.env.NODE_ENV === "production";
export async function startLocal() {
  const path = fileURLToPath(new URL("../.local-db/", import.meta.url));
  await mkdir(path, { recursive: true, mode: 0o700 });
  const child = spawn(
    "mongod",
    [
      "--dbpath",
      path,
      "--port",
      "27028",
      "--bind_ip",
      "127.0.0.1",
      "--replSet",
      "nafas",
      "--oplogSize",
      "50",
      "--wiredTigerCacheSizeGB",
      "0.25",
      "--logpath",
      path + "server.log",
      "--logappend",
      "--nounixsocket",
    ],
    { stdio: "inherit" },
  );
  child.on("error", () => console.error("Install mongod or set MONGODB_URI"));
  const client = new MongoClient(
    "mongodb://127.0.0.1:27028/?directConnection=true",
    { serverSelectionTimeoutMS: 500 },
  );
  try {
    for (let i = 0; i < 40; i++) {
      if (child.exitCode != null)
        throw Error(
          "Local MongoDB could not start. Check .local-db/server.log",
        );
      try {
        await client.connect();
        break;
      } catch {
        await wait(200);
      }
    }
    const admin = client.db("admin");
    const info = await admin.command({ hello: 1 });
    if (!info.setName && info.isreplicaset)
      await admin.command({
        replSetInitiate: {
          _id: "nafas",
          members: [{ _id: 0, host: "127.0.0.1:27028" }],
        },
      });
    return child;
  } catch (e) {
    child.kill();
    throw e;
  } finally {
    await client.close();
  }
}
export async function connect(
  uri = process.env.MONGODB_URI || (production ? undefined : local),
) {
  if (!uri) throw Error("Set the MONGODB_URI secret.");
  const client = new MongoClient(uri, {
    ignoreUndefined: true,
    serverSelectionTimeoutMS: 10000,
  });
  await client.connect();
  const db = client.db(databaseName(uri));
  const hello = await db.command({ hello: 1 });
  if (!hello.setName && hello.msg !== "isdbgrid") {
    await client.close();
    throw Error(
      "NAFAS requires a MongoDB replica set for checkout transactions",
    );
  }
  return db;
}
export async function initialize(db, starting = () => {}) {
  starting("coupon initialization");
  await seedDiscounts(db);
  starting("database indexes");
  const unique = { unique: true };
  for (const [name, keys] of Object.entries({
    users: ["email"],
    products: ["slug", "sku", "variants.id"],
    orders: ["id"],
    newsletter: ["email"],
  })) {
    for (const key of keys)
      await db.collection(name).createIndex({ [key]: 1 }, unique);
  }
  await db.collection("orders").createIndex({ owner: 1, requestId: 1 }, unique);
  await db.collection("orders").createIndex({ owner: 1, createdAt: -1 });
  await db
    .collection("orders")
    .createIndex({ "confirmation.due": 1 }, { sparse: true });
  for (const name of ["sessions", "designs", "faces", "shopping"])
    await db
      .collection(name)
      .createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
  starting("initial catalog transaction");
  await db.client.withSession((s) =>
    s.withTransaction(async () => {
      if (
        await db.collection("settings").findOne({ _id: "seed" }, { session: s })
      )
        return;
      await db.collection("products").insertMany(
        rangeProducts.map((p) => ({ ...p, _id: p.id, version: 1 })),
        { session: s },
      );
      await db
        .collection("settings")
        .insertOne({ _id: "seed" }, { session: s });
    }),
  );
}
