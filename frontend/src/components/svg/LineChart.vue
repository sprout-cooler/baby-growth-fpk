<script setup>
import { computed, ref } from 'vue';

/**
 * 通用 SVG 折线图基元
 * series: [{ name, color, points: [{x, y}], dashed?, width? }]
 * x/y 数值范围自动或手动指定；hover tooltip 显示最近点
 */
const props = defineProps({
  series: { type: Array, required: true },
  height: { type: Number, default: 300 },
  xLabel: { type: String, default: '' },
  yLabel: { type: String, default: '' },
  xMin: { type: Number, default: null },
  xMax: { type: Number, default: null },
  yMin: { type: Number, default: null },
  yMax: { type: Number, default: null },
  formatX: { type: Function, default: (v) => v },
  formatY: { type: Function, default: (v) => v },
  xTicks: { type: Number, default: 6 },
  yTicks: { type: Number, default: 5 },
});

const W = 760;
const H = computed(() => props.height);
const PAD = { l: 52, r: 14, t: 14, b: 30 };

const bounds = computed(() => {
  let xs = [];
  let ys = [];
  for (const s of props.series) for (const p of s.points) {
    xs.push(p.x);
    ys.push(p.y);
  }
  if (!xs.length) return { x0: 0, x1: 1, y0: 0, y1: 1 };
  return {
    x0: props.xMin ?? Math.min(...xs),
    x1: props.xMax ?? Math.max(...xs),
    y0: props.yMin ?? Math.min(...ys),
    y1: props.yMax ?? Math.max(...ys),
  };
});

function sx(v) {
  const { x0, x1 } = bounds.value;
  if (x1 === x0) return PAD.l + (W - PAD.l - PAD.r) / 2;
  return PAD.l + ((v - x0) / (x1 - x0)) * (W - PAD.l - PAD.r);
}
function sy(v) {
  const { y0, y1 } = bounds.value;
  if (y1 === y0) return H.value / 2;
  return PAD.t + (1 - (v - y0) / (y1 - y0)) * (H.value - PAD.t - PAD.b);
}

const xTickVals = computed(() => {
  const { x0, x1 } = bounds.value;
  const n = props.xTicks;
  return Array.from({ length: n + 1 }, (_, i) => x0 + ((x1 - x0) * i) / n);
});
const yTickVals = computed(() => {
  const { y0, y1 } = bounds.value;
  const n = props.yTicks;
  return Array.from({ length: n + 1 }, (_, i) => y0 + ((y1 - y0) * i) / n);
});

function pathOf(points) {
  return points.map((p, i) => `${i ? 'L' : 'M'}${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
}

/* hover：找最近点 */
const hover = ref(null);
const svgEl = ref(null);

function onMove(e) {
  const rect = svgEl.value.getBoundingClientRect();
  const mx = ((e.clientX - rect.left) / rect.width) * W;
  let best = null;
  let bestDist = Infinity;
  for (const s of props.series) {
    for (const p of s.points) {
      const d = Math.abs(sx(p.x) - mx);
      if (d < bestDist) {
        bestDist = d;
        best = { x: p.x, y: p.y, series: s.name, color: s.color };
      }
    }
  }
  hover.value = bestDist < 30 ? best : null;
}

const tipStyle = computed(() => {
  if (!hover.value) return {};
  const x = Math.min(Math.max(sx(hover.value.x), PAD.l + 60), W - PAD.r - 60);
  return { left: (x / W) * 100 + '%', top: (sy(hover.value.y) / H.value) * 100 + '%' };
});
</script>

<template>
  <div class="line-chart">
    <svg ref="svgEl" :viewBox="`0 0 ${W} ${H}`" @mousemove="onMove" @mouseleave="hover = null">
      <!-- 网格 -->
      <g v-for="t in yTickVals" :key="'gy' + t">
        <line :x1="PAD.l" :x2="W - PAD.r" :y1="sy(t)" :y2="sy(t)" stroke="#f3e5d8" stroke-width="1" />
        <text :x="PAD.l - 6" :y="sy(t) + 4" text-anchor="end" class="tick">{{ formatY(Math.round(t * 10) / 10) }}</text>
      </g>
      <g v-for="t in xTickVals" :key="'gx' + t">
        <text :x="sx(t)" :y="H - 10" text-anchor="middle" class="tick">{{ formatX(Math.round(t * 10) / 10) }}</text>
      </g>

      <!-- 折线 -->
      <template v-for="s in series" :key="s.name">
        <path
          v-if="s.points.length"
          :d="pathOf(s.points)"
          fill="none"
          :stroke="s.color"
          :stroke-width="s.width || 2.5"
          :stroke-dasharray="s.dashed ? '6 5' : ''"
          stroke-linecap="round"
          stroke-linejoin="round"
        />
        <circle v-for="p in s.points" :key="s.name + p.x" :cx="sx(p.x)" :cy="sy(p.y)" :r="s.dashed ? 0 : 3.5" :fill="s.color" />
      </template>

      <!-- hover 点 -->
      <g v-if="hover">
        <line :x1="sx(hover.x)" :x2="sx(hover.x)" :y1="PAD.t" :y2="H - PAD.b" stroke="#e0c4ae" stroke-dasharray="3 3" />
        <circle :cx="sx(hover.x)" :cy="sy(hover.y)" r="5.5" :fill="hover.color" stroke="#fff" stroke-width="2" />
      </g>
    </svg>

    <div v-if="hover" class="tooltip" :style="tipStyle">
      <b>{{ hover.series }}</b><br />
      {{ xLabel }}{{ formatX(hover.x) }} · {{ formatY(hover.y) }}
    </div>

    <div v-if="series.length" class="legend">
      <span v-for="s in series" :key="s.name" class="legend-item">
        <i :style="{ background: s.color }" :class="{ dash: s.dashed }"></i>{{ s.name }}
      </span>
    </div>
  </div>
</template>

<style scoped>
.line-chart {
  position: relative;
  width: 100%;
}
svg {
  width: 100%;
  display: block;
}
.tick {
  font-size: 11px;
  fill: var(--text-light);
}
.tooltip {
  position: absolute;
  transform: translate(-50%, -130%);
  background: rgba(74, 59, 50, 0.92);
  color: #fff;
  padding: 6px 10px;
  border-radius: 8px;
  font-size: 12px;
  pointer-events: none;
  white-space: nowrap;
  z-index: 5;
}
.legend {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  justify-content: center;
  margin-top: 6px;
  font-size: 12px;
  color: var(--text-secondary);
}
.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}
.legend-item i {
  width: 16px;
  height: 3px;
  border-radius: 2px;
  display: inline-block;
}
.legend-item i.dash {
  background-image: linear-gradient(90deg, currentColor 55%, transparent 45%);
  background-size: 8px 100%;
}
</style>
