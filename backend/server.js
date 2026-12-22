import { connect, initialize, startLocal, production } from "./db.js";
import { startOrderEmails } from "./orderEmail.js";
import { appFor } from "./app.js";
import { productionOrigin, startupHint } from "./deployment.js";
if (production) {
  if (!process.env.MONGODB_URI?.trim())
    throw Error("Set the MONGODB_URI secret.");
  process.env.MONGODB_URI = process.env.MONGODB_URI.trim();
  process.env.PUBLIC_URL = productionOrigin(process.env);
}
const child = !process.env.MONGODB_URI ? await startLocal() : null;
let phase = "database connection";
function starting(step) {
  phase = step;
  if (production) console.log("NAFAS startup: " + step);
}
try {
  starting(phase);
  const db = await connect();
  await initialize(db, starting);
  starting("web server");
  const server = appFor(db).listen(
    Number(process.env.PORT || 3000),
    production ? "0.0.0.0" : "127.0.0.1",
    () => console.log("NAFAS API ready"),
  );
  const stopEmails =
    production || process.env.SEND_ORDER_EMAILS === "true"
      ? startOrderEmails(db)
      : null;
  async function stop() {
    server.close();
    await stopEmails?.();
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
  console.error(
    "NAFAS startup failed during " + phase + ". " + startupHint(err),
  );
  process.exit(1);
}
