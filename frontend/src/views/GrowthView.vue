<script setup>
import { ref, watch, computed } from 'vue';
import { useChildrenStore } from '../stores/children';
import { get, post, del } from '../api';
import GrowthChart from '../components/growth/GrowthChart.vue';
import EmptyState from '../components/common/EmptyState.vue';
import ConfirmDialog from '../components/common/ConfirmDialog.vue';
import { useToast } from '../utils/toast';
import { today } from '../utils/format';
import { ageInMonths, formatAge } from '../utils/age';
import WHO from '../assets/who-standards.json';

const store = useChildrenStore();
const toast = useToast();

const metric = ref('height');
const records = ref([]);
const deleting = ref(null);

const form = ref({ measureDate: today(), heightCm: '', weightKg: '', headCm: '', note: '' });

const standardData = computed(() => {
  if (!store.current) return null;
  const gender = store.current.gender === 'female' ? 'female' : 'male';
  return WHO[gender] && WHO[gender][metric.value];
});

async function load() {
  if (!store.currentId) return;
  const res = await get(`/api/growth/records?childId=${store.currentId}`);
  records.value = res.data || [];
}

watch(
  () => [store.currentId, store.current && store.current.birthday],
  () => {
    load();
    // 默认填入上次测量数值便于增量录入
    form.value.measureDate = today();
  },
  { immediate: true }
);

async function save() {
  const f = form.value;
  if (!f.heightCm && !f.weightKg && !f.headCm) return toast.error('请至少填写一项指标');
  try {
    await post('/api/growth/records', {
      childId: store.currentId,
      measureDate: f.measureDate,
      heightCm: f.heightCm || null,
      weightKg: f.weightKg || null,
      headCm: f.headCm || null,
      note: f.note,
    });
    toast.success('已保存测量记录');
    form.value = { measureDate: today(), heightCm: '', weightKg: '', headCm: '', note: '' };
    load();
  } catch (e) {
    toast.error(e.message);
  }
}

async function confirmDelete() {
  try {
    await del(`/api/growth/records/${deleting.value.id}`);
    deleting.value = null;
    load();
  } catch (e) {
    toast.error(e.message);
  }
}

const ageAt = (dateStr) => {
  if (!store.current) return '';
  return formatAge(ageInMonths(store.current.birthday, new Date(dateStr + 'T00:00:00')));
};

const reverseRecords = computed(() => [...records.value].reverse());
</script>

<template>
  <div class="page">
    <div v-if="store.loaded && !store.hasChildren">
      <EmptyState icon="👶" text="还没有宝宝档案" hint="先在「设置」中创建宝宝档案">
        <router-link to="/settings"><button class="btn btn-primary" style="margin-top: 14px">去创建</button></router-link>
      </EmptyState>
    </div>

    <template v-else-if="store.current">
      <h1 class="page-title">成长曲线</h1>
      <p class="page-sub">{{ store.current.name }} 的身高体重与 WHO 标准对比</p>

      <!-- 指标切换 -->
      <div class="metric-row">
        <button class="metric-btn" :class="{ active: metric === 'height' }" @click="metric = 'height'">📏 身高 (cm)</button>
        <button class="metric-btn" :class="{ active: metric === 'weight' }" @click="metric = 'weight'">⚖️ 体重 (kg)</button>
      </div>

      <div class="chart-card card">
        <GrowthChart
          :metric="metric"
          :records="records"
          :standard="standardData"
          :birthday="store.current.birthday"
        />
      </div>

      <!-- 录入 -->
      <div class="two-col-layout">
        <div class="card">
          <h3 class="sub-title">📝 记录一次测量</h3>
          <div class="form-item">
            <label>测量日期</label>
            <input v-model="form.measureDate" type="date" />
            <div class="hint">当前 {{ formatAge(ageInMonths(store.current.birthday, new Date(form.measureDate + 'T00:00:00'))) }}</div>
          </div>
          <div class="form-item">
            <label>身高 (cm)</label>
            <input v-model="form.heightCm" type="number" step="0.1" min="0" placeholder="选填" />
          </div>
          <div class="form-item">
            <label>体重 (kg)</label>
            <input v-model="form.weightKg" type="number" step="0.01" min="0" placeholder="选填" />
          </div>
          <div class="form-item">
            <label>头围 (cm)</label>
            <input v-model="form.headCm" type="number" step="0.1" min="0" placeholder="选填" />
          </div>
          <div class="form-item">
            <label>备注</label>
            <input v-model="form.note" placeholder="选填，如：体检数据" />
          </div>
          <button class="btn btn-primary" @click="save">保存</button>
          <p class="hint" style="margin-top: 8px">同一天重复保存会更新当天记录</p>
        </div>

        <!-- 历史记录 -->
        <div class="card">
          <h3 class="sub-title">📋 历史记录（{{ records.length }}）</h3>
          <div v-if="!records.length" class="muted">还没有测量记录</div>
          <table v-else class="rec-table">
            <thead>
              <tr>
                <th>日期</th>
                <th>月龄</th>
                <th>身高</th>
                <th>体重</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="r in reverseRecords" :key="r.id">
                <td>{{ r.measure_date }}</td>
                <td>{{ ageAt(r.measure_date) }}</td>
                <td>{{ r.height_cm ? r.height_cm + ' cm' : '—' }}</td>
                <td>{{ r.weight_kg ? r.weight_kg + ' kg' : '—' }}</td>
                <td><button class="del-btn" @click="deleting = r">删除</button></td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <ConfirmDialog
        v-if="deleting"
        title="删除测量记录"
        :message="`确定删除 ${deleting.measure_date} 的测量记录吗？`"
        danger
        confirm-text="删除"
        @close="deleting = null"
        @confirm="confirmDelete"
      />
    </template>
  </div>
</template>

<style scoped>
.metric-row {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}
.metric-btn {
  padding: 8px 20px;
  border-radius: 999px;
  background: #fff;
  border: 1.5px solid var(--border);
  color: var(--text-secondary);
}
.metric-btn.active {
  background: linear-gradient(135deg, var(--primary-light), var(--primary));
  border-color: transparent;
  color: #fff;
  font-weight: 500;
}
.chart-card {
  margin-bottom: 16px;
}
.two-col-layout {
  display: grid;
  grid-template-columns: 300px 1fr;
  gap: 14px;
  align-items: start;
}
.sub-title {
  font-size: 15px;
  margin-bottom: 12px;
}
.hint {
  font-size: 12px;
  color: var(--text-light);
  margin-top: 3px;
}
.muted {
  color: var(--text-light);
  font-size: 13px;
}
.rec-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 13.5px;
}
.rec-table th {
  text-align: left;
  color: var(--text-light);
  font-weight: 500;
  padding: 6px 8px;
  border-bottom: 1.5px solid var(--border);
}
.rec-table td {
  padding: 7px 8px;
  border-bottom: 1px solid #faf3ec;
}
.del-btn {
  background: none;
  color: var(--text-light);
  font-size: 12.5px;
}
.del-btn:hover {
  color: var(--danger);
}
@media (max-width: 900px) {
  .two-col-layout {
    grid-template-columns: 1fr;
  }
}
</style>
