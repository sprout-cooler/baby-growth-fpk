<script setup>
import { ref, watch } from 'vue';
import { useChildrenStore } from '../../stores/children';
import { get, post, put, del } from '../../api';
import Modal from '../common/Modal.vue';
import VoiceRecorder from './VoiceRecorder.vue';
import { useToast } from '../../utils/toast';
import { today } from '../../utils/format';
import { ageInMonths, formatAge } from '../../utils/age';

const props = defineProps({
  event: { type: Object, default: null }, // 编辑时传入
});
const emit = defineEmits(['close', 'saved']);

const store = useChildrenStore();
const toast = useToast();

const CATEGORIES = [
  { key: 'growth', label: '成长', icon: '🌱' },
  { key: 'health', label: '健康', icon: '💊' },
  { key: 'first_time', label: '第一次', icon: '🌟' },
  { key: 'travel', label: '旅行', icon: '🧳' },
  { key: 'funny', label: '趣事', icon: '😄' },
  { key: 'other', label: '其他', icon: '📌' },
];

const form = ref({
  title: '',
  content: '',
  eventDate: today(),
  category: 'growth',
  tags: [],
});
const saving = ref(false);
// 新建时上传的录音（event 创建后再挂）
const pendingAudios = ref([]); // { blob, duration }

watch(
  () => props.event,
  (ev) => {
    if (ev) {
      form.value = {
        title: ev.title,
        content: ev.content || '',
        eventDate: (ev.event_date || '').slice(0, 10),
        category: ev.category || 'other',
        tags: Array.isArray(ev.tags) ? [...ev.tags] : [],
      };
    } else {
      form.value = { title: '', content: '', eventDate: today(), category: 'growth', tags: [] };
    }
    pendingAudios.value = [];
  },
  { immediate: true }
);

function addTag() {
  const input = tagInput.value.trim();
  if (!input) return;
  for (const t of input.split(/[,，\s]+/)) {
    if (t && !form.value.tags.includes(t)) form.value.tags.push(t);
  }
  tagInput.value = '';
}
const tagInput = ref('');

function removeTag(t) {
  form.value.tags = form.value.tags.filter((x) => x !== t);
}

function onAudios(audios) {
  pendingAudios.value = audios;
}

async function save() {
  if (!form.value.title.trim()) return toast.error('请填写标题');
  if (!store.currentId) return toast.error('请先选择宝宝');
  saving.value = true;
  try {
    let saved;
    if (props.event) {
      const res = await put(`/api/events/${props.event.id}`, {
        title: form.value.title,
        content: form.value.content,
        eventDate: form.value.eventDate,
        category: form.value.category,
        tags: form.value.tags,
      });
      saved = res.data;
      // 编辑模式：删除被移除的录音
      const keepIds = new Set(pendingAudios.value.filter((a) => a.id).map((a) => a.id));
      for (const att of props.event.attachments || []) {
        if (!keepIds.has(att.id)) await del(`/api/attachments/${att.id}`);
      }
    } else {
      const res = await post('/api/events', {
        childId: store.currentId,
        title: form.value.title,
        content: form.value.content,
        eventDate: form.value.eventDate,
        category: form.value.category,
        tags: form.value.tags,
      });
      saved = res.data;
    }
    // 上传新录音
    for (const a of pendingAudios.value) {
      if (a.id) continue; // 已存在的
      const fd = new FormData();
      const ext = (a.blob.type.includes('mp4') || a.blob.type.includes('aac')) ? 'm4a' : 'webm';
      fd.append('audio', a.blob, `voice.${ext}`);
      fd.append('eventId', saved.id);
      fd.append('duration', String(a.duration || ''));
      await uploadAudio(fd);
    }
    toast.success(props.event ? '已保存修改' : '记录成功 🎉');
    emit('saved');
    emit('close');
  } catch (e) {
    toast.error(e.message);
  } finally {
    saving.value = false;
  }
}

async function uploadAudio(fd) {
  const { apiUrl } = await import('../../api');
  const res = await fetch(apiUrl('/api/attachments/audio'), { method: 'POST', body: fd });
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw new Error((body && body.msg) || '录音上传失败');
  }
}

const childAge = (dateStr) => {
  if (!store.current) return '';
  const months = ageInMonths(store.current.birthday, new Date(dateStr + 'T00:00:00'));
  return `${formatAge(months)} · ${dateStr}`;
};
</script>

<template>
  <Modal :title="event ? '编辑记录' : '新的成长记录'" width="560px" @close="emit('close')">
    <div class="form-item">
      <label>标题 *</label>
      <input v-model="form.title" placeholder="例如：第一次翻身啦" maxlength="60" />
    </div>
    <div class="form-row">
      <div class="form-item">
        <label>日期 *</label>
        <input v-model="form.eventDate" type="date" />
        <div class="age-hint">{{ childAge(form.eventDate) }}</div>
      </div>
      <div class="form-item">
        <label>分类</label>
        <div class="cat-grid">
          <button
            v-for="c in CATEGORIES"
            :key="c.key"
            type="button"
            class="cat-btn"
            :class="{ active: form.category === c.key }"
            @click="form.category = c.key"
          >
            {{ c.icon }} {{ c.label }}
          </button>
        </div>
      </div>
    </div>

    <div class="form-item">
      <label>标签</label>
      <div class="tags-box">
        <span v-for="t in form.tags" :key="t" class="pill tag-chip">
          #{{ t }}
          <button class="tag-x" @click="removeTag(t)">✕</button>
        </span>
        <input v-model="tagInput" class="tag-input" placeholder="输入后回车，可多个（空格/逗号分隔）" @keydown.enter.prevent="addTag" />
      </div>
    </div>

    <div class="form-item">
      <label>记录内容</label>
      <textarea v-model="form.content" placeholder="记录这一刻的故事…" rows="4"></textarea>
    </div>

    <div class="form-item">
      <label>语音记录</label>
      <VoiceRecorder :existing="event ? event.attachments || [] : []" @change="onAudios" />
    </div>

    <div class="editor-foot">
      <button class="btn btn-ghost" @click="emit('close')">取消</button>
      <button class="btn btn-primary" :disabled="saving" @click="save">
        {{ saving ? '保存中…' : '保存' }}
      </button>
    </div>
  </Modal>
</template>

<style scoped>
.form-row {
  display: grid;
  grid-template-columns: 1fr 1.3fr;
  gap: 14px;
}
.age-hint {
  font-size: 12px;
  color: var(--text-light);
  margin-top: 3px;
}
.cat-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 6px;
}
.cat-btn {
  padding: 7px 4px;
  border-radius: var(--radius-sm);
  background: var(--bg-soft);
  color: var(--text-secondary);
  font-size: 13px;
  border: 1.5px solid transparent;
}
.cat-btn.active {
  background: var(--pink-soft);
  border-color: var(--primary-light);
  color: var(--primary-dark);
  font-weight: 500;
}
.tags-box {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  padding: 8px 10px;
  border: 1.5px solid var(--border);
  border-radius: var(--radius-sm);
  background: #fffdfa;
}
.tag-chip {
  gap: 4px;
}
.tag-x {
  background: none;
  color: inherit;
  font-size: 10px;
  padding: 0 2px;
  opacity: 0.7;
}
.tag-input {
  flex: 1;
  min-width: 140px;
  border: none !important;
  outline: none;
  background: transparent;
  padding: 2px !important;
}
.editor-foot {
  display: flex;
  justify-content: flex-end;
  gap: 10px;
  margin-top: 6px;
}
@media (max-width: 600px) {
  .form-row {
    grid-template-columns: 1fr;
  }
}
</style>
