<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue';

/**
 * 录音组件：MediaRecorder 录制 → Blob 交给父级随事件保存。
 * existing：已保存的附件 [{id, duration}]，可播放、可删除（删除通过 change 事件通知父级）。
 */
const props = defineProps({
  existing: { type: Array, default: () => [] },
});
const emit = defineEmits(['change']);

const recording = ref(false);
const paused = ref(false);
const seconds = ref(0);
const player = ref(null);
const keptIds = ref(new Set(props.existing.map((a) => a.id)));
const newAudios = ref([]); // { blob, duration, url }

let mediaRecorder = null;
let chunks = [];
let timer = null;
let stream = null;

const totalDesc = computed(() => {
  const all = keptIds.value.size + newAudios.value.length;
  return all ? `${all} 条录音` : '';
});

watch(
  () => props.existing,
  (list) => {
    keptIds.value = new Set(list.map((a) => a.id));
  }
);

async function start() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch (e) {
    alert('无法访问麦克风，请检查浏览器权限设置');
    return;
  }
  chunks = [];
  // 兼容 webm / mp4 容器
  const mime = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'].find((m) =>
    MediaRecorder.isTypeSupported(m)
  );
  mediaRecorder = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
  mediaRecorder.ondataavailable = (e) => {
    if (e.data.size) chunks.push(e.data);
  };
  mediaRecorder.onstop = () => {
    const blob = new Blob(chunks, { type: mediaRecorder.mimeType || 'audio/webm' });
    if (blob.size > 0) {
      newAudios.value.push({ blob, duration: seconds.value, url: URL.createObjectURL(blob) });
      emitChange();
    }
    stream.getTracks().forEach((t) => t.stop());
  };
  mediaRecorder.start();
  recording.value = true;
  seconds.value = 0;
  timer = setInterval(() => (seconds.value += 1), 1000);
}

function stop() {
  if (mediaRecorder && recording.value) mediaRecorder.stop();
  recording.value = false;
  paused.value = false;
  if (timer) clearInterval(timer);
}

function removeNew(idx) {
  URL.revokeObjectURL(newAudios.value[idx].url);
  newAudios.value.splice(idx, 1);
  emitChange();
}

function removeExisting(att) {
  keptIds.value.delete(att.id);
  keptIds.value = new Set(keptIds.value); // 触发响应
  emitChange();
}

function emitChange() {
  emit('change', [
    ...props.existing.filter((a) => keptIds.value.has(a.id)),
    ...newAudios.value,
  ]);
}

function fmt(s) {
  const m = Math.floor(s / 60);
  const ss = s % 60;
  return `${String(m).padStart(2, '0')}:${String(ss).padStart(2, '0')}`;
}

onBeforeUnmount(() => {
  if (recording.value) stop();
  if (timer) clearInterval(timer);
});
</script>

<template>
  <div class="voice-recorder">
    <div class="rec-row">
      <button v-if="!recording" class="btn btn-ghost btn-sm" type="button" @click="start">
        🎙️ 录一段话
      </button>
      <template v-else>
        <button class="btn btn-danger-ghost btn-sm" type="button" @click="stop">
          ⏹ 停止（{{ fmt(seconds) }}）
        </button>
        <span class="rec-dot"></span>
      </template>
      <span v-if="totalDesc" class="count">{{ totalDesc }}</span>
    </div>

    <div v-for="(a, i) in newAudios" :key="'new' + i" class="audio-item">
      <audio controls :src="a.url"></audio>
      <span class="dur">{{ fmt(a.duration) }}</span>
      <button class="del" type="button" @click="removeNew(i)">删除</button>
    </div>
    <div v-for="a in existing.filter((x) => keptIds.has(x.id))" :key="'old' + a.id" class="audio-item">
      <audio controls :src="`/app/baby-growth/api/attachments/${a.id}/file`"></audio>
      <span v-if="a.duration" class="dur">{{ fmt(a.duration) }}</span>
      <button class="del" type="button" @click="removeExisting(a)">删除</button>
    </div>
  </div>
</template>

<style scoped>
.rec-row {
  display: flex;
  align-items: center;
  gap: 10px;
}
.rec-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  background: var(--danger);
  animation: blink 1s infinite;
}
@keyframes blink {
  50% {
    opacity: 0.2;
  }
}
.count {
  font-size: 12px;
  color: var(--text-light);
}
.audio-item {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 8px;
}
.audio-item audio {
  height: 34px;
  flex: 1;
  min-width: 0;
}
.dur {
  font-size: 12px;
  color: var(--text-secondary);
}
.del {
  background: none;
  color: var(--danger);
  font-size: 12px;
  padding: 2px 6px;
  border-radius: 6px;
}
.del:hover {
  background: #fdeeec;
}
</style>
