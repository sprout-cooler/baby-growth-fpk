import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { get } from '../api';

/** 子女列表 + 当前选中子女（localStorage 持久化） */
export const useChildrenStore = defineStore('children', () => {
  const children = ref([]);
  const currentId = ref(null);
  const loaded = ref(false);

  const current = computed(() => children.value.find((c) => c.id === currentId.value) || null);
  const hasChildren = computed(() => children.value.length > 0);

  const STORAGE_KEY = 'baby-growth:current-child';

  async function load() {
    const res = await get('/api/children');
    children.value = res.data || [];
    loaded.value = true;
    // 恢复/校正当前选择
    const saved = parseInt(localStorage.getItem(STORAGE_KEY), 10);
    if (saved && children.value.some((c) => c.id === saved)) {
      currentId.value = saved;
    } else if (children.value.length) {
      currentId.value = children.value[0].id;
    } else {
      currentId.value = null;
    }
    if (currentId.value) localStorage.setItem(STORAGE_KEY, String(currentId.value));
  }

  function select(id) {
    currentId.value = id;
    localStorage.setItem(STORAGE_KEY, String(id));
  }

  return { children, currentId, current, hasChildren, loaded, load, select };
});
