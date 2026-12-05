const app = getApp();
const api = require('../../utils/api');
const fmt = require('../../utils/format');
const BROWSE_CACHE_KEY = 'lvguo.browseCache.v1';

const LABEL_MAP = {
  受众: '受众',
  综合: '受众',
  主题: '题材',
  设定: '人设',
  背景: '背景',
  时代背景: '背景',
  体裁: '体裁'
};

Page({
  data: {
    theme: 'light',
    boardId: '',
    groups: [],
    selected: {},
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
      const c = wx.getStorageSync(BROWSE_CACHE_KEY);
      if (c && Array.isArray(c.groups) && c.groups.length) {
        this.setData({ boardId: c.boardId || '', groups: c.groups, items: c.items || [], loading: false });
      }
    } catch (_) {}
    this.loadOptions();
  },

  onShow() {
    this.setData({ theme: app.globalData.theme });
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().syncTab(3, { theme: app.globalData.theme, immersive: false, hidden: false });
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
      const first = boards[0] || {};
      const groups = (first.groups || [])
        .filter(g => !['画风', '剧集画风', '体裁', '剧集体裁'].includes(g.name))
        .map(g => ({
          name: g.name,
          label: (LABEL_MAP[g.name] || g.name || '').slice(0, 2),
          items: [{ id: '', label: '全部' }].concat(g.items || [])
        }));
      this.setData({
        boardId: first.id || '',
        groups,
        loading: false
      });
      this.loadList(true);
    } catch (e) {
      this.setData({ loading: false });
      wx.showToast({ title: e.message || '分类加载失败', icon: 'none' });
    }
  },

  onPickChip(e) {
    const { group, id } = e.currentTarget.dataset;
    const next = Object.assign({}, this.data.selected);
    if (id) {
      next[group] = id;
    } else {
      delete next[group];
    }
    this.setData({ selected: next });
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
        board: this.data.boardId,
        selected: this.data.selected,
        offset: reset ? 0 : this.data.offset,
        session: reset ? '' : this.data.session
      });
      const list = ((res && res.items) || []).map(fmt.slimCard);
      const patch = reset ? { items: list } : fmt.appendListPatch('items', this.data.items.length, list);
      if (reset && list.length && !Object.keys(this.data.selected || {}).length) {
        try { wx.setStorageSync(BROWSE_CACHE_KEY, { boardId: this.data.boardId, groups: this.data.groups, items: list.slice(0, 18) }); } catch (_) {}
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
