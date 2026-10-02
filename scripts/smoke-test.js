/** API 冒烟测试：覆盖全部核心接口。用法：node scripts/smoke-test.js */
const BASE = process.env.BASE || 'http://localhost:5001';
const SHARE = process.env.SHARE || 'http://localhost:9602';

let pass = 0;
let failCount = 0;

async function req(method, path, body, base = BASE) {
  const res = await fetch(base + path, {
    method,
    headers: body && !(body instanceof FormData) ? { 'Content-Type': 'application/json' } : undefined,
    body: body instanceof FormData ? body : body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch (e) {
    /* 文件流等 */
  }
  return { status: res.status, json, text };
}

function check(name, cond, detail = '') {
  if (cond) {
    pass++;
    console.log(`  ✅ ${name}`);
  } else {
    failCount++;
    console.log(`  ❌ ${name}  ${detail}`);
  }
}

async function main() {
  console.log('=== 宝宝成长记 API 冒烟测试 ===\n');

  // health
  let r = await req('GET', '/api/health');
  check('health', r.status === 200 && r.json.code === 0);

  // 前端页面
  r = await req('GET', '/app/baby-growth/');
  check('SPA 页面（网关前缀）', r.status === 200 && r.text.includes('<div id="app">'));

  // ===== 子女 =====
  r = await req('POST', '/api/children', {
    name: '小橙子',
    gender: 'male',
    birthday: '2025-03-15',
    blood_type: 'A',
    height_baseline: '50.2',
    weight_baseline: '3.4',
  });
  check('创建子女', r.status === 200 && r.json.data.id === 1, JSON.stringify(r.json));
  r = await req('POST', '/api/children', {
    name: '小柠檬',
    gender: 'female',
    birthday: '2024-01-20',
  });
  check('创建第二个子女', r.status === 200 && r.json.data.id === 2);
  r = await req('GET', '/api/children');
  check('子女列表（含统计）', r.json.data.length === 2 && 'event_count' in r.json.data[0]);

  // ===== 事件 =====
  r = await req('POST', '/api/events', {
    childId: 1,
    title: '第一次微笑',
    content: '今天对小橙子说话时他咧开嘴笑了',
    eventDate: '2025-05-01',
    category: 'first_time',
    tags: ['微笑', '初期'],
  });
  check('创建事件', r.status === 200 && r.json.data.id > 0);
  const ev1 = r.json.data;
  r = await req('POST', '/api/events', {
    childId: 1,
    title: '体检：身长62cm',
    eventDate: '2025-09-15',
    category: 'health',
  });
  const ev2 = r.json.data;
  check('创建事件2', r.status === 200);
  r = await req('POST', '/api/events', {
    childId: 2,
    title: '妹妹的第一天',
    eventDate: '2024-01-20',
    category: 'growth',
  });
  check('创建子女2的事件', r.status === 200);

  r = await req('GET', '/api/events?childId=1');
  check(
    '事件列表（childId 过滤+游标结构）',
    r.json.data.items.length === 2 && r.json.data.items[0].id === ev2.id && 'nextCursor' in r.json.data
  );
  r = await req('GET', '/api/events?childId=1&category=first_time');
  check('事件按分类筛选', r.json.data.items.length === 1);
  r = await req('GET', '/api/events?childId=1&keyword=微笑');
  check('事件关键词搜索', r.json.data.items.length === 1);
  r = await req('GET', '/api/events?childId=1&tag=初期');
  check('事件按标签筛选（json_each）', r.json.data.items.length === 1);
  r = await req('GET', '/api/events/meta/tags?childId=1');
  check('标签汇总', r.json.data.includes('微笑') && r.json.data.includes('初期'));
  r = await req('PUT', `/api/events/${ev1.id}`, { content: '更新后的内容' });
  check('更新事件', r.json.data.content === '更新后的内容');

  // ===== 成长记录 =====
  r = await req('POST', '/api/growth/records', {
    childId: 1,
    measureDate: '2025-03-15',
    heightCm: 50.2,
    weightKg: 3.4,
  });
  check('创建成长记录', r.status === 200);
  r = await req('POST', '/api/growth/records', {
    childId: 1,
    measureDate: '2025-03-15',
    heightCm: 50.5,
  });
  check('同日 upsert', r.json.data.height_cm === 50.5 && r.json.data.weight_kg === 3.4);
  r = await req('POST', '/api/growth/records', {
    childId: 1,
    measureDate: '2025-09-15',
    heightCm: 62.0,
    weightKg: 6.8,
  });
  check('第二条成长记录', r.status === 200);
  r = await req('GET', '/api/growth/records?childId=1');
  check('成长记录列表', r.json.data.length === 2);

  // ===== 里程碑 =====
  r = await req('GET', '/api/milestones?childId=1');
  const ms = r.json.data;
  check('里程碑看板', r.status === 200 && ms.items.length > 20 && typeof ms.ageMonths === 'number');
  const target = ms.items.find((i) => !i.done && i.month <= ms.ageMonths);
  if (target) {
    r = await req('PUT', `/api/milestones/${target.key}/status?childId=1`, {
      done: true,
      doneDate: '2025-06-01',
    });
    check('勾选里程碑完成', r.json.data.done === true);
    r = await req('GET', '/api/milestones?childId=1');
    check('完成状态生效', r.json.data.items.find((i) => i.key === target.key).done === true);
    r = await req('PUT', `/api/milestones/${target.key}/status?childId=1`, { done: false });
    check('取消完成', r.json.data.done === false);
  }

  // ===== 模板 & 知识库 =====
  r = await req('GET', '/api/story-templates');
  check('故事模板', r.json.data.items.length >= 12);
  r = await req('GET', '/api/qa');
  check('知识库（内置）', r.json.data.items.length >= 40);
  r = await req('GET', '/api/qa?ageRange=0-3');
  check('知识库按阶段筛选', r.json.data.items.every((i) => i.ageRange === '0-3'));
  r = await req('GET', '/api/qa?keyword=发热');
  check('知识库搜索', r.json.data.items.length >= 1);
  r = await req('POST', '/api/qa', { ageRange: 'common', question: '测试问题', answer: '测试答案' });
  check('添加自定义问答', r.json.data.id > 0);
  r = await req('DELETE', `/api/qa/${r.json.data.id}`);
  check('删除自定义问答', r.status === 200);

  // ===== 报告 =====
  r = await req('GET', '/api/reports?childId=1&year=2025');
  const rep = r.json.data;
  check(
    '年度报告聚合',
    rep.summary.eventTotal === 2 && rep.summary.photoTotal === 0 && rep.growth.heightDelta === 11.5,
    JSON.stringify(rep.summary) + JSON.stringify(rep.growth)
  );
  check('报告月度序列', rep.monthEvents.length === 12 && rep.monthEvents[4].count === 1);

  // ===== 分享 =====
  r = await req('POST', '/api/shares', { childId: 1, note: '给奶奶看' });
  const share = r.json.data;
  check('创建分享 token', share.token && share.token.length >= 32);
  r = await req('GET', `/api/share/${share.token}/info`, null, SHARE);
  check('分享侧 info（无登录）', r.status === 200 && r.json.data.child.name === '小橙子');
  r = await req('GET', `/api/share/${share.token}/events`, null, SHARE);
  check('分享侧时间轴（只含该子女）', r.json.data.items.length === 2);
  r = await req('GET', `/api/share/badtoken/info`, null, SHARE);
  check('无效 token 被拒', r.status === 404);
  r = await req('GET', '/api/children', null, SHARE);
  check('分享端口无法访问写 API', r.status === 404);
  r = await req('PUT', `/api/shares/${share.id}`, { revoked: true });
  check('撤销分享', r.json.data.revoked === 1);
  r = await req('GET', `/api/share/${share.token}/info`, null, SHARE);
  check('撤销后访问被拒', r.status === 403);

  // ===== 备份 =====
  r = await req('GET', '/api/backup/info');
  check('备份信息', r.json.data.counts.children === 2);
  r = await fetch(BASE + '/api/backup/export');
  const zipBuf = Buffer.from(await r.arrayBuffer());
  check('导出备份 zip', r.status === 200 && zipBuf.length > 1000 && zipBuf[0] === 0x50);

  // ===== 404 & 校验 =====
  r = await req('GET', '/api/nonexistent');
  check('API 404', r.status === 404);
  r = await req('POST', '/api/events', { childId: 1, title: '缺日期' });
  check('参数校验（缺日期 400）', r.status === 400);

  console.log(`\n=== 结果：${pass} 通过，${failCount} 失败 ===`);
  process.exit(failCount ? 1 : 0);
}

main().catch((e) => {
  console.error('测试执行失败:', e);
  process.exit(1);
});
