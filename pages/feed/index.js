const app = getApp();
const api = require('../../utils/api');
const fmt = require('../../utils/format');
const emoji = require('../../utils/emoji');

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const QUALITIES = ['1080p', '720p', '540p', '480p', '360p'];
const DM_FONT_OPTS = [
  { label: '小', size: 24, emo: 30, fsSize: 13, fsEmo: 16 },
  { label: '标准', size: 28, emo: 34, fsSize: 15, fsEmo: 19 },
  { label: '大', size: 34, emo: 40, fsSize: 18, fsEmo: 22 }
];
const DM_OPACITY_OPTS = [
  { label: '40%', val: 0.4 },
  { label: '60%', val: 0.6 },
  { label: '80%', val: 0.8 },
  { label: '100%', val: 1 }
];
const DM_DENSITY_OPTS = [
  { label: '少', maxPerSec: 1, maxAlive: 6 },
  { label: '正常', maxPerSec: 2, maxAlive: 12 },
  { label: '多', maxPerSec: 4, maxAlive: 20 },
  { label: '不限', maxPerSec: 8, maxAlive: 36 }
];
const DM_AREA_OPTS = [
  { label: '1/4屏', lanes: 2, height: 150 },
  { label: '半屏', lanes: 4, height: 300 },
  { label: '3/4屏', lanes: 6, height: 420 },
  { label: '全屏', lanes: 8, height: 560 }
];
const DM_SPEED_OPTS = [
  { label: '慢', dur: 11.2, fsDur: 11.8 },
  { label: '适中', dur: 7.8, fsDur: 8.2 },
  { label: '快', dur: 5.8, fsDur: 6.2 },
  { label: '极快', dur: 4.4, fsDur: 4.8 }
];

Page({
  data: {
    menuTop: 48,
    menuHeight: 32,
    menuRightPadding: 102,
    channel: 'hot',
    items: [],
    current: 0,
    activeVideoIdx: -1,
    paused: false,
    videoReady: false,
    cleanMode: false,
    isLandscape: false,
    isFullscreen: false,
    currentTime: 0,
    duration: 0,
    currentTimeText: '00:00',
    durationText: '00:00',
    speed: 1,
    speedLocked: false,
    longPressSpeed: false,
    quality: '720p',
    danmakuOn: true,
    dmFontIdx: 1,
    dmFontSize: 28,
    dmEmoSize: 34,
    fsDmFontSize: 15,
    fsDmEmoSize: 19,
    dmOpacity: 0.9,
    dmDensityIdx: 1,
    dmAreaIdx: 1,
    dmLayerHeight: 300,
    dmSpeedIdx: 1,
    dmDuration: 7.8,
    fsDmDuration: 8.2,
    dmFontOpts: DM_FONT_OPTS,
    dmOpacityOpts: DM_OPACITY_OPTS,
    dmDensityOpts: DM_DENSITY_OPTS,
    dmAreaOpts: DM_AREA_OPTS,
    dmSpeedOpts: DM_SPEED_OPTS,
    activeDanmaku: [],
    objectFit: 'contain',
    speeds: SPEEDS,
    qualities: QUALITIES,
    readyForPreload: false,
    prevPreloadedIdx: -1,
    prevDecodedIdx: -1,
    nextPreloadedIdx: -1,
    nextDecodedIdx: -1,
    loading: true,
    showComments: false,
    commentSeriesId: '',
    commentVid: '',
    commentTitle: '',
    showEpSheet: false,
    epSheetEpisodes: [],
    epSheetTitle: '',
    epSheetSeriesId: '',
    epSheetCurrentIdx: 0,
    showMoreSheet: false,
    hasOpenSheet: false,
    heartAnim: false
  },

  _offset: 0,
  _session: '',
  _loadingMore: false,
  _lastTapTs: 0,
  _lastProgTs: 0,
  _seeking: false,
  _videoCtx: null,
  _activeDetailCache: {},
  _retriedVids: {},
  _danmakuPool: [],
  _lastDanmuSec: -1,
  _dmSeq: 0,
  _laneCursor: 0,
  _longPressing: false,
  _ignoreNextTap: false,
  _touchStartX: 0,
  _touchStartY: 0,

  noop() {},

  onLoad() {
    const g = app.globalData;
    this.setData({
      menuTop: g.menuTop || 48,
      menuHeight: g.menuHeight || 32,
      menuRightPadding: g.menuRightPadding || 102,
      speedLocked: !!g.settings.speedLocked,
      speed: g.settings.speedLocked ? (g.settings.speed || 1) : 1,
      quality: g.settings.quality || '720p',
      danmakuOn: g.settings.danmaku !== false,
      dmFontIdx: typeof g.settings.dmFontIdx === 'number' ? g.settings.dmFontIdx : 1,
      dmFontSize: (DM_FONT_OPTS[typeof g.settings.dmFontIdx === 'number' ? g.settings.dmFontIdx : 1] || DM_FONT_OPTS[1]).size,
      dmEmoSize: (DM_FONT_OPTS[typeof g.settings.dmFontIdx === 'number' ? g.settings.dmFontIdx : 1] || DM_FONT_OPTS[1]).emo,
      fsDmFontSize: (DM_FONT_OPTS[typeof g.settings.dmFontIdx === 'number' ? g.settings.dmFontIdx : 1] || DM_FONT_OPTS[1]).fsSize,
      fsDmEmoSize: (DM_FONT_OPTS[typeof g.settings.dmFontIdx === 'number' ? g.settings.dmFontIdx : 1] || DM_FONT_OPTS[1]).fsEmo,
      dmOpacity: typeof g.settings.dmOpacity === 'number' ? g.settings.dmOpacity : 0.8,
      dmDensityIdx: typeof g.settings.dmDensityIdx === 'number' ? g.settings.dmDensityIdx : 1,
      dmAreaIdx: typeof g.settings.dmAreaIdx === 'number' ? g.settings.dmAreaIdx : 1,
      dmLayerHeight: (DM_AREA_OPTS[typeof g.settings.dmAreaIdx === 'number' ? g.settings.dmAreaIdx : 1] || DM_AREA_OPTS[1]).height
    });
  },

  onReady() {
    this.loadFeed(true);
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().syncTab(1, { theme: 'dark', immersive: true, hidden: this.data.hasOpenSheet || this.data.isFullscreen || this.data.cleanMode });
    }
    wx.setNavigationBarColor({ frontColor: '#ffffff', backgroundColor: '#000000', fail() {} });
    if (this._videoCtx && !this.data.paused) {
      this._videoCtx.play();
    }
  },

  onHide() {
    if (this._videoCtx) {
      this._videoCtx.pause();
    }
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ hidden: false });
    }
  },

  syncSheetFlag(patch = {}) {
    const next = Object.assign({
      showEpSheet: this.data.showEpSheet,
      showMoreSheet: this.data.showMoreSheet,
      showComments: this.data.showComments
    }, patch);
    next.hasOpenSheet = !!(next.showEpSheet || next.showMoreSheet || next.showComments);
    this.setData(next);
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ hidden: next.hasOpenSheet || this.data.isFullscreen || this.data.cleanMode });
    }
  },

  onSwitchChannel(e) {
    const ch = e.currentTarget.dataset.ch;
    if (!ch || ch === this.data.channel) return;
    if (this._videoCtx) this._videoCtx.pause();
    this._danmakuPool = [];
    this._lastDanmuSec = -1;
    this.setData({
      channel: ch,
      items: [],
      current: 0,
      paused: false,
      isLandscape: false,
      isFullscreen: false,
      currentTime: 0,
      duration: 0,
      activeDanmaku: []
    });
    this.loadFeed(true);
  },

  async loadFeed(reset = false) {
    if (this._loadingMore) return;
    this._loadingMore = true;
    if (reset) {
      this._offset = 0;
      this._session = '';
      this.setData({ loading: true });
    }
    try {
      let res;
      if (this.data.channel === 'hot') {
        res = await api.rank({ board: 'ranklist_hot_sc', offset: this._offset, session: this._session });
      } else if (this.data.channel === 'new') {
        res = await api.rank({ board: 'ranklist_new_rank_sc', offset: this._offset, session: this._session });
      } else {
        const fy = await api.foryou({ channel: '16', offset: this._offset, session: this._session });
        res = (fy && fy.page) || fy || {};
      }
      const raw = (res && res.items) || [];
      const existing = new Set((reset ? [] : this.data.items).map(x => x.id));
      const q = this.data.quality;
      const mapped = raw
        .map(fmt.normalizeSeries)
        .filter(x => x.id && !existing.has(x.id))
        .map(x => Object.assign({}, x, {
          epIndex: 1,
          vid: x.firstVid || '',
          videoUrl: x.firstVid ? api.buildMediaUrl(x.firstVid, q) : '',
          favorite: false,
          introOpen: false
        }));

      this._offset = Number((res && res.next) || (this._offset + raw.length));
      this._session = (res && res.session) || this._session;

      if (reset) {
        this.setData({ items: mapped, loading: false });
      } else if (mapped.length) {
        this.setData(fmt.appendListPatch('items', this.data.items.length, mapped, { loading: false }));
      } else {
        this.setData({ loading: false });
      }
      if (reset && mapped.length) {
        this.activateSlide(0);
      }
    } catch (e) {
      this.setData({ loading: false });
      wx.showToast({ title: e.message || '刷剧流加载失败', icon: 'none' });
    } finally {
      this._loadingMore = false;
    }
  },

  async ensureSlideUrl(idx) {
    const item = this.data.items[idx];
    if (!item) return;
    if (item.videoUrl && item.vid) {
      api.prewarm(item.vid, this.data.quality);
      return;
    }
    try {
      const detail = await this.getSeriesDetail(item.id);
      const eps = (detail && detail.episodes) || [];
      if (eps.length && eps[0].vid) {
        const vid = String(eps[0].vid);
        const url = api.buildMediaUrl(vid, this.data.quality);
        this.setData({
          [`items[${idx}].vid`]: vid,
          [`items[${idx}].videoUrl`]: url,
          [`items[${idx}].count`]: eps.length || item.count,
          [`items[${idx}].favorite`]: !!(detail && detail.favorite)
        });
        api.prewarm(vid, this.data.quality);
      }
    } catch (_) {}
  },

  preloadNeighborSlide(targetIdx) {
    const it = this.data.items[targetIdx];
    if (!it || !it.vid) return;
    api.prewarm(it.vid, this.data.quality);
  },

  async activateSlide(idx) {
    const item = this.data.items[idx];
    if (!item) return;
    const oldIdx = this.data.current;
    const oldPrevPre = this.data.prevPreloadedIdx;
    const oldNextPre = this.data.nextPreloadedIdx;
    if (this._videoCtx) {
      try {
        this._videoCtx.pause();
        if (oldIdx === idx - 1 || oldIdx === idx + 1) this._videoCtx.seek(0);
      } catch (_) {}
    }
    this._danmakuPool = [];
    this._lastDanmuSec = -1;
    this._videoCtx = null;

    const keepPrev = (oldIdx === idx - 1 && oldIdx >= 0) ? oldIdx : -1;
    const keepNext = (oldIdx === idx + 1 && oldIdx < this.data.items.length) ? oldIdx : -1;
    const alreadyMounted = (idx === oldPrevPre || idx === oldNextPre);

    const nextSpeed = this.data.speedLocked ? this.data.speed : 1;
    this.setData({
      activeVideoIdx: -1,
      paused: false,
      videoReady: false,
      readyForPreload: false,
      speed: nextSpeed,
      longPressSpeed: false,
      isLandscape: false,
      isFullscreen: false,
      currentTime: 0,
      duration: 0,
      currentTimeText: '00:00',
      durationText: '00:00',
      activeDanmaku: []
    });

    await this.ensureSlideUrl(idx);
    if (this.data.current !== idx) return;

    setTimeout(() => {
      if (this.data.current !== idx) return;
      this.setData({ activeVideoIdx: idx }, () => {
        const ctx = wx.createVideoContext(`feed-video-${idx}`, this);
        this._videoCtx = ctx;
        if (ctx) { ctx.playbackRate(nextSpeed); ctx.play(); }
      });
    }, 50);
    this.ensureSlideUrl(idx + 1);
    if (alreadyMounted) {
      if (keepNext < 0) this.preloadNeighborSlide(idx + 1, 'next');
      if (keepPrev < 0) this.preloadNeighborSlide(idx - 1, 'prev');
    }

    const refreshed = this.data.items[idx];
    if (this.data.danmakuOn && refreshed && refreshed.vid) {
      this.loadDanmaku(refreshed.id, refreshed.vid);
    }

    if (idx >= this.data.items.length - 3) {
      this.loadFeed(false);
    }
  },

  onLoadedMetadata(e) {
    const idx = Number(e.currentTarget.dataset.index);
    if (idx !== this.data.current) return;
    const w = Number(e.detail && e.detail.width) || 0;
    const h = Number(e.detail && e.detail.height) || 0;
    const isLandscape = w > 0 && h > 0 && w > h;
    const duration = Math.floor(Number(e.detail && e.detail.duration) || 0);
    const patch = { isLandscape, readyForPreload: true, videoReady: true };
    const curItem = this.data.items[idx];
    if (curItem && curItem.id) {
      api.comments({ id: curItem.id, vid: curItem.vid || '', offset: 0 }).catch(() => {});
    }
    this.preloadNeighborSlide(idx + 1, 'next');
    this.preloadNeighborSlide(idx - 1, 'prev');
    if (duration > 0) {
      patch.duration = duration;
      patch.durationText = fmt.formatTime(duration);
    }
    this.setData(patch);
    this._videoCtx = wx.createVideoContext(`feed-video-${idx}`, this);
    if (this._videoCtx) {
      this._videoCtx.playbackRate(this.data.speed);
      if (!this.data.paused) {
        this._videoCtx.play();
      }
    }
  },

  onEnterFullscreen() {
    if (!this._videoCtx) {
      this._videoCtx = wx.createVideoContext(`feed-video-${this.data.current}`, this);
    }
    if (this._videoCtx) {
      this._videoCtx.requestFullScreen({ direction: 90 });
    }
  },

  onExitFullscreen() { if (this._videoCtx) this._videoCtx.exitFullScreen(); },

  onFullscreenChange(e) {
    const full = !!(e.detail && e.detail.fullScreen);
    this.setData({ isFullscreen: full });
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ hidden: full || this.data.hasOpenSheet });
    }
  },

  async loadDanmaku(seriesId, vid) {
    try {
      const res = await api.danmaku({ id: seriesId, vid, count: 140, all: true });
      const items = (res && (res.items || res.danmaku)) || [];
      const pool = items
        .map((it, i) => {
          const text = String(it.text || it.content || '').trim();
          if (!text) return null;
          const offsetMs = Number(it.offsetMs || 0);
          const timeSec = offsetMs > 0 ? Math.max(1, Math.floor(offsetMs / 1000)) : (1 + (i % 45) * 2);
          return {
            timeSec,
            color: it.color || '#ffffff',
            segments: emoji.parseEmojiSegments(text)
          };
        })
        .filter(Boolean);
      const cur = this.data.items[this.data.current];
      if (cur && cur.vid === vid) {
        this._danmakuPool = pool;
      }
    } catch (_) {}
  },

  computeDanmakuNext(sec) {
    if (!this.data.danmakuOn || this.data.paused) return null;
    if (sec === this._lastDanmuSec) return null;
    this._lastDanmuSec = sec;
    if (!this._danmakuPool.length) return null;
    const dens = DM_DENSITY_OPTS[this.data.dmDensityIdx] || DM_DENSITY_OPTS[1];
    const area = DM_AREA_OPTS[this.data.dmAreaIdx] || DM_AREA_OPTS[1];
    const due = this._danmakuPool.filter(d => d.timeSec === sec).slice(0, dens.maxPerSec);
    const now = Date.now();
    const cur = this.data.activeDanmaku || [];
    const alive = cur.filter(d => now - d.bornAt < 8200);
    if (!due.length) {
      return alive.length !== cur.length ? alive : null;
    }
    const added = due.map(d => {
      const lane = (this._laneCursor++) % area.lanes;
      return { uid: ++this._dmSeq, lane, topRpx: 6 + lane * 74, topPx: 8 + lane * 28, color: d.color, segments: d.segments, bornAt: now };
    });
    return alive.concat(added).slice(-dens.maxAlive);
  },

  async getSeriesDetail(seriesId) {
    if (this._activeDetailCache[seriesId]) return this._activeDetailCache[seriesId];
    const res = await api.detail(seriesId, false);
    const d = (res && (res.detail || res)) || {};
    this._activeDetailCache[seriesId] = d;
    return d;
  },

  onSwiperChange(e) {
    const next = e.detail.current;
    if (this._videoCtx) {
      try { this._videoCtx.pause(); } catch (_) {}
    }
    this.setData({ current: next });
    this.activateSlide(next);
  },

  onTapVideo() {
    if (this._ignoreNextTap) { this._ignoreNextTap = false; return; }
    if (this.data.isFullscreen) return;
    const now = Date.now();
    if (now - this._lastTapTs < 280) {
      this._lastTapTs = 0;
      this.setData({ heartAnim: true });
      setTimeout(() => this.setData({ heartAnim: false }), 650);
      const cur = this.data.items[this.data.current];
      if (cur && !cur.favorite) this.onToggleFav();
      return;
    }
    this._lastTapTs = now;
    setTimeout(() => {
      if (Date.now() - this._lastTapTs < 260) return;
      if (!this._videoCtx) {
        this._videoCtx = wx.createVideoContext(`feed-video-${this.data.current}`, this);
      }
      if (!this._videoCtx) return;
      if (this.data.paused) {
        this._videoCtx.play();
        this.setData({ paused: false });
      } else {
        this._videoCtx.pause();
        this.setData({ paused: true });
      }
    }, 270);
  },

  onTimeUpdate(e) {
    if (Number(e.currentTarget.dataset.index) !== this.data.current) return;
    if (!this.data.videoReady) this.setData({ videoReady: true });
    const { currentTime, duration } = e.detail;
    const sec = Math.floor(currentTime || 0);
    const patch = {};
    const nextDm = this.computeDanmakuNext(sec);
    if (nextDm !== null) patch.activeDanmaku = nextDm;
    const now = Date.now();
    if (!this._seeking && duration && now - this._lastProgTs >= 500) {
      this._lastProgTs = now;
      if (sec !== this.data.currentTime) {
        patch.currentTime = sec;
        patch.currentTimeText = fmt.formatTime(currentTime);
      }
      const dur = Math.floor(duration);
      if (dur !== this.data.duration) {
        patch.duration = dur;
        patch.durationText = fmt.formatTime(duration);
      }
    }
    if (Object.keys(patch).length) this.setData(patch);
  },

  onSliderChanging(e) {
    this._seeking = true;
    this.setData({ currentTimeText: fmt.formatTime(Number(e.detail.value) || 0) });
  },

  onSliderChange(e) {
    const val = Number(e.detail.value) || 0;
    this._seeking = false;
    this._lastDanmuSec = -1;
    this.setData({ currentTime: val, currentTimeText: fmt.formatTime(val), activeDanmaku: [] });
    if (this._videoCtx) this._videoCtx.seek(val);
  },

  recordFeedHistory(item, epIndex, vid) {
    if (!item || !item.id || epIndex < 2) return;
    fmt.saveLocalHistory({
      id: item.id,
      title: item.title,
      cover: item.cover,
      count: item.count || 0,
      lastEpisode: epIndex,
      lastIndex: Math.max(0, epIndex - 1)
    });
    api.progressReport({
      seriesId: item.id,
      vid: String(vid || item.vid || ''),
      index: Math.max(0, epIndex - 1),
      positionMs: 1000,
      title: item.title || '',
      cover: item.cover || '',
      episodeCount: item.count || 0
    }).catch(() => {});
  },

  async onVideoEnded(e) {
    if (Number(e.currentTarget.dataset.index) !== this.data.current) return;
    if (this.data.hasOpenSheet) {
      if (this._videoCtx) {
        this._videoCtx.seek(0);
        this._videoCtx.play();
      }
      return;
    }
    const idx = this.data.current;
    const item = this.data.items[idx];
    if (!item) return;
    try {
      const d = await this.getSeriesDetail(item.id);
      const eps = (d && d.episodes) || [];
      if (item.epIndex < eps.length) {
        const nextEp = eps[item.epIndex];
        if (nextEp && nextEp.vid) {
          const url = api.buildMediaUrl(nextEp.vid, this.data.quality);
          this._danmakuPool = [];
          this._lastDanmuSec = -1;
          this.setData({
            [`items[${idx}].epIndex`]: nextEp.index || (item.epIndex + 1),
            [`items[${idx}].vid`]: String(nextEp.vid),
            [`items[${idx}].videoUrl`]: url,
            currentTime: 0,
            duration: 0,
            activeDanmaku: []
          });
          this.recordFeedHistory(item, nextEp.index || (item.epIndex + 1), nextEp.vid);
          if (this.data.danmakuOn) {
            this.loadDanmaku(item.id, String(nextEp.vid));
          }
          return;
        }
      }
    } catch (_) {}
    if (idx + 1 < this.data.items.length) {
      this.setData({ current: idx + 1 });
    }
  },

  async onVideoError(e) {
    const idx = Number(e.currentTarget.dataset.index);
    if (idx !== this.data.current) return;
    const item = this.data.items[idx];
    if (!item || !item.vid) return;
    const key = `${item.vid}_${this.data.quality}`;
    if (this._retriedVids[key]) return;
    this._retriedVids[key] = true;
    try {
      const res = await api.play(item.vid, this.data.quality, true);
      const base = (res && res.playUrl) || api.buildMediaUrl(item.vid, this.data.quality);
      const freshUrl = base + (base.includes('?') ? '&' : '?') + '_r=' + Date.now();
      this.setData({ [`items[${idx}].videoUrl`]: freshUrl });
    } catch (_) {}
  },

  async onToggleFav() {
    const idx = this.data.current;
    const item = this.data.items[idx];
    if (!item) return;
    const target = !item.favorite;
    this.setData({ [`items[${idx}].favorite`]: target });
    try {
      await api.favoriteSet(item.id, target);
      wx.showToast({ title: target ? '已加入追剧' : '已取消追剧', icon: 'none' });
    } catch (e) {
      this.setData({ [`items[${idx}].favorite`]: !target });
      wx.showModal({
        title: '需要登录',
        content: e.message || '请先登录红果账号后再同步追剧',
        confirmText: '去登录',
        success(r) { if (r.confirm) wx.navigateTo({ url: '/pages/login/index' }); }
      });
    }
  },

  onOpenComments() {
    const item = this.data.items[this.data.current];
    if (!item) return;
    this.setData({ commentSeriesId: item.id, commentVid: item.vid || '', commentTitle: item.title || '评论' });
    this.syncSheetFlag({ showComments: true });
  },
  onCloseComments() { this.syncSheetFlag({ showComments: false }); },

  async onOpenEpisodes() {
    const item = this.data.items[this.data.current];
    if (!item) return;
    wx.showLoading({ title: '加载选集...' });
    try {
      const d = await this.getSeriesDetail(item.id);
      const eps = (d && d.episodes) || [];
      this.setData({
        epSheetEpisodes: eps,
        epSheetTitle: item.title,
        epSheetSeriesId: item.id,
        epSheetCurrentIdx: item.epIndex
      });
      this.syncSheetFlag({ showEpSheet: true });
    } catch (e) {
      wx.showToast({ title: e.message || '加载选集失败', icon: 'none' });
    } finally {
      wx.hideLoading();
    }
  },
  onCloseEpSheet() { this.syncSheetFlag({ showEpSheet: false }); },

  onPickSheetEpisode(e) {
    const epIdx = Number(e.currentTarget.dataset.index);
    const ep = this.data.epSheetEpisodes[epIdx];
    const idx = this.data.current;
    if (!ep || !ep.vid) return;
    const url = api.buildMediaUrl(ep.vid, this.data.quality);
    this._danmakuPool = [];
    this._lastDanmuSec = -1;
    this.syncSheetFlag({ showEpSheet: false });
    this.setData({
      [`items[${idx}].epIndex`]: ep.index,
      [`items[${idx}].vid`]: String(ep.vid),
      [`items[${idx}].videoUrl`]: url,
      paused: false,
      currentTime: 0,
      activeDanmaku: []
    });
    const curItem = this.data.items[idx];
    if (curItem && ep.index >= 2) this.recordFeedHistory(curItem, ep.index, ep.vid);
    if (this.data.danmakuOn && curItem) {
      this.loadDanmaku(curItem.id, String(ep.vid));
    }
  },

  onLongPressVideo() {
    if (this.data.isFullscreen || this.data.paused) return;
    this._longPressing = true;
    this._ignoreNextTap = true;
    this.setData({ longPressSpeed: true });
    if (!this._videoCtx) {
      this._videoCtx = wx.createVideoContext(`feed-video-${this.data.current}`, this);
    }
    if (this._videoCtx) this._videoCtx.playbackRate(2);
  },

  onTouchEndVideo() {
    if (!this._longPressing) return;
    this._longPressing = false;
    this.setData({ longPressSpeed: false });
    if (this._videoCtx) this._videoCtx.playbackRate(this.data.speed || 1);
    setTimeout(() => { this._ignoreNextTap = false; }, 160);
  },

  onToggleSpeedLock() {
    const next = !this.data.speedLocked;
    this.setData({ speedLocked: next });
    app.saveSettings({ speedLocked: next, speed: this.data.speed });
    wx.showToast({ title: next ? `已锁定 ${this.data.speed}× 倍速` : '已取消倍速锁定', icon: 'none' });
  },

  onOpenMoreSheet() { this.syncSheetFlag({ showMoreSheet: true }); },
  onCloseMoreSheet() { this.syncSheetFlag({ showMoreSheet: false }); },

  onPickSpeedChip(e) {
    const s = Number(e.currentTarget.dataset.speed);
    this.setData({ speed: s });
    app.saveSettings({ speed: s });
    if (this._videoCtx) this._videoCtx.playbackRate(s);
  },

  onPickQualityChip(e) {
    const q = e.currentTarget.dataset.q;
    const idx = this.data.current;
    const item = this.data.items[idx];
    this._retriedVids = {};
    this.setData({ quality: q });
    app.saveSettings({ quality: q });
    if (item && item.vid) {
      this.setData({ [`items[${idx}].videoUrl`]: api.buildMediaUrl(item.vid, q) });
    }
  },

  onToggleDanmaku() {
    const next = !this.data.danmakuOn;
    this.setData({ danmakuOn: next, ...(next ? {} : { activeDanmaku: [] }) });
    app.saveSettings({ danmaku: next });
    const item = this.data.items[this.data.current];
    if (next && item && item.vid && !this._danmakuPool.length) {
      this.loadDanmaku(item.id, item.vid);
    }
  },


  onPickDmFont(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const opt = DM_FONT_OPTS[idx];
    if (!opt) return;
    this.setData({ dmFontIdx: idx, dmFontSize: opt.size, dmEmoSize: opt.emo, fsDmFontSize: opt.fsSize, fsDmEmoSize: opt.fsEmo });
    app.saveSettings({ dmFontIdx: idx });
  },

  onPickDmOpacity(e) {
    const val = Number(e.currentTarget.dataset.val);
    if (!val) return;
    this.setData({ dmOpacity: val });
    app.saveSettings({ dmOpacity: val });
  },

  onPickDmDensity(e) {
    const idx = Number(e.currentTarget.dataset.index);
    if (!DM_DENSITY_OPTS[idx]) return;
    this.setData({ dmDensityIdx: idx });
    app.saveSettings({ dmDensityIdx: idx });
  },

  onPickDmArea(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const opt = DM_AREA_OPTS[idx];
    if (!opt) return;
    this.setData({ dmAreaIdx: idx, dmLayerHeight: opt.height });
    app.saveSettings({ dmAreaIdx: idx });
  },

  onPickDmSpeed(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const opt = DM_SPEED_OPTS[idx];
    if (!opt) return;
    this.setData({ dmSpeedIdx: idx, dmDuration: opt.dur, fsDmDuration: opt.fsDur });
    app.saveSettings({ dmSpeedIdx: idx });
  },

  onCleanSystemBack() {
    if (this.data.cleanMode) {
      this.setData({ cleanMode: false });
      app.saveSettings({ cleanMode: false });
      if (typeof this.getTabBar === 'function' && this.getTabBar()) {
        this.getTabBar().setData({ hidden: this.data.hasOpenSheet || this.data.isFullscreen });
      }
    }
  },

  onToggleClean() {
    const next = !this.data.cleanMode;
    this.syncSheetFlag({ showMoreSheet: false });
    this.setData({ cleanMode: next });
    app.saveSettings({ cleanMode: next });
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ hidden: next || this.data.hasOpenSheet || this.data.isFullscreen });
    }
  },

  onToggleFit() {
    this.setData({ objectFit: this.data.objectFit === 'cover' ? 'contain' : 'cover' });
  },

  onOpenFullPlayer() {
    const item = this.data.items[this.data.current];
    if (!item) return;
    if (this._videoCtx) this._videoCtx.pause();
    const epIdx = Math.max(0, (item.epIndex || 1) - 1);
    const q = `id=${encodeURIComponent(item.id)}&title=${encodeURIComponent(item.title || '')}&cover=${encodeURIComponent(item.cover || '')}&index=${epIdx}`;
    wx.navigateTo({ url: `/pages/player/index?${q}` });
  },

  onOpenDetail() {
    const item = this.data.items[this.data.current];
    if (!item) return;
    if (this._videoCtx) this._videoCtx.pause();
    const q = `id=${encodeURIComponent(item.id)}&title=${encodeURIComponent(item.title || '')}&cover=${encodeURIComponent(item.cover || '')}&count=${item.count || 0}&heat=${encodeURIComponent(item.heat || '')}`;
    wx.navigateTo({ url: `/pages/detail/index?${q}` });
  },

  onToggleIntro() {
    const idx = this.data.current;
    const item = this.data.items[idx];
    if (!item) return;
    this.setData({ [`items[${idx}].introOpen`]: !item.introOpen });
  },

  onSearch() {
    if (this._videoCtx) this._videoCtx.pause();
    wx.navigateTo({ url: '/pages/search/index' });
  }
});
