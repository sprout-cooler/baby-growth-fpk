<script setup>
import { computed } from 'vue';
import LineChart from '../svg/LineChart.vue';
import { formatAge } from '../../utils/age';

/**
 * 成长曲线：本人测量实线 + WHO 百分位虚线（P3/P15/P50/P85/P97）
 * props.metric: 'height' | 'weight'
 * props.records: [{ measure_date, height_cm, weight_kg }]
 * props.standard: who-standards.json[gender][metric] 数组
 * props.birthday: 计算月龄
 */
const props = defineProps({
  metric: { type: String, required: true },
  records: { type: Array, default: () => [] },
  standard: { type: Object, default: null },
  birthday: { type: String, default: '' },
});

const isHeight = computed(() => props.metric === 'height');

function monthsBetween(birthday, dateStr) {
  const b = new Date(birthday + 'T00:00:00');
  const d = new Date(dateStr + 'T00:00:00');
  let m = (d.getFullYear() - b.getFullYear()) * 12 + (d.getMonth() - b.getMonth());
  if (d.getDate() < b.getDate()) m--;
  return Math.max(m, 0);
}

const myPoints = computed(() =>
  props.records
    .map((r) => {
      const v = isHeight.value ? r.height_cm : r.weight_kg;
      if (v == null || !props.birthday) return null;
      return { x: monthsBetween(props.birthday, r.measure_date), y: v, date: r.measure_date };
    })
    .filter(Boolean)
    .sort((a, b) => a.x - b.x)
);

function pctSeries(p) {
  if (!props.standard) return [];
  return props.standard.map((row) => ({ x: row.month, y: row[p] }));
}

const PCTS = [
  { key: 'p97', label: 'P97', color: '#e8a2a2' },
  { key: 'p85', label: 'P85', color: '#f0c39a' },
  { key: 'p50', label: 'P50', color: '#b9a08c' },
  { key: 'p15', label: 'P15', color: '#f0c39a' },
  { key: 'p3', label: 'P3', color: '#e8a2a2' },
];

const series = computed(() => {
  const list = [];
  if (props.standard) {
    for (const p of PCTS) {
      list.push({ name: `标准 ${p.label}`, color: p.color, points: pctSeries(p.key), dashed: true, width: 1.6 });
    }
  }
  if (myPoints.value.length) {
    list.push({
      name: (isHeight.value ? '身高' : '体重') + '记录',
      color: '#ff9a62',
      points: myPoints.value,
      width: 3,
    });
  }
  return list;
});

const yBounds = computed(() => {
  const vals = series.value.flatMap((s) => s.points.map((p) => p.y));
  if (!vals.length) return {};
  let min = Math.min(...vals);
  let max = Math.max(...vals);
  const pad = (max - min) * 0.1 || 1;
  return { yMin: Math.floor((min - pad) * 10) / 10, yMax: Math.ceil((max + pad) * 10) / 10 };
});

const fmtX = (m) => (m >= 12 ? `${Math.floor(m / 12)}岁${m % 12 ? (m % 12) + '月' : ''}` : `${m}月`);
const fmtY = (v) => (isHeight.value ? `${v}cm` : `${v}kg`);

/** 当前所在百分位区间 */
const latestZone = computed(() => {
  if (!myPoints.value.length || !props.standard) return null;
  const last = myPoints.value[myPoints.value.length - 1];
  const row =
    props.standard.find((r) => r.month === last.x) ||
    [...props.standard].reverse().find((r) => r.month <= last.x);
  if (!row) return null;
  const v = last.y;
  if (v >= row.p97) return 'P97 以上';
  if (v >= row.p85) return 'P85 ~ P97';
  if (v >= row.p50) return 'P50 ~ P85';
  if (v >= row.p15) return 'P15 ~ P50';
  if (v >= row.p3) return 'P3 ~ P15';
  return 'P3 以下';
});
</script>

<template>
  <div class="growth-chart">
    <LineChart
      :series="series"
      :height="320"
      x-label="月龄 "
      :format-x="fmtX"
      :format-y="fmtY"
      v-bind="yBounds"
    />
    <p v-if="latestZone" class="zone">
      最近一次：{{ fmtY(myPoints[myPoints.length - 1].y) }}（{{ myPoints[myPoints.length - 1].date }}，{{ fmtX(myPoints[myPoints.length - 1].x) }}）位于标准曲线 <b>{{ latestZone }}</b>
    </p>
    <p class="disclaimer">百分位曲线基于 WHO 儿童生长标准简化整理，仅供家庭参考，发育评估请以儿童保健医生意见为准。</p>
  </div>
</template>

<style scoped>
.zone {
  margin-top: 10px;
  font-size: 13.5px;
  color: var(--text-secondary);
}
.zone b {
  color: var(--primary-dark);
}
.disclaimer {
  margin-top: 8px;
  font-size: 12px;
  color: var(--text-light);
}
</style>
