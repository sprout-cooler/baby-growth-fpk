<script setup>
import { ref, watch, computed } from 'vue';
import { get, post, del } from '../api';
import EmptyState from '../components/common/EmptyState.vue';
import Modal from '../components/common/Modal.vue';
import { useToast } from '../utils/toast';
import { useChildrenStore } from '../stores/children';
import { ageInMonths } from '../utils/age';

const store = useChildrenStore();
const toast = useToast();

const data = ref(null);
const activeRange = ref('all');
const keyword = ref('');

const groups = computed(() => (data.value ? [{ key: 'all', label: '全部' }, ...data.value.groups] : []));

const items = computed(() => (data.value ? data.value.items : []));

async function load() {
  const params = new URLSearchParams();
  if (activeRange.value !== 'all') params.set('ageRange', activeRange.value);
  if (keyword.value) params.set('keyword', keyword.value);
  const res = await get(`/api/qa?${params.toString()}`);
  data.value = res.data;
}

watch([activeRange, keyword], load, { immediate: true });

/* 按宝宝月龄推荐 */
const recommendRange = computed(() => {
  if (!store.current) return null;
  const m = ageInMonths(store.current.birthday);
  if (m <= 3) return '0-3';
  if (m <= 6) return '4-6';
  if (m <= 12) return '7-12';
  if (m <= 24) return '1-2';
  if (m <= 36) return '2-3';
  return '3plus';
});

const openId = ref(null);
function toggle(it) {
  openId.value = openId.value === it ? null : it;
}
const isOpen = (it) => openId.value === it;

/* 自定义问答 */
const showAdd = ref(false);
const customForm = ref({ ageRange: 'common', question: '', answer: '' });

async function addCustom() {
  if (!customForm.value.question.trim() || !customForm.value.answer.trim()) {
    return toast.error('请填写问题和答案');
  }
  try {
    await post('/api/qa', customForm.value);
    toast.success('已添加');
    showAdd.value = false;
    customForm.value = { ageRange: 'common', question: '', answer: '' };
    load();
  } catch (e) {
    toast.error(e.message);
  }
}

async function removeCustom(it) {
  if (!confirm('删除这条自定义问答？')) return;
  try {
    await del(`/api/qa/${it.id}`);
    load();
  } catch (e) {
    toast.error(e.message);
  }
}
</script>

<template>
  <div class="page">
    <div class="head-row">
      <div>
        <h1 class="page-title">育儿知识库</h1>
        <p class="page-sub">按成长阶段整理的常见问题解答</p>
      </div>
      <button class="btn btn-ghost no-print" @click="showAdd = true">＋ 添加我的问答</button>
    </div>

    <!-- 当前阶段推荐 -->
    <div v-if="recommendRange && store.current" class="recommend no-print">
      💡 {{ store.current.name }} 现在处于「{{ groups.find((g) => g.key === recommendRange)?.label || recommendRange }}」阶段
      <button class="link-btn" @click="activeRange = recommendRange">查看本阶段问题</button>
    </div>

    <!-- 筛选 -->
    <div class="filter-row no-print">
      <div class="range-row">
        <button
          v-for="g in groups"
          :key="g.key"
          class="range-chip"
          :class="{ active: activeRange === g.key }"
          @click="activeRange = g.key"
        >
          {{ g.label }}
        </button>
      </div>
      <input v-model="keyword" class="search" placeholder="🔍 搜索问题或关键词…" />
    </div>

    <!-- 问答手风琴 -->
    <EmptyState v-if="!items.length" icon="📚" text="没有找到相关问答" hint="换个关键词或阶段试试" />
    <div v-else class="qa-list">
      <div v-for="(it, i) in items" :key="it.custom ? 'c' + it.id : 'b' + i" class="qa-item card" @click="toggle(it)">
        <div class="qa-head">
          <span class="qa-q">Q</span>
          <span class="question">{{ it.question }}</span>
          <span v-if="it.custom" class="pill">我的</span>
          <button v-if="it.custom" class="del-btn" @click.stop="removeCustom(it)">删除</button>
          <span class="arrow" :class="{ open: isOpen(it) }">▾</span>
        </div>
        <div v-show="isOpen(it)" class="qa-answer">
          <span class="qa-a">A</span>
          <p>{{ it.answer }}</p>
        </div>
      </div>
    </div>

    <!-- 添加弹窗 -->
    <Modal v-if="showAdd" title="添加自定义问答" width="460px" @close="showAdd = false">
      <div class="form-item">
        <label>适用阶段</label>
        <select v-model="customForm.ageRange">
          <option v-for="g in data ? data.groups : []" :key="g.key" :value="g.key">{{ g.label }}</option>
        </select>
      </div>
      <div class="form-item">
        <label>问题</label>
        <input v-model="customForm.question" placeholder="例如：我们社区的疫苗时间表" maxlength="80" />
      </div>
      <div class="form-item">
        <label>答案</label>
        <textarea v-model="customForm.answer" rows="4" maxlength="1000"></textarea>
      </div>
      <div style="display: flex; justify-content: flex-end; gap: 10px">
        <button class="btn btn-ghost" @click="showAdd = false">取消</button>
        <button class="btn btn-primary" @click="addCustom">保存</button>
      </div>
    </Modal>
  </div>
</template>

<style scoped>
.head-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  margin-bottom: 10px;
}
.recommend {
  background: var(--accent-soft);
  color: #4d8b85;
  border-radius: var(--radius-sm);
  padding: 10px 14px;
  font-size: 13.5px;
  margin-bottom: 12px;
}
.link-btn {
  background: none;
  color: #3d8b85;
  text-decoration: underline;
  font-size: 13.5px;
}
.filter-row {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  align-items: center;
  margin-bottom: 14px;
}
.range-row {
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
  flex: 1;
}
.range-chip {
  padding: 6px 14px;
  border-radius: 999px;
  background: #fff;
  border: 1.5px solid var(--border);
  font-size: 13px;
  color: var(--text-secondary);
}
.range-chip.active {
  background: linear-gradient(135deg, var(--primary-light), var(--primary));
  border-color: transparent;
  color: #fff;
}
.search {
  padding: 8px 14px;
  border: 1.5px solid var(--border);
  border-radius: 999px;
  min-width: 200px;
}
.qa-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.qa-item {
  padding: 13px 16px;
  cursor: pointer;
}
.qa-head {
  display: flex;
  align-items: center;
  gap: 10px;
}
.qa-q,
.qa-a {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: var(--primary-light);
  color: #fff;
  font-size: 12px;
  font-weight: 700;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
}
.qa-a {
  background: var(--accent);
}
.question {
  flex: 1;
  font-weight: 500;
}
.arrow {
  color: var(--text-light);
  transition: transform 0.2s;
}
.arrow.open {
  transform: rotate(180deg);
}
.del-btn {
  background: none;
  color: var(--danger);
  font-size: 12px;
  padding: 2px 8px;
  border-radius: 6px;
}
.del-btn:hover {
  background: #fdeeec;
}
.qa-answer {
  display: flex;
  gap: 10px;
  margin-top: 10px;
  padding-top: 10px;
  border-top: 1px dashed var(--border);
}
.qa-answer p {
  font-size: 13.5px;
  color: var(--text-secondary);
  white-space: pre-wrap;
}
</style>
