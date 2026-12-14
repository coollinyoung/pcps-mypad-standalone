import test from 'node:test';
import assert from 'node:assert/strict';
import {isApplePhoto, prepareAlbumPhoto} from '../src/web/album-photo.js';

test('iPad photos must decode and be exported as JPEG even for small HEIC files', async (t) => {
  const heic = new File(['pixels'], '課堂.HEIC');
  assert.ok(isApplePhoto(heic));
  assert.ok(isApplePhoto({name:'image', type:'image/heif'}));
  assert.ok(!isApplePhoto({name:'photo.heic.txt', type:'text/plain'}));
  await assert.rejects(prepareAlbumPhoto({name:'a.heic', size:101*1024*1024}), /100 MB/);
  const sizes = [];
  let height = 600, broken = false;
  const canvas = {
    getContext: () => ({fillRect(){}, drawImage(){}}),
    toBlob(done, type) {
      sizes.push([this.width, this.height]);
      done(new Blob(['encoded'], {type}));
    },
  };
  const old = {Image:globalThis.Image, document:globalThis.document};
  t.after(() => {
    for (const [name, value] of Object.entries(old)) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
  });
  globalThis.document = {createElement: () => canvas};
  globalThis.Image = class {
    naturalWidth = 800;
    naturalHeight = height;
    async decode() { if (broken) throw new Error('unsupported codec'); }
    removeAttribute() {}
  };
  const image = await prepareAlbumPhoto(heic);
  assert.equal(image.type, 'image/jpeg');
  assert.match(image.name, /\.jpg$/);
  assert.equal(canvas.width, 0);
  const png = new File(['pixels'], '照片.png', {type:'image/png'});
  assert.equal(await prepareAlbumPhoto(png), png);
  height = 4096;
  await prepareAlbumPhoto(heic);
  assert.deepEqual(sizes, [[800, 600], [400, 2048]]);
  height = 70000;
  await assert.rejects(prepareAlbumPhoto(heic), /尺寸過大/);
  broken = true;
  await assert.rejects(prepareAlbumPhoto(heic), /HEIC.*JPG/);
});
