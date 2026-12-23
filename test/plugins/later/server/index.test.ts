import { describe, expect, test } from "bun:test";
import setup from "../../../../packages/plugins/src/later/server/index";
import { fakeSlackServer } from "../../../support/slackServer";

const { calls, replies, request, slackMethods } = fakeSlackServer("later", setup);

describe("GET /api/saved", () => {
  test("lists open messages and text reminders", async () => {
    replies["saved.list"] = {
      ok: true,
      saved_items: [
        { item_id: "C1", item_type: "message", ts: "1.1" },
        { date_due: 500, item_id: "Sa1", item_type: "reminder" },
        { item_id: "Sa2", item_type: "reminder", state: "completed" },
      ],
    };
    replies["saved.get"] = {
      ok: true,
      saved_items: [
        {
          description: [
            {
              elements: [
                { elements: [{ text: "buy milk", type: "text" }], type: "rich_text_section" },
              ],
              type: "rich_text",
            },
          ],
          item_id: "Sa1",
          item_type: "reminder",
        },
      ],
    };
    const { json } = await request("/api/saved");
    expect(json.items).toEqual([
      { channelId: "C1", ts: "1.1" },
      { dateDue: 500, id: "Sa1", text: "buy milk" },
    ]);
  });

  test("completes a reminder", async () => {
    await request("/api/saved/reminders/Sa1/complete", {});
    expect(slackMethods()).toEqual(["saved.update"]);
    expect(calls[0]?.params.get("item_id")).toBe("Sa1");
    expect(calls[0]?.params.get("mark")).toBe("completed");
  });
});
