const app = getApp();
const api = require('../../utils/api');
const fmt = require('../../utils/format');
const RANK_CACHE_KEY = 'lvguo.rankCache.v1';

Page({
  data: {
    theme: 'light',
    boards: [],
    activeBoard: '',
    items: [],
    loading: false,
    hasMore: true,
    offset: 0,
    session: ''
  },

  onLoad() {
    this.setData({ theme: app.globalData.theme, loading: true });
  },

  onReady() {
    try {
      const c = wx.getStorageSync(RANK_CACHE_KEY);
      if (c && Array.isArray(c.boards) && c.boards.length) {
        this.setData({ boards: c.boards, activeBoard: c.activeBoard || c.boards[0].id, items: c.items || [], loading: false });
      }
    } catch (_) {}
    this.loadOptions();
  },

  onShow() {
    this.setData({ theme: app.globalData.theme });
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().syncTab(2, { theme: app.globalData.theme, immersive: false, hidden: false });
    }
  },

  onPullDownRefresh() {
    this.loadList(true).finally(() => wx.stopPullDownRefresh());
  },

  onReachBottom() {
    this.loadList(false);
  },

  async loadOptions() {
    this.setData({ loading: true });
    try {
      const opt = await api.categoryOptions('all');
      const boards = (opt && opt.boards) || [];
      const activeBoard = boards.length ? boards[0].id : 'ranklist_hot_sc';
      this.setData({ boards, activeBoard, loading: false });
      this.loadList(true);
    } catch (e) {
      this.setData({ loading: false });
      wx.showToast({ title: e.message || '榜单加载失败', icon: 'none' });
    }
  },

  onSelectBoard(e) {
    const id = e.currentTarget.dataset.id;
    if (!id || id === this.data.activeBoard) return;
    this.setData({ activeBoard: id });
    wx.pageScrollTo({ scrollTop: 0, duration: 200 });
    this.loadList(true);
  },

  async loadList(reset = false) {
    if (this.data.loading || (!reset && !this.data.hasMore)) return;
    this.setData({
      loading: true,
      ...(reset ? { items: [], offset: 0, session: '', hasMore: true } : {})
    });
    try {
      const res = await api.categoryList({
        type: 'all',
        board: this.data.activeBoard,
        selected: {},
        offset: reset ? 0 : this.data.offset,
        session: reset ? '' : this.data.session
      });
      const list = ((res && res.items) || []).map(fmt.slimCard);
      const patch = reset ? { items: list } : fmt.appendListPatch('items', this.data.items.length, list);
      if (reset && list.length && this.data.boards.length && this.data.activeBoard === this.data.boards[0].id) {
        try { wx.setStorageSync(RANK_CACHE_KEY, { boards: this.data.boards, activeBoard: this.data.activeBoard, items: list.slice(0, 18) }); } catch (_) {}
      }
      this.setData(Object.assign(patch, {
        offset: Number((res && res.next) || (this.data.offset + list.length)),
        session: (res && res.session) || this.data.session,
        hasMore: res ? res.more !== false && list.length > 0 : false
      }));
    } catch (e) {
      wx.showToast({ title: e.message || '加载失败', icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  }
});
