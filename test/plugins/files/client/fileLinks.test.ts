import { expect, test } from "bun:test";
import { parseFileLink } from "../../../../packages/plugins/src/files/client/fileLinks";

test.each([
  "https://acme.slack.com/files/U123ABC/F456DEF/report.pdf",
  "https://acme.slack.com/files/U123ABC/F456DEF",
  "https://acme.slack.com/files/U123ABC/F456DEF/report.pdf?origin_team=T1",
])("%s opens the file", (link) => {
  expect<string | undefined>(parseFileLink(link)).toBe("F456DEF");
});

test.each([
  "https://files.slack.com/files-pri/T1-F456DEF/report.pdf",
  "https://acme.slack.com/archives/C1/p1",
  "https://slack.com.evil.test/files/U123ABC/F456DEF/x",
  "http://acme.slack.com/files/U123ABC/F456DEF/x",
])("%s stays an ordinary link", (link) => {
  expect(parseFileLink(link)).toBeUndefined();
});
