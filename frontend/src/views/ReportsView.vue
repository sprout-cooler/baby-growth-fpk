<script setup>
import { ref, watch, computed } from 'vue';
import { useChildrenStore } from '../stores/children';
import { get } from '../api';
import EmptyState from '../components/common/EmptyState.vue';
import BarChart from '../components/svg/BarChart.vue';
import { ageInMonths, formatAge } from '../utils/age';

const store = useChildrenStore();
const year = ref(new Date().getFullYear());
const report = ref(null);
const loading = ref(false);

const years = computed(() => {
  const list = [];
  const now = new Date().getFullYear();
  for (let y = now; y >= now - 6; y--) list.push(y);
  return list;
});

async function load() {
  if (!store.currentId) return;
  loading.value = true;
  try {
    const res = await get(`/api/reports?childId=${store.currentId}&year=${year.value}`);
    report.value = res.data;
  } finally {
    loading.value = false;
  }
}

watch(() => [store.currentId, year.value], load, { immediate: true });

const ageAtYearEnd = computed(() => {
  if (!store.current || !report.value) return '';
  return formatAge(ageInMonths(store.current.birthday, new Date(`${year.value}-12-31`)));
});

function printReport() {
  window.print();
}
</script>

<template>
  <div class="page">
    <div v-if="store.loaded && !store.hasChildren">
      <EmptyState icon="👶" text="还没有宝宝档案" hint="先在「设置」中创建宝宝档案">
        <router-link to="/settings"><button class="btn btn-primary" style="margin-top: 14px">去创建</button></router-link>
      </EmptyState>
    </div>

    <template v-else-if="store.current">
      <div class="head-row no-print">
        <div>
          <h1 class="page-title">成长报告</h1>
          <p class="page-sub">年度成长总结，可打印保存</p>
        </div>
        <div class="head-actions">
          <select v-model="year" class="year-select">
            <option v-for="y in years" :key="y" :value="y">{{ y }} 年</option>
          </select>
          <button class="btn btn-primary" @click="printReport">🖨️ 打印 / 导出 PDF</button>
        </div>
      </div>

      <div v-if="report" class="report">
        <!-- 封面头部 -->
        <div class="card report-head">
          <h2>🌟 {{ report.child.name }} 的 {{ report.year }} 年度成长报告</h2>
          <p>出生日期：{{ report.child.birthday }} · 报告期末 {{ ageAtYearEnd }}</p>
        </div>

        <!-- 汇总 -->
        <div class="stat-grid">
          <div class="card stat-card">
            <b>{{ report.summary.eventTotal }}</b>
            <span>条成长记录</span>
          </div>
          <div class="card stat-card">
            <b>{{ report.summary.photoTotal }}</b>
            <span>张照片</span>
          </div>
          <div class="card stat-card">
            <b>{{ report.growth.heightDelta != null ? (report.growth.heightDelta > 0 ? '+' : '') + report.growth.heightDelta + ' cm' : '—' }}</b>
            <span>身高变化</span>
          </div>
          <div class="card stat-card">
            <b>{{ report.growth.weightDelta != null ? (report.growth.weightDelta > 0 ? '+' : '') + report.growth.weightDelta + ' kg' : '—' }}</b>
            <span>体重变化</span>
          </div>
        </div>

        <!-- 月度记录 -->
        <div class="card">
          <h3>📚 每月记录数</h3>
          <BarChart :data="report.monthEvents.map((m) => ({ label: m.month + '月', value: m.count }))" />
        </div>

        <div class="card">
          <h3>📷 每月照片数</h3>
          <BarChart :data="report.monthPhotos.map((m) => ({ label: m.month + '月', value: m.count }))" color="#8fc7c2" />
        </div>

        <!-- 里程碑 -->
        <div class="card">
          <h3>⭐ 今年达成的里程碑（{{ report.milestones.length }}）</h3>
          <p v-if="!report.milestones.length" class="muted">今年还没有达成新的里程碑</p>
          <ul v-else class="ms-list">
            <li v-for="m in report.milestones" :key="m.milestone_key + m.done_date">
              <span class="ms-date">{{ m.done_date }}</span> {{ m.note || m.milestone_key }}
            </li>
          </ul>
        </div>

        <!-- 分类统计 -->
        <div class="card">
          <h3>🏷️ 记录分类</h3>
          <p v-if="!report.byCategory.length" class="muted">暂无记录</p>
          <div v-else class="cat-row">
            <span v-for="c in report.byCategory" :key="c.category" class="pill">
              {{ c.category }} · {{ c.count }}
            </span>
          </div>
        </div>

        <p class="print-foot">— 宝宝成长记 · 数据保存在本地 NAS —</p>
      </div>
    </template>
  </div>
</template>

<style scoped>
.head-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  flex-wrap: wrap;
  gap: 10px;
  margin-bottom: 12px;
}
.head-actions {
  display: flex;
  gap: 10px;
  align-items: center;
}
.year-select {
  padding: 8px 12px;
  border: 1.5px solid var(--border);
  border-radius: var(--radius-sm);
  background: #fff;
}
.report-head h2 {
  font-size: 19px;
  margin-bottom: 4px;
}
.report-head p {
  color: var(--text-secondary);
  font-size: 13px;
}
.report {
  display: flex;
  flex-direction: column;
  gap: 14px;
}
.report h3 {
  font-size: 15px;
  margin-bottom: 12px;
}
.stat-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  gap: 12px;
}
.stat-card {
  text-align: center;
  padding: 16px 10px;
}
.stat-card b {
  display: block;
  font-size: 24px;
  color: var(--primary-dark);
}
.stat-card span {
  font-size: 12.5px;
  color: var(--text-secondary);
}
.muted {
  color: var(--text-light);
  font-size: 13px;
}
.ms-list {
  list-style: none;
}
.ms-list li {
  padding: 7px 0;
  border-bottom: 1px dashed var(--border);
  font-size: 13.5px;
}
.ms-date {
  color: var(--primary-dark);
  margin-right: 8px;
  font-size: 12.5px;
}
.cat-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.print-foot {
  text-align: center;
  color: var(--text-light);
  font-size: 12px;
  padding: 8px 0 20px;
}
</style>
