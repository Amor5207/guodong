const app = getApp();
const api = require('../../utils/api');
const fmt = require('../../utils/format');
const emoji = require('../../utils/emoji');

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];
const QUALITIES = ['1080p', '720p', '540p', '480p', '360p'];
const QUALITY_OPTS = [
  { val: '1080p', label: '超清' },
  { val: '720p', label: '高清' },
  { val: '540p', label: '标清' },
  { val: '480p', label: '流畅' },
  { val: '360p', label: '极速' }
];
const EP_CHUNK = 30;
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
  { label: '1/4屏', lanes: 2, height: 150, fsPct: 26 },
  { label: '半屏', lanes: 4, height: 300, fsPct: 50 },
  { label: '3/4屏', lanes: 6, height: 420, fsPct: 74 },
  { label: '全屏', lanes: 8, height: 560, fsPct: 92 }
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
    seriesId: '',
    title: '',
    cover: '',
    intro: '',
    episodes: [],
    epRanges: [],
    activeEpRange: 0,
    rangeScrollLeft: 0,
    visibleEpisodes: [],
    current: 0,
    activeVideoIdx: -1,
    currentVid: '',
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
    fsDmAreaPct: 50,
    dmSpeedIdx: 1,
    dmDuration: 7.8,
    fsDmDuration: 8.2,
    dmFontOpts: DM_FONT_OPTS,
    dmOpacityOpts: DM_OPACITY_OPTS,
    dmDensityOpts: DM_DENSITY_OPTS,
    dmAreaOpts: DM_AREA_OPTS,
    dmSpeedOpts: DM_SPEED_OPTS,
    activeDanmaku: [],
    paused: false,
    videoReady: false,
    cleanMode: false,
    isLandscape: false,
    isFullscreen: false,
    fsHudVisible: true,
    fsPanel: '',
    fsHostIdx: -1,
    fsEpIdx: -1,
    fsPlayUrl: '',
    fsDragActive: false,
    fsDragSnap: false,
    fsDragStyleY: '100%',
    fsDragOpacity: 1,
    fsDragLabel: '',
    prevPreloadedIdx: -1,
    prevDecodedIdx: -1,
    nextPreloadedIdx: -1,
    nextDecodedIdx: -1,
    objectFit: 'contain',
    loopOne: false,
    favorite: false,
    speed: 1,
    speedLocked: false,
    longPressSpeed: false,
    quality: '720p',
    autoNext: true,
    speeds: SPEEDS,
    qualities: QUALITIES,
    qualityOpts: QUALITY_OPTS,
    currentTime: 0,
    duration: 0,
    currentTimeText: '00:00',
    durationText: '00:00',
    showEpSheet: false,
    showMoreSheet: false,
    showComments: false,
    hasOpenSheet: false,
    readyForPreload: false,
    loading: true
  },

  _videoCtx: null,
  _lastReportTs: 0,
  _lastPosMs: 0,
  _lastProgTs: 0,
  _seeking: false,
  _retriedVids: {},
  _danmakuPool: [],
  _lastDanmuSec: -1,
  _dmSeq: 0,
  _fsHudTimer: null,
  _laneCursor: 0,
  _longPressing: false,
  _ignoreNextTap: false,
  _touchStartX: 0,
  _touchStartY: 0,
  _seasons: [],
  _nextSeasonCache: null,
  _resumeSec: 0,
  _resumeEpIdx: -1,
  _hasExplicitIndex: false,
  _epLandscapeMap: {},
  _epDurationMap: {},
  _seasonIsLandscape: false,
  _fsSlideTimer: null,
  _userPaused: false,
  _autoPlayGuardUntil: 0,
  _epHasPlayed: false,
  _mountTimer: null,
  _stallTimer: null,
  _stallRetries: 0,

  noop() {},

  onLoad(options) {
    const g = app.globalData;
    this._hasExplicitIndex = options.index !== undefined && options.index !== '';
    this._resumeSec = Math.max(0, Number(options.pos || 0));
    this._resumeEpIdx = this._hasExplicitIndex ? Math.max(0, Number(options.index || 0)) : -1;
    this.setData({
      menuTop: g.menuTop || 48,
      menuHeight: g.menuHeight || 32,
      menuRightPadding: g.menuRightPadding || 102,
      seriesId: decodeURIComponent(options.id || ''),
      title: decodeURIComponent(options.title || ''),
      cover: decodeURIComponent(options.cover || ''),
      current: Math.max(0, Number(options.index || 0)),
      speedLocked: !!g.settings.speedLocked,
      speed: g.settings.speedLocked ? (g.settings.speed || 1) : 1,
      quality: g.settings.quality || '720p',
      objectFit: g.settings.objectFit || 'contain',
      autoNext: g.settings.autoNext !== false,
      cleanMode: !!g.settings.cleanMode,
      danmakuOn: g.settings.danmaku !== false,
      dmFontIdx: typeof g.settings.dmFontIdx === 'number' ? g.settings.dmFontIdx : 1,
      dmFontSize: (DM_FONT_OPTS[typeof g.settings.dmFontIdx === 'number' ? g.settings.dmFontIdx : 1] || DM_FONT_OPTS[1]).size,
      dmEmoSize: (DM_FONT_OPTS[typeof g.settings.dmFontIdx === 'number' ? g.settings.dmFontIdx : 1] || DM_FONT_OPTS[1]).emo,
      fsDmFontSize: (DM_FONT_OPTS[typeof g.settings.dmFontIdx === 'number' ? g.settings.dmFontIdx : 1] || DM_FONT_OPTS[1]).fsSize,
      fsDmEmoSize: (DM_FONT_OPTS[typeof g.settings.dmFontIdx === 'number' ? g.settings.dmFontIdx : 1] || DM_FONT_OPTS[1]).fsEmo,
      dmOpacity: typeof g.settings.dmOpacity === 'number' ? g.settings.dmOpacity : 0.8,
      dmDensityIdx: typeof g.settings.dmDensityIdx === 'number' ? g.settings.dmDensityIdx : 1,
      dmAreaIdx: typeof g.settings.dmAreaIdx === 'number' ? g.settings.dmAreaIdx : 1,
      dmLayerHeight: (DM_AREA_OPTS[typeof g.settings.dmAreaIdx === 'number' ? g.settings.dmAreaIdx : 1] || DM_AREA_OPTS[1]).height,
      fsDmAreaPct: (DM_AREA_OPTS[typeof g.settings.dmAreaIdx === 'number' ? g.settings.dmAreaIdx : 1] || DM_AREA_OPTS[1]).fsPct,
      dmSpeedIdx: typeof g.settings.dmSpeedIdx === 'number' ? g.settings.dmSpeedIdx : 1,
      dmDuration: (DM_SPEED_OPTS[typeof g.settings.dmSpeedIdx === 'number' ? g.settings.dmSpeedIdx : 1] || DM_SPEED_OPTS[1]).dur,
      fsDmDuration: (DM_SPEED_OPTS[typeof g.settings.dmSpeedIdx === 'number' ? g.settings.dmSpeedIdx : 1] || DM_SPEED_OPTS[1]).fsDur
    });
    wx.setNavigationBarColor({ frontColor: '#ffffff', backgroundColor: '#000000', fail() {} });
    this.loadSeries();
  },

  onUnload() {
    if (this._mountTimer) { clearTimeout(this._mountTimer); this._mountTimer = null; }
    if (this._stallTimer) { clearTimeout(this._stallTimer); this._stallTimer = null; }
    this.reportProgress(true);
  },

  syncSheetFlag(patch = {}) {
    const next = Object.assign({
      showEpSheet: this.data.showEpSheet,
      showMoreSheet: this.data.showMoreSheet,
      showComments: this.data.showComments
    }, patch);
    next.hasOpenSheet = !!(next.showEpSheet || next.showMoreSheet || next.showComments);
    this.setData(next);
  },

  async loadSeries() {
    this.setData({ loading: true });
    try {
      const [detRes, seaRes] = await Promise.allSettled([
        api.detail(this.data.seriesId, false),
        api.seasons(this.data.seriesId, true)
      ]);
      if (detRes.status !== 'fulfilled') throw detRes.reason;
      const res = detRes.value;
      const d = (res && (res.detail || res)) || {};
      this._seasons = (seaRes.status === 'fulfilled' && seaRes.value && (seaRes.value.seasons || seaRes.value.items)) || [];
      this._nextSeasonCache = null;
      const q = this.data.quality;
      const episodes = (d.episodes || []).map((ep, i) => ({
        index: Number(ep.index || (i + 1)),
        vid: String(ep.vid || ''),
        playUrl: ep.vid ? api.buildMediaUrl(ep.vid, q) : ''
      }));
      const epRanges = [];
      for (let i = 0; i < episodes.length; i += EP_CHUNK) {
        const end = Math.min(episodes.length, i + EP_CHUNK);
        epRanges.push({ label: `${i + 1}-${end}`, start: i, end });
      }
      // 合并云端与本地观看进度，支持从上次播放位置精准续播
      const cloudProg = (res && res.progress) || null;
      const localHist = fmt.getLocalHistory().find(x => String(x.id || x.seriesId) === String(this.data.seriesId)) || null;
      let savedIdx = -1;
      let savedSec = 0;
      if (cloudProg && (typeof cloudProg.episodeIndex === 'number' || typeof cloudProg.index === 'number')) {
        savedIdx = typeof cloudProg.episodeIndex === 'number' ? cloudProg.episodeIndex : cloudProg.index;
        savedSec = Math.floor(Number(cloudProg.positionMs || cloudProg.position || 0) / 1000);
      }
      if (localHist && (typeof localHist.lastIndex === 'number' || localHist.lastEpisode > 0)) {
        const lIdx = typeof localHist.lastIndex === 'number' ? localHist.lastIndex : (localHist.lastEpisode - 1);
        const lTs = Number(localHist.updatedAt || 0);
        const cTs = Number((cloudProg && (cloudProg.time || cloudProg.updatedAt)) || 0);
        if (savedIdx < 0 || lTs > cTs) {
          savedIdx = lIdx;
          savedSec = Math.floor(Number(localHist.positionMs || 0) / 1000);
        }
      }
      let targetIdx = this.data.current;
      if (!this._hasExplicitIndex && savedIdx >= 0) {
        targetIdx = savedIdx;
      }
      const idx = Math.min(Math.max(0, targetIdx), Math.max(0, episodes.length - 1));
      if (this._resumeSec <= 0 && savedIdx === idx && savedSec > 2) {
        this._resumeSec = savedSec;
      }
      this._resumeEpIdx = idx;
      const rangeIdx = Math.floor(idx / EP_CHUNK);
      const activeRange = epRanges[rangeIdx] || { start: 0, end: episodes.length };
      this.setData({
        title: d.title || this.data.title,
        cover: fmt.sizedCover(d.cover || this.data.cover, 750),
        intro: d.intro || '',
        episodes,
        epRanges,
        activeEpRange: rangeIdx,
        visibleEpisodes: episodes.slice(activeRange.start, activeRange.end),
        favorite: !!(d.favorite || (res && res.favorite)),
        loading: false
      });
      if (episodes.length) {
        this.activateEpisode(idx);
      } else {
        wx.showToast({ title: '暂无可播放剧集', icon: 'none' });
      }
    } catch (e) {
      this.setData({ loading: false });
      wx.showToast({ title: e.message || '加载剧集失败', icon: 'none' });
    }
  },

  preloadNeighborSlot(targetIdx) {
    const ep = this.data.episodes[targetIdx];
    if (!ep || !ep.vid) return;
    // 纯流式传输：仅轻量预热片头与 moov，不做整集下载、不抢占播放带宽
    api.prewarm(ep.vid, this.data.quality);
  },

  activateEpisode(idx) {
    const ep = this.data.episodes[idx];
    if (!ep) return;
    const oldIdx = this.data.current;
    const oldPrevPre = this.data.prevPreloadedIdx;
    const oldNextPre = this.data.nextPreloadedIdx;
    if (this._videoCtx) {
      try {
        this._videoCtx.pause();
        if (oldIdx === idx - 1 || oldIdx === idx + 1) {
          this._videoCtx.seek(0);
        }
      } catch (_) {}
    }
    const rangeIdx = Math.floor(idx / EP_CHUNK);
    const r = this.data.epRanges[rangeIdx];
    if (this._mountTimer) { clearTimeout(this._mountTimer); this._mountTimer = null; }
    if (this._stallTimer) { clearTimeout(this._stallTimer); this._stallTimer = null; }
    this._lastPosMs = 0;
    this._danmakuPool = [];
    this._lastDanmuSec = -1;
    this._videoCtx = null;
    this._userPaused = false;
    this._epHasPlayed = false;
    this._stallRetries = 0;
    this._autoPlayGuardUntil = Date.now() + 1200;

    const nextSpeed = this.data.speedLocked ? this.data.speed : 1;
    const preReady = this._epDurationMap[idx] > 0;
    // 直接复用已预挂载缓冲好的相邻 <video>（不销毁重挂），瞬间 unmute + play，同时立即展示已预载的总时长
    this.setData({
      current: idx,
      activeVideoIdx: idx,
      currentVid: ep.vid || '',
      speed: nextSpeed,
      longPressSpeed: false,
      paused: false,
      videoReady: preReady,
      readyForPreload: preReady,
      isLandscape: this._epLandscapeMap[idx] !== undefined ? this._epLandscapeMap[idx] : !!this._seasonIsLandscape,
      isFullscreen: false,
      fsHostIdx: -1,
      fsEpIdx: -1,
      fsPlayUrl: '',
      fsPanel: '',
      fsDragActive: false,
      fsDragSnap: false,
      currentTime: 0,
      duration: this._epDurationMap[idx] || 0,
      currentTimeText: '00:00',
      durationText: this._epDurationMap[idx] ? fmt.formatTime(this._epDurationMap[idx]) : '00:00',
      activeDanmaku: [],
      ...(r && rangeIdx !== this.data.activeEpRange ? {
        activeEpRange: rangeIdx,
        visibleEpisodes: this.data.episodes.slice(r.start, r.end)
      } : {})
    }, () => {
      const kickPlay = () => {
        if (this.data.current !== idx || this._userPaused) return;
        const ctx = wx.createVideoContext(`ep-video-${idx}`, this);
        this._videoCtx = ctx;
        if (!ctx) return;
        ctx.playbackRate(nextSpeed);
        if (this._resumeSec > 2 && this._resumeEpIdx === idx) {
          const seekTo = this._resumeSec;
          this._resumeSec = 0;
          this._resumeEpIdx = -1;
          ctx.seek(seekTo);
        }
        ctx.play();
      };
      kickPlay();
      setTimeout(() => { if (!this._epHasPlayed) kickPlay(); }, 120);
      setTimeout(() => { if (!this._epHasPlayed) kickPlay(); }, 320);
    });

    this._savedLocalForEp = false;
    if (idx >= this.data.episodes.length - 2) {
      this.warmNextSeason();
    }

    if (this.data.danmakuOn && ep.vid) {
      this.loadDanmaku(ep.vid);
    }
  },

  mountActiveVideo(idx, nextSpeed) {
    if (this.data.current !== idx) return;
    const ep = this.data.episodes[idx];
    if (!ep || !ep.vid) return;
    // 保持干净 URL（不拼接随机时间戳，便于复用 HTTP 缓存）
    this.setData({ activeVideoIdx: idx }, () => {
      const nudgePlay = () => {
        if (this.data.current !== idx || this._userPaused) return;
        const ctx = wx.createVideoContext(`ep-video-${idx}`, this);
        this._videoCtx = ctx;
        if (!ctx) return;
        ctx.playbackRate(nextSpeed || this.data.speed || 1);
        if (this._resumeSec > 2 && this._resumeEpIdx === idx) {
          const seekTo = this._resumeSec;
          this._resumeSec = 0;
          this._resumeEpIdx = -1;
          ctx.seek(seekTo);
        }
        ctx.play();
      };
      nudgePlay();
      setTimeout(() => { if (!this._epHasPlayed) nudgePlay(); }, 220);
      // 6 秒兜底看门狗（仅在元数据/播放/进度完全无任何响应时温和重挂 1 次，且不破坏 CDN 缓存）
      if (this._stallTimer) clearTimeout(this._stallTimer);
      this._stallTimer = setTimeout(() => {
        this._stallTimer = null;
        if (this.data.current !== idx || this._epHasPlayed || this.data.videoReady || this._userPaused) return;
        if (this._stallRetries >= 1) return;
        this._stallRetries += 1;
        this.setData({ activeVideoIdx: -1 }, () => {
          setTimeout(() => this.mountActiveVideo(idx, nextSpeed), 80);
        });
      }, 6000);
    });
  },

  onLoadedMetadata(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const w = Number(e.detail && e.detail.width) || 0;
    const h = Number(e.detail && e.detail.height) || 0;
    const isLandscape = w > 0 && h > 0 && w > h;
    const duration = Math.floor(Number(e.detail && e.detail.duration) || 0);
    // 提前记录所有已挂载 <video>（含预载槽位）的横竖屏与时长，避免切集后全屏观看按钮丢失
    if (w > 0 && h > 0) {
      this._epLandscapeMap[idx] = isLandscape;
      this._seasonIsLandscape = isLandscape;
    }
    if (duration > 0) {
      this._epDurationMap[idx] = duration;
    }
    const activeVideoIdx = this.data.isFullscreen ? this.data.fsHostIdx : this.data.current;
    if (idx !== activeVideoIdx) {
      // 预载槽位元数据就绪后，确保停在 0 秒并标记已就绪（移除封面占位）
      const bgCtx = wx.createVideoContext(`ep-video-${idx}`, this);
      if (bgCtx) { try { bgCtx.pause(); bgCtx.seek(0); } catch (_) {} }
      if (idx === this.data.nextPreloadedIdx) this.setData({ nextDecodedIdx: idx });
      else if (idx === this.data.prevPreloadedIdx) this.setData({ prevDecodedIdx: idx });
      return;
    }
    if (this._stallTimer) { clearTimeout(this._stallTimer); this._stallTimer = null; }
    const logicalIdx = this.data.isFullscreen && this.data.fsEpIdx >= 0 ? this.data.fsEpIdx : this.data.current;
    const patch = { isLandscape: w > 0 && h > 0 ? isLandscape : !!this._seasonIsLandscape, readyForPreload: true, videoReady: true };
    if (!this.data.isFullscreen) {
      // 当前集起播后，后台静默把下一集下载到本地 wxfile://（切集瞬间 0ms 本地秒开），同时预热下下集
      this.preloadNeighborSlot(logicalIdx + 1, 'next');
      this.preloadNeighborSlot(logicalIdx - 1, 'prev');
      const next2 = this.data.episodes[logicalIdx + 2];
      if (next2 && next2.vid) api.prewarm(next2.vid, this.data.quality);
    } else {
      const nextEp = this.data.episodes[logicalIdx + 1];
      if (nextEp && nextEp.vid) api.prewarm(nextEp.vid, this.data.quality);
      const prevEp = this.data.episodes[logicalIdx - 1];
      if (prevEp && prevEp.vid) api.prewarm(prevEp.vid, this.data.quality);
    }
    const curEp = this.data.episodes[logicalIdx];
    api.comments({ id: this.data.seriesId, vid: (curEp && curEp.vid) || '', offset: 0 }).catch(() => {});
    if (duration > 0) {
      patch.duration = duration;
      patch.durationText = fmt.formatTime(duration);
    }
    this.setData(patch);
    this._videoCtx = wx.createVideoContext(`ep-video-${activeVideoIdx}`, this);
    if (this._videoCtx) {
      this._videoCtx.playbackRate(this.data.speed);
      if (this._resumeSec > 2 && this._resumeEpIdx === logicalIdx && (!duration || this._resumeSec < duration - 3)) {
        const seekTo = this._resumeSec;
        this._resumeSec = 0;
        this._resumeEpIdx = -1;
        this._videoCtx.seek(seekTo);
        wx.showToast({ title: `已续播至 ${fmt.formatTime(seekTo)}`, icon: 'none' });
      }
      if (!this.data.paused) {
        this._videoCtx.play();
      }
    }
  },

  async onVideoError(e) {
    const idx = Number(e.currentTarget.dataset.index);
    if (idx !== this.data.current) return;
    const ep = this.data.episodes[idx];
    if (!ep || !ep.vid) return;
    const retryKey = `${ep.vid}_${this.data.quality}`;
    if (this._retriedVids[retryKey]) {
      wx.showToast({ title: '视频加载失败，可切换清晰度重试', icon: 'none' });
      return;
    }
    this._retriedVids[retryKey] = true;
    try {
      const res = await api.play(ep.vid, this.data.quality, true);
      const base = (res && res.playUrl) || api.buildMediaUrl(ep.vid, this.data.quality);
      const freshUrl = base + (base.includes('?') ? '&' : '?') + '_r=' + Date.now();
      this.setData({ [`episodes[${idx}].playUrl`]: freshUrl }, () => {
        this._videoCtx = wx.createVideoContext(`ep-video-${idx}`, this);
        if (this._videoCtx) {
          this._videoCtx.playbackRate(this.data.speed);
          this._videoCtx.play();
        }
      });
    } catch (_) {
      wx.showToast({ title: '视频加载失败，请稍后重试', icon: 'none' });
    }
  },

  onEnterFullscreen() {
    if (!this._videoCtx) {
      this._videoCtx = wx.createVideoContext(`ep-video-${this.data.current}`, this);
    }
    if (this._videoCtx) {
      this._videoCtx.requestFullScreen({ direction: 90 });
    }
  },

  onFullscreenChange(e) {
    const full = !!(e.detail && e.detail.fullScreen);
    if (this._fsHudTimer) { clearTimeout(this._fsHudTimer); this._fsHudTimer = null; }
    if (full) {
      this._lastDanmuSec = -1;
      this.setData({
        isFullscreen: true,
        fsHostIdx: this.data.current,
        fsEpIdx: this.data.current,
        fsPlayUrl: '',
        fsHudVisible: true,
        fsPanel: '',
        activeDanmaku: [],
        fsDragActive: false,
        fsDragSnap: false
      });
      if (this.data.danmakuOn && this.data.currentVid && !this._danmakuPool.length) {
        this.loadDanmaku(this.data.currentVid);
      }
      this.scheduleHideFsHud();
    } else {
      const finalEp = this.data.fsEpIdx;
      const hostIdx = this.data.fsHostIdx;
      const resumeSec = Math.floor((this._lastPosMs || 0) / 1000);
      this.setData({
        isFullscreen: false,
        fsHostIdx: -1,
        fsEpIdx: -1,
        fsPlayUrl: '',
        fsHudVisible: true,
        fsPanel: '',
        fsDragActive: false,
        fsDragSnap: false
      });
      if (finalEp >= 0 && finalEp !== hostIdx) {
        this._resumeSec = resumeSec;
        this._resumeEpIdx = finalEp;
        this.activateEpisode(finalEp);
      }
    }
  },

  scheduleHideFsHud() {
    if (this._fsHudTimer) clearTimeout(this._fsHudTimer);
    this._fsHudTimer = setTimeout(() => {
      if (this.data.isFullscreen && !this.data.paused && !this.data.fsPanel) {
        this.setData({ fsHudVisible: false });
      }
    }, 4000);
  },

  onTapFsStage() {
    if (this._ignoreNextTap) { this._ignoreNextTap = false; return; }
    if (this.data.fsPanel) {
      this.setData({ fsPanel: '' });
      this.scheduleHideFsHud();
      return;
    }
    const now = Date.now();
    if (this._lastFsTapTs && now - this._lastFsTapTs < 280) {
      this._lastFsTapTs = 0;
      if (this._fsTapTimer) { clearTimeout(this._fsTapTimer); this._fsTapTimer = null; }
      this.onFsTogglePlay();
      return;
    }
    this._lastFsTapTs = now;
    if (this._fsTapTimer) clearTimeout(this._fsTapTimer);
    this._fsTapTimer = setTimeout(() => {
      this._fsTapTimer = null;
      const next = !this.data.fsHudVisible;
      this.setData({ fsHudVisible: next });
      if (next) this.scheduleHideFsHud();
    }, 220);
  },

  onFsTouchStart(e) {
    const t = e.touches && e.touches[0];
    if (!t) return;
    const h = (wx.getWindowInfo && wx.getWindowInfo().windowHeight) || 390;
    this._fsScreenH = h;
    // 顶部/底部控制栏区域内的触摸不触发全屏滑动手势，确保顶栏与底栏按钮点击 100% 灵敏
    if (this.data.fsHudVisible && (t.clientY < 78 || t.clientY > h - 78)) {
      this._fsInHudZone = true;
      this._fsSwiping = false;
      return;
    }
    this._fsInHudZone = false;
    this._fsStartX = t.clientX;
    this._fsStartY = t.clientY;
    this._fsSwiping = false;
    this._fsDragDir = '';
  },

  onFsTouchMove(e) {
    if (this._fsInHudZone || this.data.fsPanel || this._longPressing) return;
    const t = e.touches && e.touches[0];
    if (!t) return;
    const dx = t.clientX - (this._fsStartX || 0);
    const dy = t.clientY - (this._fsStartY || 0);
    if (!this._fsSwiping && Math.abs(dy) > 22 && Math.abs(dy) > Math.abs(dx) * 1.35) {
      this._fsSwiping = true;
      this._fsDragDir = dy < 0 ? 'up' : 'down';
    }
  },

  onFsTouchEnd(e) {
    if (this._longPressing) {
      this.onTouchEndStage();
    }
    if (!this._fsSwiping) return;
    this._fsSwiping = false;
    this._ignoreNextTap = true;
    setTimeout(() => { this._ignoreNextTap = false; }, 160);
    const t = (e.changedTouches && e.changedTouches[0]) || null;
    const dy = t ? (t.clientY - (this._fsStartY || 0)) : 0;
    const curEp = this.data.fsEpIdx >= 0 ? this.data.fsEpIdx : this.data.current;
    if (dy <= -52) {
      if (curEp + 1 < this.data.episodes.length) {
        this.switchEpisodeInFullscreen(curEp + 1, false);
        wx.showToast({ title: `第 ${curEp + 2} 集`, icon: 'none', duration: 900 });
      } else {
        wx.showToast({ title: '已是最后一集', icon: 'none' });
      }
    } else if (dy >= 52) {
      if (curEp > 0) {
        this.switchEpisodeInFullscreen(curEp - 1, false);
        wx.showToast({ title: `第 ${curEp} 集`, icon: 'none', duration: 900 });
      } else {
        wx.showToast({ title: '已是第一集', icon: 'none' });
      }
    }
  },

  switchEpisodeInFullscreen(targetIdx, fromDrag = false) {
    const ep = this.data.episodes[targetIdx];
    if (!ep) return;
    this.reportProgress(true);
    const hostIdx = this.data.fsHostIdx >= 0 ? this.data.fsHostIdx : this.data.current;
    const nextUrl = ep.playUrl || (ep.vid ? api.buildMediaUrl(ep.vid, this.data.quality) : '');
    const nextSpeed = this.data.speedLocked ? this.data.speed : 1;
    const rangeIdx = Math.floor(targetIdx / EP_CHUNK);
    const r = this.data.epRanges[rangeIdx];
    this._lastPosMs = 0;
    this._savedLocalForEp = false;
    this._danmakuPool = [];
    this._lastDanmuSec = -1;
    if (this._fsSlideTimer) { clearTimeout(this._fsSlideTimer); this._fsSlideTimer = null; }
    this.setData({
      fsEpIdx: targetIdx,
      fsPlayUrl: nextUrl,
      currentVid: ep.vid || '',
      speed: nextSpeed,
      paused: false,
      fsPanel: '',
      currentTime: 0,
      duration: this._epDurationMap[targetIdx] || 0,
      currentTimeText: '00:00',
      durationText: this._epDurationMap[targetIdx] ? fmt.formatTime(this._epDurationMap[targetIdx]) : '00:00',
      activeDanmaku: [],
      ...(r && rangeIdx !== this.data.activeEpRange ? {
        activeEpRange: rangeIdx,
        visibleEpisodes: this.data.episodes.slice(r.start, r.end)
      } : {})
    }, () => {
      this._videoCtx = wx.createVideoContext(`ep-video-${hostIdx}`, this);
      if (this._videoCtx) {
        this._videoCtx.playbackRate(nextSpeed);
        this._videoCtx.play();
      }
    });
    if (fromDrag) {
      this._fsSlideTimer = setTimeout(() => {
        this.setData({ fsDragSnap: true, fsDragOpacity: 0 });
        setTimeout(() => {
          this.setData({ fsDragActive: false, fsDragSnap: false, fsDragOpacity: 1 });
        }, 240);
      }, 220);
    }
    if (this.data.danmakuOn && ep.vid) this.loadDanmaku(ep.vid);
    const nextEp = this.data.episodes[targetIdx + 1];
    if (nextEp && nextEp.vid) api.prewarm(nextEp.vid, this.data.quality);
    const prevEp = this.data.episodes[targetIdx - 1];
    if (prevEp && prevEp.vid) api.prewarm(prevEp.vid, this.data.quality);
    this.scheduleHideFsHud();
  },

  onFsSystemBack() {
    if (this.data.isFullscreen) {
      this.onExitFullscreen();
    }
  },

  onExitFullscreen() {
    const activeIdx = this.data.isFullscreen && this.data.fsHostIdx >= 0 ? this.data.fsHostIdx : this.data.current;
    const ctx = wx.createVideoContext(`ep-video-${activeIdx}`, this);
    if (ctx) {
      ctx.exitFullScreen();
    } else if (this._videoCtx) {
      this._videoCtx.exitFullScreen();
    }
  },

  onVideoPlay(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const activeIdx = this.data.isFullscreen && this.data.fsHostIdx >= 0 ? this.data.fsHostIdx : this.data.current;
    if (idx !== activeIdx) {
      // 严禁任何非当前集在后台偷跑播放
      const bgCtx = wx.createVideoContext(`ep-video-${idx}`, this);
      if (bgCtx) { try { bgCtx.pause(); bgCtx.seek(0); } catch (_) {} }
      return;
    }
    this._epHasPlayed = true;
    if (this._stallTimer) { clearTimeout(this._stallTimer); this._stallTimer = null; }
    const p = {};
    if (this.data.paused) p.paused = false;
    if (!this.data.videoReady) p.videoReady = true;
    if (Object.keys(p).length) this.setData(p);
    // 当前集稳定起播后再轻量预热下一集（不与当前集抢首包连接）
    const logicalIdx = this.data.isFullscreen && this.data.fsEpIdx >= 0 ? this.data.fsEpIdx : this.data.current;
    this.preloadNeighborSlot(logicalIdx + 1);
  },

  onVideoPause(e) {
    const activeIdx = this.data.isFullscreen && this.data.fsHostIdx >= 0 ? this.data.fsHostIdx : this.data.current;
    if (Number(e.currentTarget.dataset.index) !== activeIdx) return;
    // 切集起播保护期内，忽略预解码残留的异步 pause 回调并立刻恢复播放
    if (!this._userPaused && Date.now() < this._autoPlayGuardUntil) {
      const ctx = wx.createVideoContext(`ep-video-${activeIdx}`, this);
      if (ctx) ctx.play();
      return;
    }
    if (!this.data.paused) this.setData({ paused: true });
  },

  onFsTogglePlay() {
    const activeIdx = this.data.isFullscreen && this.data.fsHostIdx >= 0 ? this.data.fsHostIdx : this.data.current;
    const ctx = wx.createVideoContext(`ep-video-${activeIdx}`, this);
    this._videoCtx = ctx;
    if (!ctx) return;
    if (this.data.paused) {
      this._userPaused = false;
      ctx.play();
      this.setData({ paused: false });
      this.scheduleHideFsHud();
    } else {
      this._userPaused = true;
      ctx.pause();
      this.setData({ paused: true, fsHudVisible: true });
      if (this._fsHudTimer) { clearTimeout(this._fsHudTimer); this._fsHudTimer = null; }
    }
  },

  onFsTogglePanel(e) {
    const p = e.currentTarget.dataset.panel || '';
    const next = this.data.fsPanel === p ? '' : p;
    this.setData({ fsPanel: next, fsHudVisible: true });
    if (next && this._fsHudTimer) {
      clearTimeout(this._fsHudTimer);
      this._fsHudTimer = null;
    } else if (!next) {
      this.scheduleHideFsHud();
    }
  },

  onFsClosePanel() {
    this.setData({ fsPanel: '' });
    this.scheduleHideFsHud();
  },

  onFsPickSpeed(e) {
    const s = Number(e.currentTarget.dataset.speed);
    if (!s) return;
    this.setData({ speed: s, fsPanel: '' });
    app.saveSettings({ speed: s });
    if (this._videoCtx) this._videoCtx.playbackRate(s);
    wx.showToast({ title: `已切换 ${s}× 倍速`, icon: 'none', duration: 900 });
    this.scheduleHideFsHud();
  },

  onFsPickQuality(e) {
    const q = e.currentTarget.dataset.q;
    if (!q) return;
    this._retriedVids = {};
    const episodes = this.data.episodes.map(ep => Object.assign({}, ep, {
      playUrl: ep.vid ? api.buildMediaUrl(ep.vid, q) : ''
    }));
    const curEpIdx = this.data.fsEpIdx >= 0 ? this.data.fsEpIdx : this.data.current;
    const curEp = episodes[curEpIdx];
    const patch = { quality: q, episodes, fsPanel: '' };
    if (this.data.isFullscreen && curEp) {
      patch.fsPlayUrl = curEp.playUrl;
    }
    this.setData(patch);
    app.saveSettings({ quality: q });
    wx.showToast({ title: `已切换至 ${q}`, icon: 'none', duration: 900 });
    this.scheduleHideFsHud();
  },

  onFsPrevEp() {
    const curEp = this.data.fsEpIdx >= 0 ? this.data.fsEpIdx : this.data.current;
    if (curEp > 0) {
      if (this.data.isFullscreen) this.switchEpisodeInFullscreen(curEp - 1);
      else this.activateEpisode(curEp - 1);
    }
  },

  onFsNextEp() {
    const curEp = this.data.fsEpIdx >= 0 ? this.data.fsEpIdx : this.data.current;
    if (curEp + 1 < this.data.episodes.length) {
      if (this.data.isFullscreen) this.switchEpisodeInFullscreen(curEp + 1);
      else this.activateEpisode(curEp + 1);
    } else {
      this.tryContinueNextSeason();
    }
  },

  onFsPickEp(e) {
    const epIndex = Number(e.currentTarget.dataset.epindex);
    if (Number.isNaN(epIndex)) return;
    if (this.data.isFullscreen) {
      this.switchEpisodeInFullscreen(epIndex);
    } else {
      this.setData({ fsPanel: '' });
      this.activateEpisode(epIndex);
    }
  },

  onSwiperChange(e) {
    const next = e.detail.current;
    if (next === this.data.current) return;
    this.reportProgress(true);
    this.activateEpisode(next);
  },

  async loadDanmaku(vid) {
    try {
      const res = await api.danmaku({ id: this.data.seriesId, vid, count: 160, all: true });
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
      if (this.data.currentVid === vid) {
        this._danmakuPool = pool;
      }
    } catch (_) {}
  },

  computeDanmakuNext(sec) {
    if (!this.data.danmakuOn || this.data.paused) return null;
    if (sec === this._lastDanmuSec) return null;
    const prevSec = this._lastDanmuSec;
    this._lastDanmuSec = sec;
    if (!this._danmakuPool.length) return null;
    const dens = DM_DENSITY_OPTS[this.data.dmDensityIdx] || DM_DENSITY_OPTS[1];
    const area = DM_AREA_OPTS[this.data.dmAreaIdx] || DM_AREA_OPTS[1];
    const fromSec = (prevSec >= 0 && sec > prevSec && sec - prevSec <= 3) ? prevSec : (sec - 1);
    const due = this._danmakuPool.filter(d => d.timeSec > fromSec && d.timeSec <= sec).slice(0, dens.maxPerSec);
    const now = Date.now();
    const cur = this.data.activeDanmaku || [];
    const ttlMs = Math.round(((this.data.isFullscreen ? this.data.fsDmDuration : this.data.dmDuration) || 8.2) * 1000) + 500;
    const alive = cur.filter(d => now - d.bornAt < ttlMs);
    if (!due.length) {
      return alive.length !== cur.length ? alive : null;
    }
    const added = due.map(d => {
      const lane = (this._laneCursor++) % area.lanes;
      return { uid: ++this._dmSeq, lane, topRpx: 6 + lane * 74, topPx: 8 + lane * 28, color: d.color, segments: d.segments, bornAt: now };
    });
    return alive.concat(added).slice(-dens.maxAlive);
  },

  onTimeUpdate(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const activeVideoIdx = this.data.isFullscreen && this.data.fsHostIdx >= 0 ? this.data.fsHostIdx : this.data.current;
    if (idx !== activeVideoIdx) {
      const bgCtx = wx.createVideoContext(`ep-video-${idx}`, this);
      if (bgCtx) { try { bgCtx.pause(); bgCtx.seek(0); } catch (_) {} }
      return;
    }
    if (this._stallTimer) { clearTimeout(this._stallTimer); this._stallTimer = null; }
    this._epHasPlayed = true;
    if (!this.data.videoReady) this.setData({ videoReady: true });
    const { currentTime, duration } = e.detail;
    this._lastPosMs = Math.round((currentTime || 0) * 1000);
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
    if (!this._savedLocalForEp && this._lastPosMs >= 3000) {
      this._savedLocalForEp = true;
      const ep = this.data.episodes[this.data.current];
      if (ep && this.data.seriesId) {
        fmt.saveLocalHistory({
          id: this.data.seriesId,
          title: this.data.title,
          cover: this.data.cover,
          count: this.data.episodes.length,
          lastEpisode: ep.index || (this.data.current + 1),
          lastIndex: this.data.current,
          positionMs: this._lastPosMs
        });
      }
    }
    if (now - this._lastReportTs > 15000) {
      this.reportProgress(false);
    }
  },

  onSliderChanging(e) {
    this._seeking = true;
    const val = Number(e.detail.value) || 0;
    this.setData({ currentTimeText: fmt.formatTime(val) });
  },

  onSliderChange(e) {
    const val = Number(e.detail.value) || 0;
    this._seeking = false;
    this._lastDanmuSec = -1;
    this.setData({ currentTime: val, currentTimeText: fmt.formatTime(val), activeDanmaku: [] });
    if (this._videoCtx) {
      this._videoCtx.seek(val);
    }
  },

  reportProgress(force = false) {
    const logicalIdx = this.data.isFullscreen && this.data.fsEpIdx >= 0 ? this.data.fsEpIdx : this.data.current;
    const ep = this.data.episodes[logicalIdx];
    if (!ep || !this.data.seriesId) return;
    if (this._lastPosMs < 3000) return;
    this._lastReportTs = Date.now();
    fmt.saveLocalHistory({
      id: this.data.seriesId,
      title: this.data.title,
      cover: this.data.cover,
      count: this.data.episodes.length,
      lastEpisode: ep.index || (logicalIdx + 1),
      lastIndex: logicalIdx,
      positionMs: this._lastPosMs
    });
    app.markDirty('history');
    api.progressReport({
      seriesId: this.data.seriesId,
      vid: ep.vid,
      index: logicalIdx,
      positionMs: this._lastPosMs,
      title: this.data.title,
      cover: this.data.cover,
      episodeCount: this.data.episodes.length
    }).catch(() => {});
  },

  findNextSeason() {
    const list = this._seasons || [];
    if (list.length < 2) return null;
    const curId = String(this.data.seriesId || '');
    const curIdx = list.findIndex(x => String(x.id || '') === curId || x.current);
    if (curIdx < 0) return null;
    const cur = list[curIdx];
    const curNum = Number(cur.number || 0);
    if (curNum > 0) {
      const nextByNum = list
        .filter(x => Number(x.number || 0) > curNum)
        .sort((a, b) => Number(a.number) - Number(b.number))[0];
      if (nextByNum) return nextByNum;
    }
    return list[curIdx + 1] || null;
  },

  async warmNextSeason() {
    const next = this.findNextSeason();
    if (!next || !next.id) return null;
    const nextId = String(next.id);
    if (this._nextSeasonCache && this._nextSeasonCache.id === nextId) {
      return this._nextSeasonCache;
    }
    try {
      const res = await api.detail(nextId, false);
      const d = (res && (res.detail || res)) || {};
      const eps = d.episodes || [];
      if (eps.length && eps[0].vid) {
        api.prewarm(eps[0].vid, this.data.quality);
      }
      this._nextSeasonCache = { id: nextId, meta: next, detail: d, favorite: !!(d.favorite || (res && res.favorite)) };
      return this._nextSeasonCache;
    } catch (_) {
      return null;
    }
  },

  async tryContinueNextSeason() {
    const next = this.findNextSeason();
    if (!next || !next.id) {
      wx.showToast({ title: '已播完最后一集', icon: 'none' });
      return;
    }
    const cached = await this.warmNextSeason();
    const d = cached && cached.detail;
    const rawEps = (d && d.episodes) || [];
    if (!rawEps.length) {
      wx.showToast({ title: '已播完最后一集', icon: 'none' });
      return;
    }
    const q = this.data.quality;
    const episodes = rawEps.map((ep, i) => ({
      index: Number(ep.index || (i + 1)),
      vid: String(ep.vid || ''),
      playUrl: ep.vid ? api.buildMediaUrl(ep.vid, q) : ''
    }));
    const epRanges = [];
    for (let i = 0; i < episodes.length; i += EP_CHUNK) {
      const end = Math.min(episodes.length, i + EP_CHUNK);
      epRanges.push({ label: `${i + 1}-${end}`, start: i, end });
    }
    const seasonTitle = d.title || next.title || (next.number ? `第 ${next.number} 季` : '下一季');
    this._nextSeasonCache = null;
    this._retriedVids = {};
    this.setData({
      seriesId: String(next.id),
      title: seasonTitle,
      cover: fmt.sizedCover(d.cover || next.cover || this.data.cover, 750),
      intro: d.intro || '',
      episodes,
      epRanges,
      activeEpRange: 0,
      visibleEpisodes: episodes.slice(0, Math.min(EP_CHUNK, episodes.length)),
      favorite: !!(cached && cached.favorite),
      current: 0
    });
    wx.showToast({ title: `自动续播：${next.number ? '第' + next.number + '季' : seasonTitle}`, icon: 'none' });
    this.activateEpisode(0);
  },

  onEnded(e) {
    const activeVideoIdx = this.data.isFullscreen && this.data.fsHostIdx >= 0 ? this.data.fsHostIdx : this.data.current;
    if (Number(e.currentTarget.dataset.index) !== activeVideoIdx) return;
    const logicalIdx = this.data.isFullscreen && this.data.fsEpIdx >= 0 ? this.data.fsEpIdx : this.data.current;
    this.reportProgress(true);
    if (this.data.hasOpenSheet || this.data.loopOne) {
      if (this._videoCtx) {
        this._videoCtx.seek(0);
        this._videoCtx.play();
      }
      return;
    }
    if (this.data.autoNext && logicalIdx + 1 < this.data.episodes.length) {
      if (this.data.isFullscreen) {
        this.switchEpisodeInFullscreen(logicalIdx + 1);
      } else {
        this.activateEpisode(logicalIdx + 1);
      }
    } else if (this.data.autoNext) {
      this.tryContinueNextSeason();
    } else {
      wx.showToast({ title: '已播完最后一集', icon: 'none' });
    }
  },

  onTapStage() {
    if (this._ignoreNextTap) { this._ignoreNextTap = false; return; }
    if (this.data.isFullscreen) return;
    if (!this._videoCtx) {
      this._videoCtx = wx.createVideoContext(`ep-video-${this.data.current}`, this);
    }
    if (!this._videoCtx) return;
    if (this.data.paused) {
      this._userPaused = false;
      this._videoCtx.play();
      this.setData({ paused: false });
    } else {
      this._userPaused = true;
      this._videoCtx.pause();
      this.setData({ paused: true });
    }
  },

  onLongPressStage() {
    if (this.data.paused) return;
    this._longPressing = true;
    this._ignoreNextTap = true;
    this.setData({ longPressSpeed: true });
    if (!this._videoCtx) {
      this._videoCtx = wx.createVideoContext(`ep-video-${this.data.current}`, this);
    }
    if (this._videoCtx) this._videoCtx.playbackRate(2);
  },

  onTouchEndStage() {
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
  onOpenEpSheet() {
    this.syncSheetFlag({ showEpSheet: true });
    const idx = this.data.activeEpRange;
    if (idx > 0) {
      setTimeout(() => {
        const q = wx.createSelectorQuery().in(this);
        q.select('.range-bar').boundingClientRect();
        q.select(`#ep-range-${idx}`).boundingClientRect();
        q.exec(res => {
          const box = res && res[0];
          const chip = res && res[1];
          if (!box || !chip) return;
          const left = Math.max(0, Math.round((chip.left - box.left) - (box.width - chip.width) / 2));
          this.setData({ rangeScrollLeft: left });
        });
      }, 80);
    }
  },
  onCloseEpSheet() { this.syncSheetFlag({ showEpSheet: false }); },
  onOpenComments() { this.syncSheetFlag({ showComments: true }); },
  onCloseComments() { this.syncSheetFlag({ showComments: false }); },

  onPickSpeedChip(e) {
    const s = Number(e.currentTarget.dataset.speed);
    this.setData({ speed: s });
    app.saveSettings({ speed: s });
    if (this._videoCtx) this._videoCtx.playbackRate(s);
  },

  onPickQualityChip(e) {
    const q = e.currentTarget.dataset.q;
    this._retriedVids = {};
    const episodes = this.data.episodes.map(ep => Object.assign({}, ep, {
      playUrl: ep.vid ? api.buildMediaUrl(ep.vid, q) : ''
    }));
    this.setData({ quality: q, episodes });
    app.saveSettings({ quality: q });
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
    this.setData({ dmAreaIdx: idx, dmLayerHeight: opt.height, fsDmAreaPct: opt.fsPct });
    app.saveSettings({ dmAreaIdx: idx });
  },

  onPickDmSpeed(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const opt = DM_SPEED_OPTS[idx];
    if (!opt) return;
    this.setData({ dmSpeedIdx: idx, dmDuration: opt.dur, fsDmDuration: opt.fsDur });
    app.saveSettings({ dmSpeedIdx: idx });
  },

  onToggleFit() {
    const next = this.data.objectFit === 'cover' ? 'contain' : 'cover';
    this.setData({ objectFit: next });
    app.saveSettings({ objectFit: next });
    wx.showToast({ title: next === 'cover' ? '已充满屏幕' : '已适应屏幕', icon: 'none', duration: 900 });
  },

  onSetFit(e) {
    const fit = e.currentTarget.dataset.fit === 'cover' ? 'cover' : 'contain';
    this.setData({ objectFit: fit });
    app.saveSettings({ objectFit: fit });
    wx.showToast({ title: fit === 'cover' ? '已充满屏幕' : '已适应屏幕', icon: 'none', duration: 900 });
  },

  onToggleLoopOne() {
    const next = !this.data.loopOne;
    this.setData({ loopOne: next });
    wx.showToast({ title: next ? '已开启单集循环' : '已关闭单集循环', icon: 'none', duration: 900 });
  },

  onToggleDanmaku() {
    const next = !this.data.danmakuOn;
    this.setData({ danmakuOn: next, ...(next ? {} : { activeDanmaku: [] }) });
    app.saveSettings({ danmaku: next });
    if (next && this.data.currentVid && !this._danmakuPool.length) {
      this.loadDanmaku(this.data.currentVid);
    }
  },

  onToggleAutoNext() {
    const next = !this.data.autoNext;
    this.setData({ autoNext: next });
    app.saveSettings({ autoNext: next });
  },

  onToggleClean() {
    const next = !this.data.cleanMode;
    this.syncSheetFlag({ showMoreSheet: false });
    this.setData({ cleanMode: next });
    app.saveSettings({ cleanMode: next });
  },

  async onToggleFav() {
    const target = !this.data.favorite;
    this.setData({ favorite: target });
    try {
      await api.favoriteSet(this.data.seriesId, target);
      app.markDirty('fav');
      wx.showToast({ title: target ? '已加入追剧' : '已取消追剧', icon: 'none' });
    } catch (e) {
      this.setData({ favorite: !target });
      wx.showModal({
        title: '需要登录',
        content: e.message || '请先登录红果账号后再同步追剧',
        confirmText: '去登录',
        success(r) {
          if (r.confirm) wx.navigateTo({ url: '/pages/login/index' });
        }
      });
    }
  },

  onPickEpRange(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const r = this.data.epRanges[idx];
    if (!r) return;
    this.setData({
      activeEpRange: idx,
      visibleEpisodes: this.data.episodes.slice(r.start, r.end)
    });
  },

  onPickEp(e) {
    const epIndex = Number(e.currentTarget.dataset.epindex);
    if (Number.isNaN(epIndex)) return;
    this.syncSheetFlag({ showEpSheet: false });
    this.activateEpisode(epIndex);
  },

  onCleanSystemBack() {
    if (this.data.cleanMode) {
      this.setData({ cleanMode: false });
      app.saveSettings({ cleanMode: false });
    }
  },

  onBack() {
    if (this.data.cleanMode) {
      this.onCleanSystemBack();
      return;
    }
    const pages = getCurrentPages();
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1, fail: () => wx.switchTab({ url: '/pages/home/index' }) });
    } else {
      wx.switchTab({ url: '/pages/home/index' });
    }
  }
});
