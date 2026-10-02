<script setup>
import { ref, watch, computed } from 'vue';
import { useChildrenStore } from '../stores/children';
import { get, put } from '../api';
import EmptyState from '../components/common/EmptyState.vue';
import { useToast } from '../utils/toast';
import { today } from '../utils/format';
import { formatAge } from '../utils/age';

const store = useChildrenStore();
const toast = useToast();

const data = ref(null);
const DOMAIN_META = {
  motor_gross: { label: '大运动', icon: '🤸', color: '#ff9a62' },
  motor_fine: { label: '精细动作', icon: '✋', color: '#8fc7c2' },
  language: { label: '语言', icon: '💬', color: '#e8a2b8' },
  cognitive: { label: '认知', icon: '🧠', color: '#a8b8e8' },
  social: { label: '社交', icon: '🤝', color: '#a8d8a8' },
};

const dueItems = computed(() => (data.value ? data.value.items.filter((i) => i.due && !i.done) : []));
const upcomingItems = computed(() => (data.value ? data.value.items.filter((i) => i.upcoming) : []));

async function load() {
  if (!store.currentId) return;
  const res = await get(`/api/milestones?childId=${store.currentId}`);
  data.value = res.data;
}

watch(() => store.currentId, load, { immediate: true });

async function toggle(item) {
  try {
    await put(`/api/milestones/${item.key}/status?childId=${store.currentId}`, {
      done: !item.done,
      doneDate: item.done ? undefined : today(),
    });
    load();
    if (!item.done) toast.success(`🎉 达成「${item.title}」`);
  } catch (e) {
    toast.error(e.message);
  }
}

async function markAndCreateEvent(item) {
  try {
    await put(`/api/milestones/${item.key}/status?childId=${store.currentId}`, {
      done: true,
      doneDate: today(),
    });
    await fetch(`/app/baby-growth/api/events`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        childId: store.currentId,
        title: item.title,
        content: `达成里程碑「${item.title}」：${item.desc}`,
        eventDate: today(),
        category: 'growth',
        tags: ['里程碑'],
        milestoneKey: item.key,
      }),
    });
    toast.success('已记录为成长事件 🌟');
    load();
  } catch (e) {
    toast.error(e.message);
  }
}

const itemsByGroup = computed(() => {
  if (!data.value) return [];
  const groups = data.value.groups || [];
  return groups.map((g) => ({
    ...g,
    items: data.value.items.filter((i) => i.month >= g.minMonth && i.month <= g.maxMonth),
  }));
});
</script>

<template>
  <div class="page">
    <div v-if="store.loaded && !store.hasChildren">
      <EmptyState icon="👶" text="还没有宝宝档案" hint="先在「设置」中创建宝宝档案">
        <router-link to="/settings"><button class="btn btn-primary" style="margin-top: 14px">去创建</button></router-link>
      </EmptyState>
    </div>

    <template v-else-if="store.current && data">
      <h1 class="page-title">成长里程碑</h1>
      <p class="page-sub">
        {{ store.current.name }} 当前 {{ formatAge(data.ageMonths) }} · 已达成
        {{ data.items.filter((i) => i.done).length }}/{{ data.items.length }} 项
      </p>

      <!-- 到期提醒 -->
      <div v-if="dueItems.length" class="alert-card">
        <h3>💡 本阶段应达成（{{ dueItems.length }} 项）</h3>
        <div v-for="item in dueItems" :key="'d' + item.key" class="alert-item">
          <span class="d-icon">{{ DOMAIN_META[item.domain] ? DOMAIN_META[item.domain].icon : '⭐' }}</span>
          <div class="d-body">
            <b>{{ item.title }}</b>
            <span class="d-meta">{{ DOMAIN_META[item.domain]?.label }} · 建议 {{ item.month }} 月龄达成</span>
            <p class="d-desc">{{ item.desc }}</p>
          </div>
          <button class="btn btn-primary btn-sm" @click="toggle(item)">已达成</button>
        </div>
      </div>

      <div v-if="upcomingItems.length" class="upcoming-card">
        <h3>🔭 即将到来</h3>
        <div v-for="item in upcomingItems" :key="'u' + item.key" class="alert-item">
          <span class="d-icon">{{ DOMAIN_META[item.domain]?.icon || '⭐' }}</span>
          <div class="d-body">
            <b>{{ item.title }}</b>
            <span class="d-meta">{{ item.month }} 月龄左右 · {{ DOMAIN_META[item.domain]?.label }}</span>
          </div>
        </div>
      </div>

      <!-- 全部清单（按月龄段） -->
      <section v-for="g in itemsByGroup" :key="g.key" class="group">
        <h3 class="group-title">{{ g.label }}</h3>
        <div class="ms-grid">
          <div v-for="item in g.items" :key="item.key" class="card ms-card" :class="{ done: item.done }">
            <div class="ms-head">
              <span class="d-icon">{{ DOMAIN_META[item.domain]?.icon || '⭐' }}</span>
              <div class="ms-title">
                <b>{{ item.title }}</b>
                <span class="d-meta">{{ DOMAIN_META[item.domain]?.label }} · {{ item.month }} 月龄</span>
              </div>
              <button class="check-btn" :title="item.done ? '取消达成' : '标记达成'" @click="toggle(item)">
                {{ item.done ? '✓' : '' }}
              </button>
            </div>
            <p class="d-desc">{{ item.desc }}</p>
            <div v-if="item.done" class="done-row">
              <span>🎉 达成于 {{ item.doneDate || '—' }}</span>
              <button class="btn btn-ghost btn-sm" @click="markAndCreateEvent(item)">记为成长事件</button>
            </div>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>

<style scoped>
.alert-card,
.upcoming-card {
  background: #fff;
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: 16px;
  margin-bottom: 14px;
  border-left: 4px solid var(--primary);
}
.upcoming-card {
  border-left-color: var(--accent);
}
.alert-card h3,
.upcoming-card h3 {
  font-size: 15px;
  margin-bottom: 10px;
}
.alert-item {
  display: flex;
  align-items: flex-start;
  gap: 10px;
  padding: 9px 0;
  border-top: 1px dashed var(--border);
}
.alert-item:first-of-type {
  border-top: none;
}
.d-icon {
  font-size: 20px;
  flex-shrink: 0;
}
.d-body {
  flex: 1;
}
.d-body b {
  font-size: 14px;
}
.d-meta {
  display: block;
  font-size: 12px;
  color: var(--text-light);
}
.d-desc {
  font-size: 13px;
  color: var(--text-secondary);
  margin-top: 2px;
}
.group {
  margin-top: 20px;
}
.group-title {
  font-size: 16px;
  color: var(--primary-dark);
  margin-bottom: 10px;
}
.ms-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(280px, 1fr));
  gap: 12px;
}
.ms-card {
  padding: 14px;
}
.ms-card.done {
  background: #f6fbf4;
}
.ms-head {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}
.ms-title {
  flex: 1;
}
.ms-title b {
  font-size: 14px;
}
.check-btn {
  width: 26px;
  height: 26px;
  border-radius: 50%;
  border: 2px solid var(--border);
  background: #fff;
  color: #fff;
  font-size: 15px;
  flex-shrink: 0;
}
.check-btn:hover {
  border-color: var(--primary-light);
}
.done .check-btn {
  background: var(--success);
  border-color: var(--success);
}
.done-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 10px;
  font-size: 12.5px;
  color: var(--success);
}
@media (max-width: 768px) {
  .ms-grid {
    grid-template-columns: 1fr;
  }
}
</style>
