import { DEFAULT_TIME_ZONE } from "@hovimestari/types";
import { accountTimeZoneOf } from "../useAccountTimeZone";

describe("accountTimeZoneOf", () => {
  it("takes the answered account first, then the signed-in user, then Helsinki", () => {
    expect(accountTimeZoneOf({ timeZone: "Asia/Tokyo" }, { timeZone: "America/Los_Angeles" })).toBe("Asia/Tokyo");
    expect(accountTimeZoneOf(undefined, { timeZone: "America/Los_Angeles" })).toBe("America/Los_Angeles");
    expect(accountTimeZoneOf(null, { timeZone: undefined })).toBe(DEFAULT_TIME_ZONE);
    expect(accountTimeZoneOf(undefined, null)).toBe("Europe/Helsinki");
  });
});
