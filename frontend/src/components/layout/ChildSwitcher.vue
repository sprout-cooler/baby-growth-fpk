<script setup>
import { ref, onMounted, onBeforeUnmount } from 'vue';
import { useRouter } from 'vue-router';
import { useChildrenStore } from '../../stores/children';
import { mediaUrl } from '../../api';

const store = useChildrenStore();
const router = useRouter();
const open = ref(false);
const wrap = ref(null);

function toggle() {
  open.value = !open.value;
}

function pick(id) {
  store.select(id);
  open.value = false;
}

function manage() {
  open.value = false;
  router.push('/settings');
}

function onClickOutside(e) {
  if (wrap.value && !wrap.value.contains(e.target)) open.value = false;
}

onMounted(() => document.addEventListener('click', onClickOutside));
onBeforeUnmount(() => document.removeEventListener('click', onClickOutside));
</script>

<template>
  <div ref="wrap" class="switcher">
    <button class="switcher-btn" @click="toggle">
      <template v-if="store.current">
        <img
          v-if="store.current.avatar_thumb"
          class="avatar"
          :src="mediaUrl(`/api/children/${store.current.id}/avatar`)"
          alt=""
        />
        <span v-else class="avatar avatar-placeholder">
          {{ store.current.gender === 'female' ? '👧' : '👦' }}
        </span>
        <span class="name">{{ store.current.name }}</span>
      </template>
      <template v-else>
        <span class="avatar avatar-placeholder">👶</span>
        <span class="name">{{ store.loaded ? '添加宝宝' : '加载中…' }}</span>
      </template>
      <span class="caret">▾</span>
    </button>

    <transition name="drop">
      <div v-if="open" class="dropdown">
        <div
          v-for="c in store.children"
          :key="c.id"
          class="dropdown-item"
          :class="{ active: c.id === store.currentId }"
          @click="pick(c.id)"
        >
          <img
            v-if="c.avatar_thumb"
            class="avatar sm"
            :src="mediaUrl(`/api/children/${c.id}/avatar`)"
            alt=""
          />
          <span v-else class="avatar sm avatar-placeholder">
            {{ c.gender === 'female' ? '👧' : '👦' }}
          </span>
          <span>{{ c.name }}</span>
          <span v-if="c.id === store.currentId" class="check">✓</span>
        </div>
        <div class="dropdown-item manage" @click="manage">
          <span class="avatar sm avatar-placeholder">⚙️</span>
          <span>管理宝宝档案</span>
        </div>
      </div>
    </transition>
  </div>
</template>

<style scoped>
.switcher {
  position: relative;
}
.switcher-btn {
  display: flex;
  align-items: center;
  gap: 8px;
  background: #fff;
  border: 1.5px solid var(--border);
  border-radius: 999px;
  padding: 5px 12px 5px 6px;
  transition: box-shadow 0.2s;
}
.switcher-btn:hover {
  box-shadow: var(--shadow);
}
.avatar {
  width: 30px;
  height: 30px;
  border-radius: 50%;
  object-fit: cover;
  background: var(--bg-soft);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}
.avatar.sm {
  width: 26px;
  height: 26px;
}
.avatar-placeholder {
  font-size: 16px;
}
.name {
  font-weight: 500;
  max-width: 100px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.caret {
  color: var(--text-light);
  font-size: 12px;
}
.dropdown {
  position: absolute;
  right: 0;
  top: calc(100% + 8px);
  min-width: 200px;
  background: #fff;
  border-radius: var(--radius);
  box-shadow: var(--shadow-lg);
  padding: 6px;
  z-index: 50;
}
.dropdown-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 9px 12px;
  border-radius: var(--radius-sm);
  cursor: pointer;
}
.dropdown-item:hover {
  background: var(--bg-soft);
}
.dropdown-item.active {
  background: var(--pink-soft);
}
.check {
  margin-left: auto;
  color: var(--primary);
}
.manage {
  color: var(--text-secondary);
  border-top: 1px solid var(--border);
  border-radius: 0 0 var(--radius-sm) var(--radius-sm);
  margin-top: 4px;
}
.drop-enter-active,
.drop-leave-active {
  transition: all 0.15s ease;
}
.drop-enter-from,
.drop-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
