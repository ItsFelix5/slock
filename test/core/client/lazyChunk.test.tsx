import { afterEach, expect, test } from "bun:test";
import { createHost } from "@slock/core";
import { lazyChunk, setHost, solidReactive } from "@slock/core/solid";
import { flush } from "solid-js";
import { createFakeEnv } from "../../support/core";
import { mount, unmountAll } from "../../support/dom";

afterEach(unmountAll);

const settle = async () => {
  for (let i = 0; i < 20; i++) {
    await Promise.resolve();
    flush();
  }
};

test("a pending chunk does not hold back the rest of the page", async () => {
  setHost(createHost({ env: createFakeEnv(), reactive: solidReactive }));
  let arrive = () => {};
  const View = lazyChunk<{ label: string }>(
    () =>
      new Promise((resolve) => {
        arrive = () => resolve({ default: (props) => <b>{props.label}</b> });
      }),
  );
  const page = mount(() => (
    <main>
      <p>shell</p>
      <View label="chunk" />
    </main>
  ));
  await settle();
  expect(page.textContent).toBe("shell");
  arrive();
  await settle();
  expect(page.textContent).toBe("shellchunk");
});
