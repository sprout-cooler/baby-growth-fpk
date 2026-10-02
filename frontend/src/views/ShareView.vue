<script setup>
import { ref, computed, watch } from 'vue';
import { useRoute } from 'vue-router';
import { get, apiUrl } from '../api';
import EmptyState from '../components/common/EmptyState.vue';
import { ageInMonths, formatAge } from '../utils/age';
import { monthLabel } from '../utils/format';
import WHO from '../assets/who-standards.json';

const route = useRoute();
const token = computed(() => route.params.token);

const state = ref('loading'); // loading | ready | invalid
const invalidMsg = ref('');
const child = ref(null);
const activeTab = ref('timeline');

const events = ref([]);
const nextCursor = ref(null);
const hasMore = ref(false);
const photos = ref([]);
const photoPage = ref(1);
const photoHasMore = ref(false);
const viewerIndex = ref(-1);
const growthRecords = ref([]);
const doneMilestones = ref([]);

async function api(path) {
  const res = await fetch(apiUrl(path));
  if (!res.ok) {
    const body = await res.json().catch(() => null);
    throw Object.assign(new Error((body && body.msg) || '加载失败'), { status: res.status });
  }
  return res.json();
}

async function loadInfo() {
  state.value = 'loading';
  try {
    const res = await api(`/api/share/${token.value}/info`);
    child.value = res.data.child;
    state.value = 'ready';
  } catch (e) {
    if (e.status === 403) invalidMsg.value = '该分享链接已失效或被撤销';
    else if (e.status === 404) invalidMsg.value = '分享链接不存在';
    else invalidMsg.value = e.message;
    state.value = 'invalid';
  }
}

async function loadEvents(reset = true) {
  const params = new URLSearchParams();
  if (!reset && nextCursor.value) params.set('cursor', nextCursor.value);
  const res = await api(`/api/share/${token.value}/events?${params.toString()}`);
  events.value = reset ? res.data.items : events.value.concat(res.data.items);
  nextCursor.value = res.data.nextCursor;
  hasMore.value = res.data.hasMore;
}

async function loadPhotos(append = false) {
  const res = await api(`/api/share/${token.value}/photos?page=${photoPage.value}`);
  photos.value = append ? photos.value.concat(res.data.items) : res.data.items;
  photoHasMore.value = res.data.hasMore;
}

async function loadGrowth() {
  const res = await api(`/api/share/${token.value}/growth`);
  growthRecords.value = res.data || [];
}

async function loadMilestones() {
  const res = await api(`/api/share/${token.value}/milestones`);
  doneMilestones.value = res.data || [];
}

watch(activeTab, (t) => {
  if (t === 'timeline' && !events.value.length) loadEvents();
  if (t === 'photos' && !photos.value.length) loadPhotos();
  if (t === 'growth' && !growthRecords.value.length) loadGrowth();
  if (t === 'milestones' && !doneMilestones.value.length) loadMilestones();
});

watch(token, loadInfo, { immediate: true });
watch(state, (s) => {
  if (s === 'ready') loadEvents();
});

/* 成长曲线（复用主应用数据结构） */
const standardData = computed(() => {
  if (!child.value) return null;
  const gender = child.value.gender === 'female' ? 'female' : 'male';
  return WHO[gender] && WHO[gender][growthMetric.value];
});
const growthMetric = ref('height');

function monthsBetween(dateStr) {
  if (!child.value) return 0;
  const b = new Date(child.value.birthday + 'T00:00:00');
  const d = new Date(dateStr + 'T00:00:00');
  let m = (d.getFullYear() - b.getFullYear()) * 12 + (d.getMonth() - b.getMonth());
  if (d.getDate() < b.getDate()) m--;
  return Math.max(m, 0);
}

const myPoints = computed(() =>
  growthRecords.value
    .map((r) => {
      const v = growthMetric.value === 'height' ? r.height_cm : r.weight_kg;
      if (v == null) return null;
      return { x: monthsBetween(r.measure_date), y: v };
    })
    .filter(Boolean)
    .sort((a, b) => a.x - b.x)
);

const grouped = computed(() => {
  const groups = [];
  let last = '';
  for (const ev of events.value) {
    const m = monthLabel(ev.event_date);
    if (m !== last) {
      groups.push({ month: m, items: [] });
      last = m;
    }
    groups[groups.length - 1].items.push(ev);
  }
  return groups;
});

const ageText = computed(() => (child.value ? formatAge(ageInMonths(child.value.birthday)) : ''));
</script>

<template>
  <div class="share-page">
    <!-- 加载中 -->
    <div v-if="state === 'loading'" class="center"><div class="spinner"></div></div>

    <!-- 失效 -->
    <div v-else-if="state === 'invalid'" class="center invalid">
      <div class="icon">💔</div>
      <p>{{ invalidMsg }}</p>
      <p class="hint">请联系分享人重新生成链接</p>
    </div>

    <!-- 正常 -->
    <template v-else>
      <header class="share-top">
        <img
          v-if="child.avatar_thumb"
          class="avatar"
          :src="apiUrl(`/api/share/${token}/avatar`)"
          alt=""
        />
        <span v-else class="avatar placeholder">{{ child.gender === 'female' ? '👧' : '👦' }}</span>
        <div class="t-info">
          <h1>{{ child.name }}的成长日记</h1>
          <p>{{ child.birthday }} · {{ ageText }}</p>
        </div>
        <span class="readonly">👁️ 只读分享</span>
      </header>

      <nav class="share-tabs">
        <button :class="{ active: activeTab === 'timeline' }" @click="activeTab = 'timeline'">🕰️ 时间轴</button>
        <button :class="{ active: activeTab === 'photos' }" @click="activeTab = 'photos'">📷 照片</button>
        <button :class="{ active: activeTab === 'growth' }" @click="activeTab = 'growth'">📈 成长曲线</button>
        <button :class="{ active: activeTab === 'milestones' }" @click="activeTab = 'milestones'">⭐ 里程碑</button>
      </nav>

      <main class="share-main">
        <!-- 时间轴 -->
        <template v-if="activeTab === 'timeline'">
          <section v-for="g in grouped" :key="g.month">
            <div class="month-label">{{ g.month }}</div>
            <article v-for="ev in g.items" :key="ev.id" class="ev-card">
              <h3>{{ ev.title }}</h3>
              <div class="ev-meta">
                📅 {{ ev.event_date.slice(0, 10) }}
                <span v-for="t in ev.tags" :key="t" class="tag">#{{ t }}</span>
              </div>
              <p v-if="ev.content" class="ev-content">{{ ev.content }}</p>
              <div v-if="ev.photos.length" class="ev-photos">
                <img
                  v-for="p in ev.photos.slice(0, 9)"
                  :key="p.id"
                  :src="apiUrl(`/api/share/${token}/photos/${p.id}/thumb`)"
                  loading="lazy"
                  alt=""
                />
              </div>
              <div v-if="ev.attachments.length" class="ev-audios">
                <audio
                  v-for="a in ev.attachments"
                  :key="a.id"
                  controls
                  preload="none"
                  :src="apiUrl(`/api/share/${token}/attachments/${a.id}/file`)"
                ></audio>
              </div>
            </article>
          </section>
          <div v-if="hasMore" class="load-more">
            <button class="btn btn-ghost" @click="loadEvents(false)">加载更多</button>
          </div>
          <EmptyState v-if="!events.length" icon="🌱" text="还没有记录" />
        </template>

        <!-- 照片 -->
        <template v-else-if="activeTab === 'photos'">
          <div class="photo-wall">
            <div
              v-for="(p, i) in photos"
              :key="p.id"
              class="cell"
              @click="viewerIndex = i"
            >
              <img :src="apiUrl(`/api/share/${token}/photos/${p.id}/thumb`)" loading="lazy" alt="" />
            </div>
          </div>
          <div v-if="photoHasMore" class="load-more">
            <button
              class="btn btn-ghost"
              @click="photoPage += 1; loadPhotos(true)"
            >
              加载更多
            </button>
          </div>
          <EmptyState v-if="!photos.length" icon="📷" text="还没有照片" />
          <!-- 大图 -->
          <teleport to="body">
            <div v-if="viewerIndex >= 0" class="viewer" @click.self="viewerIndex = -1">
              <img :src="apiUrl(`/api/share/${token}/photos/${photos[viewerIndex].id}/original`)" alt="" />
              <button class="close" @click="viewerIndex = -1">✕</button>
            </div>
          </teleport>
        </template>

        <!-- 成长曲线 -->
        <template v-else-if="activeTab === 'growth'">
          <div class="metric-row">
            <button :class="{ active: growthMetric === 'height' }" @click="growthMetric = 'height'">📏 身高</button>
            <button :class="{ active: growthMetric === 'weight' }" @click="growthMetric = 'weight'">⚖️ 体重</button>
          </div>
          <p class="muted">曲线详情请通过主应用查看（分享页暂只读展示简化视图，共 {{ growthRecords.length }} 条记录）</p>
          <ul class="growth-list">
            <li v-for="r in growthRecords" :key="r.measure_date">
              {{ r.measure_date }}（{{ formatAge(monthsBetween(r.measure_date)) }}）：
              {{ r.height_cm ? `身高 ${r.height_cm}cm` : '' }}
              {{ r.weight_kg ? ` 体重 ${r.weight_kg}kg` : '' }}
            </li>
          </ul>
          <EmptyState v-if="!growthRecords.length" icon="📈" text="还没有测量记录" />
        </template>

        <!-- 里程碑 -->
        <template v-else>
          <ul class="ms-list">
            <li v-for="m in doneMilestones" :key="m.milestone_key">
              ⭐ <b>{{ m.milestone_key }}</b>
              <span class="ms-date">达成于 {{ m.done_date || '—' }}</span>
              <span v-if="m.note" class="ms-note">{{ m.note }}</span>
            </li>
          </ul>
          <EmptyState v-if="!doneMilestones.length" icon="⭐" text="还没有达成的里程碑记录" />
        </template>
      </main>

      <footer class="share-foot">由「宝宝成长记」生成 · 仅限家庭成员浏览，请勿外传</footer>
    </template>
  </div>
</template>

<style scoped>
.share-page {
  min-height: 100vh;
  background: var(--bg);
}
.center {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-height: 70vh;
  gap: 8px;
  color: var(--text-secondary);
}
.spinner {
  width: 34px;
  height: 34px;
  border: 3px solid var(--border);
  border-top-color: var(--primary);
  border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
@keyframes spin {
  to {
    transform: rotate(360deg);
  }
}
.invalid .icon {
  font-size: 52px;
}
.hint {
  font-size: 13px;
  color: var(--text-light);
}
.share-top {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 18px 20px;
  background: linear-gradient(90deg, #fff3e8, #ffe9db);
}
.avatar {
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: #fff;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 26px;
}
.t-info h1 {
  font-size: 18px;
  color: var(--primary-dark);
}
.t-info p {
  font-size: 13px;
  color: var(--text-secondary);
}
.readonly {
  margin-left: auto;
  font-size: 12.5px;
  color: var(--text-secondary);
  background: rgba(255, 255, 255, 0.7);
  padding: 4px 12px;
  border-radius: 999px;
}
.share-tabs {
  display: flex;
  gap: 6px;
  padding: 10px 16px;
  background: #fff;
  border-bottom: 1px solid var(--border);
  position: sticky;
  top: 0;
  z-index: 10;
  overflow-x: auto;
}
.share-tabs button {
  padding: 7px 16px;
  border-radius: 999px;
  background: var(--bg-soft);
  color: var(--text-secondary);
  font-size: 13.5px;
  white-space: nowrap;
}
.share-tabs button.active {
  background: linear-gradient(135deg, var(--primary-light), var(--primary));
  color: #fff;
}
.share-main {
  max-width: 860px;
  margin: 0 auto;
  padding: 16px 16px 60px;
}
.month-label {
  font-weight: 600;
  color: var(--primary-dark);
  margin: 16px 0 8px;
}
.ev-card {
  background: #fff;
  border-radius: var(--radius);
  box-shadow: var(--shadow);
  padding: 14px 16px;
  margin-bottom: 12px;
}
.ev-card h3 {
  font-size: 16px;
}
.ev-meta {
  font-size: 12.5px;
  color: var(--text-secondary);
  margin: 5px 0;
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
}
.tag {
  color: var(--primary-dark);
}
.ev-content {
  font-size: 14px;
  white-space: pre-wrap;
}
.ev-photos {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(100px, 1fr));
  gap: 5px;
  margin-top: 10px;
}
.ev-photos img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 8px;
}
.ev-audios audio {
  width: 100%;
  height: 34px;
  margin-top: 8px;
}
.load-more {
  text-align: center;
  padding: 14px;
}
.photo-wall {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
  gap: 6px;
}
.cell {
  aspect-ratio: 1;
  border-radius: 8px;
  overflow: hidden;
  cursor: pointer;
}
.cell img {
  width: 100%;
  height: 100%;
  object-fit: cover;
}
.viewer {
  position: fixed;
  inset: 0;
  background: rgba(30, 24, 20, 0.92);
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 120;
  padding: 20px;
}
.viewer img {
  max-width: 100%;
  max-height: 100%;
  object-fit: contain;
}
.viewer .close {
  position: absolute;
  right: 16px;
  top: 16px;
  background: rgba(255, 255, 255, 0.15);
  color: #fff;
  border-radius: 8px;
  padding: 6px 12px;
}
.metric-row {
  display: flex;
  gap: 8px;
  margin-bottom: 10px;
}
.metric-row button {
  padding: 7px 18px;
  border-radius: 999px;
  background: #fff;
  border: 1.5px solid var(--border);
  color: var(--text-secondary);
}
.metric-row button.active {
  background: var(--primary);
  border-color: transparent;
  color: #fff;
}
.muted {
  font-size: 13px;
  color: var(--text-light);
  margin-bottom: 10px;
}
.growth-list {
  list-style: none;
}
.growth-list li {
  background: #fff;
  border-radius: var(--radius-sm);
  padding: 10px 14px;
  margin-bottom: 6px;
  font-size: 13.5px;
}
.ms-list {
  list-style: none;
}
.ms-list li {
  background: #fff;
  border-radius: var(--radius-sm);
  padding: 12px 14px;
  margin-bottom: 6px;
  font-size: 14px;
}
.ms-date {
  color: var(--primary-dark);
  margin-left: 8px;
  font-size: 12.5px;
}
.ms-note {
  display: block;
  color: var(--text-secondary);
  font-size: 13px;
  margin-top: 3px;
}
.share-foot {
  text-align: center;
  font-size: 12px;
  color: var(--text-light);
  padding: 18px;
}
</style>
