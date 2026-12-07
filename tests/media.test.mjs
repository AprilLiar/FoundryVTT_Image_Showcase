import assert from "node:assert/strict";
import { classifySource, getExtension, isSafeSource, parseYouTubeId, youtubeThumbnailUrl } from "../scripts/data/media.mjs";

const ID = "dQw4w9WgXcQ";

export default [
  {
    name: "parses YouTube links in common formats",
    async run() {
      const links = [
        `https://www.youtube.com/watch?v=${ID}`,
        `https://youtube.com/watch?v=${ID}&t=42s`,
        `https://m.youtube.com/watch?v=${ID}`,
        `https://youtu.be/${ID}`,
        `https://youtu.be/${ID}?si=abc`,
        `https://www.youtube.com/embed/${ID}`,
        `https://www.youtube-nocookie.com/embed/${ID}?rel=0`,
        `https://www.youtube.com/shorts/${ID}`,
        `https://www.youtube.com/live/${ID}`,
        `www.youtube.com/watch?v=${ID}`
      ];
      for (const link of links) assert.equal(parseYouTubeId(link), ID, link);
    }
  },
  {
    name: "rejects non-YouTube and malformed links",
    async run() {
      for (const input of ["", "   ", "images/cat.png", "https://vimeo.com/12345678901", "https://youtube.com/watch?v=short", "https://youtube.com/", "https://evil.example/watch?v=" + ID, "youtube.com.evil.example/watch?v=" + ID, "not a url at all"]) {
        assert.equal(parseYouTubeId(input), null, input);
      }
    }
  },
  {
    name: "classifies files by extension",
    async run() {
      assert.deepEqual(classifySource("worlds/w/pic.PNG"), { mediaType: "image", src: "worlds/w/pic.PNG", youtubeId: "" });
      assert.equal(classifySource("a/b.gif").mediaType, "image");
      assert.equal(classifySource("a/b.webp?x=1#y").mediaType, "image");
      assert.equal(classifySource("a/b.webm").mediaType, "video");
      assert.equal(classifySource("https://cdn.example/clip.mp4").mediaType, "video");
      assert.equal(classifySource("a/b.ogv").mediaType, "video");
      assert.equal(classifySource("a/b.txt"), null);
      assert.equal(classifySource("a/noextension"), null);
      assert.equal(classifySource(""), null);
    }
  },
  {
    name: "classifies YouTube links with a canonical source",
    async run() {
      assert.deepEqual(classifySource(`https://youtu.be/${ID}`), {
        mediaType: "youtube",
        src: `https://www.youtube.com/watch?v=${ID}`,
        youtubeId: ID
      });
    }
  },
  {
    name: "refuses unsafe schemes",
    async run() {
      for (const src of ["javascript:alert(1).png", "data:image/png;base64,AAAA", "file:///etc/passwd.png", "vbscript:x.png"]) {
        assert.equal(isSafeSource(src), false, src);
        assert.equal(classifySource(src), null, src);
      }
      assert.equal(isSafeSource("modules/x/y.png"), true);
      assert.equal(isSafeSource("https://example.com/y.png"), true);
      assert.equal(isSafeSource("http://example.com/y.png"), true);
    }
  },
  {
    name: "extension and thumbnail helpers",
    async run() {
      assert.equal(getExtension("a/b.JPG?v=2"), "jpg");
      assert.equal(getExtension("a/b"), "");
      assert.equal(youtubeThumbnailUrl(ID), `https://img.youtube.com/vi/${ID}/hqdefault.jpg`);
    }
  }
];
