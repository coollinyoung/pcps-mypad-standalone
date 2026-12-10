import test from "node:test";
import assert from "node:assert/strict";
import launcher from "../src/desktop/launch-url.cjs";

test("desktop shortcut always opens home at the selected live origin, including network changes", () => {
  const localUrl = "http://127.0.0.1:43120/";
  const network = "http://192.168.10.20:43120/";
  const home = (selected, networks = [network]) => launcher.teachingHomeUrl({
    localUrl, lanUrls: () => networks, store: { setting: () => selected },
  });
  assert.equal(home(network), network + "?view=home");
  assert.equal(home(localUrl), localUrl + "?view=home");
  assert.equal(home("http://192.168.1.9:43120/"), network + "?view=home");
  assert.equal(home("https://evil.example/?board=private"), network + "?view=home");
  assert.equal(home(network, []), localUrl + "?view=home");
  assert.equal(home(null, []), localUrl + "?view=home");
});
