import {
  burstConfetti,
  escapeHtml,
  getPrizeTier,
  playCelebrateSound,
} from './effects.js';

export class ResultModal {
  constructor(rootEl, { onClose, onRetrySave }) {
    this.rootEl = rootEl;
    this.onClose = onClose;
    this.onRetrySave = onRetrySave;
    this.lastShownDrawId = null;

    this.rootEl.innerHTML = `
      <div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="result-modal-title">
        <div class="modal-card" id="result-modal-card" data-tier="lucky">
          <div class="modal-badge" id="result-modal-badge">新年惊喜揭晓</div>
          <h2 class="modal-title" id="result-modal-title">恭喜</h2>
          <div class="modal-section">
            <span class="modal-label">抽中转盘奖项</span>
            <div class="modal-prize-pill" id="result-modal-prize"></div>
          </div>
          <div class="modal-section modal-reveal-box">
            <span class="modal-label" id="result-modal-reveal-label">最终惊喜内容</span>
            <div class="modal-reveal-text" id="result-modal-reveal"></div>
          </div>
          <p class="modal-blessing" id="result-modal-blessing"></p>
          <div class="modal-error-banner" id="result-modal-error" hidden></div>
          <div class="modal-actions">
            <button type="button" class="btn btn-primary" id="result-modal-retry" hidden>重试保存本次结果</button>
            <button type="button" class="btn btn-primary" id="result-modal-close">收下惊喜，继续</button>
          </div>
        </div>
      </div>
    `;

    this.backdropEl = this.rootEl.querySelector('.modal-backdrop');
    this.cardEl = this.rootEl.querySelector('#result-modal-card');
    this.badgeEl = this.rootEl.querySelector('#result-modal-badge');
    this.titleEl = this.rootEl.querySelector('#result-modal-title');
    this.prizeEl = this.rootEl.querySelector('#result-modal-prize');
    this.revealLabelEl = this.rootEl.querySelector('#result-modal-reveal-label');
    this.revealEl = this.rootEl.querySelector('#result-modal-reveal');
    this.blessingEl = this.rootEl.querySelector('#result-modal-blessing');
    this.errorEl = this.rootEl.querySelector('#result-modal-error');
    this.retryBtn = this.rootEl.querySelector('#result-modal-retry');
    this.closeBtn = this.rootEl.querySelector('#result-modal-close');

    this.closeBtn.addEventListener('click', () => {
      if (typeof this.onClose === 'function') this.onClose();
    });
    this.retryBtn.addEventListener('click', () => {
      if (typeof this.onRetrySave === 'function') this.onRetrySave();
    });
  }

  render(snapshot) {
    const visible =
      (snapshot.uiPhase === 'reveal' || snapshot.uiPhase === 'save-error') &&
      Boolean(snapshot.revealRecord);

    if (!visible) {
      this.rootEl.hidden = true;
      document.body.classList.remove('modal-open');
      this.lastShownDrawId = null;
      return;
    }

    const record = snapshot.revealRecord;
    const isSavePending = Boolean(snapshot.revealSavePending);
    const isPreview = Boolean(record.isPreview);
    const tier = getPrizeTier(record);
    const isNewOpen = this.lastShownDrawId !== record.drawId;

    this.rootEl.hidden = false;
    document.body.classList.add('modal-open');
    this.cardEl.dataset.tier = tier;

    const badgePrefix = isPreview ? '预览模式 · ' : '';
    if (isSavePending) {
      this.badgeEl.textContent = `第 ${record.sequence} 轮 · 待保存`;
    } else if (tier === 'surprise') {
      this.badgeEl.textContent = `${badgePrefix}第 ${record.sequence} 轮 · 专属惊喜时刻`;
    } else if (tier === 'grand') {
      this.badgeEl.textContent = `${badgePrefix}第 ${record.sequence} 轮 · 好运爆棚`;
    } else if (tier === 'miss') {
      this.badgeEl.textContent = `${badgePrefix}第 ${record.sequence} 轮 · 欢乐彩蛋`;
    } else {
      this.badgeEl.textContent = `${badgePrefix}第 ${record.sequence} 轮 · 喜迎2027羊年`;
    }

    this.titleEl.textContent =
      tier === 'surprise'
        ? `哇！${record.playerName} 迎来专属惊喜！`
        : tier === 'miss'
          ? `${record.playerName} 这轮手气差一点点`
          : `${record.playerName} 抽中了`;

    this.prizeEl.innerHTML = `
      <span class="prize-dot" style="background:${escapeHtml(record.prizeColor || '#C62828')}"></span>
      <span>${escapeHtml(record.prizeName)}</span>
    `;
    this.revealLabelEl.textContent =
      tier === 'surprise' ? '🎁 你的专属礼物' : tier === 'grand' ? '🧧 奖励揭晓' : '最终揭晓内容';
    this.revealEl.textContent = record.revealText;
    this.blessingEl.textContent =
      tier === 'surprise'
        ? '2027羊年大吉，愿这份心意常伴左右 ✨'
        : snapshot.revealBlessing || '喜迎2027羊年，顺遂安康！';

    if (isSavePending) {
      this.errorEl.hidden = false;
      this.errorEl.textContent = `本次结果尚未写入本地存储，暂不计入次数也不切换玩家。原因：${
        snapshot.lastError?.message || '存储写入失败'
      }`;
      this.retryBtn.hidden = false;
      this.closeBtn.hidden = true;
    } else {
      this.errorEl.hidden = true;
      this.retryBtn.hidden = true;
      this.closeBtn.hidden = false;
      if (isPreview) {
        this.closeBtn.textContent = '关闭预览（不记录次数）';
      } else {
        const exhausted =
          snapshot.state.completedDraws.length >= snapshot.state.drawPlan.length;
        this.closeBtn.textContent = exhausted ? '收下惊喜（本局已完成）' : '收下惊喜，轮到下一位';
      }
    }

    if (isNewOpen && !isSavePending) {
      this.lastShownDrawId = record.drawId;
      burstConfetti(this.backdropEl, snapshot.state.settings.effectsEnabled, tier);
      playCelebrateSound(snapshot.state.settings.soundEnabled, tier);
    }
  }
}
