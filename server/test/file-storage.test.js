const { test, describe } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { mkTestDir, rmTestDir } = require('./helper');

/** 文件存储服务单元测试：路径穿越防护、uuid 文件名、读写删 */
const storage = require('../src/services/file-storage');
const TMP = mkTestDir('storage');

test.after(() => {
  rmTestDir(TMP);
});

describe('safePath 路径穿越防护', () => {
  const BASE = path.resolve('/data/photos');

  test('合法文件名返回目录内路径', () => {
    const p = storage.safePath(BASE, 'p_abc.jpg');
    assert.ok(p, '应返回路径');
    assert.ok(p.includes('p_abc.jpg'));
    assert.ok(p.startsWith(BASE));
  });

  test('任何穿越输入都不逃出基础目录', () => {
    // basename 剥离策略：目录成分全部剥掉，只保留文件名（结果安全落在 base 内）
    for (const evil of ['../../etc/passwd', '..\\..\\windows\\system32', '/etc/passwd', 'sub/dir/b.jpg', 'C:\\Windows\\evil.dll']) {
      const p = storage.safePath(BASE, evil);
      if (p !== null) {
        assert.ok(p.startsWith(BASE + path.sep), `${evil} 解析结果必须在 base 内，实际 ${p}`);
      }
    }
  });

  test('拒绝空文件名', () => {
    assert.strictEqual(storage.safePath(BASE, ''), null);
    assert.strictEqual(storage.safePath(BASE, null), null);
    assert.strictEqual(storage.safePath(BASE, '..'), null);
    assert.strictEqual(storage.safePath(BASE, '.'), null);
  });
});

describe('makeFilename uuid 文件名', () => {
  test('保留扩展名并带前缀', () => {
    const name = storage.makeFilename('photo.JPG', 'p_');
    assert.ok(name.startsWith('p_'));
    assert.ok(name.endsWith('.jpg'), '扩展名应转为小写');
    assert.ok(!name.includes('photo'), '不应保留原名');
  });

  test('无扩展名时回退 .bin', () => {
    const name = storage.makeFilename('noext');
    assert.ok(name.endsWith('.bin'));
  });
});

describe('写入/读取/删除', () => {
  test('写读删闭环', () => {
    const filename = storage.writeFile(TMP, Buffer.from('hello-baby-growth'), 'test.txt', 't_');
    const f = storage.readFile(TMP, filename);
    assert.ok(f, '文件应可读');
    assert.strictEqual(fs.readFileSync(f.full, 'utf8'), 'hello-baby-growth');

    storage.removeFile(TMP, filename);
    assert.strictEqual(storage.readFile(TMP, filename), null);
  });

  test('删除不存在的文件不抛错', () => {
    storage.removeFile(TMP, 'not-exist.jpg');
    storage.removeFile(TMP, '');
    assert.ok(true);
  });

  test('readFile 拒绝穿越文件名', () => {
    assert.strictEqual(storage.readFile(TMP, '../outside.txt'), null);
  });
});

describe('目录统计', () => {
  test('dirSize / dirCount', () => {
    const dir = path.join(TMP, 'stats');
    fs.mkdirSync(dir);
    fs.writeFileSync(path.join(dir, 'a.txt'), '12345');
    fs.writeFileSync(path.join(dir, 'b.txt'), '123');
    assert.strictEqual(storage.dirCount(dir), 2);
    assert.strictEqual(storage.dirSize(dir), 8);
    assert.strictEqual(storage.dirCount(path.join(TMP, 'no-such-dir')), 0);
  });
});
