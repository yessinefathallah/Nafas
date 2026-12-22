import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { fixture, profile } from "./helpers.js";
import { hash } from "../core.js";

for (const provider of ["Resend", "Brevo"]) {
  const brevo = provider === "Brevo";
  test(
    provider +
      " recovery works once, revokes sessions and cleans up rejected links",
    async (t) => {
      const { base, db, agent } = await fixture(t);
      const customer = agent(),
        guest = agent();
      const key = randomUUID();
      process.env.RESEND_API_KEY = brevo ? "unused" : key;
      process.env.BREVO_API_KEY = brevo ? key : "";
      process.env.MAIL_FROM = "NAFAS <sender@example.com>";
      process.env.SMTP_URL = "unused";
      const original = globalThis.fetch;
      const messages = [];
      let status = brevo ? 201 : 200;
      t.mock.method(globalThis, "fetch", async (url, options) => {
        if (url.startsWith(base + "/api/")) return original(url, options);
        assert.equal(
          url,
          brevo
            ? "https://api.brevo.com/v3/smtp/email"
            : "https://api.resend.com/emails",
        );
        assert.equal(options.method, "POST");
        if (brevo) {
          assert.equal(options.headers["api-key"], key);
          assert.equal(options.headers.Authorization, undefined);
        } else assert.equal(options.headers.Authorization, "Bearer " + key);
        messages.push(JSON.parse(options.body));
        return Response.json(brevo ? { messageId: "test" } : { id: "test" }, {
          status,
        });
      });
      const user = await customer("/auth/register", {
        ...profile,
        password: randomUUID(),
      });
      assert.equal(user.status, 200);
      const forgot = (email) => guest("/auth/forgot-password", { email });
      const missing = await forgot("unknown@example.com");
      assert.equal(messages.length, 0);
      assert.deepEqual(await forgot(profile.email), missing);
      assert.equal(messages.length, 1);
      const mail = messages[0];
      if (brevo) {
        assert.deepEqual(mail.sender, {
          name: "NAFAS",
          email: "sender@example.com",
        });
        assert.deepEqual(mail.to, [{ email: profile.email }]);
      } else {
        assert.equal(mail.from, process.env.MAIL_FROM);
        assert.deepEqual(mail.to, [profile.email]);
      }
      const link = new URL(
        (brevo ? mail.textContent : mail.text).split("\n\n")[2],
      );
      assert.equal(link.origin, base);
      assert.equal(link.pathname, "/forgot-password");
      const token = link.hash.slice(1);
      const users = db.collection("users");
      const lookup = () => users.findOne({ email: profile.email });
      assert.equal((await lookup()).reset, hash(token));
      const password = randomUUID();
      const reset = () => guest("/auth/reset", { password, token });
      assert.equal((await reset()).status, 200);
      assert.equal((await customer("/auth/me")).data, null);
      assert.equal((await reset()).status, 400);
      assert.equal(
        (await guest("/auth/login", { email: profile.email, password })).status,
        200,
      );
      status = 403;
      const log = t.mock.method(console, "error", () => {});
      assert.deepEqual(await forgot(profile.email), missing);
      assert.equal(messages.length, 2);
      assert.equal((await lookup()).reset, undefined);
      assert.deepEqual(log.mock.calls[0].arguments, [
        "Password recovery: " + provider + " rejected request, HTTP",
        403,
      ]);
    },
  );
}
