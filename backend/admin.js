import { connect } from "./db.js";
import { z } from "zod";
const id = z.uuid().parse(process.argv[2]);
const db = await connect();
try {
  const result = await db
    .collection("users")
    .updateOne(
      { _id: id },
      { $set: { role: process.argv[3] === "revoke" ? "customer" : "admin" } },
    );
  if (!result.matchedCount) throw Error("Account not found");
  await db.collection("sessions").deleteMany({ owner: id });
  console.log("Role updated. Sign in again.");
} finally {
  await db.client.close();
}
