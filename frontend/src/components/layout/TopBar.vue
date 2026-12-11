<script setup>
import { useChildrenStore } from '../../stores/children';
import ChildSwitcher from './ChildSwitcher.vue';

const store = useChildrenStore();
</script>

<template>
  <header class="topbar">
    <div class="topbar-brand">
      <span class="brand-icon">👶</span>
      <span class="brand-name">宝宝成长记</span>
      <!-- 版本徽章挂载点：由 public/fn-app-chrome.js 从 /api/health 读到版本后填入 -->
      <span class="fn-ver-badge" data-fn-version></span>
    </div>
    <ChildSwitcher />
  </header>
</template>

<style scoped>
.topbar {
  height: 56px;
  flex-shrink: 0;
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 0 20px;
  background: linear-gradient(90deg, #fff3e8, #ffe9db);
  border-bottom: 1px solid var(--border);
  z-index: 20;
}
.topbar-brand {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 17px;
  font-weight: 600;
  color: var(--primary-dark);
}
.brand-icon {
  font-size: 22px;
}
</style>
