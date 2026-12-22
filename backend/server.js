import { connect, initialize, startLocal, production } from "./db.js";
import { appFor } from "./app.js";
import { productionOrigin } from "./deployment.js";
if (production) {
  if (!process.env.MONGODB_URI?.trim())
    throw Error("Set the MONGODB_URI secret.");
  process.env.PUBLIC_URL = productionOrigin(process.env);
}
const child = !process.env.MONGODB_URI ? await startLocal() : null;
try {
  const db = await connect();
  await initialize(db);
  const server = appFor(db).listen(
    Number(process.env.PORT || 3000),
    production ? "0.0.0.0" : "127.0.0.1",
    () => console.log("NAFAS API ready"),
  );
  async function stop() {
    server.close();
    await db.client.close();
    child?.kill();
  }
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);
  server.on("error", async (err) => {
    await stop();
    throw err;
  });
} catch (err) {
  child?.kill();
  if (!production) throw err;
  // Driver parse errors can contain connection details.
  console.error(
    "NAFAS startup failed. Check the database URI, Atlas access list and permissions.",
  );
  process.exit(1);
}
