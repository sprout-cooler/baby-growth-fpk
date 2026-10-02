/** 测试辅助：在项目内创建临时目录（.devdata 已被 gitignore），避免依赖系统 Temp */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..', '..', '.devdata', 'test-tmp');

function mkTestDir(prefix) {
  const dir = path.join(ROOT, `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  fs.mkdirSync(dir, { recursive: true });
  return dir;
}

function rmTestDir(dir) {
  if (dir && dir.startsWith(ROOT) && fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

module.exports = { mkTestDir, rmTestDir, TEST_ROOT: ROOT };
