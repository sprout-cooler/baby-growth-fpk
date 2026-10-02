<script setup>
import { ref, watch } from 'vue';
import { mediaUrl } from '../../api';

const props = defineProps({
  /** /api/photos/file/:id/thumb 之类的 API 路径 */
  src: { type: String, required: true },
  alt: { type: String, default: '' },
});
const loaded = ref(false);
const error = ref(false);
const el = ref(null);
let io = null;

const visible = ref(false);

watch(
  () => props.src,
  () => {
    loaded.value = false;
    error.value = false;
  }
);

function onIntersect(entries) {
  if (entries[0].isIntersecting) {
    visible.value = true;
    io.disconnect();
  }
}

function setup() {
  if (!el.value) return;
  if (!('IntersectionObserver' in window)) {
    visible.value = true;
    return;
  }
  io = new IntersectionObserver(onIntersect, { rootMargin: '200px' });
  io.observe(el.value);
}

defineExpose({ el });
</script>

<template>
  <div ref="el" class="lazy-img">
    <div v-if="!visible || (!loaded && !error)" class="skeleton"></div>
    <img
      v-if="visible"
      v-show="loaded"
      :src="mediaUrl(src)"
      :alt="alt"
      loading="lazy"
      @load="loaded = true"
      @error="error = true"
    />
    <div v-if="error" class="error">🖼️</div>
  </div>
</template>

<style scoped>
.lazy-img {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: var(--bg-soft);
}
img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.skeleton {
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, var(--bg-soft) 40%, #fff4ea 50%, var(--bg-soft) 60%);
  background-size: 200% 100%;
  animation: shine 1.4s infinite;
}
@keyframes shine {
  to {
    background-position: -200% 0;
  }
}
.error {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 22px;
}
</style>
