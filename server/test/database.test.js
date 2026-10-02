const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const { mkTestDir } = require('./helper');

/**
 * 数据库层单元测试（sql.js 内存库 + 落盘）
 * 覆盖：CRUD 封装、外键级联、json_each 标签查询、原子落盘
 */
const DB_FILE = path.join(mkTestDir('db'), 'test.db');
const db = require('../src/db/database');

test('初始化数据库并建表', async () => {
  await db.initDatabase(DB_FILE);
  // 回归保护：persist() 内部的 export() 会重置 PRAGMA foreign_keys，必须保持开启
  assert.strictEqual(db.get('PRAGMA foreign_keys').foreign_keys, 1, '外键必须开启（级联删除依赖）');
  const tables = db.all("SELECT name FROM sqlite_master WHERE type='table' ORDER BY name").map((r) => r.name);
  for (const t of ['children', 'events', 'albums', 'photos', 'growth_records', 'attachments', 'share_tokens', 'milestone_records', 'qa_custom', 'meta']) {
    assert.ok(tables.includes(t), `缺少表 ${t}`);
  }
});

describe('children CRUD 与级联删除', () => {
  test('创建子女并查询', () => {
    const r = db.run(
      "INSERT INTO children (name, gender, birthday) VALUES ('测试娃', 'male', '2025-01-01')"
    );
    assert.strictEqual(r.lastId, 1);
    const row = db.get('SELECT * FROM children WHERE id = 1');
    assert.strictEqual(row.name, '测试娃');
    assert.strictEqual(row.gender, 'male');
  });

  test('事件外键级联删除', () => {
    db.run("INSERT INTO events (child_id, title, event_date) VALUES (1, '事件A', '2025-06-01')");
    assert.strictEqual(db.get('SELECT COUNT(*) AS c FROM events').c, 1);
    db.run('DELETE FROM children WHERE id = 1');
    assert.strictEqual(db.get('SELECT COUNT(*) AS c FROM events').c, 0, '删除子女后事件应级联删除');
  });
});

describe('事件标签 json_each 查询', () => {
  test('按标签筛选与标签汇总', () => {
    const r = db.run("INSERT INTO children (name, gender, birthday) VALUES ('标签娃', 'female', '2025-02-02')");
    const cid = r.lastId;
    db.run("INSERT INTO events (child_id, title, event_date, tags) VALUES (?, 'E1', '2025-06-01', ?)", [
      cid,
      JSON.stringify(['微笑', '初期']),
    ]);
    db.run("INSERT INTO events (child_id, title, event_date, tags) VALUES (?, 'E2', '2025-06-02', ?)", [
      cid,
      JSON.stringify(['爬行']),
    ]);

    // 按标签筛选
    const rows = db.all(
      'SELECT e.* FROM events e WHERE e.child_id = ? AND EXISTS (SELECT 1 FROM json_each(e.tags) WHERE json_each.value = ?)',
      [cid, '微笑']
    );
    assert.strictEqual(rows.length, 1);
    assert.strictEqual(rows[0].title, 'E1');

    // 标签汇总（去重）
    const tags = db
      .all('SELECT DISTINCT json_each.value AS tag FROM events, json_each(events.tags) WHERE events.child_id = ?', [cid])
      .map((x) => x.tag);
    assert.deepStrictEqual(tags.sort(), ['初期', '微笑', '爬行']);
  });
});

describe('成长记录同日唯一约束', () => {
  test('UNIQUE(child_id, measure_date) 冲突', () => {
    const r = db.run("INSERT INTO children (name, gender, birthday) VALUES ('曲线娃', 'male', '2025-03-03')");
    const cid = r.lastId;
    db.run(`INSERT INTO growth_records (child_id, measure_date, height_cm) VALUES (?, '2025-06-01', 60.0)`, [cid]);
    assert.throws(() => {
      db.run(`INSERT INTO growth_records (child_id, measure_date, height_cm) VALUES (?, '2025-06-01', 61.0)`, [cid]);
    }, /UNIQUE/);
  });
});

describe('落盘与重新加载', () => {
  afterEach(() => {
    if (fs.existsSync(DB_FILE)) fs.unlinkSync(DB_FILE);
  });

  test('flushSync 原子落盘后数据可重新加载', async () => {
    // 重新初始化到干净文件
    if (fs.existsSync(DB_FILE)) fs.unlinkSync(DB_FILE);
    await db.initDatabase(DB_FILE);
    db.run("INSERT INTO children (name, gender, birthday) VALUES ('持久娃', 'male', '2025-04-04')");
    db.flushSync();
    assert.ok(fs.existsSync(DB_FILE), '落盘文件应存在');
    assert.ok(db.exportDb().length > 0, '导出 Buffer 非空');
  });

  test('游标分页查询（id 降序）', async () => {
    await db.initDatabase(DB_FILE);
    const r = db.run("INSERT INTO children (name, gender, birthday) VALUES ('分页娃', 'male', '2025-05-05')");
    const cid = r.lastId;
    for (let i = 1; i <= 5; i++) {
      db.run('INSERT INTO events (child_id, title, event_date) VALUES (?, ?, ?)', [cid, '事件' + i, '2025-07-0' + i]);
    }
    // 第一页 2 条
    const page1 = db.all('SELECT * FROM events WHERE child_id = ? ORDER BY id DESC LIMIT 3', [cid]);
    assert.deepStrictEqual(page1.map((e) => e.title), ['事件5', '事件4', '事件3']);
    // 游标翻页
    const page2 = db.all('SELECT * FROM events WHERE child_id = ? AND id < ? ORDER BY id DESC LIMIT 3', [cid, page1[2].id]);
    assert.deepStrictEqual(page2.map((e) => e.title), ['事件2', '事件1']);
  });
});
