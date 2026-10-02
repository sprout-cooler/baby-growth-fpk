/**
 * 规范化 FPK 包内文本文件：UTF-8 无 BOM + LF 行尾。
 * 背景：Windows 上生成的脚本若带 BOM/CRLF，飞牛（Linux）执行时报
 * "执行脚本时发生错误"（bash 无法识别 BOM 开头的 shebang）。
 * 用法：node scripts/normalize-encoding.js
 */
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..', 'baby-growth');
const TEXT_EXT = new Set(['', '.md', '.txt', '.json', '.yaml', '.yml', '.html', '.css', '.js', '.mjs']);

function walk(dir) {
  let fixed = [];
  for (const name of fs.readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = fs.statSync(full);
    if (st.isDirectory()) {
      // 跳过 node_modules 等构建产物
      if (name === 'node_modules' || name === 'public') continue;
      fixed = fixed.concat(walk(full));
    } else if (TEXT_EXT.has(path.extname(name).toLowerCase())) {
      let buf = fs.readFileSync(full);
      const hadBom = buf.length >= 3 && buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf;
      let text = buf.toString('utf8');
      const hadCr = text.includes('\r');
      if (hadBom) text = text.replace(/^\uFEFF/, '');
      if (hadCr) text = text.replace(/\r\n/g, '\n');
      if (hadBom || hadCr) {
        fs.writeFileSync(full, text, 'utf8');
        fixed.push(path.relative(root, full) + (hadBom ? ' [BOM removed]' : '') + (hadCr ? ' [CRLF->LF]' : ''));
      }
    }
  }
  return fixed;
}

const fixed = walk(root);
if (fixed.length) {
  console.log('规范化修复：');
  fixed.forEach((f) => console.log('  ' + f));
} else {
  console.log('所有文本文件已是 UTF-8 无 BOM + LF');
}
