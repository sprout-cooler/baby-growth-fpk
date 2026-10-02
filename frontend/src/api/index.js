/** API 封装：统一前缀（相对网关路径）、JSON/FormData、错误处理 */
const BASE = (import.meta.env.BASE_URL || '/app/baby-growth/').replace(/\/$/, '');

export function apiUrl(path) {
  // BASE 无尾斜杠、path 补全为相对段，中间必须保留 '/'
  return `${BASE}/${path.startsWith('/') ? path.slice(1) : path}`;
}

async function request(path, options = {}) {
  const url = apiUrl(path);
  let res;
  try {
    res = await fetch(url, options);
  } catch (e) {
    throw new Error('网络请求失败，请检查与服务器的连接');
  }
  let body = null;
  try {
    body = await res.json();
  } catch (e) {
    /* 非 JSON 响应（如文件流） */
  }
  if (!res.ok) {
    const err = new Error((body && body.msg) || `请求失败 (${res.status})`);
    err.status = res.status;
    err.body = body;
    throw err;
  }
  return body !== null ? body : res;
}

export function get(path) {
  return request(path);
}

export function post(path, data) {
  return request(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

export function put(path, data) {
  return request(path, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

export function patch(path, data) {
  return request(path, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  });
}

export function del(path) {
  return request(path, { method: 'DELETE' });
}

export function upload(path, formData) {
  return request(path, { method: 'POST', body: formData });
}

/** 媒体文件 URL（缩略图/原图/音频） */
export function mediaUrl(path) {
  return apiUrl(path);
}
