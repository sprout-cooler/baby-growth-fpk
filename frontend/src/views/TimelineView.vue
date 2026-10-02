<script setup>
import { ref, onMounted, watch, computed } from 'vue';
import { useChildrenStore } from '../stores/children';
import { get, del } from '../api';
import { mediaUrl } from '../api';
import EventCard from '../components/timeline/EventCard.vue';
import EventEditor from '../components/timeline/EventEditor.vue';
import EmptyState from '../components/common/EmptyState.vue';
import ConfirmDialog from '../components/common/ConfirmDialog.vue';
import { monthLabel } from '../utils/format';

const store = useChildrenStore();

const events = ref([]);
const loading = ref(false);
const hasMore = ref(false);
const nextCursor = ref(null);

const showEditor = ref(false);
const editingEvent = ref(null);
const deletingEvent = ref(null);

// 筛选
const filters = ref({ category: '', tag: '', dateFrom: '', dateTo: '', keyword: '' });
const tags = ref([]);
const showFilters = ref(false);

const CATEGORIES = [
  { key: '', label: '全部' },
  { key: 'growth', label: '🌱 成长' },
  { key: 'health', label: '💊 健康' },
  { key: 'first_time', label: '🌟 第一次' },
  { key: 'travel', label: '🧳 旅行' },
  { key: 'funny', label: '😄 趣事' },
  { key: 'other', label: '📌 其他' },
];

const activeFilterCount = computed(
  () => Object.values(filters.value).filter((v) => v).length
);

// 按月份分组
const grouped = computed(() => {
  const groups = [];
  let lastMonth = '';
  for (const ev of events.value) {
    const m = monthLabel(ev.event_date);
    if (m !== lastMonth) {
      groups.push({ month: m, items: [] });
      lastMonth = m;
    }
    groups[groups.length - 1].items.push(ev);
  }
  return groups;
});

async function loadTags() {
  if (!store.currentId) return;
  try {
    const res = await get(`/api/events/meta/tags?childId=${store.currentId}`);
    tags.value = res.data || [];
  } catch (e) {
    tags.value = [];
  }
}

async function load(reset = true) {
  if (!store.currentId) return;
  loading.value = true;
  try {
    if (reset) {
      events.value = [];
      nextCursor.value = null;
    }
    const params = new URLSearchParams();
    params.set('childId', store.currentId);
    if (nextCursor.value) params.set('cursor', nextCursor.value);
    for (const [k, v] of Object.entries(filters.value)) {
      if (v) params.set(k, v);
    }
    const res = await get(`/api/events?${params.toString()}`);
    events.value.push(...(res.data.items || []));
    hasMore.value = res.data.hasMore;
    nextCursor.value = res.data.nextCursor;
  } finally {
    loading.value = false;
  }
}

watch(
  () => store.currentId,
  () => {
    load();
    loadTags();
  },
  { immediate: true }
);

watch(filters, () => load(), { deep: true });

function openCreate() {
  editingEvent.value = null;
  showEditor.value = true;
}

function openEdit(ev) {
  editingEvent.value = ev;
  showEditor.value = true;
}

function onSaved() {
  load();
  loadTags();
}

async function confirmDelete() {
  if (!deletingEvent.value) return;
  try {
    await del(`/api/events/${deletingEvent.value.id}`);
    deletingEvent.value = null;
    load();
    loadTags();
  } catch (e) {
    alert(e.message);
  }
}
</script>

<template>
  <div class="page">
    <!-- 无子女引导 -->
    <EmptyState
      v-if="store.loaded && !store.hasChildren"
      icon="👶"
      text="还没有宝宝档案"
      hint="先为宝宝建立档案，开始记录成长的每一刻"
    >
      <router-link to="/settings"><button class="btn btn-primary" style="margin-top: 14px">去创建宝宝档案</button></router-link>
    </EmptyState>

    <template v-else-if="store.current">
      <div class="head-row">
        <div>
          <h1 class="page-title">{{ store.current.name }}的成长足迹</h1>
          <p class="page-sub">记录每一个珍贵的瞬间</p>
        </div>
        <button class="btn btn-primary no-print" @click="openCreate">✏️ 记一笔</button>
      </div>

      <!-- 筛选栏 -->
      <div class="filter-bar no-print">
        <input v-model="filters.keyword" class="search" placeholder="🔍 搜索标题或内容…" />
        <select v-model="filters.category" class="cat-select">
          <option v-for="c in CATEGORIES" :key="c.key" :value="c.key">{{ c.label }}</option>
        </select>
        <select v-model="filters.tag" class="cat-select">
          <option value="">全部标签</option>
          <option v-for="t in tags" :key="t" :value="t">#{{ t }}</option>
        </select>
        <input v-model="filters.dateFrom" type="date" class="date-input" />
        <span class="sep">~</span>
        <input v-model="filters.dateTo" type="date" class="date-input" />
      </div>

      <!-- 时间轴 -->
      <div v-if="grouped.length" class="timeline">
        <section v-for="g in grouped" :key="g.month" class="month-group">
          <div class="month-label">
            <span>{{ g.month }}</span>
          </div>
          <EventCard
            v-for="ev in g.items"
            :key="ev.id"
            :event="ev"
            @edit="openEdit(ev)"
            @delete="deletingEvent = ev"
          />
        </section>
        <div v-if="hasMore" class="load-more">
          <button class="btn btn-ghost" :disabled="loading" @click="load(false)">
            {{ loading ? '加载中…' : '加载更早的记录' }}
          </button>
        </div>
      </div>

      <EmptyState
        v-else-if="!loading"
        icon="🌱"
        text="还没有记录"
        :hint="activeFilterCount ? '试试调整筛选条件' : '点击「记一笔」开始记录宝宝的成长'"
      />
    </template>

    <EventEditor v-if="showEditor" :event="editingEvent" @close="showEditor = false" @saved="onSaved" />
    <ConfirmDialog
      v-if="deletingEvent"
      title="删除记录"
      :message="`确定删除「${deletingEvent.title}」吗？关联的照片关联和录音会一并删除。`"
      danger
      confirm-text="删除"
      @close="deletingEvent = null"
      @confirm="confirmDelete"
    />
  </div>
</template>

<style scoped>
.head-row {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  margin-bottom: 12px;
}
.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 20px;
  align-items: center;
}
.search {
  flex: 1;
  min-width: 160px;
  padding: 8px 12px;
  border: 1.5px solid var(--border);
  border-radius: 999px;
  background: #fff;
}
.cat-select,
.date-input {
  padding: 8px 10px;
  border: 1.5px solid var(--border);
  border-radius: var(--radius-sm);
  background: #fff;
  font-size: 13px;
}
.sep {
  color: var(--text-light);
}
.timeline {
  position: relative;
  padding-left: 18px;
}
.timeline::before {
  content: '';
  position: absolute;
  left: 5px;
  top: 6px;
  bottom: 6px;
  width: 2px;
  background: linear-gradient(var(--primary-light), var(--pink));
  border-radius: 1px;
  opacity: 0.5;
}
.month-group {
  margin-bottom: 8px;
}
.month-label {
  font-weight: 600;
  color: var(--primary-dark);
  margin: 16px 0 10px;
  font-size: 15px;
}
.load-more {
  text-align: center;
  padding: 16px 0 30px;
}
@media (max-width: 768px) {
  .filter-bar .date-input {
    width: 130px;
  }
}
</style>
