import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { connect, initialize, local } from "../db.js";
import { appFor } from "../app.js";
export const profile = {
  firstName: "Test",
  lastName: "Client",
  email: "test@example.com",
  phone: "20000000",
};
export const checkout = {
  ...profile,
  governorate: "Tunis",
  city: "Tunis",
  postalCode: "1000",
  street: "12 rue Exemple",
  delivery: "standard",
  payment: "cash",
  instructions: "Appeler",
};
export async function fixture(t) {
  const name = "nafas_test_" + randomUUID().replaceAll("-", "");
  const uri = new URL(process.env.TEST_MONGODB_URI || local);
  uri.pathname = "/" + name;
  const db = await connect(uri.toString());
  const app = appFor(db);
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = "http://127.0.0.1:" + server.address().port;
  process.env.PUBLIC_URL = base;
  t.after(async () => {
    server.close();
    if (db.databaseName === name) await db.dropDatabase();
    await db.client.close();
  });
  await initialize(db);
  function agent() {
    let cookie = "";
    return async (path, body, method = body ? "POST" : "GET") => {
      const res = await fetch(base + "/api" + path, {
        method,
        headers: {
          cookie,
          "X-NAFAS": "store",
          "Content-Type": "application/json",
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      cookie = res.headers.get("set-cookie")?.split(";")[0] || cookie;
      const json = await res.json();
      return { ...json, status: res.status };
    };
  }
  return { db, base, agent, testUri: uri.toString() };
}
