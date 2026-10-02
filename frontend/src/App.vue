<script setup>
import { computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { useChildrenStore } from './stores/children';

const route = useRoute();
const store = useChildrenStore();
const isShare = computed(() => route.path.startsWith('/share/'));

onMounted(() => {
  store.load().catch(() => {});
});
</script>

<template>
  <!-- 分享页：独立布局，无导航 -->
  <router-view v-if="isShare" />

  <!-- 主布局 -->
  <div v-else class="app-layout">
    <TopBar />
    <div class="app-body">
      <SideNav class="app-sidenav no-print" />
      <main class="app-main">
        <router-view />
      </main>
    </div>
    <TabBar class="app-tabbar no-print" />
    <Toast />
  </div>
</template>

<script>
import TopBar from './components/layout/TopBar.vue';
import SideNav from './components/layout/SideNav.vue';
import TabBar from './components/layout/TabBar.vue';
import Toast from './components/common/Toast.vue';

export default {
  components: { TopBar, SideNav, TabBar, Toast },
};
</script>

<style scoped>
.app-layout {
  display: flex;
  flex-direction: column;
  height: 100vh;
}
.app-body {
  flex: 1;
  display: flex;
  overflow: hidden;
}
.app-sidenav {
  flex-shrink: 0;
}
.app-main {
  flex: 1;
  overflow-y: auto;
}
.app-tabbar {
  display: none;
}
@media (max-width: 768px) {
  .app-sidenav {
    display: none;
  }
  .app-tabbar {
    display: block;
  }
}
</style>
