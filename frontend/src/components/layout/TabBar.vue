<script setup>
const tabs = [
  { path: '/timeline', icon: '🕰️', label: '时间轴' },
  { path: '/photos', icon: '📷', label: '照片' },
  { path: '/growth', icon: '📈', label: '曲线' },
  { path: '/milestones', icon: '⭐', label: '里程碑' },
  { path: '/settings', icon: '⚙️', label: '更多' },
];
</script>

<template>
  <nav class="tabbar">
    <router-link v-for="t in tabs" :key="t.path" :to="t.path" class="tab" active-class="active">
      <span class="icon">{{ t.icon }}</span>
      <span class="label">{{ t.label }}</span>
    </router-link>
  </nav>
</template>

<style scoped>
.tabbar {
  position: fixed;
  bottom: 0;
  left: 0;
  right: 0;
  height: 58px;
  background: #fff;
  border-top: 1px solid var(--border);
  display: flex;
  z-index: 30;
  padding-bottom: env(safe-area-inset-bottom);
}
.tab {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 1px;
  color: var(--text-light);
  font-size: 11px;
}
.tab .icon {
  font-size: 20px;
}
.tab.active {
  color: var(--primary-dark);
  font-weight: 500;
}
</style>
