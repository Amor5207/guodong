const ROUTE_TO_IDX = {
  'pages/home/index': 0,
  'pages/feed/index': 1,
  'pages/rank/index': 2,
  'pages/browse/index': 3,
  'pages/me/index': 4
};

Component({
  options: {
    styleIsolation: 'apply-shared'
  },

  data: {
    selected: 0,
    glideClass: '',
    theme: 'light',
    immersive: false,
    hidden: false,
    tabs: [
      { pagePath: '/pages/home/index', text: '首页', icon: 'house' },
      { pagePath: '/pages/feed/index', text: '刷剧', icon: 'feed' },
      { pagePath: '/pages/rank/index', text: '榜单', icon: 'rank' },
      { pagePath: '/pages/browse/index', text: '分类', icon: 'grid' },
      { pagePath: '/pages/me/index', text: '我的', icon: 'person' }
    ]
  },

  _flip: false,

  lifetimes: {
    attached() {
      const app = getApp();
      const g = (app && app.globalData) || {};
      const pages = getCurrentPages();
      const cur = pages && pages[pages.length - 1];
      const targetIdx = cur && typeof ROUTE_TO_IDX[cur.route] === 'number'
        ? ROUTE_TO_IDX[cur.route]
        : (typeof g._targetTab === 'number' ? g._targetTab : 0);
      // 仅对齐选中态与主题，不消耗 _fromTab，留给页面可见时的 onShow(syncTab) 播放入场滑块动画
      this.setData({
        selected: targetIdx,
        theme: targetIdx === 1 ? 'dark' : (g.theme || 'light'),
        immersive: targetIdx === 1
      });
    }
  },

  methods: {
    syncTheme(immersive) {
      const app = getApp();
      const theme = (app && app.globalData && app.globalData.theme) || 'light';
      const patch = { theme };
      if (typeof immersive === 'boolean') {
        patch.immersive = immersive;
      }
      this.setData(patch);
    },

    // 页面可见（onShow）时触发静态 GPU @keyframes 滑块动画（不依赖 CSS 变量，100% 兼容微信 WebView）
    syncTab(targetIdx, opts = {}) {
      const app = getApp();
      const g = (app && app.globalData) || {};
      const fromIdx = typeof g._fromTab === 'number' ? g._fromTab : targetIdx;
      g._targetTab = targetIdx;

      const patch = {};
      if (fromIdx !== targetIdx) {
        const diff = fromIdx - targetIdx; // -4..4
        g._fromTab = targetIdx;
        this._flip = !this._flip;
        const dir = diff < 0 ? `m${Math.abs(diff)}` : `p${diff}`;
        patch.selected = targetIdx;
        patch.glideClass = `g-${dir}-${this._flip ? 'a' : 'b'}`;
      } else if (this.data.selected !== targetIdx) {
        patch.selected = targetIdx;
        patch.glideClass = '';
      }

      const nextTheme = opts.theme || g.theme || 'light';
      if (this.data.theme !== nextTheme) patch.theme = nextTheme;
      const nextImm = typeof opts.immersive === 'boolean' ? opts.immersive : false;
      if (this.data.immersive !== nextImm) patch.immersive = nextImm;
      if (typeof opts.hidden === 'boolean' && this.data.hidden !== opts.hidden) {
        patch.hidden = opts.hidden;
      }
      if (Object.keys(patch).length) {
        this.setData(patch);
      }
    },

    onTapTab(e) {
      const idx = Number(e.currentTarget.dataset.index);
      const item = this.data.tabs[idx];
      if (!item) return;
      if (idx === this.data.selected) return;
      const app = getApp();
      if (app && app.globalData) {
        app.globalData._fromTab = this.data.selected;
        app.globalData._targetTab = idx;
      }
      wx.switchTab({
        url: item.pagePath,
        fail(err) {
          console.error('switchTab fail', err);
        }
      });
    }
  }
});
