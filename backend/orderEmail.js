import { randomUUID } from "node:crypto";
import { mailConfig, deliver } from "./mail.js";
import { orderMessage } from "./orderTemplate.js";

// The queue lives on the order, committed in the same transaction as inventory.
export function pendingEmail() {
  return { state: "pending", id: randomUUID(), attempts: 0, due: new Date() };
}

async function dispatch(db, order) {
  const config = mailConfig();
  const ids = order.lines.flatMap((line) =>
    line.customization ? [line.customization.id] : [],
  );
  const designs = ids.length
    ? await db
        .collection("designs")
        .find(
          { _id: { $in: ids }, order: order.id, owner: order.owner },
          { projection: { note: 1 } },
        )
        .toArray()
    : [];
  const notes = new Map(designs.map((d) => [d._id, d.note]));
  const message = orderMessage(order, config.origin, notes);
  return deliver(
    config,
    { ...message, from: config.from },
    order.confirmation.id,
  );
}

export async function processOrderEmail(db) {
  const orders = db.collection("orders");
  // Claim one due job. A stopped instance releases its lease after two minutes.
  const lease = randomUUID();
  const order = await orders.findOneAndUpdate(
    {
      status: "received",
      stage: { $ne: "Annulée" },
      "confirmation.due": { $lte: new Date() },
    },
    {
      $set: {
        "confirmation.state": "sending",
        "confirmation.lease": lease,
        "confirmation.due": new Date(Date.now() + 120000),
      },
      $inc: { "confirmation.attempts": 1 },
    },
    { sort: { "confirmation.due": 1 }, returnDocument: "after" },
  );
  if (!order) return false;
  const { attempts, id } = order.confirmation;
  let result;
  try {
    result = await dispatch(db, order);
  } catch {
    result = {
      error: "Vérifiez la configuration e-mail et les détails de la commande.",
    };
  }
  let confirmation;
  if (result.sent)
    confirmation = { state: "accepted", attempts, id, acceptedAt: new Date() };
  else if (result.retry && attempts < 4) {
    confirmation = {
      state: "pending",
      id,
      attempts,
      due: new Date(Date.now() + [30000, 120000, 300000][attempts - 1]),
    };
  } else confirmation = { state: "failed", attempts, id, error: result.error };
  await orders.updateOne(
    { _id: order._id, "confirmation.lease": lease },
    { $set: { confirmation } },
  );
  return true;
}

export function startOrderEmails(db) {
  let stopped = false,
    timer,
    active;
  async function run() {
    let more = false;
    try {
      more = await processOrderEmail(db);
    } catch {
      console.error("Order confirmation queue unavailable. Retrying shortly.");
    }
    if (!stopped)
      timer = setTimeout(
        () => {
          active = run();
        },
        more ? 200 : 5000,
      );
  }
  active = run();
  return async () => {
    stopped = true;
    clearTimeout(timer);
    await active;
  };
}
