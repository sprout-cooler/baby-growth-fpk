<script setup>
import { ref, watch, computed } from 'vue';
import { useChildrenStore } from '../stores/children';
import { get, post, put, patch, mediaUrl } from '../api';
import PhotoUploader from '../components/photos/PhotoUploader.vue';
import PhotoViewer from '../components/photos/PhotoViewer.vue';
import EmptyState from '../components/common/EmptyState.vue';
import Modal from '../components/common/Modal.vue';
import ConfirmDialog from '../components/common/ConfirmDialog.vue';
import { useToast } from '../utils/toast';
import { monthLabel } from '../utils/format';

const store = useChildrenStore();
const toast = useToast();

const albums = ref([]);
const activeAlbum = ref(''); // ''=全部, 'none'=未分类, 数字=相册 id
const photos = ref([]);
const total = ref(0);
const page = ref(1);
const hasMore = ref(false);
const loading = ref(false);

const viewerIndex = ref(-1);
const showViewer = computed(() => viewerIndex.value >= 0);
const editPhoto = ref(null);
const deleteIds = ref(null);
const selected = ref(new Set());
const selectMode = ref(false);

const showAlbumModal = ref(false);
const albumForm = ref({ name: '', editing: null });

async function loadAlbums() {
  if (!store.currentId) return;
  const res = await get(`/api/albums?childId=${store.currentId}`);
  albums.value = res.data || [];
}

async function load(append = false) {
  if (!store.currentId) return;
  loading.value = true;
  try {
    const params = new URLSearchParams();
    params.set('childId', store.currentId);
    params.set('page', String(page.value));
    if (activeAlbum.value) params.set('albumId', String(activeAlbum.value));
    const res = await get(`/api/photos?${params.toString()}`);
    const items = res.data.items || [];
    photos.value = append ? photos.value.concat(items) : items;
    total.value = res.data.total;
    hasMore.value = res.data.hasMore;
  } finally {
    loading.value = false;
  }
}

watch(
  () => store.currentId,
  () => {
    activeAlbum.value = '';
    selected.value = new Set();
    selectMode.value = false;
    page.value = 1;
    loadAlbums();
    load();
  },
  { immediate: true }
);

watch(activeAlbum, () => {
  page.value = 1;
  selected.value = new Set();
  load();
});

function loadMore() {
  page.value += 1;
  load(true);
}

function groupByMonth(list) {
  const groups = [];
  let last = '';
  for (const p of list) {
    const m = monthLabel(p.shot_at || p.created_at);
    if (m !== last) {
      groups.push({ month: m, items: [] });
      last = m;
    }
    groups[groups.length - 1].items.push(p);
  }
  return groups;
}

/* 相册管理 */
function openAlbumModal(album) {
  albumForm.value = album ? { name: album.name, editing: album } : { name: '', editing: null };
  showAlbumModal.value = true;
}

async function saveAlbum() {
  if (!albumForm.value.name.trim()) return toast.error('请输入相册名');
  try {
    if (albumForm.value.editing) {
      await put(`/api/albums/${albumForm.value.editing.id}`, { name: albumForm.value.name });
    } else {
      await post('/api/albums', { childId: store.currentId, name: albumForm.value.name });
    }
    showAlbumModal.value = false;
    loadAlbums();
  } catch (e) {
    toast.error(e.message);
  }
}

async function removeAlbum(album) {
  if (!confirm(`删除相册「${album.name}」？相册内的照片会变为未分类，不会删除照片本身。`)) return;
  try {
    const res = await fetch(`/app/baby-growth/api/albums/${album.id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('删除失败');
    if (album.id === Number(activeAlbum.value)) activeAlbum.value = '';
    await loadAlbums();
    load();
  } catch (e) {
    toast.error(e.message);
  }
}

/* 编辑照片信息 */
const editForm = ref({});
const eventOptions = ref([]);

async function openEdit(photo) {
  editPhoto.value = photo;
  editForm.value = {
    albumId: photo.album_id || 'none',
    shotAt: (photo.shot_at || '').slice(0, 16),
    note: photo.note || '',
    tagsText: (photo.tags || []).join(','),
  };
  try {
    const res = await get(`/api/events?childId=${store.currentId}&limit=50`);
    eventOptions.value = (res.data.items || []).map((e) => ({ id: e.id, title: e.title }));
  } catch (e) {
    eventOptions.value = [];
  }
}

async function saveEdit() {
  try {
    await patch(`/api/photos/${editPhoto.value.id}`, {
      albumId: editForm.value.albumId === 'none' ? null : editForm.value.albumId || null,
      shotAt: editForm.value.shotAt || '',
      note: editForm.value.note,
      tags: editForm.value.tagsText
        .split(/[,，]/)
        .map((s) => s.trim())
        .filter(Boolean),
    });
    toast.success('已保存');
    editPhoto.value = null;
    load();
    loadAlbums();
  } catch (e) {
    toast.error(e.message);
  }
}

/* 批量删除 */
function toggleSelect(id) {
  const s = new Set(selected.value);
  if (s.has(id)) s.delete(id);
  else s.add(id);
  selected.value = s;
}

async function confirmDelete() {
  try {
    await post('/api/photos/batch-delete', { ids: [...selected.value] });
    toast.success('已删除');
    selected.value = new Set();
    selectMode.value = false;
    page.value = 1;
    load();
    loadAlbums();
  } catch (e) {
    toast.error(e.message);
  }
}
</script>

<template>
  <div class="page">
    <div v-if="store.loaded && !store.hasChildren">
      <EmptyState icon="👶" text="还没有宝宝档案" hint="先在「设置」中创建宝宝档案">
        <router-link to="/settings"><button class="btn btn-primary" style="margin-top: 14px">去创建</button></router-link>
      </EmptyState>
    </div>

    <template v-else-if="store.current">
      <div class="head-row">
        <div>
          <h1 class="page-title">照片</h1>
          <p class="page-sub">共 {{ total }} 张照片</p>
        </div>
        <PhotoUploader :child-id="store.currentId" @uploaded="page = 1; load(); loadAlbums()" />
      </div>

      <!-- 相册条 -->
      <div class="album-bar">
        <button class="album-chip" :class="{ active: activeAlbum === '' }" @click="activeAlbum = ''">全部</button>
        <button class="album-chip" :class="{ active: activeAlbum === 'none' }" @click="activeAlbum = 'none'">未分类</button>
        <button
          v-for="a in albums"
          :key="a.id"
          class="album-chip"
          :class="{ active: activeAlbum === a.id }"
          @click="activeAlbum = a.id"
        >
          📁 {{ a.name }} ({{ a.photo_count }})
        </button>
        <button class="album-chip add" @click="openAlbumModal(null)">＋ 新建相册</button>
      </div>

      <!-- 编辑模式操作条 -->
      <div v-if="selectMode" class="select-bar">
        <span>已选 {{ selected.size }} 张</span>
        <button class="btn btn-danger-ghost btn-sm" :disabled="!selected.size" @click="deleteIds = [...selected]">删除所选</button>
        <button class="btn btn-ghost btn-sm" @click="selectMode = false; selected = new Set()">取消</button>
      </div>
      <div v-else class="select-bar">
        <button class="btn btn-ghost btn-sm" @click="selectMode = true">☑️ 批量管理</button>
      </div>

      <!-- 照片墙：按月分组 -->
      <div v-for="g in groupByMonth(photos)" :key="g.month" class="month-group">
        <div class="month-label">{{ g.month }}</div>
        <div class="wall">
          <div
            v-for="p in g.items"
            :key="p.id"
            class="cell"
            :class="{ selected: selected.has(p.id) }"
            @click="selectMode ? toggleSelect(p.id) : (viewerIndex = photos.indexOf(p))"
          >
            <img :src="mediaUrl(`/api/photos/file/${p.id}/thumb`)" loading="lazy" alt="" />
            <span v-if="selectMode" class="check">{{ selected.has(p.id) ? '✓' : '' }}</span>
            <span v-else-if="p.note" class="note-dot" title="有备注">📝</span>
          </div>
        </div>
      </div>

      <div v-if="hasMore" class="load-more">
        <button class="btn btn-ghost" :disabled="loading" @click="loadMore">
          {{ loading ? '加载中…' : '加载更多' }}
        </button>
      </div>
      <EmptyState v-if="!photos.length && !loading" icon="📷" text="还没有照片" hint="点击「批量上传照片」开始记录" />

      <!-- 大图查看 -->
      <PhotoViewer
        v-if="showViewer"
        :photos="photos"
        :index="viewerIndex"
        @update:index="viewerIndex = $event"
        @close="viewerIndex = -1"
        @edit="openEdit"
      />

      <!-- 相册弹窗 -->
      <Modal v-if="showAlbumModal" :title="albumForm.editing ? '编辑相册' : '新建相册'" width="380px" @close="showAlbumModal = false">
        <div class="form-item">
          <label>相册名</label>
          <input v-model="albumForm.name" placeholder="例如：百天照" maxlength="20" @keydown.enter="saveAlbum" />
        </div>
        <div style="display: flex; gap: 10px; justify-content: flex-end">
          <button
            v-if="albumForm.editing"
            class="btn btn-danger-ghost"
            @click="removeAlbum(albumForm.editing); showAlbumModal = false"
          >
            删除相册
          </button>
          <button class="btn btn-ghost" @click="showAlbumModal = false">取消</button>
          <button class="btn btn-primary" @click="saveAlbum">保存</button>
        </div>
      </Modal>

      <!-- 照片信息编辑 -->
      <Modal v-if="editPhoto" title="照片信息" width="420px" @close="editPhoto = null">
        <div class="form-item">
          <label>所属相册</label>
          <select v-model="editForm.albumId">
            <option value="none">未分类</option>
            <option v-for="a in albums" :key="a.id" :value="String(a.id)">{{ a.name }}</option>
          </select>
        </div>
        <div class="form-item">
          <label>拍摄时间</label>
          <input v-model="editForm.shotAt" type="datetime-local" />
        </div>
        <div class="form-item">
          <label>标签（逗号分隔）</label>
          <input v-model="editForm.tagsText" placeholder="例如：游泳,笑" />
        </div>
        <div class="form-item">
          <label>备注</label>
          <textarea v-model="editForm.note" rows="2"></textarea>
        </div>
        <div style="display: flex; justify-content: flex-end">
          <button class="btn btn-primary" @click="saveEdit">保存</button>
        </div>
      </Modal>

      <ConfirmDialog
        v-if="deleteIds"
        title="删除照片"
        :message="`确定删除选中的 ${deleteIds.length} 张照片吗？原图与缩略图会一并删除且无法恢复。`"
        danger
        confirm-text="删除"
        @close="deleteIds = null"
        @confirm="confirmDelete"
      />
    </template>
  </div>
</template>

<style scoped>
.head-row {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 12px;
  flex-wrap: wrap;
  margin-bottom: 12px;
}
.album-bar {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
  margin-bottom: 10px;
}
.album-chip {
  padding: 6px 14px;
  border-radius: 999px;
  background: #fff;
  border: 1.5px solid var(--border);
  font-size: 13px;
  color: var(--text-secondary);
}
.album-chip.active {
  background: linear-gradient(135deg, var(--primary-light), var(--primary));
  border-color: transparent;
  color: #fff;
  font-weight: 500;
}
.album-chip.add {
  border-style: dashed;
  color: var(--primary-dark);
}
.select-bar {
  display: flex;
  gap: 10px;
  align-items: center;
  margin-bottom: 12px;
  font-size: 13px;
  color: var(--text-secondary);
}
.month-label {
  font-weight: 600;
  color: var(--primary-dark);
  margin: 14px 0 8px;
}
.wall {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(110px, 1fr));
  gap: 6px;
}
.cell {
  aspect-ratio: 1;
  border-radius: 8px;
  overflow: hidden;
  position: relative;
  cursor: pointer;
  background: var(--bg-soft);
}
.cell img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform 0.2s;
}
.cell:hover img {
  transform: scale(1.04);
}
.cell.selected {
  outline: 3px solid var(--primary);
  outline-offset: -3px;
}
.check {
  position: absolute;
  right: 6px;
  top: 6px;
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: rgba(255, 255, 255, 0.85);
  color: var(--primary-dark);
  font-size: 14px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
}
.note-dot {
  position: absolute;
  left: 6px;
  bottom: 6px;
  font-size: 13px;
}
.load-more {
  text-align: center;
  padding: 16px 0;
}
@media (max-width: 768px) {
  .wall {
    grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  }
}
</style>
