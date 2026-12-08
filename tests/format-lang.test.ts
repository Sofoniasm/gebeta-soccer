import { test } from "node:test";
import assert from "node:assert/strict";
import { amharicRoundName, formatDate, formatEtb, formatKickoff } from "../lib/format";
import { gameShareText } from "../lib/share-text";
import { formatUnits } from "../lib/money";

test("amounts: English words on English pages, Amharic words on Amharic pages", () => {
  assert.equal(formatUnits(27.41), "27.41 Units (5,482 ETB)");
  assert.equal(formatUnits(27.41, "am"), "27.41 ዩኒት (5,482 ብር)");
  assert.equal(formatEtb(1000, "am"), "1,000 ብር");
});

test("dates: same day and clock in Ethiopia in both languages", () => {
  // 14:30 UTC on Saturday 12 Dec 2026 is 17:30 in Addis Ababa.
  assert.equal(formatKickoff("2026-12-12T14:30:00Z"), "Sat 12 Dec, 17:30");
  assert.equal(formatKickoff("2026-12-12T14:30:00Z", "am"), "ቅዳሜ ዲሴም 12፣ 17:30");
  // Late in the evening UTC is already the next day in Addis.
  assert.equal(formatDate("2026-12-31T22:00:00Z", "am", { day: "numeric", month: "long", year: "numeric" }), "ጃንዩወሪ 1 2027");
});

test("round names in Amharic texts: the English part of an automatic name is left out", () => {
  assert.equal(amharicRoundName("የሳምንት መጨረሻ 10 · Weekend · Sat 5 Dec"), "የሳምንት መጨረሻ 10 · ቅዳሜ ዲሴም 5");
  assert.equal(amharicRoundName("ሻምፒዮንስ ሊግ 8 · Champions League · Tue 8 Sept"), "ሻምፒዮንስ ሊግ 8 · ማክሰኞ ሴፕቴ 8");
  assert.equal(amharicRoundName("Derby special"), "Derby special");
});

test("game invitations are in Amharic with the stake in birr", () => {
  for (const game of ["chess", "dama", "gebeta", "royale", "survivor"] as const) {
    const text = gameShareText(game, 1, "AB12");
    assert.ok(text.includes("200 ብር") && text.includes("AB12"), game);
    assert.ok(!/Play|Join|ETB/.test(text), game);
  }
});
