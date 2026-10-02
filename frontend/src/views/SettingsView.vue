<script setup>
import { ref, watch, computed } from 'vue';
import { useChildrenStore } from '../stores/children';
import { get, post, put, del, upload, mediaUrl } from '../api';
import Modal from '../components/common/Modal.vue';
import ConfirmDialog from '../components/common/ConfirmDialog.vue';
import EmptyState from '../components/common/EmptyState.vue';
import { useToast } from '../utils/toast';
import { makeAvatar } from '../utils/thumb';
import { formatAge } from '../utils/age';
import { fileSize } from '../utils/format';
import { ageInMonths } from '../utils/age';

const store = useChildrenStore();
const toast = useToast();

const activeTab = ref('children');

/* ============ 子女档案 ============ */
const showChildModal = ref(false);
const editingChild = ref(null);
const deleteChild = ref(null);
const childForm = ref({});
const avatarFile = ref(null);
const avatarPreview = ref('');
const savingChild = ref(false);

function openChildModal(child) {
  editingChild.value = child || null;
  childForm.value = child
    ? {
        name: child.name,
        gender: child.gender,
        birthday: child.birthday,
        blood_type: child.blood_type || '',
        height_baseline: child.height_baseline ?? '',
        weight_baseline: child.weight_baseline ?? '',
        note: child.note || '',
      }
    : { name: '', gender: 'male', birthday: '', blood_type: '', height_baseline: '', weight_baseline: '', note: '' };
  avatarFile.value = null;
  avatarPreview.value = '';
  showChildModal.value = true;
}

function onAvatarPick(e) {
  const file = e.target.files[0];
  if (!file) return;
  avatarFile.value = file;
  const reader = new FileReader();
  reader.onload = () => (avatarPreview.value = reader.result);
  reader.readAsDataURL(file);
}

async function saveChild() {
  if (!childForm.value.name.trim()) return toast.error('请填写宝宝昵称');
  if (!childForm.value.birthday) return toast.error('请选择出生日期');
  savingChild.value = true;
  try {
    const fd = new FormData();
    for (const [k, v] of Object.entries(childForm.value)) fd.append(k, v ?? '');
    if (avatarFile.value) {
      const blob = await makeAvatar(avatarFile.value);
      fd.append('avatar', blob, 'avatar.jpg');
    }
    // FormData 用 fetch 直接发
    const { apiUrl } = await import('../api');
    const url = editingChild.value
      ? apiUrl(`/api/children/${editingChild.value.id}`)
      : apiUrl('/api/children');
    const res = await fetch(url, { method: editingChild.value ? 'PUT' : 'POST', body: fd });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error((body && body.msg) || '保存失败');
    }
    toast.success(editingChild.value ? '档案已更新' : '宝宝档案创建成功 🎉');
    showChildModal.value = false;
    await store.load();
    if (!editingChild.value && store.children.length) {
      store.select(store.children[store.children.length - 1].id);
    }
  } catch (e) {
    toast.error(e.message);
  } finally {
    savingChild.value = false;
  }
}

async function confirmDeleteChild() {
  const c = deleteChild.value;
  if (!c) return;
  try {
    await del(`/api/children/${c.id}`);
    toast.success('已删除');
    deleteChild.value = null;
    await store.load();
  } catch (e) {
    toast.error(e.message);
  }
}

/* ============ 亲友共享 ============ */
const shares = ref([]);
const sharePort = ref(9602);
const showShareModal = ref(false);
const shareForm = ref({ note: '', expiresAt: '' });
const shareChildId = ref(null);

async function loadShares() {
  if (!store.currentId) return;
  const res = await get(`/api/shares?childId=${store.currentId}`);
  shares.value = res.data.items || [];
  sharePort.value = res.data.sharePort || 9602;
}

function openShareModal() {
  shareForm.value = { note: '', expiresAt: '' };
  showShareModal.value = true;
}

async function createShare() {
  try {
    await post('/api/shares', {
      childId: store.currentId,
      note: shareForm.value.note,
      expiresAt: shareForm.value.expiresAt || null,
    });
    toast.success('分享链接已创建');
    showShareModal.value = false;
    loadShares();
  } catch (e) {
    toast.error(e.message);
  }
}

function shareLink(token) {
  return `${location.protocol}//${location.hostname}:${sharePort.value}/share/${token}`;
}

async function copyLink(row) {
  const link = shareLink(row.token);
  try {
    await navigator.clipboard.writeText(link);
    toast.success('链接已复制');
  } catch (e) {
    prompt('复制以下链接：', link);
  }
}

async function toggleRevoke(row) {
  try {
    await put(`/api/shares/${row.id}`, { revoked: !row.revoked });
    loadShares();
  } catch (e) {
    toast.error(e.message);
  }
}

async function removeShare(row) {
  if (!confirm('确定删除该分享链接？')) return;
  try {
    await del(`/api/shares/${row.id}`);
    loadShares();
  } catch (e) {
    toast.error(e.message);
  }
}

/* ============ 备份 ============ */
const backupInfo = ref(null);
const autoBackup = ref(null);
const importing = ref(false);

async function loadBackupInfo() {
  const res = await get('/api/backup/info');
  backupInfo.value = res.data;
  try {
    const auto = await get('/api/backup/auto');
    autoBackup.value = auto.data;
  } catch (e) {
    autoBackup.value = null;
  }
}

/** 自动备份时间友好展示 */
function formatLast(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

async function doExport() {
  toast.info('正在打包备份…');
  try {
    const { apiUrl } = await import('../api');
    const res = await fetch(apiUrl('/api/backup/export'));
    if (!res.ok) throw new Error('导出失败');
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `baby-growth-backup-${new Date().toISOString().slice(0, 10)}.zip`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast.success('备份已导出（同时保存在 backups 共享目录）');
  } catch (e) {
    toast.error(e.message);
  }
}

async function doImport(e) {
  const file = e.target.files[0];
  if (!file) return;
  if (!confirm('导入备份将覆盖当前全部数据（旧数据会自动留一份副本到 backups 目录），确定继续？')) {
    e.target.value = '';
    return;
  }
  importing.value = true;
  try {
    const fd = new FormData();
    fd.append('backup', file);
    const { apiUrl } = await import('../api');
    const res = await fetch(apiUrl('/api/backup/import'), { method: 'POST', body: fd });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new Error((body && body.msg) || '导入失败');
    toast.success('恢复完成');
    await store.load();
    loadBackupInfo();
  } catch (err) {
    toast.error(err.message);
  } finally {
    importing.value = false;
    e.target.value = '';
  }
}

watch(activeTab, (t) => {
  if (t === 'shares') loadShares();
  if (t === 'backup') loadBackupInfo();
});
watch(
  () => store.currentId,
  () => {
    if (activeTab.value === 'shares') loadShares();
  }
);
</script>

<template>
  <div class="page">
    <h1 class="page-title">设置</h1>
    <p class="page-sub">宝宝档案 · 亲友共享 · 数据备份</p>

    <div class="tab-row no-print">
      <button class="tab-btn" :class="{ active: activeTab === 'children' }" @click="activeTab = 'children'">👶 宝宝档案</button>
      <button class="tab-btn" :class="{ active: activeTab === 'shares' }" @click="activeTab = 'shares'">🔗 亲友共享</button>
      <button class="tab-btn" :class="{ active: activeTab === 'backup' }" @click="activeTab = 'backup'">💾 数据备份</button>
    </div>

    <!-- 子女档案 -->
    <div v-if="activeTab === 'children'">
      <div class="section-head">
        <span>管理宝宝的基本资料</span>
        <button class="btn btn-primary btn-sm" @click="openChildModal(null)">+ 添加宝宝</button>
      </div>
      <EmptyState v-if="store.loaded && !store.children.length" icon="👶" text="还没有宝宝档案" hint="点击「添加宝宝」创建第一份档案" />
      <div class="child-grid">
        <div v-for="c in store.children" :key="c.id" class="card child-card">
          <div class="child-row">
            <img
              v-if="c.avatar_thumb"
              class="big-avatar"
              :src="mediaUrl(`/api/children/${c.id}/avatar`)"
              alt=""
            />
            <span v-else class="big-avatar placeholder">{{ c.gender === 'female' ? '👧' : '👦' }}</span>
            <div class="child-info">
              <h3>{{ c.name }} <span class="gender">{{ c.gender === 'female' ? '♀' : '♂' }}</span></h3>
              <p>🎂 {{ c.birthday }}</p>
              <p v-if="c.blood_type">🩸 {{ c.blood_type }}</p>
              <p class="age">已陪伴 {{ formatAge(ageInMonths(c.birthday)) }}</p>
            </div>
          </div>
          <p v-if="c.note" class="note">{{ c.note }}</p>
          <div class="stats">
            <span>🕰️ {{ c.event_count }} 条记录</span>
            <span>📷 {{ c.photo_count }} 张照片</span>
          </div>
          <div class="child-actions">
            <button class="btn btn-ghost btn-sm" @click="openChildModal(c)">编辑</button>
            <button class="btn btn-danger-ghost btn-sm" @click="deleteChild = c">删除</button>
          </div>
        </div>
      </div>
    </div>

    <!-- 亲友共享 -->
    <div v-if="activeTab === 'shares'">
      <div class="section-head">
        <span>生成只读链接，邀请家人查看{{ store.current ? `「${store.current.name}」` : '' }}的成长记录（同一局域网内可打开）</span>
        <button class="btn btn-primary btn-sm" :disabled="!store.currentId" @click="openShareModal">+ 生成分享链接</button>
      </div>
      <EmptyState v-if="!shares.length" icon="🔗" text="还没有分享链接" hint="创建一个链接，发送给爷爷奶奶、外公外婆" />
      <div v-for="row in shares" :key="row.id" class="card share-row">
        <div class="share-main">
          <code class="token">{{ shareLink(row.token) }}</code>
          <p class="share-meta">
            <span v-if="row.note">📝 {{ row.note }}</span>
            <span>👀 {{ row.view_count }} 次浏览</span>
            <span v-if="row.expires_at">⏳ 有效期至 {{ row.expires_at.slice(0, 10) }}</span>
            <span v-else>♾️ 永久有效</span>
            <span class="state" :class="row.revoked ? 'off' : 'on'">{{ row.revoked ? '已撤销' : '生效中' }}</span>
          </p>
        </div>
        <div class="share-actions">
          <button class="btn btn-ghost btn-sm" @click="copyLink(row)">复制链接</button>
          <button class="btn btn-ghost btn-sm" @click="toggleRevoke(row)">{{ row.revoked ? '恢复' : '撤销' }}</button>
          <button class="btn btn-danger-ghost btn-sm" @click="removeShare(row)">删除</button>
        </div>
      </div>

      <Modal v-if="showShareModal" title="生成分享链接" width="420px" @close="showShareModal = false">
        <div class="form-item">
          <label>备注（如"给奶奶看"）</label>
          <input v-model="shareForm.note" placeholder="选填" />
        </div>
        <div class="form-item">
          <label>有效期</label>
          <input v-model="shareForm.expiresAt" type="date" />
          <p class="hint">留空表示永久有效。链接为只读，打开者无需登录飞牛账号。</p>
        </div>
        <div style="display: flex; justify-content: flex-end; gap: 10px">
          <button class="btn btn-ghost" @click="showShareModal = false">取消</button>
          <button class="btn btn-primary" @click="createShare">创建</button>
        </div>
      </Modal>
    </div>

    <!-- 数据备份 -->
    <div v-if="activeTab === 'backup'">
      <div class="card backup-card">
        <h3>💾 数据备份与恢复</h3>
        <p class="muted">
          所有数据保存在这台飞牛 NAS 本地：数据库在应用私有目录，照片/录音/备份在
          <code>baby-growth</code> 共享目录。家庭成员通过浏览器访问 NAS 即可看到同一份数据，天然多设备同步。
        </p>
        <div v-if="backupInfo" class="stat-row">
          <div class="stat"><b>{{ backupInfo.counts.children }}</b><span>宝宝</span></div>
          <div class="stat"><b>{{ backupInfo.counts.events }}</b><span>记录</span></div>
          <div class="stat"><b>{{ backupInfo.counts.photos }}</b><span>照片</span></div>
          <div class="stat"><b>{{ backupInfo.counts.growth }}</b><span>测量</span></div>
          <div class="stat"><b>{{ fileSize(backupInfo.mediaSize) }}</b><span>媒体体积</span></div>
        </div>
        <div v-if="autoBackup" class="auto-backup-info">
          <template v-if="autoBackup.enabled">
            <span class="pill on">⏰ 自动备份已开启</span>
            <span>每日 {{ String(autoBackup.hour).padStart(2, '0') }}:00 自动打包到 backups 共享目录 · 保留最近 {{ autoBackup.keep }} 份</span>
            <span v-if="autoBackup.last">上次：{{ formatLast(autoBackup.last.at) }}</span>
          </template>
          <template v-else>
            <span class="pill off">自动备份未开启</span>
            <span>请在应用设置中配置 AUTO_BACKUP 环境变量后重启应用</span>
          </template>
        </div>
        <div class="backup-actions">
          <button class="btn btn-primary" @click="doExport">⬇️ 导出备份（zip）</button>
          <label class="btn btn-ghost" :class="{ disabled: importing }">
            {{ importing ? '恢复中…' : '⬆️ 从备份恢复' }}
            <input type="file" accept=".zip" style="display: none" :disabled="importing" @change="doImport" />
          </label>
        </div>
        <p class="warn">⚠️ 恢复会覆盖当前数据（旧数据自动留副本到 backups 目录）；卸载应用会清除数据库，卸载前请先导出备份。</p>
      </div>
    </div>

    <!-- 子女编辑弹窗 -->
    <Modal v-if="showChildModal" :title="editingChild ? '编辑宝宝档案' : '创建宝宝档案'" width="480px" @close="showChildModal = false">
      <div class="avatar-row">
        <img v-if="avatarPreview" class="big-avatar" :src="avatarPreview" alt="" />
        <span v-else class="big-avatar placeholder">{{ childForm.gender === 'female' ? '👧' : '👦' }}</span>
        <label class="btn btn-ghost btn-sm">
          选择头像
          <input type="file" accept="image/jpeg,image/png,image/webp" style="display: none" @change="onAvatarPick" />
        </label>
      </div>
      <div class="form-item">
        <label>昵称 *</label>
        <input v-model="childForm.name" placeholder="例如：小橙子" maxlength="20" />
      </div>
      <div class="form-item">
        <label>性别</label>
        <div class="gender-row">
          <button type="button" class="cat-btn" :class="{ active: childForm.gender === 'male' }" @click="childForm.gender = 'male'">👦 男宝</button>
          <button type="button" class="cat-btn" :class="{ active: childForm.gender === 'female' }" @click="childForm.gender = 'female'">👧 女宝</button>
        </div>
      </div>
      <div class="form-item">
        <label>出生日期 *</label>
        <input v-model="childForm.birthday" type="date" />
      </div>
      <div class="form-item">
        <label>血型</label>
        <select v-model="childForm.blood_type">
          <option value="">未知</option>
          <option v-for="bt in ['A', 'B', 'AB', 'O']" :key="bt" :value="bt">{{ bt }} 型</option>
        </select>
      </div>
      <div class="two-col">
        <div class="form-item">
          <label>出生身高 (cm)</label>
          <input v-model="childForm.height_baseline" type="number" step="0.1" placeholder="选填" />
        </div>
        <div class="form-item">
          <label>出生体重 (kg)</label>
          <input v-model="childForm.weight_baseline" type="number" step="0.01" placeholder="选填" />
        </div>
      </div>
      <div class="form-item">
        <label>备注</label>
        <textarea v-model="childForm.note" rows="2" placeholder="选填"></textarea>
      </div>
      <div style="display: flex; justify-content: flex-end; gap: 10px">
        <button class="btn btn-ghost" @click="showChildModal = false">取消</button>
        <button class="btn btn-primary" :disabled="savingChild" @click="saveChild">
          {{ savingChild ? '保存中…' : '保存' }}
        </button>
      </div>
    </Modal>

    <ConfirmDialog
      v-if="deleteChild"
      title="删除宝宝档案"
      :message="`确定删除「${deleteChild.name}」的全部档案吗？该宝宝的时间轴、照片、成长曲线等数据将一并删除且无法恢复，建议先导出备份。`"
      danger
      confirm-text="确认删除"
      @close="deleteChild = null"
      @confirm="confirmDeleteChild"
    />
  </div>
</template>

<style scoped>
.tab-row {
  display: flex;
  gap: 8px;
  margin-bottom: 18px;
  flex-wrap: wrap;
}
.tab-btn {
  padding: 8px 18px;
  border-radius: 999px;
  background: #fff;
  border: 1.5px solid var(--border);
  color: var(--text-secondary);
}
.tab-btn.active {
  background: linear-gradient(135deg, var(--primary-light), var(--primary));
  border-color: transparent;
  color: #fff;
  font-weight: 500;
}
.section-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  margin-bottom: 14px;
  color: var(--text-secondary);
  font-size: 13px;
}
.child-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 14px;
}
.child-row {
  display: flex;
  gap: 14px;
  align-items: center;
}
.big-avatar {
  width: 64px;
  height: 64px;
  border-radius: 50%;
  object-fit: cover;
  background: var(--bg-soft);
  flex-shrink: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
}
.gender {
  color: var(--pink);
  font-size: 14px;
}
.child-info p {
  font-size: 13px;
  color: var(--text-secondary);
}
.child-info .age {
  color: var(--primary-dark);
}
.note {
  margin-top: 10px;
  font-size: 13px;
  color: var(--text-secondary);
  background: var(--bg-soft);
  padding: 8px 10px;
  border-radius: var(--radius-sm);
}
.stats {
  display: flex;
  gap: 14px;
  margin-top: 10px;
  font-size: 13px;
  color: var(--text-secondary);
}
.child-actions {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}
.share-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  align-items: center;
  margin-bottom: 10px;
  flex-wrap: wrap;
}
.token {
  font-size: 12px;
  background: var(--bg-soft);
  padding: 4px 8px;
  border-radius: 6px;
  word-break: break-all;
  display: inline-block;
}
.share-meta {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 12.5px;
  color: var(--text-secondary);
  margin-top: 6px;
}
.state {
  padding: 0 8px;
  border-radius: 999px;
  font-size: 12px;
}
.state.on {
  background: #e8f5e4;
  color: var(--success);
}
.state.off {
  background: #fdeeec;
  color: var(--danger);
}
.share-actions {
  display: flex;
  gap: 6px;
  flex-shrink: 0;
}
.backup-card h3 {
  margin-bottom: 8px;
}
.muted {
  color: var(--text-secondary);
  font-size: 13px;
}
.stat-row {
  display: flex;
  gap: 22px;
  margin: 16px 0;
  flex-wrap: wrap;
}
.stat {
  text-align: center;
}
.stat b {
  font-size: 20px;
  color: var(--primary-dark);
  display: block;
}
.stat span {
  font-size: 12px;
  color: var(--text-light);
}
.backup-actions {
  display: flex;
  gap: 12px;
  margin-bottom: 10px;
  flex-wrap: wrap;
}
.auto-backup-info {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
  font-size: 13px;
  color: var(--text-secondary);
  background: var(--bg-soft);
  border-radius: var(--radius-sm);
  padding: 9px 12px;
  margin-bottom: 12px;
}
.auto-backup-info .pill.on {
  background: #e8f5e4;
  color: var(--success);
}
.auto-backup-info .pill.off {
  background: #fdeeec;
  color: var(--danger);
}
.warn {
  font-size: 12.5px;
  color: var(--warning);
}
.hint {
  font-size: 12px;
  color: var(--text-light);
  margin-top: 4px;
}
.avatar-row {
  display: flex;
  align-items: center;
  gap: 14px;
  margin-bottom: 14px;
}
.gender-row,
.two-col {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 10px;
}
.cat-btn {
  padding: 9px;
  border-radius: var(--radius-sm);
  background: var(--bg-soft);
  color: var(--text-secondary);
  border: 1.5px solid transparent;
}
.cat-btn.active {
  background: var(--pink-soft);
  border-color: var(--primary-light);
  color: var(--primary-dark);
}
.disabled {
  opacity: 0.6;
  pointer-events: none;
}
</style>
