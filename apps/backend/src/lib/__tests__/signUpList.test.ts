import { describe, expect, it } from "@jest/globals";
import { mayCreateAccount, signUpListLine } from "../signUpList.js";

// The rule every account creation runs, and the line the server logs at boot.

const listed = { addresses: new Set(["artur@example.com", "second@example.com"]) };

describe("mayCreateAccount", () => {
  it("lets any address make an account when the list is *", () => {
    expect(mayCreateAccount("anyone@example.com", { anyone: true })).toBe(true);
  });

  it("lets a listed address make an account, and refuses every other", () => {
    expect(mayCreateAccount("artur@example.com", listed)).toBe(true);
    expect(mayCreateAccount("stranger@example.com", listed)).toBe(false);
  });

  it("lets anyone make an account by default in test, where the list is unset", () => {
    expect(mayCreateAccount("anyone@example.com")).toBe(true);
  });
});

describe("signUpListLine", () => {
  it("says sign-up is open when the list is *", () => {
    expect(signUpListLine({ anyone: true })).toBe("sign-up: open to anyone");
  });

  it("gives the count of listed addresses and never an address", () => {
    const line = signUpListLine(listed);
    expect(line).toBe("sign-up: 2 addresses listed");
    expect(line).not.toContain("@");
    expect(signUpListLine({ addresses: new Set(["artur@example.com"]) })).toBe("sign-up: 1 address listed");
  });
});
