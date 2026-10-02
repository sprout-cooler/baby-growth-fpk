/** 照片上传/文件服务冒烟测试（multipart）。用法：node scripts/photo-test.js */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const BASE = process.env.BASE || 'http://localhost:5001';

// 生成简单 PNG（复用 gen-icons 逻辑的最小版）
function png(width, height, rgbaFn) {
  function chunk(type, data) {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const crcBuf = Buffer.alloc(4);
    crcBuf.writeUInt32BE(zlib.crc32(Buffer.concat([Buffer.from(type, 'ascii'), data])) >>> 0);
    return Buffer.concat([len, Buffer.from(type, 'ascii'), data, crcBuf]);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const [r, g, b] = rgbaFn(x, y);
      const i = y * (1 + width * 4) + 1 + x * 4;
      raw[i] = r;
      raw[i + 1] = g;
      raw[i + 2] = b;
      raw[i + 3] = 255;
    }
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', zlib.deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

async function main() {
  console.log('=== 照片上传测试 ===');
  // 准备两张不同颜色的 PNG
  const img1 = png(600, 400, (x, y) => [255, x / 600 * 200 + 55, 100]);
  const img2 = png(400, 600, (x, y) => [100, 200, x / 400 * 200 + 55]);

  // multipart 组包
  function buildMultipart(fields, files, files2, metas) {
    const boundary = '----babygrowth' + Date.now();
    const parts = [];
    for (const [k, v] of Object.entries(fields)) {
      parts.push(Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="${k}"\r\n\r\n${v}\r\n`));
    }
    files.forEach((f, i) => {
      parts.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="originals"; filename="img${i}.png"\r\nContent-Type: image/png\r\n\r\n`
        )
      );
      parts.push(f);
      parts.push(Buffer.from('\r\n'));
    });
    files2.forEach((f, i) => {
      parts.push(
        Buffer.from(
          `--${boundary}\r\nContent-Disposition: form-data; name="thumbs"; filename="thumb${i}.jpg"\r\nContent-Type: image/jpeg\r\n\r\n`
        )
      );
      parts.push(f);
      parts.push(Buffer.from('\r\n'));
    });
    parts.push(
      Buffer.from(
        `--${boundary}\r\nContent-Disposition: form-data; name="metas"\r\n\r\n${JSON.stringify(metas)}\r\n`
      )
    );
    parts.push(Buffer.from(`--${boundary}--\r\n`));
    return { body: Buffer.concat(parts), contentType: `multipart/form-data; boundary=${boundary}` };
  }

  const metas = [
    { shotAt: '2025-08-01T10:30:00', width: 600, height: 400, tags: ['户外'] },
    { shotAt: '2025-08-02T15:00:00', width: 400, height: 600 },
  ];
  const { body, contentType } = buildMultipart(
    { childId: '1' },
    [img1, img2],
    [img1.slice(0, 2000), img2.slice(0, 2000)],
    metas
  );

  let res = await fetch(BASE + '/api/photos/batch', {
    method: 'POST',
    headers: { 'Content-Type': contentType },
    body,
  });
  let json = await res.json();
  console.log('上传:', res.status, JSON.stringify(json.data && { saved: json.data.saved }));
  if (!json.data || json.data.saved !== 2) throw new Error('上传数量不符');

  // 相册
  res = await fetch(BASE + '/api/albums', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ childId: 1, name: '百天照' }),
  });
  const album = (await res.json()).data;
  console.log('创建相册:', album.id, album.name);

  // 改相册 + 封面
  res = await fetch(BASE + `/api/photos/${json.data.items[0].id}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ albumId: album.id }),
  });
  console.log('照片归入相册:', res.status);

  res = await fetch(BASE + `/api/albums/${album.id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ coverPhotoId: json.data.items[0].id }),
  });
  console.log('设置封面:', res.status);

  // 文件服务
  res = await fetch(BASE + `/api/photos/file/${json.data.items[0].id}/original`);
  const origBuf = Buffer.from(await res.arrayBuffer());
  console.log('原图服务:', res.status, res.headers.get('content-type'), origBuf.length, 'bytes, cache:', res.headers.get('cache-control'));
  res = await fetch(BASE + `/api/photos/file/${json.data.items[0].id}/thumb`);
  console.log('缩略图服务:', res.status, res.headers.get('content-type'));

  // 列表筛选
  res = await fetch(BASE + '/api/photos?childId=1&albumId=' + album.id);
  const list = (await res.json()).data;
  console.log('相册内照片:', list.total);

  // 分享侧照片访问
  res = await fetch(BASE + '/api/shares?childId=1');
  const shares = (await res.json()).data.items.filter((s) => !s.revoked);
  if (shares.length) {
    const token = shares[0].token;
    res = await fetch(`http://localhost:9602/api/share/${token}/photos`);
    const sp = (await res.json()).data;
    console.log('分享侧照片列表:', sp.total);
    res = await fetch(`http://localhost:9602/api/share/${token}/photos/${json.data.items[0].id}/original`);
    console.log('分享侧原图:', res.status);
  }

  // 批量删除（先建一张废片）
  res = await fetch(BASE + '/api/photos/batch-delete', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids: [json.data.items[1].id] }),
  });
  console.log('批量删除:', (await res.json()).data);

  console.log('\n✅ 照片流程测试完成');
}

main().catch((e) => {
  console.error('❌', e.message);
  process.exit(1);
});
