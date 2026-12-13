import { setTestLocale } from "@/__tests__/helpers/locale";
import {
  addDays,
  dayBefore,
  dayLabel,
  formatDay,
  formatDayShort,
  formatMomentDay,
  formatMomentShort,
  formatMomentTime,
  formatWeekRange,
  formatWeekRowDate,
  isIsoDate,
} from "../localDate";

describe("localDate", () => {
  it("knows a real date from a malformed or impossible one", () => {
    expect(isIsoDate("2026-11-16")).toBe(true);
    expect(isIsoDate("2028-02-29")).toBe(true);
    expect(isIsoDate("2026-02-29")).toBe(false);
    expect(isIsoDate("2026-13-01")).toBe(false);
    expect(isIsoDate("")).toBe(false);
    expect(isIsoDate("16.11.2026")).toBe(false);
  });

  it("re-exports the shared addDays, which packages/types tests", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("steps back a day across a month, a year and a daylight-saving switch", () => {
    expect(dayBefore("2026-12-01")).toBe("2026-11-30");
    expect(dayBefore("2027-01-01")).toBe("2026-12-31");
    expect(dayBefore("2026-10-26")).toBe("2026-10-25");
  });

  it("formats a date in the given language, on the calendar day it names whatever the device's zone", () => {
    expect(formatDay("2026-11-16", "en-GB")).toBe("16 November 2026");
    expect(formatDay("2026-11-16", "en-US")).toBe("November 16, 2026");
    expect(formatDay("2026-01-01", "fi-FI")).toBe("1. tammikuuta 2026");
  });
});

describe("today and its neighbours", () => {
  it("names a date's relation to today in a word, or null further away", () => {
    expect(dayLabel("2026-11-16", "2026-11-16")).toBe("today");
    expect(dayLabel("2026-11-15", "2026-11-16")).toBe("yesterday");
    expect(dayLabel("2026-11-17", "2026-11-16")).toBe("tomorrow");
    expect(dayLabel("2027-01-01", "2026-12-31")).toBe("tomorrow");
    expect(dayLabel("2026-11-18", "2026-11-16")).toBeNull();
  });

  it("formats a date short in the given language, with the year only when it is not today's", () => {
    expect(formatDayShort("2026-11-17", "en-GB", "2026-11-16")).toBe("Tue 17 Nov");
    expect(formatDayShort("2025-11-17", "en-GB", "2026-11-16")).toBe("Mon 17 Nov 2025");
  });

  describe("formatWeekRange", () => {
    const TO = " to ";
    const DASHES = /[\u2010-\u2015\u2212]/u;
    const cases = [
      ["one month", "2026-11-16", "2026-11-22", "16 to 22 Nov", "Nov 16 to 22"],
      ["two months", "2026-11-30", "2026-12-06", "30 Nov to 6 Dec", "Nov 30 to Dec 6"],
      ["two years", "2026-12-28", "2027-01-03", "28 Dec 2026 to 3 Jan 2027", "Dec 28, 2026 to Jan 3, 2027"],
    ] as const;

    it.each(cases)(
      "names a week across %s in the locale's own order, with the catalog's word and no dash",
      (_n, from, to, gb, us) => {
        expect(formatWeekRange(from, to, "2026-11-18", TO, "en-GB")).toBe(gb);
        expect(formatWeekRange(from, to, "2026-11-18", TO, "en-US")).toBe(us);
        expect(formatWeekRange(from, to, "2026-11-18", TO, "en-GB")).not.toMatch(DASHES);
        expect(formatWeekRange(from, to, "2026-11-18", TO, "en-US")).not.toMatch(DASHES);
      },
    );

    it("leaves the year out of a week in today's year and shows it once on a week wholly in another year", () => {
      expect(formatWeekRange("2026-11-16", "2026-11-22", "2026-11-18", TO, "en-GB")).not.toMatch(/2026/);
      expect(formatWeekRange("2027-01-04", "2027-01-10", "2026-11-18", TO, "en-GB")).toBe("4 to 10 Jan 2027");
    });

    it("replaces only a tilde between the ends, so the marks around it stay", () => {
      expect(formatWeekRange("2026-11-16", "2026-11-22", "2026-11-18", TO, "ko-KR")).toBe("11월 16일 to 22일");
      expect(formatWeekRange("2026-11-16", "2026-11-22", "2026-11-18", TO, "ja-JP")).toBe("11/16 to 11/22");
    });

    it("keeps the locale's own word between the ends when it puts no dash or tilde there", () => {
      const persian = formatWeekRange("2026-11-16", "2026-11-22", "2026-11-18", TO, "fa-IR");
      expect(persian).toContain(" تا ");
      expect(persian).not.toContain(TO);
    });

    it("formats in the device's language when no locale is named", () => {
      setTestLocale("en-GB");
      expect(formatWeekRange("2026-11-30", "2026-12-06", "2026-11-18", TO)).toBe("30 Nov to 6 Dec");
    });

    it("keeps a locale's own marks around its dash", () => {
      expect(formatWeekRange("2026-11-16", "2026-11-22", "2026-11-18", TO, "fi-FI")).toBe("16. to 22.11.");
    });
  });

  it("names a week row's date short for the eye and whole for a screen reader", () => {
    expect(formatWeekRowDate("2026-11-16", "en-GB")).toEqual({
      weekday: "Mon",
      day: "16",
      spoken: "Monday 16 November",
    });
    expect(formatWeekRowDate("2026-11-16", "en-US").spoken).toBe("Monday, November 16");
  });

  it("reads a moment as the day it falls on in the zone given, in the language given", () => {
    // 22.30 UTC on 18 November is already 19 November in Helsinki, and still 18 November in New York.
    expect(formatMomentDay("2026-11-18T22:30:00.000Z", "Europe/Helsinki", "en-GB")).toBe("19 November 2026");
    expect(formatMomentDay("2026-11-18T22:30:00.000Z", "America/New_York", "en-GB")).toBe("18 November 2026");
    expect(formatMomentDay("2026-12-19T08:00:00.000Z", "Europe/Helsinki", "en-US")).toBe("December 19, 2026");
  });

  it("falls back to the device's own zone for a zone the runtime does not know, rather than throw", () => {
    const at = "2026-11-18T22:30:00.000Z";
    const device = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric" }).format(
      new Date(at),
    );
    expect(formatMomentDay(at, "Not/AZone", "en-GB")).toBe(device);
    expect(formatMomentDay(at, undefined, "en-GB")).toBe(device);
  });

  it("writes an instant short, as the day and the time it falls on in the zone given", () => {
    // 22:30 in UTC is already the next morning in Tokyo and still the afternoon in Los Angeles.
    const at = "2026-11-16T22:30:00.000Z";
    expect(formatMomentShort(at, "Asia/Tokyo", "en-GB", "2026-11-16")).toEqual({ day: "Tue 17 Nov", time: "07:30" });
    expect(formatMomentShort(at, "America/Los_Angeles", "en-GB", "2026-11-16")).toEqual({
      day: "Mon 16 Nov",
      time: "14:30",
    });
    expect(formatMomentShort(at, "America/Los_Angeles", "en-US", "2026-11-16")).toEqual({
      day: "Mon, Nov 16",
      time: "2:30 PM",
    });
    expect(formatMomentShort(at, "Europe/Helsinki", "fi", "2026-11-16")?.time).toBe("0.30");
  });

  it("adds the year when the day in the zone is not in today's year", () => {
    const at = "2025-12-31T23:30:00.000Z";
    // In Tokyo it is already 1 January 2026, this year.
    expect(formatMomentShort(at, "Asia/Tokyo", "en-GB", "2026-11-16")).toEqual({ day: "Thu 1 Jan", time: "08:30" });
    expect(formatMomentShort(at, "America/Los_Angeles", "en-GB", "2026-11-16")).toEqual({
      day: "Wed 31 Dec 2025",
      time: "15:30",
    });
  });

  it("reads a zone the runtime does not know as Helsinki, for the day and the time alike", () => {
    const at = "2026-11-16T22:30:00.000Z";
    expect(formatMomentShort(at, "Not/AZone", "en-GB", "2026-11-16")).toEqual({ day: "Tue 17 Nov", time: "00:30" });
  });

  it("answers null for anything that is not an instant", () => {
    for (const value of [undefined, null, "", "2026-11-16", "not a time", "2026-11-16T25:99:00Z", 1763332200000]) {
      expect(formatMomentShort(value, "Europe/Helsinki", "en-GB")).toBeNull();
    }
  });

  it("writes a time of day the way the language writes a short time", () => {
    const at = "2026-11-16T07:30:00Z";
    expect(formatMomentTime(at, "UTC", "en-GB")).toBe("07:30");
    expect(formatMomentTime(at, "UTC", "en-US")).toBe("7:30 AM");
    expect(formatMomentTime("2026-11-16T19:05:00Z", "UTC", "en-US")).toBe("7:05 PM");
  });

  it("reads an instant on the night clocks go back by the zone's offset at that instant", () => {
    // Helsinki leaves summer time at 01:00 UTC on 25 October 2026: 00:30 UTC is still 03:30 at +3,
    // and 01:30 UTC is 03:30 again at +2.
    expect(formatMomentShort("2026-10-25T00:30:00Z", "Europe/Helsinki", "en-GB", "2026-11-16")).toEqual({
      day: "Sun 25 Oct",
      time: "03:30",
    });
    expect(formatMomentShort("2026-10-25T01:30:00Z", "Europe/Helsinki", "en-GB", "2026-11-16")).toEqual({
      day: "Sun 25 Oct",
      time: "03:30",
    });
  });
});
