const BASE_URL = 'https://example.com'; // 请替换为你的 lvguo-web 服务端地址
const SID_STORAGE_KEY = 'lvguo.sid';
const CACHE_TTL_MS = 180000;
const _memCache = new Map();
const _inflight = new Map();
const CACHEABLE_ACTIONS = new Set(['home', 'rank', 'category.options', 'category.list', 'detail', 'seasons', 'history.list', 'favorites.list', 'reservations.list', 'comments']);


function getStoredSid() {
  try {
    return wx.getStorageSync(SID_STORAGE_KEY) || '';
  } catch (_) {
    return '';
  }
}

function saveSidFromResponse(res) {
  try {
    const cookies = [];
    if (Array.isArray(res.cookies)) {
      cookies.push(...res.cookies);
    }
    const header = res.header || {};
    const setCookie = header['Set-Cookie'] || header['set-cookie'];
    if (Array.isArray(setCookie)) {
      cookies.push(...setCookie);
    } else if (typeof setCookie === 'string') {
      cookies.push(setCookie);
    }
    for (const raw of cookies) {
      const m = String(raw).match(/lvguo_sid=([^;,\s]+)/);
      if (m && m[1]) {
        wx.setStorageSync(SID_STORAGE_KEY, m[1]);
        return m[1];
      }
    }
  } catch (_) {}
  return '';
}

function clearStoredSid() {
  try {
    wx.removeStorageSync(SID_STORAGE_KEY);
  } catch (_) {}
  invalidateCache();
}
function invalidateCache(prefix) {
  for (const k of Array.from(_memCache.keys())) {
    if (!prefix || k.startsWith(prefix)) {
      _memCache.delete(k);
    }
  }
}


/**
 * 通用 Core RPC 调用：POST ${BASE_URL}/api/call
 * 自动携带与持久保存 lvguo_sid 会话 Cookie
 */
function call(action, params = {}, opts = {}) {
  const canCache = CACHEABLE_ACTIONS.has(action) && !opts.noCache;
  const cacheKey = canCache ? `${action}:${JSON.stringify(params)}` : '';
  if (canCache) {
    const hit = _memCache.get(cacheKey);
    if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
      return Promise.resolve(hit.data);
    }
    if (_inflight.has(cacheKey)) {
      return _inflight.get(cacheKey);
    }
  }
  const reqPromise = new Promise((resolve, reject) => {
    const headers = {
      'Content-Type': 'application/json'
    };
    const sid = getStoredSid();
    if (sid) {
      headers.Cookie = `lvguo_sid=${sid}`;
    }
    wx.request({
      url: `${BASE_URL}/api/call`,
      method: 'POST',
      header: headers,
      data: { action, params },
      timeout: 20000,
      success(res) {
        saveSidFromResponse(res);
        const body = res.data;
        if (res.statusCode >= 200 && res.statusCode < 300 && body && body.ok) {
          if (canCache) {
            _memCache.set(cacheKey, { ts: Date.now(), data: body.data });
          }
          resolve(body.data);
          return;
        }
        const msg = (body && (body.error || body.message)) || `请求失败 (${res.statusCode})`;
        reject(new Error(msg));
      },
      fail(err) {
        reject(new Error((err && err.errMsg) || '网络连接失败，请检查网络'));
      }
    });
  });
  if (canCache) {
    _inflight.set(cacheKey, reqPromise);
    reqPromise.finally(() => _inflight.delete(cacheKey));
  }
  return reqPromise;
}

function buildMediaUrl(vid, quality = '720p') {
  if (!vid) return '';
  const q = encodeURIComponent(quality || '720p');
  return `${BASE_URL}/media/${encodeURIComponent(String(vid))}.mp4?q=${q}`;
}

function normalizeMediaUrl(rawUrl, vid, quality = '720p') {
  if (rawUrl && /^https?:\/\/(127\.0\.0\.1|localhost|0\.0\.0\.0)(:\d+)?\//i.test(rawUrl)) {
    const idx = rawUrl.indexOf('/media/');
    if (idx >= 0) {
      return `${BASE_URL}${rawUrl.slice(idx)}`;
    }
  }
  if (rawUrl && rawUrl.startsWith('/media/')) {
    return `${BASE_URL}${rawUrl}`;
  }
  if (rawUrl && /^https:\/\//i.test(rawUrl)) {
    return rawUrl;
  }
  return buildMediaUrl(vid, quality);
}

/**
 * 公共只读 GET 请求（不携带个人 Cookie）
 */
function getPublic(path, queryParts = []) {
  const qs = queryParts.filter(Boolean).join('&');
  const fullPath = qs ? `${path}?${qs}` : path;
  const cacheKey = `GET:${fullPath}`;
  const hit = _memCache.get(cacheKey);
  if (hit && Date.now() - hit.ts < CACHE_TTL_MS) {
    return Promise.resolve(hit.data);
  }
  if (_inflight.has(cacheKey)) {
    return _inflight.get(cacheKey);
  }
  const reqPromise = new Promise((resolve, reject) => {
    wx.request({
      url: `${BASE_URL}${fullPath}`,
      method: 'GET',
      timeout: 18000,
      success(res) {
        const body = res.data;
        if (res.statusCode >= 200 && res.statusCode < 300 && body && typeof body === 'object') {
          const data = (body.ok === true && body.data !== undefined) ? body.data : body;
          _memCache.set(cacheKey, { ts: Date.now(), data });
          resolve(data);
          return;
        }
        const msg = (body && (body.error || body.message)) || `请求失败 (${res.statusCode})`;
        reject(new Error(msg));
      },
      fail(err) {
        reject(new Error((err && err.errMsg) || '网络连接失败，请检查网络'));
      }
    });
  });
  _inflight.set(cacheKey, reqPromise);
  reqPromise.finally(() => _inflight.delete(cacheKey));
  return reqPromise;
}

function qp(k, v) {
  if (v === undefined || v === null || v === '') return '';
  return `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`;
}

// ---------------- 内容浏览与推荐 ----------------

function home() {
  return getPublic('/api/home');
}

function foryou({ channel = '16', offset = 0, cell = '', session = '' } = {}) {
  return getPublic('/api/foryou', [qp('channel', channel), qp('offset', offset), qp('cell', cell), qp('session', session)]);
}

function rank({ board = 'ranklist_hot_sc', offset = 0, session = '' } = {}) {
  return getPublic('/api/rank', [qp('board', board), qp('offset', offset), qp('session', session)]);
}

function categoryOptions(type = 'all') {
  return getPublic('/api/category/options', [qp('type', type)]);
}

function categoryList({ type = 'all', board = '', selected = {}, offset = 0, session = '' } = {}) {
  const parts = [qp('type', type), qp('board', board), qp('offset', offset), qp('session', session)];
  if (selected && typeof selected === 'object') {
    Object.keys(selected).forEach(k => {
      if (selected[k]) parts.push(qp('sel', `${k}:${selected[k]}`));
    });
  }
  return getPublic('/api/category', parts);
}

function search(q, page = 1) {
  return getPublic('/api/search', [qp('q', q), qp('page', page)]);
}

function suggest(q) {
  return getPublic('/api/suggest', [qp('q', q)]);
}

function detail(id, lite = false) {
  return call('detail', { id: String(id), lite });
}

function seasons(id, quick = false) {
  return getPublic('/api/seasons', [qp('id', String(id)), quick ? 'quick=1' : '']);
}

function comments({ id, vid = '', offset = 0 } = {}) {
  return call('comments', { id: String(id), vid: String(vid || ''), offset });
}

function sendComment({ id, vid = '', text = '', images = [], emojiScene = 0 } = {}) {
  invalidateCache('comments:'); return call('comments.send', { id: String(id), vid: String(vid || ''), text, images, emojiScene });
}

function commentReplies({ seriesId, vid = '', commentId, cursor = '' } = {}) {
  return call('comments.replies', { seriesId: String(seriesId || ''), vid: String(vid || ''), commentId: String(commentId || ''), cursor });
}

function commentLike({ commentId, liked = true } = {}) {
  return call('comments.like', { commentId: String(commentId || ''), liked: !!liked });
}

function commentReply({ seriesId, vid = '', commentId, text = '', images = [], emojiScene = 0 } = {}) {
  invalidateCache('comments:'); return call('comments.reply', { seriesId: String(seriesId || ''), vid: String(vid || ''), commentId: String(commentId || ''), text, images, emojiScene });
}

function commentUpload({ name = 'comment.jpg', mime = 'image/jpeg', data = '' } = {}) {
  return call('comments.upload', { name, mime, data });
}

function commentDelete(commentId) {
  invalidateCache('comments:'); return call('comments.delete', { commentId: String(commentId || '') });
}

function danmaku({ id, vid, startMs = 0, durationMs = 0, count = 90, cursor = '', all = false } = {}) {
  return getPublic('/api/danmaku', [
    qp('id', String(id)),
    qp('vid', String(vid)),
    startMs ? qp('startMs', startMs) : '',
    durationMs ? qp('durationMs', durationMs) : '',
    qp('count', count),
    qp('cursor', cursor),
    all ? 'all=1' : ''
  ]);
}

function sendDanmaku({ id, vid, text, offsetMs = 0, color = '#FFFFFF', mode = 'scroll' } = {}) {
  return call('danmaku.send', { id: String(id), vid: String(vid), text, offsetMs, color, mode });
}

async function play(vid, q = '720p', fresh = false) {
  const res = await call('play', { vid: String(vid), q, fresh, prefetch: false });
  if (res) {
    res.playUrl = normalizeMediaUrl(res.mediaUrl, vid, res.definition || q);
  }
  return res;
}

// ---------------- 账号登录与同步 ----------------

function me() {
  return call('me', {});
}

function loginQrStart() {
  return call('login.qr.start', {});
}

function loginQrPoll(token) {
  return call('login.qr.poll', { token });
}

function loginPhoneSend(phone, sessionId = '') {
  return call('login.phone.send', { phone, sessionId });
}

function loginPhoneLogin(sessionId, code) {
  return call('login.phone.login', { sessionId, code });
}

function loginPhoneVerify(sessionId) {
  return call('login.phone.verify', { sessionId });
}

async function logout() {
  invalidateCache();
  const res = await call('logout', {});
  invalidateCache();
  return res;
}

// ---------------- 历史 / 收藏 / 预约 / 进度 ----------------

function historyList(limit = 50, opts = {}) {
  return call('history.list', { limit }, opts);
}

function historyDelete(seriesId) {
  invalidateCache('history.list');
  return call('history.delete', { seriesId: String(seriesId || '') }).finally(() => invalidateCache('history.list'));
}

function favoritesList(opts = {}) {
  return call('favorites.list', {}, opts);
}

function favoriteSet(seriesId, add) {
  invalidateCache('favorites.list');
  invalidateCache('detail:');
  return call('favorite.set', { seriesId: String(seriesId), add: !!add }).finally(() => {
    invalidateCache('favorites.list');
    invalidateCache('detail:');
  });
}

async function reservationsList(opts = {}) {
  const [onRes, offRes] = await Promise.allSettled([
    call('reservations.list', { online: true }, opts),
    call('reservations.list', { online: false }, opts)
  ]);
  const online = (onRes.status === 'fulfilled' && onRes.value && Array.isArray(onRes.value.items)) ? onRes.value.items : [];
  const upcoming = (offRes.status === 'fulfilled' && offRes.value && Array.isArray(offRes.value.items)) ? offRes.value.items : [];
  return { online, upcoming };
}

function reservationSet(seriesId, add, online = false) {
  invalidateCache('reservations.list');
  invalidateCache('detail:');
  return call('reservation.set', { seriesId: String(seriesId), add: !!add, online: !!online }).finally(() => {
    invalidateCache('reservations.list');
    invalidateCache('detail:');
  });
}

function progressReport({ seriesId, vid, index, positionMs = 0, title = '', cover = '', episodeCount = 0 }) {
  invalidateCache('history.list'); return call('progress.report', {
    seriesId: String(seriesId),
    vid: String(vid || ''),
    index: Number(index) || 0,
    positionMs: Math.max(0, Math.round(Number(positionMs) || 0)),
    title: title || '',
    cover: cover || '',
    episodeCount: Number(episodeCount) || 0
  });
}


const _prewarmed = new Map();
function prewarm(vid, q = '720p') {
  const v = String(vid || '');
  if (!v) return;
  const key = v + '@' + q;
  const prev = _prewarmed.get(key);
  if (prev && Date.now() - prev < 300000) return;
  _prewarmed.set(key, Date.now());
  const url = buildMediaUrl(v, q);
  if (!url) return;
  wx.request({
    url,
    method: 'GET',
    header: { Range: 'bytes=0-1048575' },
    timeout: 15000,
    fail() {}
  });
}


let _prefetchedAt = 0;
function prefetchTabs() {
  if (Date.now() - _prefetchedAt < 150000) return;
  _prefetchedAt = Date.now();
  // 错峰轻量预载：仅预拉榜单/分类元数据与首屏，不抢占首屏连接池，也不在首页提前拉取大体积视频流
  categoryOptions('all').then(opt => {
    const boards = (opt && opt.boards) || [];
    const firstId = boards.length ? boards[0].id : 'ranklist_hot_sc';
    setTimeout(() => {
      rank({ board: firstId, offset: 0, session: '' }).catch(() => {});
      categoryList({ type: 'all', board: firstId, selected: {}, offset: 0, session: '' }).catch(() => {});
    }, 350);
  }).catch(() => {});
}


const _localVideoMap = new Map();
const _localVideoQueue = [];
const _localVideoPending = new Map();

function _storePreloadedFile(key, filePath) {
  if (!filePath) return '';
  _localVideoMap.set(key, filePath);
  _localVideoQueue.push({ key, path: filePath });
  // 最多保留 4 个本地预载视频，自动清理旧文件防临时空间爆满
  while (_localVideoQueue.length > 4) {
    const old = _localVideoQueue.shift();
    if (old && old.key !== key) {
      _localVideoMap.delete(old.key);
      try { wx.getFileSystemManager().unlinkSync(old.path); } catch (_) {}
    }
  }
  return filePath;
}

function getPreloadedVideo(vid, q = '720p') {
  const key = String(vid || '') + '@' + q;
  const p = _localVideoMap.get(key) || '';
  if (!p) return '';
  try {
    const fs = wx.getFileSystemManager && wx.getFileSystemManager();
    if (fs && fs.accessSync) fs.accessSync(p);
    return p;
  } catch (_) {
    _localVideoMap.delete(key);
    return '';
  }
}

function preloadVideo(vid, q = '720p') {
  const v = String(vid || '');
  if (!v) return Promise.resolve('');
  const key = v + '@' + q;
  const existing = getPreloadedVideo(v, q);
  if (existing) return Promise.resolve(existing);
  if (_localVideoPending.has(key)) return _localVideoPending.get(key);

  const p = new Promise(resolve => {
    const url = buildMediaUrl(v, q);
    const fallbackViaRequest = () => {
      // 兜底：若 downloadFile 域名未配置或失败，改用已放行的 request 域名拉取 arraybuffer 写入本地文件
      const userDir = wx.env && wx.env.USER_DATA_PATH;
      const fs = wx.getFileSystemManager && wx.getFileSystemManager();
      if (!userDir || !fs) { resolve(''); return; }
      wx.request({
        url,
        method: 'GET',
        responseType: 'arraybuffer',
        timeout: 45000,
        success(r) {
          if (r && r.statusCode === 200 && r.data && r.data.byteLength > 10000) {
            const safeQ = String(q || '720p').replace(/[^a-zA-Z0-9]/g, '');
            const dest = `${userDir}/lvguo_pre_${v}_${safeQ}.mp4`;
            fs.writeFile({
              filePath: dest,
              data: r.data,
              success() { resolve(_storePreloadedFile(key, dest)); },
              fail() { resolve(''); }
            });
          } else {
            resolve('');
          }
        },
        fail() { resolve(''); }
      });
    };

    wx.downloadFile({
      url,
      timeout: 45000,
      success(res) {
        if (res && res.statusCode === 200 && res.tempFilePath) {
          resolve(_storePreloadedFile(key, res.tempFilePath));
        } else {
          fallbackViaRequest();
        }
      },
      fail() {
        fallbackViaRequest();
      }
    });
  }).finally(() => {
    _localVideoPending.delete(key);
  });
  _localVideoPending.set(key, p);
  return p;
}

module.exports = {
  BASE_URL,
  call,
  getStoredSid,
  clearStoredSid,
  buildMediaUrl,
  normalizeMediaUrl,
  home,
  foryou,
  rank,
  categoryOptions,
  categoryList,
  search,
  suggest,
  detail,
  seasons,
  comments,
  sendComment,
  commentReplies,
  commentLike,
  commentReply,
  commentUpload,
  commentDelete,
  danmaku,
  sendDanmaku,
  play,
  prewarm,
  preloadVideo,
  getPreloadedVideo,
  prefetchTabs,
  invalidateCache,
  me,
  loginQrStart,
  loginQrPoll,
  loginPhoneSend,
  loginPhoneLogin,
  loginPhoneVerify,
  logout,
  historyList,
  historyDelete,
  favoritesList,
  favoriteSet,
  reservationsList,
  reservationSet,
  progressReport
};
