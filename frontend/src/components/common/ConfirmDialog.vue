<script setup>
import Modal from './Modal.vue';

const props = defineProps({
  title: { type: String, default: '确认操作' },
  message: { type: String, default: '' },
  danger: { type: Boolean, default: false },
  confirmText: { type: String, default: '确认' },
});
const emit = defineEmits(['confirm', 'close']);
</script>

<template>
  <Modal :title="title" width="400px" @close="emit('close')">
    <p style="margin-bottom: 18px">{{ message }}</p>
    <div style="display: flex; gap: 10px; justify-content: flex-end">
      <button class="btn btn-ghost" @click="emit('close')">取消</button>
      <button class="btn" :class="danger ? 'btn-danger-ghost' : 'btn-primary'" @click="emit('confirm')">
        {{ confirmText }}
      </button>
    </div>
  </Modal>
</template>
