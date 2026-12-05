const app = getApp();
const api = require('../../utils/api');
const fmt = require('../../utils/format');

const HOME_CACHE_KEY = 'lvguo.homeCache.v2';
const FALLBACK_BOARDS = ['ranklist_hot_sc', 'ranklist_new_rank_sc', 'ranklist_soar_sc'];

Page({
  data: {
    theme: 'light',
    heroItems: [],
    heroIndex: 0,
    continueItems: [],
    hotItems: [],
    newItems: [],
    recItems: [],
    loadingHero: true,
    loadingRec: false,
    hasMore: true,
    channels: ['16', '36', '39'],
    channelIdx: 0,
    offset: 0,
    cell: '',
    session: ''
  },

  _firstShow: true,
  _seenAuthSeq: -1,
  _seenHistSeq: -1,
  _fallbackBoardIdx: 0,
  _fallbackOffset: 0,
  _fallbackSession: '',
  _inFallback: false,
  _dryCount: 0,

  onLoad() {
    this.setData({ theme: app.globalData.theme });
    this.hydrateCache();
    this.loadAll();
  },

  onShow() {
    this.setData({ theme: app.globalData.theme });
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().syncTab(0, { theme: app.globalData.theme, immersive: false, hidden: false });
    }
    const seq = app.globalData.syncSeq || {};
    const authChanged = seq.auth !== this._seenAuthSeq;
    const histChanged = seq.history !== this._seenHistSeq;
    if (this._firstShow) {
      this._firstShow = false;
      this._seenAuthSeq = seq.auth || 0;
      this._seenHistSeq = seq.history || 0;
      return;
    }
    if (authChanged) {
      this._seenAuthSeq = seq.auth || 0;
      app.refreshMe();
    }
    if (authChanged || histChanged) {
      this._seenHistSeq = seq.history || 0;
      this.loadContinue(true);
    } else {
      this.loadContinue(false);
    }
  },

  onPullDownRefresh() {
    this.loadAll().finally(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    this.loadMoreRec();
  },

  hydrateCache() {
    try {
      const cached = wx.getStorageSync(HOME_CACHE_KEY);
      const localCont = fmt.getLocalHistory().slice(0, 12).map(x => {
        const n = fmt.normalizeSeries(x);
        n.badge = fmt.libraryMeta(n);
        return n;
      });
      const initCont = (cached && Array.isArray(cached.continueItems) && cached.continueItems.length)
        ? cached.continueItems
        : localCont;
      if (cached && Array.isArray(cached.heroItems) && cached.heroItems.length) {
        this.setData({
          heroItems: cached.heroItems,
          continueItems: initCont,
          hotItems: cached.hotItems || [],
          newItems: cached.newItems || [],
          recItems: cached.recItems || [],
          loadingHero: false
        });
      } else if (initCont.length) {
        this.setData({ continueItems: initCont });
      }
    } catch (_) {}
  },

  persistCache() {
    try {
      wx.setStorageSync(HOME_CACHE_KEY, {
        heroItems: this.data.heroItems.slice(0, 5),
        continueItems: (this.data.continueItems || []).slice(0, 12),
        hotItems: this.data.hotItems.slice(0, 10),
        newItems: this.data.newItems.slice(0, 12),
        recItems: this.data.recItems.slice(0, 18),
        ts: Date.now()
      });
    } catch (_) {}
  },

  async loadAll() {
    this._fallbackBoardIdx = 0;
    this._fallbackOffset = 0;
    this._fallbackSession = '';
    this._inFallback = false;
    this._dryCount = 0;

    this.setData({
      loadingHero: !this.data.heroItems.length,
      channelIdx: 0,
      offset: 0,
      cell: '',
      session: '',
      hasMore: true
    });
    await Promise.allSettled([
      this.loadHotRank(),
      this.loadHomeFeed(),
      this.loadNewRank(),
      this.loadContinue()
    ]);
    this.persistCache();
    setTimeout(() => {
      api.prefetchTabs();
    }, 700);
  },

  async loadHomeFeed() {
    try {
      const data = await api.home();
      const fy = (data && data.forYou) || {};
      const rawItems = (fy.items || []).map(fmt.normalizeSeries).filter(x => x.id);
      const channels = (data && data.channels && data.channels.length)
        ? data.channels.map(c => String(c.id))
        : ['16', '36', '39'];

      const patch = {
        recItems: rawItems.map(fmt.slimCard),
        channels,
        cell: (data && data.cell) || '',
        session: (data && data.session) || fy.session || '',
        offset: Number(fy.next || rawItems.length),
        hasMore: true,
        loadingHero: false
      };
      // 若热播榜尚未填充 Hero，用推荐前 5 条兜底展示
      if (!this.data.heroItems.length && rawItems.length) {
        patch.heroItems = rawItems.slice(0, 5);
      }
      this.setData(patch);

      // 首屏自动补足至少 12 条（4 满行），确保内容充实且自然可触发触底加载
      let guard = 0;
      while (this.data.recItems.length < 12 && this.data.hasMore && guard < 3) {
        guard += 1;
        await this.loadMoreRec();
      }
    } catch (e) {
      this.setData({ loadingHero: false });
      if (!this.data.heroItems.length) {
        wx.showToast({ title: e.message || '首页加载失败', icon: 'none' });
      }
    }
  },

  async loadHotRank() {
    try {
      const data = await api.rank({ board: 'ranklist_hot_sc', offset: 0 });
      const items = ((data && data.items) || []).slice(0, 10).map(fmt.normalizeSeries);
      const patch = { hotItems: items };
      // 对齐 PC：主视觉 Hero 使用热播榜前 5 部，不吞掉「为你推荐」的首屏内容
      if (items.length) {
        patch.heroItems = items.slice(0, 5);
        patch.loadingHero = false;
      }
      this.setData(patch);
    } catch (_) {}
  },

  async loadNewRank() {
    try {
      const data = await api.rank({ board: 'ranklist_new_rank_sc', offset: 0 });
      const items = ((data && data.items) || []).slice(0, 12).map(fmt.normalizeSeries);
      this.setData({ newItems: items });
    } catch (_) {}
  },

  async loadContinue(forceFresh = false) {
    try {
      const data = await api.historyList(12, forceFresh ? { noCache: true } : {});
      const serverItems = ((data && (data.items || data)) || []);
      const loggedIn = !!app.globalData.loggedIn;
      // 已登录且云端返回数组时，以云端列表为准（避免删光云端记录后又被本地旧记录顶回来）
      const rawSrc = (Array.isArray(serverItems) && (serverItems.length || loggedIn))
        ? serverItems
        : fmt.getLocalHistory().slice(0, 12);
      const list = rawSrc.map(x => {
        const n = fmt.normalizeSeries(x);
        n.badge = fmt.libraryMeta(n);
        return n;
      });
      this.setData({ continueItems: list });
      this.persistCache();
      this.prewarmContinueList(list);
    } catch (_) {
      const local = fmt.getLocalHistory().slice(0, 12).map(x => {
        const n = fmt.normalizeSeries(x);
        n.badge = fmt.libraryMeta(n);
        return n;
      });
      this.setData({ continueItems: local });
      this.prewarmContinueList(local);
    }
  },

  prewarmContinueList(list) {
    if (!Array.isArray(list) || !list.length) return;
    if (this._warmedContinueAt && Date.now() - this._warmedContinueAt < 120000) return;
    this._warmedContinueAt = Date.now();
    const qPref = (app.globalData.settings && app.globalData.settings.quality) || '720p';
    // 错峰预热首页「继续观看」前 3 部剧的详情、续播集及下一集
    list.slice(0, 3).forEach((item, idx) => {
      if (!item || !item.id) return;
      setTimeout(() => {
        api.detail(item.id, false).then(res => {
          const d = (res && (res.detail || res)) || {};
          const eps = d.episodes || [];
          if (!eps.length) return;
          const prog = (res && res.progress) || null;
          let epIdx = 0;
          if (prog && (typeof prog.episodeIndex === 'number' || typeof prog.index === 'number')) {
            epIdx = typeof prog.episodeIndex === 'number' ? prog.episodeIndex : prog.index;
          } else if (typeof item.lastIndex === 'number' && item.lastIndex >= 0) {
            epIdx = item.lastIndex;
          } else if (item.lastEpisode > 0) {
            epIdx = item.lastEpisode - 1;
          }
          epIdx = Math.min(Math.max(0, epIdx), eps.length - 1);
          [epIdx, epIdx + 1].forEach(i => {
            if (eps[i] && eps[i].vid) api.prewarm(eps[i].vid, qPref);
          });
        }).catch(() => {});
      }, 250 + idx * 450);
    });
  },

  async loadMoreRec() {
    if (this.data.loadingRec || !this.data.hasMore) return;
    this.setData({ loadingRec: true });
    try {
      const existingIds = new Set(this.data.recItems.map(x => x.id));
      let collected = [];
      let { channelIdx, channels, offset, cell, session } = this.data;
      let hasMore = true;

      // 单次触底最多连续拉取 3 轮，避免切换频道或去重后返回 0 条导致卡死
      for (let step = 0; step < 3 && collected.length < 6 && hasMore; step++) {
        if (!this._inFallback) {
          const ch = channels[channelIdx] || '16';
          const data = await api.foryou({ channel: ch, offset, cell, session });
          const page = (data && data.page) || data || {};
          const newItems = (page.items || []).map(fmt.normalizeSeries);
          const deduped = newItems.filter(x => {
            if (!x.id || existingIds.has(x.id)) return false;
            existingIds.add(x.id);
            return true;
          });
          collected = collected.concat(deduped);

          const pageMore = page.more !== false && newItems.length > 0;
          offset = Number(page.next || (offset + newItems.length));
          session = (data && data.session) || page.session || session;
          cell = (data && data.cell) || cell;

          if (deduped.length === 0) {
            this._dryCount += 1;
          } else {
            this._dryCount = 0;
          }

          if (!pageMore || this._dryCount >= 2) {
            this._dryCount = 0;
            if (channelIdx < channels.length - 1) {
              channelIdx += 1;
              offset = 0;
              session = '';
            } else {
              // 所有推荐频道耗尽后，对齐 PC 自动平滑切换到榜单流兜底
              this._inFallback = true;
              this._fallbackBoardIdx = 0;
              this._fallbackOffset = 0;
              this._fallbackSession = '';
            }
          }
        } else {
          if (this._fallbackBoardIdx >= FALLBACK_BOARDS.length) {
            hasMore = false;
            break;
          }
          const board = FALLBACK_BOARDS[this._fallbackBoardIdx];
          const r = await api.rank({ board, offset: this._fallbackOffset, session: this._fallbackSession });
          const newItems = ((r && r.items) || []).map(fmt.normalizeSeries);
          const deduped = newItems.filter(x => {
            if (!x.id || existingIds.has(x.id)) return false;
            existingIds.add(x.id);
            return true;
          });
          collected = collected.concat(deduped);
          if (r && r.more && newItems.length) {
            this._fallbackOffset = Number(r.next || (this._fallbackOffset + newItems.length));
            this._fallbackSession = r.session || this._fallbackSession;
          } else {
            this._fallbackBoardIdx += 1;
            this._fallbackOffset = 0;
            this._fallbackSession = '';
            if (this._fallbackBoardIdx >= FALLBACK_BOARDS.length) {
              hasMore = false;
            }
          }
        }
      }

      const slimmed = collected.map(fmt.slimCard);
      this.setData(fmt.appendListPatch('recItems', this.data.recItems.length, slimmed, {
        channelIdx,
        offset,
        cell,
        session,
        hasMore
      }));
    } catch (_) {
      // 网络偶发失败时不永久锁死 hasMore，允许用户再次下滑重试
    } finally {
      this.setData({ loadingRec: false });
    }
  },

  onHeroChange(e) {
    this.setData({ heroIndex: e.detail.current });
  },

  onOpenDetail(e) {
    const heroIdx = Number(e.currentTarget.dataset.index);
    const item = this.data.heroItems[heroIdx];
    if (!item || !item.id) return;
    const q = `id=${encodeURIComponent(item.id)}&title=${encodeURIComponent(item.title || '')}&cover=${encodeURIComponent(item.cover || '')}&count=${item.count || 0}&heat=${encodeURIComponent(item.heat || '')}`;
    wx.navigateTo({ url: `/pages/detail/index?${q}` });
  },

  onPlayHero(e) {
    const heroIdx = Number(e.currentTarget.dataset.index);
    const item = this.data.heroItems[heroIdx];
    if (!item || !item.id) return;
    const epIdx = item.lastEpisode ? Math.max(0, item.lastEpisode - 1) : 0;
    const q = `id=${encodeURIComponent(item.id)}&title=${encodeURIComponent(item.title || '')}&cover=${encodeURIComponent(item.cover || '')}&index=${epIdx}`;
    wx.navigateTo({ url: `/pages/player/index?${q}` });
  },

  onGoMe() {
    wx.switchTab({ url: '/pages/me/index' });
  },

  onOpenBoard(e) {
    const { board, title } = e.currentTarget.dataset;
    wx.navigateTo({
      url: `/pages/board/index?board=${encodeURIComponent(board)}&title=${encodeURIComponent(title)}`
    });
  }
});
