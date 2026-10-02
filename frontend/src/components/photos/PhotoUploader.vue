<script setup>
import { ref } from 'vue';
import { upload } from '../../api';
import { makeThumb, imageSize } from '../../utils/thumb';
import exifr from 'exifr';
import { useToast } from '../../utils/toast';

const props = defineProps({
  childId: { type: [Number, String], default: null },
  albums: { type: Array, default: () => [] },
  events: { type: Array, default: () => [] },
});
const emit = defineEmits(['uploaded']);

const toast = useToast();
const inputEl = ref(null);
const queue = ref([]); // { file, thumb(blob), shotAt, width, height }
const uploading = ref(false);
const progress = ref(0);

async function onPick(e) {
  const files = Array.from(e.target.files || []);
  e.target.value = '';
  if (!files.length) return;
  if (!props.childId) return toast.error('请先选择宝宝');

  const HEIC = /\.(heic|heif)$/i;
  const list = [];
  for (const file of files) {
    if (HEIC.test(file.name)) {
      toast.error(`${file.name}：HEIC 格式暂不支持，请使用 JPEG/PNG/WebP`);
      continue;
    }
    if (!/^image\//.test(file.type)) continue;
    try {
      const [thumb, size] = await Promise.all([makeThumb(file), imageSize(file)]);
      let shotAt = '';
      try {
        const exif = await exifr.parse(file, ['DateTimeOriginal']);
        if (exif && exif.DateTimeOriginal) {
          const d = exif.DateTimeOriginal;
          const pad = (n) => String(n).padStart(2, '0');
          shotAt = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
        }
      } catch (err) {
        /* 无 EXIF */
      }
      list.push({ file, thumb, shotAt, width: size.width, height: size.height });
    } catch (err) {
      toast.error(`${file.name}：无法读取图片`);
    }
  }
  if (!list.length) return;
  // 批量分批（每批 10 张）
  for (let i = 0; i < list.length; i += 10) {
    queue.value = list.slice(i, i + 10);
    await flush();
  }
  queue.value = [];
}

async function flush() {
  uploading.value = true;
  progress.value = 0;
  try {
    const fd = new FormData();
    fd.append('childId', props.childId);
    const metas = [];
    queue.value.forEach((q, i) => {
      fd.append('originals', q.file, q.file.name);
      fd.append('thumbs', q.thumb, `t_${q.file.name}.jpg`);
      metas.push({ shotAt: q.shotAt, width: q.width, height: q.height });
    });
    fd.append('metas', JSON.stringify(metas));
    const res = await upload('/api/photos/batch', fd);
    progress.value = 100;
    toast.success(`成功上传 ${res.data.saved} 张照片`);
    emit('uploaded');
  } catch (e) {
    toast.error(e.message);
  } finally {
    uploading.value = false;
  }
}
</script>

<template>
  <div class="uploader">
    <button class="btn btn-primary" :disabled="uploading || !childId" @click="inputEl.click()">
      {{ uploading ? `上传中… ${progress ? progress + '%' : ''}` : '📤 批量上传照片' }}
    </button>
    <input
      ref="inputEl"
      type="file"
      accept="image/jpeg,image/png,image/webp,image/gif"
      multiple
      style="display: none"
      @change="onPick"
    />
    <span class="hint">支持 JPEG/PNG/WebP，单次最多 10 张，自动提取拍摄时间并生成缩略图</span>
  </div>
</template>

<style scoped>
.uploader {
  display: flex;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}
.hint {
  font-size: 12px;
  color: var(--text-light);
}
</style>
