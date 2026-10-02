import { test, describe } from 'node:test';
import assert from 'node:assert';
import { formatDate, monthLabel, formatDateTime, fileSize, formatDuration } from '../src/utils/format.js';

/** 日期与文本格式化单元测试 */
describe('formatDate / formatDateTime', () => {
  test('截取日期部分', () => {
    assert.strictEqual(formatDate('2025-03-15T10:30:00'), '2025-03-15');
    assert.strictEqual(formatDate('2025-03-15'), '2025-03-15');
    assert.strictEqual(formatDate(''), '');
    assert.strictEqual(formatDate(null), '');
  });

  test('格式化日期时间（去掉秒）', () => {
    assert.strictEqual(formatDateTime('2025-03-15T10:30:45'), '2025-03-15 10:30');
    assert.strictEqual(formatDateTime(''), '');
  });
});

describe('monthLabel 月份分组标题', () => {
  test('YYYY-MM-DD → YYYY年M月（无前导零）', () => {
    assert.strictEqual(monthLabel('2025-03-15'), '2025年3月');
    assert.strictEqual(monthLabel('2025-11-01'), '2025年11月');
    assert.strictEqual(monthLabel(''), '');
  });
});

describe('fileSize 人类可读文件大小', () => {
  test('字节 / KB / MB', () => {
    assert.strictEqual(fileSize(0), '0 B');
    assert.strictEqual(fileSize(512), '512 B');
    assert.strictEqual(fileSize(1024), '1.0 KB');
    assert.strictEqual(fileSize(1536), '1.5 KB');
    assert.strictEqual(fileSize(1048576), '1.0 MB');
    assert.strictEqual(fileSize(5 * 1024 * 1024), '5.0 MB');
  });
});

describe('formatDuration 秒 → mm:ss', () => {
  test('分钟与秒补零', () => {
    assert.strictEqual(formatDuration(0), '00:00');
    assert.strictEqual(formatDuration(5), '00:05');
    assert.strictEqual(formatDuration(65), '01:05');
    assert.strictEqual(formatDuration(600), '10:00');
    assert.strictEqual(formatDuration(undefined), '00:00');
  });
});
