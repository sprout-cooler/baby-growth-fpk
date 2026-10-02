import { createRouter, createWebHistory } from 'vue-router';
import TimelineView from '../views/TimelineView.vue';

const routes = [
  { path: '/', redirect: '/timeline' },
  { path: '/timeline', name: 'timeline', component: TimelineView },
  { path: '/photos', name: 'photos', component: () => import('../views/PhotosView.vue') },
  { path: '/growth', name: 'growth', component: () => import('../views/GrowthView.vue') },
  { path: '/milestones', name: 'milestones', component: () => import('../views/MilestonesView.vue') },
  { path: '/reports', name: 'reports', component: () => import('../views/ReportsView.vue') },
  { path: '/knowledge', name: 'knowledge', component: () => import('../views/KnowledgeView.vue') },
  { path: '/settings', name: 'settings', component: () => import('../views/SettingsView.vue') },
  {
    // 只读分享页：独立布局（App.vue 按 /share/ 前缀分流）
    path: '/share/:token',
    name: 'share',
    component: () => import('../views/ShareView.vue'),
  },
];

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
});

export default router;
