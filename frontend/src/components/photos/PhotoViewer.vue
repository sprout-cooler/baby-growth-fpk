<script setup>
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue';
import LazyImage from '../common/LazyImage.vue';

/**
 * 照片大图查看器
 * props.photos: [{id, note, shot_at, tags}]；v-model:index 当前索引
 */
const props = defineProps({
  photos: { type: Array, required: true },
  index: { type: Number, default: 0 },
});
const emit = defineEmits(['update:index', 'close', 'edit']);

const current = computed(() => props.photos[props.index] || null);

function prev() {
  if (props.index > 0) emit('update:index', props.index - 1);
}
function next() {
  if (props.index < props.photos.length - 1) emit('update:index', props.index + 1);
}

function onKey(e) {
  if (e.key === 'ArrowLeft') prev();
  else if (e.key === 'ArrowRight') next();
  else if (e.key === 'Escape') emit('close');
}
onMounted(() => document.addEventListener('keydown', onKey));
onBeforeUnmount(() => document.removeEventListener('keydown', onKey));
</script>

<template>
  <teleport to="body">
    <div class="viewer-mask" @click.self="emit('close')">
      <div class="viewer">
        <div class="viewer-top no-print">
          <span class="counter">{{ index + 1 }} / {{ photos.length }}</span>
          <span class="shot">{{ current && (current.shot_at || '').replace('T', ' ').slice(0, 16) }}</span>
          <button class="v-btn" @click="emit('edit', current)">✏️ 信息</button>
          <button class="v-btn" @click="emit('close')">✕</button>
        </div>
        <div class="viewer-body" @click.self="emit('close')">
          <button v-if="index > 0" class="nav left" @click="prev">‹</button>
          <img
            v-if="current"
            :key="current.id"
            :src="`/app/baby-growth/api/photos/file/${current.id}/original`"
            alt=""
          />
          <button v-if="index < photos.length - 1" class="nav right" @click="next">›</button>
        </div>
      </div>
    </div>
  </teleport>
</template>

<style scoped>
.viewer-mask {
  position: fixed;
  inset: 0;
  background: rgba(30, 24, 20, 0.92);
  z-index: 120;
  display: flex;
  flex-direction: column;
}
.viewer {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}
.viewer-top {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 12px 18px;
  color: #d9c8bb;
  font-size: 13px;
}
.counter {
  font-weight: 600;
}
.shot {
  flex: 1;
}
.v-btn {
  background: rgba(255, 255, 255, 0.12);
  color: #fff;
  border-radius: 8px;
  padding: 5px 12px;
  font-size: 13px;
}
.v-btn:hover {
  background: rgba(255, 255, 255, 0.22);
}
.viewer-body {
  flex: 1;
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 0;
  padding: 0 60px 24px;
}
.viewer-body img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
  border-radius: 6px;
}
.nav {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 44px;
  height: 44px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.14);
  color: #fff;
  font-size: 26px;
  line-height: 1;
}
.nav:hover {
  background: rgba(255, 255, 255, 0.26);
}
.nav.left {
  left: 12px;
}
.nav.right {
  right: 12px;
}
@media (max-width: 768px) {
  .viewer-body {
    padding: 0 8px 16px;
  }
}
</style>
