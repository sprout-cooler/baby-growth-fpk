/** 前端缩略图生成：createImageBitmap + canvas，输出 Blob */
const THUMB_MAX = 400;

/**
 * 生成缩略图 Blob（最长边 400px，JPEG 0.82）
 * @returns {Promise<Blob>}
 */
export async function makeThumb(file, maxSize = THUMB_MAX) {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(maxSize / Math.max(bitmap.width, bitmap.height), 1);
    const w = Math.max(Math.round(bitmap.width * scale), 1);
    const h = Math.max(Math.round(bitmap.height * scale), 1);
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0, w, h);
    return await new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('缩略图生成失败'))),
        'image/jpeg',
        0.82
      );
    });
  } finally {
    bitmap.close && bitmap.close();
  }
}

/** 读取图片尺寸 */
export async function imageSize(file) {
  const bitmap = await createImageBitmap(file);
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close && bitmap.close();
  return size;
}

/**
 * 头像缩略图（正方形居中裁剪 256px）
 */
export async function makeAvatar(file) {
  const bitmap = await createImageBitmap(file);
  try {
    const side = Math.min(bitmap.width, bitmap.height);
    const sx = (bitmap.width - side) / 2;
    const sy = (bitmap.height - side) / 2;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, sx, sy, side, side, 0, 0, 256, 256);
    return await new Promise((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error('头像处理失败'))),
        'image/jpeg',
        0.85
      );
    });
  } finally {
    bitmap.close && bitmap.close();
  }
}
