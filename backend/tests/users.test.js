import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture, profile } from "./helpers.js";

test("admin directory protects credentials, role changes, suspension, sessions and recovery", async (t) => {
  const { agent, db, base } = await fixture(t);
  const admin = agent(),
    customer = agent(),
    guest = agent();
  const registration = await admin("/auth/register", {
    ...profile,
    password: randomUUID(),
  });
  const adminId = registration.data.id;
  const credentials = {
    ...profile,
    email: "client@example.com",
    password: randomUUID(),
  };
  const id = (await customer("/auth/register", credentials)).data.id;
  const users = db.collection("users");
  await users.updateOne({ _id: adminId }, { $set: { role: "admin" } });
  const path = "/admin/users";
  const route = path + "/" + id;
  const input = { role: "customer", disabled: false, email: credentials.email };
  const act = (action, overrides = {}) =>
    admin(route, { ...input, action, ...overrides });
  assert.equal((await guest(path)).status, 403);
  assert.equal((await customer(path)).status, 403);
  assert.equal(
    (await customer(route, { ...input, action: "promote" })).status,
    403,
  );
  const list = (await admin(path)).data;
  assert.equal(list.length, 2);
  assert.deepEqual(Object.keys(list[0]).sort(), [
    "disabled",
    "email",
    "firstName",
    "id",
    "lastName",
    "phone",
    "role",
  ]);
  assert.equal(
    (
      await admin(path + "/" + adminId, {
        role: "admin",
        disabled: false,
        email: profile.email,
        action: "demote",
      })
    ).status,
    409,
  );
  assert.equal((await act("promote", { email: profile.email })).status, 409);
  assert.equal((await act("promote", { password: "unused" })).status, 400);
  const promoted = await act("promote");
  assert.equal(promoted.data.role, "admin");
  assert.equal(promoted.data.digest, undefined);
  assert.equal((await customer("/auth/me")).data, null);
  assert.equal((await customer("/auth/login", credentials)).data.role, "admin");
  assert.equal((await act("demote", { role: "admin" })).data.role, "customer");
  assert.equal((await customer(path)).status, 403);
  await customer("/auth/login", credentials);
  assert.equal((await act("revoke")).status, 200);
  assert.equal((await customer("/auth/me")).data, null);
  await customer("/auth/login", credentials);
  process.env.BREVO_API_KEY = "test";
  process.env.MAIL_FROM = "NAFAS <sender@example.com>";
  const original = globalThis.fetch;
  const messages = [];
  let deliveryStatus = 201;
  t.mock.method(globalThis, "fetch", async (url, options) => {
    if (url.startsWith(base + "/api/")) return original(url, options);
    messages.push(JSON.parse(options.body));
    return Response.json(
      deliveryStatus === 403
        ? { message: "Unauthorized IP address PRIVATE_PROVIDER_DETAIL" }
        : { messageId: "test" },
      { status: deliveryStatus },
    );
  });
  assert.equal((await act("reset")).data, null);
  assert.deepEqual(messages[0].to, [{ email: credentials.email }]);
  assert.ok((await users.findOne({ _id: id })).reset);
  assert.equal((await act("disable")).data.disabled, true);
  assert.equal((await users.findOne({ _id: id })).reset, undefined);
  assert.equal((await customer("/auth/me")).data, null);
  assert.equal((await customer("/auth/login", credentials)).status, 403);
  await guest("/auth/forgot-password", { email: credentials.email });
  assert.equal((await act("reset", { disabled: true })).status, 409);
  assert.equal(messages.length, 1);
  assert.equal((await act("enable", { disabled: true })).data.disabled, false);
  assert.equal((await customer("/auth/login", credentials)).status, 200);

  deliveryStatus = 403;
  const failure = await act("temporary");
  assert.equal(failure.status, 503);
  assert.match(failure.error, /Brevo .*403.*IP bloquées/);
  assert.doesNotMatch(failure.error, /PRIVATE_PROVIDER_DETAIL/);
  assert.match((await act("reset")).error, /IP bloquées/);
  deliveryStatus = 401;
  assert.match((await act("reset")).error, /BREVO_API_KEY/);
  deliveryStatus = 429;
  assert.match((await act("reset")).error, /Limite/);
  assert.equal((await customer("/auth/me")).data.id, id);
  assert.equal((await customer("/auth/login", credentials)).status, 200);
  deliveryStatus = 201;
  const result = await act("temporary");
  assert.equal(result.status, 200);
  const temp = messages.at(-1).textContent.split("\n\n")[3];
  assert.match(temp, /^[\w-]{20}$/);
  assert.ok(!JSON.stringify(result.data).includes(temp));
  assert.equal(result.data.digest, undefined);
  assert.ok(!JSON.stringify(await users.findOne({ _id: id })).includes(temp));
  assert.equal((await customer("/auth/me")).data, null);
  assert.equal((await customer("/auth/login", credentials)).status, 401);
  const login = () =>
    customer("/auth/login", { email: credentials.email, password: temp });
  const grant = (await login()).data;
  assert.deepEqual(Object.keys(grant), ["changeToken"]);
  assert.equal((await customer("/auth/me")).data, null);
  assert.equal((await login()).status, 401);
  const reset = (password) =>
    customer("/auth/reset", { token: grant.changeToken, password });
  assert.equal((await reset(temp)).status, 400);
  const replacement = randomUUID();
  assert.equal((await reset(replacement)).status, 200);
  assert.equal((await reset(replacement)).status, 400);
  assert.equal(
    (
      await customer("/auth/login", {
        email: credentials.email,
        password: replacement,
      })
    ).data.id,
    id,
  );
  await act("temporary");
  await users.updateOne({ _id: id }, { $set: { temporaryUntil: new Date(0) } });
  assert.equal(
    (
      await customer("/auth/login", {
        email: credentials.email,
        password: messages.at(-1).textContent.split("\n\n")[3],
      })
    ).status,
    401,
  );
});
