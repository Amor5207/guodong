const app = getApp();
const api = require('../../utils/api');

Page({
  data: {
    theme: 'light',
    mode: 'qr', // qr | phone
    // QR state
    qrImg: '',
    qrToken: '',
    qrStatus: 'loading', // loading | waiting | scanned | confirmed | expired | error
    qrStatusText: '正在生成二维码...',
    // Phone state
    phone: '',
    code: '',
    sessionId: '',
    countdown: 0,
    sendingCode: false,
    loggingIn: false,
    // MFA state
    mfaRequired: false,
    mfaNumber: '',
    mfaContent: '',
    verifyingMfa: false
  },

  _qrTimer: null,
  _cdTimer: null,
  _polling: false,
  _done: false,

  onLoad() {
    this.setData({ theme: app.globalData.theme });
    this.startQr();
  },

  onShow() {
    // 从红果短剧扫码或发完验证短信切回小程序时，立即补一次状态检测并确保持续轮询
    if (this._done) return;
    if (this.data.mode === 'qr' && this.data.qrToken && (this.data.qrStatus === 'waiting' || this.data.qrStatus === 'scanned')) {
      this.ensureQrPolling();
      this.pollQr();
    } else if (this.data.mode === 'phone' && this.data.mfaRequired && this.data.sessionId) {
      this.onVerifyMfa(true);
    }
  },

  onUnload() {
    this.stopTimers();
  },

  stopTimers() {
    if (this._qrTimer) {
      clearInterval(this._qrTimer);
      this._qrTimer = null;
    }
    if (this._cdTimer) {
      clearInterval(this._cdTimer);
      this._cdTimer = null;
    }
  },

  ensureQrPolling() {
    if (this._qrTimer || this._done) return;
    this._qrTimer = setInterval(() => this.pollQr(), 1800);
  },

  onSwitchMode(e) {
    const mode = e.currentTarget.dataset.mode;
    if (mode === this.data.mode) return;
    this.setData({ mode });
    if (mode === 'qr' && !this.data.qrImg) {
      this.startQr();
    } else if (mode === 'qr' && this.data.qrToken && (this.data.qrStatus === 'waiting' || this.data.qrStatus === 'scanned')) {
      this.ensureQrPolling();
    }
  },

  async startQr() {
    if (this._qrTimer) {
      clearInterval(this._qrTimer);
      this._qrTimer = null;
    }
    this._done = false;
    this.setData({
      qrStatus: 'loading',
      qrStatusText: '正在获取登录二维码...',
      qrImg: '',
      qrToken: ''
    });
    try {
      const res = await api.loginQrStart();
      this.setData({
        qrImg: res.qr || '',
        qrToken: res.token || '',
        qrStatus: 'waiting',
        qrStatusText: '等待红果短剧扫码'
      });
      this.ensureQrPolling();
    } catch (e) {
      this.setData({
        qrStatus: 'error',
        qrStatusText: e.message || '获取二维码失败，点击刷新'
      });
    }
  },

  async pollQr() {
    const token = this.data.qrToken;
    if (!token || this._polling || this._done) return;
    this._polling = true;
    try {
      const res = await api.loginQrPoll(token);
      const st = (res && (res.state || res.status)) || 'waiting';
      if (st === 'scanned') {
        this.setData({ qrStatus: 'scanned', qrStatusText: '已扫码，请在红果短剧点击确认登录' });
      } else if (st === 'confirmed') {
        this._done = true;
        this.stopTimers();
        api.invalidateCache();
        app.markDirty(['auth', 'history', 'fav', 'resv']);
        this.setData({ qrStatus: 'confirmed', qrStatusText: '登录成功，正在同步账号...' });
        api.invalidateCache();
        app.markDirty(['auth', 'history', 'fav', 'resv']);
        await app.refreshMe();
        wx.showToast({ title: '登录成功', icon: 'success' });
        setTimeout(() => (getCurrentPages().length > 1 ? wx.navigateBack({ delta: 1, fail: () => wx.switchTab({ url: '/pages/home/index' }) }) : wx.switchTab({ url: '/pages/home/index' })), 600);
      } else if (st === 'expired' || st === 'canceled' || st === 'refused') {
        if (this._qrTimer) {
          clearInterval(this._qrTimer);
          this._qrTimer = null;
        }
        this.setData({
          qrStatus: 'expired',
          qrStatusText: st === 'canceled' ? '已取消登录，点击刷新二维码' : '二维码已过期，点击刷新'
        });
      }
    } catch (_) {
      // 切后台偶发网络波动时不中断轮询
    } finally {
      this._polling = false;
    }
  },

  onSaveQr() {
    if (!this.data.qrImg || this.data.qrStatus === 'loading' || this.data.qrStatus === 'expired' || this.data.qrStatus === 'error') return;
    const dataUrl = this.data.qrImg;
    if (!dataUrl) return;
    const base64 = dataUrl.replace(/^data:image\/\w+;base64,/, '');
    const filePath = `${wx.env.USER_DATA_PATH}/lvguo_login_qr_${Date.now()}.png`;
    const fs = wx.getFileSystemManager();
    fs.writeFile({
      filePath,
      data: base64,
      encoding: 'base64',
      success: () => {
        wx.saveImageToPhotosAlbum({
          filePath,
          success: () => {
            wx.showToast({ title: '已存相册，去红果扫码后切回即可', icon: 'none', duration: 2800 });
          },
          fail: () => {
            wx.showModal({
              title: '需要相册权限',
              content: '请允许保存到相册，以便在红果短剧中使用相册扫码登录。',
              confirmText: '去授权',
              success(r) {
                if (r.confirm) wx.openSetting();
              }
            });
          }
        });
      },
      fail: () => {
        wx.showToast({ title: '保存失败，请重试', icon: 'none' });
      }
    });
  },

  // ---------------- 手机号快捷短信登录 ----------------

  onPhoneInput(e) {
    this.setData({ phone: e.detail.value.trim() });
  },

  onCodeInput(e) {
    this.setData({ code: e.detail.value.trim() });
  },

  async onSendCode() {
    const { phone, countdown, sendingCode } = this.data;
    if (countdown > 0 || sendingCode) return;
    if (!/^1\d{10}$/.test(phone)) {
      wx.showToast({ title: '请输入 11 位手机号', icon: 'none' });
      return;
    }
    this.setData({ sendingCode: true });
    try {
      const res = await api.loginPhoneSend(phone, this.data.sessionId);
      this.setData({
        sessionId: (res && res.sessionId) || this.data.sessionId,
        countdown: 60,
        mfaRequired: false
      });
      wx.showToast({ title: '验证码已发送', icon: 'success' });
      if (this._cdTimer) clearInterval(this._cdTimer);
      this._cdTimer = setInterval(() => {
        const next = this.data.countdown - 1;
        if (next <= 0) {
          clearInterval(this._cdTimer);
          this._cdTimer = null;
          this.setData({ countdown: 0 });
        } else {
          this.setData({ countdown: next });
        }
      }, 1000);
    } catch (e) {
      wx.showToast({ title: e.message || '发送验证码失败', icon: 'none' });
    } finally {
      this.setData({ sendingCode: false });
    }
  },

  async onPhoneLogin() {
    const { sessionId, code, loggingIn } = this.data;
    if (loggingIn) return;
    if (!sessionId) {
      wx.showToast({ title: '请先获取验证码', icon: 'none' });
      return;
    }
    if (!code || code.length < 4) {
      wx.showToast({ title: '请输入短信验证码', icon: 'none' });
      return;
    }
    this.setData({ loggingIn: true });
    try {
      const res = await api.loginPhoneLogin(sessionId, code);
      if (res && res.status === 'mfa') {
        this.setData({
          mfaRequired: true,
          mfaNumber: res.number || '',
          mfaContent: res.content || ''
        });
        return;
      }
      this._done = true;
      this.stopTimers();
      await app.refreshMe();
      wx.showToast({ title: '登录成功', icon: 'success' });
      setTimeout(() => (getCurrentPages().length > 1 ? wx.navigateBack({ delta: 1, fail: () => wx.switchTab({ url: '/pages/home/index' }) }) : wx.switchTab({ url: '/pages/home/index' })), 600);
    } catch (e) {
      wx.showToast({ title: e.message || '登录失败', icon: 'none' });
    } finally {
      this.setData({ loggingIn: false });
    }
  },

  onBackFromMfa() {
    this.setData({ mfaRequired: false });
  },

  onCopyMfaContent() {
    wx.setClipboardData({
      data: this.data.mfaContent,
      success: () => wx.showToast({ title: '已复制短信内容', icon: 'success' })
    });
  },

  onCopyMfaNumber() {
    wx.setClipboardData({
      data: this.data.mfaNumber,
      success: () => wx.showToast({ title: '已复制收信号码', icon: 'success' })
    });
  },

  async onVerifyMfa(silent = false) {
    if (this.data.verifyingMfa || !this.data.sessionId) return;
    this.setData({ verifyingMfa: true });
    try {
      const res = await api.loginPhoneVerify(this.data.sessionId);
      if (res && res.status === 'ok') {
        this._done = true;
        this.stopTimers();
        api.invalidateCache();
        app.markDirty(['auth', 'history', 'fav', 'resv']);
        await app.refreshMe();
        wx.showToast({ title: '登录成功', icon: 'success' });
        setTimeout(() => (getCurrentPages().length > 1 ? wx.navigateBack({ delta: 1, fail: () => wx.switchTab({ url: '/pages/home/index' }) }) : wx.switchTab({ url: '/pages/home/index' })), 600);
      } else if (!silent) {
        wx.showToast({ title: '暂未收到上行短信，请稍后重试', icon: 'none' });
      }
    } catch (e) {
      if (!silent) wx.showToast({ title: e.message || '验证失败', icon: 'none' });
    } finally {
      this.setData({ verifyingMfa: false });
    }
  }
});
