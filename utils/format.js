function sizedCover(url, width = 420) {
  if (!url || typeof url !== 'string') return '';
  if ((url.includes('byteimg.com') || url.includes('fqnovelpic.com')) && url.includes('/novel-pic/')) {
    return `${url.split('~')[0]}~tplv-shrink:${width}:0.jpeg`;
  }
  return url;
}

function formatHeat(plays, heat) {
  if (heat && typeof heat === 'string' && heat.trim()) return heat.trim();
  const n = Number(plays) || 0;
  if (!n) return '';
  if (n >= 100000000) return `${(n / 100000000).toFixed(1)}亿热度`;
  if (n >= 10000) return `${Math.round(n / 10000)}万热度`;
  return `${n}热度`;
}

function epText(item) {
  if (!item) return '';
  const n = Number(item.episodes || item.count || item.episodeCount || 0);
  return n > 0 ? `全 ${n} 集` : '';
}

function formatTime(sec) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m < 10 ? '0' : ''}${m}:${r < 10 ? '0' : ''}${r}`;
}

function catNames(v) {
  if (!v) return [];
  if (typeof v === 'string' && v.trim().startsWith('[')) {
    try {
      v = JSON.parse(v);
    } catch (_) {
      return [];
    }
  }
  if (Array.isArray(v)) {
    return v
      .map(x => (typeof x === 'string' ? x : (x && (x.name || x.label)) || ''))
      .map(x => String(x).trim())
      .filter(Boolean);
  }
  return String(v).split(/[,，|/]/).map(x => x.trim()).filter(Boolean);
}

function normalizeSeries(raw = {}) {
  const count = Number(raw.episodes || raw.count || raw.episodeCount || 0);
  const heat = formatHeat(raw.plays, raw.heat);
  const tags = catNames(raw.category || raw.tag);
  return {
    id: String(raw.id || raw.seriesId || ''),
    title: raw.title || raw.name || '',
    cover: sizedCover(raw.cover || raw.thumb || '', 420),
    coverLarge: sizedCover(raw.cover || raw.thumb || '', 750),
    count,
    episodes: count,
    plays: Number(raw.plays) || 0,
    heat,
    intro: raw.intro || raw.abstract || '',
    category: tags.slice(0, 3).join(' · '),
    tags,
    firstVid: raw.firstVid ? String(raw.firstVid) : '',
    lastEpisode: Number(raw.lastEpisode || raw.lastIndex || 0),
    lastIndex: Number(raw.lastIndex || 0),
    positionMs: Number(raw.positionMs || raw.position || 0),
    rank: Number(raw.rank || 0),
    online: raw.online === false ? (count > 0) : true,
    isUpcoming: raw.online === false && count === 0,
    publishText: raw.publishText || '',
    time: Number(raw.time || 0)
  };
}

function libraryMeta(s) {
  if (!s) return '';
  if (s.lastEpisode) {
    return s.count ? `${s.lastEpisode}/${s.count}集` : `第${s.lastEpisode}集`;
  }
  return s.count ? `${s.count}集` : '';
}

function reservationBadge(item) {
  if (!item) return '待上线';
  if (item.online) return '已上线';
  let time = Number(item.time) || 0;
  if (time > 0) {
    if (time < 1000000000000) time *= 1000;
    const d = new Date(time);
    if (!Number.isNaN(d.getTime())) {
      return `${d.getMonth() + 1}月${d.getDate()}日 上线`;
    }
  }
  const label = String(item.publishText || '').trim();
  if (/\d/.test(label)) return label;
  return '待上线';
}

const RECENT_KEY = 'lvguo.recentSearch';
const LOCAL_HIST_KEY = 'lvguo.localHistory';

function getRecentSearch() {
  try {
    const arr = wx.getStorageSync(RECENT_KEY);
    return Array.isArray(arr) ? arr.filter(x => typeof x === 'string').slice(0, 12) : [];
  } catch (_) {
    return [];
  }
}

function pushRecentSearch(q) {
  const v = String(q || '').trim().slice(0, 100);
  if (!v) return [];
  const next = [v, ...getRecentSearch().filter(x => x !== v)].slice(0, 12);
  try {
    wx.setStorageSync(RECENT_KEY, next);
  } catch (_) {}
  return next;
}

function clearRecentSearch() {
  try {
    wx.removeStorageSync(RECENT_KEY);
  } catch (_) {}
}

function saveLocalHistory(item) {
  if (!item || !item.id) return;
  try {
    const list = wx.getStorageSync(LOCAL_HIST_KEY);
    const arr = Array.isArray(list) ? list : [];
    const entry = Object.assign({}, item, { updatedAt: Date.now() });
    const next = [entry, ...arr.filter(x => String(x.id) !== String(item.id))].slice(0, 60);
    wx.setStorageSync(LOCAL_HIST_KEY, next);
  } catch (_) {}
}

function getLocalHistory() {
  try {
    const list = wx.getStorageSync(LOCAL_HIST_KEY);
    return Array.isArray(list) ? list : [];
  } catch (_) {
    return [];
  }
}

function removeLocalHistory(id) {
  try {
    const list = wx.getStorageSync(LOCAL_HIST_KEY);
    if (!Array.isArray(list)) return;
    const target = String(id || '');
    wx.setStorageSync(LOCAL_HIST_KEY, list.filter(x => String(x.id || x.seriesId || '') !== target));
  } catch (_) {}
}

function clearLocalHistory() {
  try {
    wx.removeStorageSync(LOCAL_HIST_KEY);
  } catch (_) {}
}


function slimCard(raw) {
  const n = (raw && raw.cover && raw.id) ? raw : normalizeSeries(raw);
  const out = {
    id: n.id,
    title: n.title,
    cover: n.cover,
    count: n.count,
    heat: n.heat
  };
  if (n.category) out.category = n.category;
  if (n.badge) out.badge = n.badge;
  return out;
}

function appendListPatch(key, baseLen, list, extra = {}) {
  const patch = Object.assign({}, extra);
  for (let i = 0; i < list.length; i++) {
    patch[`${key}[${baseLen + i}]`] = list[i];
  }
  return patch;
}

module.exports = {
  sizedCover,
  formatHeat,
  epText,
  formatTime,
  catNames,
  normalizeSeries,
  slimCard,
  appendListPatch,
  libraryMeta,
  reservationBadge,
  getRecentSearch,
  pushRecentSearch,
  clearRecentSearch,
  saveLocalHistory,
  getLocalHistory,
  removeLocalHistory,
  clearLocalHistory
};
