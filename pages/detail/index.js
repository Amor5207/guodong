const app = getApp();
const api = require('../../utils/api');
const fmt = require('../../utils/format');

const CHUNK = 30;

Page({
  data: {
    theme: 'light',
    seriesId: '',
    series: {},
    detail: null,
    loading: true,
    introOpen: false,
    navTotalHeight: 88,
    showNavTitle: false,
    showSoonModal: false,
    soonItem: null,
    soonReserved: false,
    soonLoading: false,
    favorite: false,
    favBusy: false,
    reserved: false,
    resvBusy: false,
    publishText: '',
    episodes: [],
    ranges: [],
    activeRange: 0,
    lastIndex: -1,
    lastEpisode: 0,
    lastPositionMs: 0,
    visibleEpisodes: [],
    seasons: [],
    seasonScrollLeft: 0,
    showComments: false
  },

  onLoad(options) {
    const series = {
      id: decodeURIComponent(options.id || ''),
      title: decodeURIComponent(options.title || ''),
      cover: decodeURIComponent(options.cover || ''),
      count: Number(options.count || 0),
      heat: decodeURIComponent(options.heat || '')
    };
    this.setData({
      navTotalHeight: app.globalData.navTotalHeight || 88,
      theme: app.globalData.theme,
      seriesId: series.id,
      series
    });
    this.loadDetail();
  },

  _seenSyncKey: '',

  onShow() {
    this.setData({ theme: app.globalData.theme });
    const seq = app.globalData.syncSeq || {};
    const curKey = `${seq.auth || 0}:${seq.fav || 0}:${seq.resv || 0}`;
    if (this._seenSyncKey && this._seenSyncKey !== curKey && this.data.seriesId && !this.data.loading) {
      this._seenSyncKey = curKey;
      this.loadDetail();
      return;
    }
    this._seenSyncKey = curKey;
    if (this.data.episodes.length) {
      this.syncLocalLastWatched();
    }
  },

  syncLocalLastWatched() {
    const local = fmt.getLocalHistory().find(x => String(x.id || x.seriesId) === String(this.data.seriesId));
    if (!local) return;
    const idx = typeof local.lastIndex === 'number' ? local.lastIndex : (local.lastEpisode > 0 ? local.lastEpisode - 1 : -1);
    if (idx < 0 || idx >= this.data.episodes.length) return;
    const rangeIdx = Math.floor(idx / CHUNK);
    const r = this.data.ranges[rangeIdx];
    const patch = {
      lastIndex: idx,
      lastEpisode: idx + 1,
      lastPositionMs: Number(local.positionMs || 0)
    };
    if (r && rangeIdx !== this.data.activeRange) {
      patch.activeRange = rangeIdx;
      patch.visibleEpisodes = this.data.episodes.slice(r.start, r.end);
    }
    this.setData(patch);
  },

  onPageScroll(e) {
    const show = (e && e.scrollTop > 110);
    if (show !== this.data.showNavTitle) {
      this.setData({ showNavTitle: show });
    }
  },

  async loadDetail() {
    if (!this.data.seriesId) return;
    this.setData({ loading: true });
    try {
      const [detRes, seaRes] = await Promise.allSettled([
        api.detail(this.data.seriesId, false),
        api.seasons(this.data.seriesId, true)
      ]);
      if (detRes.status !== 'fulfilled') throw detRes.reason;
      const res = detRes.value;
      const d = (res && (res.detail || res)) || {};
      const episodes = d.episodes || [];
      const ranges = [];
      for (let i = 0; i < episodes.length; i += CHUNK) {
        const end = Math.min(episodes.length, i + CHUNK);
        ranges.push({ label: `${i + 1}-${end}`, start: i, end });
      }
      const rawSeasons = (seaRes.status === 'fulfilled' && seaRes.value && (seaRes.value.seasons || seaRes.value.items)) || [];
      // 严格对齐 PC 逻辑：第 1 季及所有正常分季统一显示「第 N 季」，绝不凭空标成「特别篇」；
      // 仅对明确属于番外篇（num > 1 且标题含「之」/「番外」且不含「第X季」）展示副标题
      const hasExplicitSeason = (t) => /第\s*[0-9一二两三四五六七八九十百]+\s*季/.test(String(t || ''));
      const seasons = rawSeasons.length > 1
        ? rawSeasons.map((it, i) => {
            const epCnt = Number(it.episodes !== undefined ? it.episodes : (it.count || 0));
            const num = Number(it.number || it.seasonIndex || it.season || (i + 1));
            const rawTitle = String(it.title || '').trim();
            let seasonLabel = `第 ${num} 季`;
            if (num > 1 && rawTitle && !hasExplicitSeason(rawTitle) && (rawTitle.includes('之') || rawTitle.includes('番外'))) {
              const sub = rawTitle.includes('之') ? rawTitle.split('之').pop().trim() : rawTitle;
              if (sub) seasonLabel = sub.slice(0, 8);
            }
            return Object.assign({}, it, {
              id: String(it.id || ''),
              seasonLabel,
              epCount: epCnt,
              isUpcoming: epCnt === 0
            });
          })
        : [];
      const series = Object.assign({}, this.data.series, {
        title: d.title || this.data.series.title,
        cover: fmt.sizedCover(d.cover || this.data.series.cover, 480),
        count: episodes.length || d.count || this.data.series.count,
        heat: fmt.formatHeat(d.plays, d.heat) || this.data.series.heat,
        tags: fmt.catNames(d.tag || d.category)
      });
      // 后台静默预载未上线分季的预约状态，点击时秒出准确状态
      seasons.filter(x => x.isUpcoming && x.id).slice(0, 2).forEach(x => {
        api.detail(x.id, false).catch(() => {});
      });
      // 合并云端进度与本地记录，定位上次播放的集数与秒数
      const cloudProg = (res && res.progress) || null;
      const localHist = fmt.getLocalHistory().find(x => String(x.id || x.seriesId) === String(this.data.seriesId)) || null;
      let lastIndex = -1;
      let lastPositionMs = 0;
      if (cloudProg && (typeof cloudProg.episodeIndex === 'number' || typeof cloudProg.index === 'number')) {
        lastIndex = typeof cloudProg.episodeIndex === 'number' ? cloudProg.episodeIndex : cloudProg.index;
        lastPositionMs = Number(cloudProg.positionMs || cloudProg.position || 0);
      }
      if (localHist && (typeof localHist.lastIndex === 'number' || localHist.lastEpisode > 0)) {
        const lIdx = typeof localHist.lastIndex === 'number' ? localHist.lastIndex : (localHist.lastEpisode - 1);
        const lTs = Number(localHist.updatedAt || 0);
        const cTs = Number((cloudProg && (cloudProg.time || cloudProg.updatedAt)) || 0);
        if (lastIndex < 0 || lTs > cTs) {
          lastIndex = lIdx;
          lastPositionMs = Number(localHist.positionMs || 0);
        }
      }
      if (lastIndex >= episodes.length) lastIndex = episodes.length - 1;
      const lastEpisode = lastIndex >= 0 ? (lastIndex + 1) : 0;
      const initRangeIdx = lastIndex >= 0 ? Math.floor(lastIndex / CHUNK) : 0;
      const initRange = ranges[initRangeIdx] || { start: 0, end: Math.min(CHUNK, episodes.length) };

      // 进详情页即轻量预热续播集（或第 1 集）及后续 2 集的视频头与 moov，加速起播
      const startIdx = Math.max(0, lastIndex);
      const qPref = (app.globalData.settings && app.globalData.settings.quality) || '720p';
      [startIdx, startIdx + 1, startIdx + 2].forEach(i => {
        const ep = episodes[i];
        if (ep && ep.vid) api.prewarm(ep.vid, qPref);
      });
      api.comments({ id: this.data.seriesId, vid: '', offset: 0 }).catch(() => {});

      this.setData({
        series,
        detail: d,
        episodes,
        ranges,
        seasons,
        seasonScrollLeft: 0,
        activeRange: initRangeIdx,
        lastIndex,
        lastEpisode,
        lastPositionMs,
        visibleEpisodes: episodes.slice(initRange.start, initRange.end),
        favorite: !!(d.favorite || (res && res.favorite)),
        reserved: !!(res && res.reserved),
        publishText: (res && res.reservation && (res.reservation.publishText || res.reservation.publish_text)) || '',
        loading: false
      }, () => {
        const curSeasonIdx = seasons.findIndex(x => String(x.id) === String(this.data.seriesId) || x.current);
        if (curSeasonIdx > 0) {
          setTimeout(() => this.centerSeasonChip(curSeasonIdx), 80);
        }
      });
    } catch (e) {
      this.setData({ loading: false });
      wx.showToast({ title: e.message || '详情加载失败', icon: 'none' });
    }
  },

  onToggleIntro() {
    this.setData({ introOpen: !this.data.introOpen });
  },

  onPickRange(e) {
    const idx = Number(e.currentTarget.dataset.index);
    const r = this.data.ranges[idx];
    if (!r) return;
    this.setData({
      activeRange: idx,
      visibleEpisodes: this.data.episodes.slice(r.start, r.end)
    });
  },

  onPlayPrimary() {
    if (this.data.loading) return;
    const epIdx = this.data.lastIndex >= 0 ? this.data.lastIndex : 0;
    const posSec = this.data.lastIndex >= 0 ? Math.floor((this.data.lastPositionMs || 0) / 1000) : 0;
    this.openPlayer(epIdx, posSec);
  },

  onPickEpisode(e) {
    const idx = Number(e.currentTarget.dataset.index) || 0;
    this.openPlayer(idx);
  },

  openPlayer(index = 0, posSec = 0) {
    const s = this.data.series;
    if (!s.id) return;
    const q = `id=${encodeURIComponent(s.id)}&title=${encodeURIComponent(s.title || '')}&cover=${encodeURIComponent(s.cover || '')}&index=${index}${posSec > 2 ? '&pos=' + posSec : ''}`;
    wx.navigateTo({ url: `/pages/player/index?${q}` });
  },


  async onToggleReserve() {
    if (this.data.resvBusy) return;
    const target = !this.data.reserved;
    if (!target) {
      const ok = await new Promise(resolve => {
        wx.showModal({
          title: '取消预约？',
          content: `《${this.data.series.title || '该剧'}》上线后将不再提醒。`,
          confirmColor: '#e5484d',
          confirmText: '取消预约',
          success: r => resolve(!!r.confirm),
          fail: () => resolve(false)
        });
      });
      if (!ok) return;
    }
    this.setData({ resvBusy: true });
    try {
      await api.reservationSet(this.data.seriesId, target);
      app.markDirty('resv');
      this.setData({ reserved: target });
      wx.showToast({ title: target ? '已预约，上线提醒你' : '已取消预约', icon: 'none' });
    } catch (e) {
      wx.showModal({
        title: '需要登录',
        content: (e && e.message) || '请先登录红果账号后再预约',
        confirmText: '去登录',
        success(r) {
          if (r.confirm) wx.navigateTo({ url: '/pages/login/index' });
        }
      });
    } finally {
      this.setData({ resvBusy: false });
    }
  },

  async onToggleFav() {
    if (this.data.loading || this.data.favBusy) return;
    const target = !this.data.favorite;
    this.setData({ favBusy: true });
    try {
      await api.favoriteSet(this.data.seriesId, target);
      app.markDirty('fav');
      this.setData({ favorite: target });
      wx.showToast({ title: target ? '已加入追剧' : '已取消追剧', icon: 'none' });
    } catch (e) {
      wx.showModal({
        title: '需要登录',
        content: e.message || '请先登录红果账号后再同步追剧',
        confirmText: '去登录',
        success(r) {
          if (r.confirm) wx.navigateTo({ url: '/pages/login/index' });
        }
      });
    } finally {
      this.setData({ favBusy: false });
    }
  },

  onOpenComments() {
    if (this.data.loading) return;
    this.setData({ showComments: true });
  },

  onCloseComments() {
    this.setData({ showComments: false });
  },

  centerSeasonChip(idx) {
    const q = wx.createSelectorQuery().in(this);
    q.select('.season-chips').boundingClientRect();
    q.select(`#season-${idx}`).boundingClientRect();
    q.exec(res => {
      const box = res && res[0];
      const chip = res && res[1];
      if (!box || !chip) return;
      const left = Math.max(0, Math.round((chip.left - box.left) - (box.width - chip.width) / 2));
      this.setData({ seasonScrollLeft: left });
    });
  },

  noop() {},

  async onSwitchSeason(e) {
    const id = String(e.currentTarget.dataset.id || '');
    if (!id || id === String(this.data.seriesId)) return;
    const season = (this.data.seasons || []).find(s => String(s.id) === id);
    if (season && (season.isUpcoming || Number(season.episodes !== undefined ? season.episodes : (season.count || 0)) === 0)) {
      this.openSoonSeasonModal(season);
      return;
    }
    wx.redirectTo({ url: `/pages/detail/index?id=${encodeURIComponent(id)}` });
  },

  async openSoonSeasonModal(season) {
    const fallback = {
      id: String(season.id),
      title: season.title || `${this.data.series.title || ''} ${season.seasonLabel || ''}`.trim(),
      cover: fmt.sizedCover(season.cover || this.data.series.cover || '', 420),
      intro: '',
      publishText: '待上线'
    };
    this.setData({
      showSoonModal: true,
      soonItem: fallback,
      soonReserved: false,
      soonLoading: true
    });
    try {
      const res = await api.detail(season.id, false);
      const d = (res && (res.detail || res)) || {};
      const eps = d.episodes || [];
      if (eps.length > 0) {
        // 如果实际已上线，直接切入该季详情
        this.setData({ showSoonModal: false, soonLoading: false });
        wx.redirectTo({ url: `/pages/detail/index?id=${encodeURIComponent(season.id)}` });
        return;
      }
      const rv = res && res.reservation;
      const pub = (rv && (rv.publishText || rv.publish_text)) || '待上线';
      this.setData({
        soonItem: {
          id: String(season.id),
          title: d.title || fallback.title,
          cover: fmt.sizedCover(d.cover || fallback.cover, 420),
          intro: d.intro || '',
          publishText: pub
        },
        soonReserved: !!(res && res.reserved),
        soonLoading: false
      });
    } catch (_) {
      this.setData({ soonLoading: false });
    }
  },

  onCloseSoonModal() {
    this.setData({ showSoonModal: false, soonItem: null });
  },

  async onToggleSoonReserve() {
    const item = this.data.soonItem;
    if (!item || !item.id || this.data.resvBusy || this.data.soonLoading) return;
    const target = !this.data.soonReserved;
    if (!target) {
      const ok = await new Promise(resolve => {
        wx.showModal({
          title: '取消预约？',
          content: `《${item.title || '该剧'}》上线后将不再提醒。`,
          confirmColor: '#e5484d',
          confirmText: '取消预约',
          success: r => resolve(!!r.confirm),
          fail: () => resolve(false)
        });
      });
      if (!ok) return;
    }
    this.setData({ resvBusy: true });
    try {
      await api.reservationSet(item.id, target);
      this.setData({ soonReserved: target });
      wx.showToast({ title: target ? '已预约，上线提醒你' : '已取消预约', icon: 'none' });
    } catch (e) {
      wx.showModal({
        title: '需要登录',
        content: (e && e.message) || '请先登录红果账号后再预约',
        confirmText: '去登录',
        success(r) {
          if (r.confirm) wx.navigateTo({ url: '/pages/login/index' });
        }
      });
    } finally {
      this.setData({ resvBusy: false });
    }
  }
});
