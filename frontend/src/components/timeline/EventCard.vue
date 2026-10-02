<script setup>
import { computed } from 'vue';
import { mediaUrl } from '../../api';
import LazyImage from '../common/LazyImage.vue';
import { formatDate, formatDateTime } from '../../utils/format';
import { useChildrenStore } from '../../stores/children';
import { ageInMonths, formatAge } from '../../utils/age';

const props = defineProps({
  event: { type: Object, required: true },
});
const emit = defineEmits(['edit', 'delete']);

const store = useChildrenStore();

const CATEGORY_META = {
  growth: { label: '成长', icon: '🌱', bg: '#e8f5e4', color: '#4d8f45' },
  health: { label: '健康', icon: '💊', bg: '#e3f2f0', color: '#3d8b85' },
  first_time: { label: '第一次', icon: '🌟', bg: '#fff3d6', color: '#c08a1e' },
  travel: { label: '旅行', icon: '🧳', bg: '#e8ecf9', color: '#556bc4' },
  funny: { label: '趣事', icon: '😄', bg: '#fdeef7', color: '#c14f96' },
  other: { label: '其他', icon: '📌', bg: '#f3efe9', color: '#8d7f70' },
};

const cat = computed(() => CATEGORY_META[props.event.category] || CATEGORY_META.other);

const ageText = computed(() => {
  const child = store.children.find((c) => c.id === props.event.child_id);
  if (!child) return '';
  const months = ageInMonths(child.birthday, new Date(props.event.event_date + 'T00:00:00'));
  return formatAge(months);
});
</script>

<template>
  <article class="event-card">
    <div class="card-main">
      <div class="head">
        <span class="cat-badge" :style="{ background: cat.bg, color: cat.color }">
          {{ cat.icon }} {{ cat.label }}
        </span>
        <h3 class="title">{{ event.title }}</h3>
      </div>

      <div class="meta">
        <span>📅 {{ formatDate(event.event_date) }}</span>
        <span v-if="ageText">🎂 {{ ageText }}</span>
        <span class="tag" v-for="t in event.tags" :key="t">#{{ t }}</span>
      </div>

      <p v-if="event.content" class="content">{{ event.content }}</p>

      <!-- 照片九宫格 -->
      <div v-if="event.photos && event.photos.length" class="photo-grid" :class="'n' + Math.min(event.photos.length, 9)">
        <div v-for="p in event.photos.slice(0, 9)" :key="p.id" class="photo-cell">
          <LazyImage :src="`/api/photos/file/${p.id}/thumb`" :alt="event.title" />
        </div>
      </div>

      <!-- 录音 -->
      <div v-if="event.attachments && event.attachments.length" class="audios">
        <div v-for="a in event.attachments" :key="a.id" class="audio-row">
          <span class="a-icon">🎙️</span>
          <audio controls preload="none" :src="mediaUrl(`/api/attachments/${a.id}/file`)"></audio>
        </div>
      </div>

      <div class="foot">
        <span class="time">{{ formatDateTime(event.created_at) }}</span>
        <span class="actions no-print">
          <button class="act" @click="emit('edit')">编辑</button>
          <button class="act del" @click="emit('delete')">删除</button>
        </span>
      </div>
    </div>
  </article>
</template>

<style scoped>
.event-card {
  position: relative;
  background: #fff;
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  margin: 0 0 14px 14px;
  padding: 14px 16px;
  overflow: hidden;
}
/* 时间轴节点 */
.event-card::before {
  content: '';
  position: absolute;
  left: -14px;
  top: 22px;
  width: 9px;
  height: 9px;
  margin-left: -3.5px;
  border-radius: 50%;
  background: var(--primary);
  box-shadow: 0 0 0 3px var(--pink-soft);
}
.head {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.cat-badge {
  font-size: 12px;
  padding: 2px 9px;
  border-radius: 999px;
  flex-shrink: 0;
}
.title {
  font-size: 16px;
  font-weight: 600;
}
.meta {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  color: var(--text-secondary);
  font-size: 12.5px;
  margin: 7px 0 2px;
}
.meta .tag {
  color: var(--primary-dark);
  background: var(--bg-soft);
  padding: 0 8px;
  border-radius: 999px;
}
.content {
  margin-top: 8px;
  white-space: pre-wrap;
  word-break: break-word;
}
.photo-grid {
  display: grid;
  gap: 5px;
  margin-top: 10px;
}
.photo-grid.n1 {
  grid-template-columns: 1fr;
  max-width: 320px;
}
.photo-grid.n2,
.photo-grid.n4 {
  grid-template-columns: 1fr 1fr;
  max-width: 420px;
}
.photo-grid.n3,
.photo-grid.n5,
.photo-grid.n6 {
  grid-template-columns: repeat(3, 1fr);
  max-width: 480px;
}
.photo-grid.n7,
.photo-grid.n8,
.photo-grid.n9 {
  grid-template-columns: repeat(3, 1fr);
}
.photo-cell {
  aspect-ratio: 1;
  border-radius: 8px;
  overflow: hidden;
}
.photo-grid.n1 .photo-cell {
  aspect-ratio: auto;
  height: 220px;
}
.audios {
  margin-top: 10px;
}
.audio-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.a-icon {
  font-size: 16px;
}
.audio-row audio {
  height: 34px;
  flex: 1;
  max-width: 340px;
}
.foot {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 10px;
}
.time {
  font-size: 12px;
  color: var(--text-light);
}
.actions {
  display: flex;
  gap: 4px;
}
.act {
  background: none;
  color: var(--text-light);
  font-size: 12.5px;
  padding: 3px 8px;
  border-radius: 6px;
}
.act:hover {
  background: var(--bg-soft);
  color: var(--primary-dark);
}
.act.del:hover {
  background: #fdeeec;
  color: var(--danger);
}
</style>
