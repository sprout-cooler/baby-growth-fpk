<script setup>
import { computed } from 'vue';

/** 简单柱状图（成长报告月度统计用） */
const props = defineProps({
  /** [{ label, value }] */
  data: { type: Array, required: true },
  color: { type: String, default: '#ff9a62' },
  height: { type: Number, default: 180 },
});

const max = computed(() => Math.max(...props.data.map((d) => d.value), 1));
</script>

<template>
  <div class="bar-chart" :style="{ height: height + 'px' }">
    <div v-for="d in data" :key="d.label" class="bar-col">
      <div class="bar-wrap">
        <div
          class="bar"
          :style="{ height: (d.value / max) * 100 + '%', background: d.value ? color : '#f3e5d8' }"
          :title="`${d.label}: ${d.value}`"
        ></div>
        <span v-if="d.value" class="val">{{ d.value }}</span>
      </div>
      <span class="label">{{ d.label }}</span>
    </div>
  </div>
</template>

<style scoped>
.bar-chart {
  display: flex;
  align-items: stretch;
  gap: 4px;
}
.bar-col {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.bar-wrap {
  flex: 1;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  position: relative;
}
.bar {
  width: 70%;
  max-width: 34px;
  border-radius: 6px 6px 2px 2px;
  min-height: 2px;
  transition: height 0.3s;
}
.val {
  position: absolute;
  top: -16px;
  font-size: 11px;
  color: var(--text-secondary);
}
.label {
  text-align: center;
  font-size: 11px;
  color: var(--text-light);
  margin-top: 4px;
}
</style>
