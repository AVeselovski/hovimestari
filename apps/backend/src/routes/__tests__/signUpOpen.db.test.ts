import { expect, it } from "@jest/globals";
import request from "supertest";
import { testPassword } from "../../__tests__/support/credentials.js";
import { relayHeaders } from "../../__tests__/support/relay.js";
import { describeWithDb } from "../../db/__tests__/support/throwawayDb.js";

// The sign-up list set to *: anyone may make an account, as production allows.

process.env.SIGNUP_ALLOWED_EMAILS = "*";

await describeWithDb("signUpOpen", (suite) => {
  it("signs up any address when the list is *", async () => {
    const res = await request(suite.app)
      .post("/api/v1/auth/register")
      .set(relayHeaders())
      .send({ email: `anyone-${process.pid}@example.com`, password: testPassword() });
    expect(res.status).toBe(201);
  });
});
