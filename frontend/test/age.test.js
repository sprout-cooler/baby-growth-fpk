import { test, describe } from 'node:test';
import assert from 'node:assert';
import { ageInMonths, formatAge, daysSince } from '../src/utils/age.js';

/** 月龄计算单元测试（宝宝成长曲线与里程碑提醒的核心依赖） */
describe('ageInMonths 月龄计算', () => {
  const at = (s) => new Date(s + 'T12:00:00');

  test('出生当天为 0 个月', () => {
    assert.strictEqual(ageInMonths('2025-03-15', at('2025-03-15')), 0);
  });

  test('生日前一天不足一个月', () => {
    assert.strictEqual(ageInMonths('2025-03-15', at('2025-04-14')), 0);
  });

  test('满月当天为 1 个月', () => {
    assert.strictEqual(ageInMonths('2025-03-15', at('2025-04-15')), 1);
  });

  test('周岁生日为 12 个月', () => {
    assert.strictEqual(ageInMonths('2025-03-15', at('2026-03-15')), 12);
    assert.strictEqual(ageInMonths('2025-03-15', at('2026-03-14')), 11);
  });

  test('跨多年计算（月末日期小于生日日期需减一）', () => {
    // 2024-01-20 → 2026-10-02：24 + 9 - 1 = 32
    assert.strictEqual(ageInMonths('2024-01-20', at('2026-10-02')), 32);
  });

  test('出生日期在未来时钳制为 0（防止负月龄）', () => {
    assert.strictEqual(ageInMonths('2030-01-01', at('2026-10-02')), 0);
  });

  test('月末与月初边界：1-31 出生在 2 月（无 31 日）按当月末计算', () => {
    // 1/31 出生，2/28：months = 1，at.getDate()(28) < b.getDate()(31) → 0
    assert.strictEqual(ageInMonths('2025-01-31', at('2025-02-28')), 0);
  });
});

describe('formatAge 月龄友好展示', () => {
  test('12 个月以内按月', () => {
    assert.strictEqual(formatAge(0), '0个月');
    assert.strictEqual(formatAge(6), '6个月');
    assert.strictEqual(formatAge(11), '11个月');
  });

  test('满周岁按岁，零头按月', () => {
    assert.strictEqual(formatAge(12), '1岁');
    assert.strictEqual(formatAge(15), '1岁3个月');
    assert.strictEqual(formatAge(24), '2岁');
    assert.strictEqual(formatAge(32), '2岁8个月');
  });
});

describe('daysSince 出生天数', () => {
  test('出生当天 0 天，次日 1 天', () => {
    assert.strictEqual(daysSince('2025-03-15', at('2025-03-15')), 0);
    assert.strictEqual(daysSince('2025-03-15', at('2025-03-16')), 1);
  });

  test('未来日期钳制为 0', () => {
    assert.strictEqual(daysSince('2030-01-01', at('2026-10-02')), 0);
  });
});

function at(s) {
  return new Date(s + 'T12:00:00');
}
