import { afterEach, expect, spyOn, test } from "bun:test";
import { followLaunches } from "../../../../../packages/plugins/src/message-links/client/api/incomingLinks";

const HOME = "http://localhost/";
const SHARE = `${HOME}?share-text=hi`;

afterEach(() => {
  window.launchQueue = undefined;
});

function launches(loadedFrom: string) {
  const loaded = spyOn(performance, "getEntriesByType").mockReturnValue([
    performance.mark(loadedFrom),
  ]);
  const assign = spyOn(location, "assign").mockImplementation(() => {});
  let launch: (targetURL: string) => void = () => {};
  window.launchQueue = {
    setConsumer: (consumer) => {
      launch = (targetURL) => consumer({ targetURL });
    },
  };
  followLaunches();
  loaded.mockRestore();
  const visited = () => assign.mock.calls.map(([url]) => String(url));
  return { launch: (url: string) => launch(url), visited, restore: () => assign.mockRestore() };
}

test("a link opened while the app runs takes the window there", () => {
  const app = launches(HOME);

  app.launch(HOME);
  app.launch(`${HOME}C1`);
  app.launch(SHARE);

  expect(app.visited()).toEqual([`${HOME}C1`, SHARE]);
  app.restore();
});

test("the launch that opened the window is not loaded a second time", () => {
  const app = launches(SHARE);

  app.launch(SHARE);
  expect(app.visited()).toEqual([]);

  app.launch(SHARE);
  expect(app.visited()).toEqual([SHARE]);
  app.restore();
});
