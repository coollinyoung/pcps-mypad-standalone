import test from "node:test";
import assert from "node:assert/strict";
import { Window } from "happy-dom";
import {
  parseYouTube,
  youtubeVideos,
  youtubeEmbedUrl,
  createYouTubePreview,
} from "../src/web/youtube.js";
const id = "M7lc1UVf-VE";
test("YouTube watch, shared, mobile, Shorts, live and embed links normalize to trusted players", () => {
  for (const url of [
    "https://www.youtube.com/watch?v=" + id + "&si=share",
    "https://youtu.be/" + id + "?si=share",
    "https://m.youtube.com/watch?v=" + id,
    "https://www.youtube.com/shorts/" + id,
    "https://youtube.com/live/" + id,
    "https://www.youtube-nocookie.com/embed/" + id,
    "www.youtube.com/watch?v=" + id,
  ]) {
    const video = parseYouTube(url);
    assert.equal(video.videoId, id, url);
    assert.equal(
      youtubeEmbedUrl(video),
      "https://www.youtube-nocookie.com/embed/" + id + "?playsinline=1&rel=0",
    );
  }
});
test("untrusted origins, scripts, credentials, ports and malformed IDs never become embeds", () => {
  for (const url of [
    "https://youtube.com.evil.invalid/watch?v=" + id,
    "https://evil.invalid/youtube.com/watch?v=" + id,
    "https://youtube.com@evil.invalid/watch?v=" + id,
    "https://u:p@youtube.com/watch?v=" + id,
    "javascript:alert(1)",
    "data:text/html,hi",
    "https://youtube.com:444/watch?v=" + id,
    "https://youtube.com/playlist?list=" + id,
    "https://youtu.be/" + id + "/bad",
    "https://youtube.com/watch?v=short",
    "https://youtube.com/watch?v=" + id + "%22%3E",
  ])
    assert.equal(parseYouTube(url), null, url);
  assert.throws(() =>
    youtubeEmbedUrl({
      videoId: id,
      watchUrl: "https://evil.invalid/" + id,
      start: 0,
    }),
  );
});
test("start times survive normalization but unrelated embed parameters are discarded", () => {
  for (const [suffix, seconds] of [
    ["?t=1h2m3s", 3723],
    ["?t=90", 90],
    ["?start=12", 12],
    ["#t=2m", 120],
    ["?t=-1", 0],
    ["?t=Infinity", 0],
  ]) {
    const video = parseYouTube("https://youtu.be/" + id + suffix);
    assert.equal(video.start, seconds);
    assert.ok(!youtubeEmbedUrl(video).includes("autoplay"));
  }
});
test("body URLs and link attachments deduplicate without treating adjacent prose as a URL", () => {
  const videos = youtubeVideos({
    links: ["https://youtu.be/" + id],
    body:
      "影片：https://www.youtube.com/watch?v=" +
      id +
      "。\n(https://youtube.com/shorts/aqz-KE-bpKQ)\nhttps://evil.invalid/" +
      id,
  });
  assert.equal(videos.length, 2);
  assert.deepEqual(
    videos.map((v) => v.videoId),
    [id, "aqz-KE-bpKQ"],
  );
});
test("a preview loads only a thumbnail; click opens the reader and missing thumbnails stay usable", () => {
  globalThis.document = new Window().document;
  let selected = null;
  const video = parseYouTube("https://youtu.be/" + id),
    card = createYouTubePreview(video, (v) => (selected = v));
  assert.equal(card.querySelector("iframe"), null);
  assert.equal(card.querySelector("img").src, video.thumbnailUrl);
  card.querySelector("img").onerror();
  assert.equal(card.querySelector("img").hidden, true);
  card.querySelector("button").click();
  assert.equal(selected, video);
});
