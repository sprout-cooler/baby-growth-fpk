/**
 * 生成应用图标 PNG（零依赖：手工构造 PNG，zlib.crc32 为 Node 20.15+ 内置）。
 * 设计：暖橙渐变圆角底 + 白色心形 + 心形内橙色小圆脸。
 * 用法：node scripts/gen-icons.js
 */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(zlib.crc32(Buffer.concat([typeBuf, data])) >>> 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0; // filter none
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, chunk('IHDR', ihdr), chunk('IDAT', idat), chunk('IEND', Buffer.alloc(0))]);
}

/** 主色渐变（上 #FFB88C → 下 #FF9A62），圆角矩形 */
const BG_TOP = [255, 184, 140];
const BG_BOT = [255, 154, 98];

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function heartTest(nx, ny) {
  // 归一化心形隐式方程：(x²+y²-1)³ - x²y³ ≤ 0，坐标系 y 向上
  const x = nx;
  const y = -ny;
  const a = x * x + y * y - 1;
  return a * a * a - x * x * y * y * y <= 0;
}

function drawIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const corner = size * 0.22; // 圆角半径
  const maxDim = size;

  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const i = (py * size + px) * 4;
      // 圆角矩形判定
      const cx = Math.min(Math.max(px, corner), size - corner);
      const cy = Math.min(Math.max(py, corner), size - corner);
      const inRect = (px - cx) ** 2 + (py - cy) ** 2 <= corner * corner + 0.5;

      if (!inRect) {
        rgba[i + 3] = 0;
        continue;
      }

      const t = py / maxDim;
      let r = Math.round(lerp(BG_TOP[0], BG_BOT[0], t));
      let g = Math.round(lerp(BG_TOP[1], BG_BOT[1], t));
      let b = Math.round(lerp(BG_TOP[2], BG_BOT[2], t));

      // 心形区域（居中略偏上）
      const nx = (px - size / 2) / (size * 0.30);
      const ny = (py - size * 0.52) / (size * 0.30);
      const scaleFix = 1.15; // 心形方程本身的纵横比调整
      if (heartTest(nx * scaleFix, ny)) {
        // 心形内：先画白色底
        r = 255; g = 255; b = 255;
        // 心形内下部画橙色圆脸（宝宝）
        const fx = (px - size / 2) / (size * 0.13);
        const fy = (py - size * 0.62) / (size * 0.13);
        if (fx * fx + fy * fy <= 1) {
          r = 255; g = 154; b = 98;
          // 眼睛（两个深色点）
          const ey = (py - size * 0.60) / (size * 0.022);
          const exL = (px - size * 0.455) / (size * 0.022);
          const exR = (px - size * 0.545) / (size * 0.022);
          if (ey * ey + exL * exL <= 1 || ey * ey + exR * exR <= 1) {
            r = 120; g = 60; b = 40;
          }
          // 微笑（小弧点）
          const my = (py - size * 0.645) / (size * 0.05);
          const mx = (px - size * 0.5) / (size * 0.05);
          if (my * my + mx * mx >= 1 && my * my + mx * mx <= 1.55 && py > size * 0.63) {
            r = 120; g = 60; b = 40;
          }
        }
      }

      rgba[i] = r;
      rgba[i + 1] = g;
      rgba[i + 2] = b;
      rgba[i + 3] = 255;
    }
  }
  return encodePng(size, size, rgba);
}

const outputs = [
  ['baby-growth/ICON.PNG', 512],
  ['baby-growth/ICON_256.PNG', 256],
  ['baby-growth/app/ui/images/icon_64.png', 64],
  ['baby-growth/app/ui/images/icon_256.png', 256],
];

const root = path.join(__dirname, '..');
for (const [rel, size] of outputs) {
  const file = path.join(root, rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, drawIcon(size));
  console.log('written:', rel, size + 'x' + size);
}
