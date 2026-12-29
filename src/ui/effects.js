/**
 * 轻量音效与烟花/彩带效果：任何异常都静默降级，绝不阻塞抽奖事务。
 */

let audioCtx = null;
let lastTickAt = 0;

function isReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function getOrCreateAudioContext() {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return null;
  if (!audioCtx || audioCtx.state === 'closed') {
    audioCtx = new AudioContextClass();
  }
  return audioCtx;
}

/**
 * 在用户点击“开始抽奖”时调用，提前解锁 iOS Safari AudioContext。
 */
export function unlockAudio(enabled) {
  if (!enabled || typeof window === 'undefined') return false;
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return false;

    // Safari may keep a freshly created AudioContext suspended until a source is
    // started during the trusted tap. Start an inaudible source and resume in
    // the same gesture handler, instead of only constructing the context.
    if (ctx.state !== 'running') {
      const resumeResult = ctx.resume();
      if (resumeResult && typeof resumeResult.catch === 'function') {
        resumeResult.catch(() => {});
      }
    }
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    gain.gain.value = 0.00001;
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(0);
    oscillator.stop(ctx.currentTime + 0.02);
    return true;
  } catch {
    return false;
  }
}

/** Play a short, clearly audible confirmation from the user's tap. */
export function playSoundCheck(enabled = true) {
  if (!enabled || typeof window === 'undefined') return false;
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return false;
    if (ctx.state !== 'running') {
      const resumeResult = ctx.resume();
      if (resumeResult && typeof resumeResult.catch === 'function') {
        resumeResult.catch(() => {});
      }
    }
    playTone(ctx, {
      freq: 880,
      start: ctx.currentTime + 0.025,
      duration: 0.18,
      type: 'sine',
      volume: 0.18,
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * 转盘每划过一个扇区时发出清脆的“哒”声，自然跟随减速变慢。
 */
export function playTickSound(enabled) {
  if (!enabled) return;
  const nowMs = Date.now();
  if (nowMs - lastTickAt < 48) return; // 防高频嗡鸣
  lastTickAt = nowMs;

  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    if (ctx.state !== 'running') {
      const resumeResult = ctx.resume();
      if (resumeResult && typeof resumeResult.catch === 'function') {
        resumeResult.catch(() => {});
      }
    }
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(980, t);
    osc.frequency.exponentialRampToValueAtTime(340, t + 0.032);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.14, t + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + 0.045);
  } catch {
    // 静默忽略
  }
}

export function getPrizeTier(record) {
  if (!record) return 'lucky';
  const name = String(record.prizeName || '');
  const id = String(record.prizeId || '');
  const reveal = String(record.revealText || '');
  if (id === 'prize-surprise' || name.includes('惊喜')) return 'surprise';
  if (reveal.includes('谢谢参与') || reveal.includes('谢谢惠顾')) return 'miss';
  if (
    id === 'prize-first' ||
    id === 'prize-second' ||
    id === 'prize-third' ||
    id === 'prize-fourth' ||
    /[一二三四]等奖/.test(name)
  ) {
    return 'grand';
  }
  return 'lucky';
}

function playTone(ctx, { freq, start, duration, type = 'triangle', volume = 0.08, slideTo = null }) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo) {
    osc.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
  }
  gain.gain.setValueAtTime(0.001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

/**
 * 按奖项等级播放不同庆祝音效：
 * - surprise（惊喜奖）：温暖浪漫的八音盒上升琶音 + 闪亮高音
 * - grand（一~四等奖）：喜庆热闹的胜利号角和弦
 * - lucky（幸运奖）：轻快俏皮叮咚声
 * - miss（谢谢参与）：逗趣轻松的下行小滑音
 */
export function playCelebrateSound(enabled, tier = 'lucky') {
  if (!enabled) return;
  try {
    const ctx = getOrCreateAudioContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    if (tier === 'surprise') {
      const notes = [523.25, 659.25, 783.99, 987.77, 1046.5, 1318.5, 1567.98];
      notes.forEach((freq, idx) => {
        playTone(ctx, {
          freq,
          start: now + idx * 0.1,
          duration: idx === notes.length - 1 ? 0.72 : 0.42,
          type: 'sine',
          volume: 0.16,
        });
      });
      // 柔和和弦垫底
      [523.25, 659.25, 783.99].forEach((freq) => {
        playTone(ctx, { freq, start: now + 0.55, duration: 0.9, type: 'triangle', volume: 0.075 });
      });
    } else if (tier === 'grand') {
      const melody = [523.25, 659.25, 783.99, 1046.5];
      melody.forEach((freq, idx) => {
        playTone(ctx, {
          freq,
          start: now + idx * 0.085,
          duration: idx === 3 ? 0.55 : 0.24,
          type: 'triangle',
          volume: 0.16,
        });
      });
      playTone(ctx, { freq: 1318.5, start: now + 0.28, duration: 0.52, type: 'sine', volume: 0.11 });
    } else if (tier === 'miss') {
      playTone(ctx, { freq: 440, start: now, duration: 0.16, type: 'sine', volume: 0.11, slideTo: 360 });
      playTone(ctx, { freq: 330, start: now + 0.14, duration: 0.24, type: 'sine', volume: 0.11, slideTo: 240 });
    } else {
      [587.33, 783.99, 1046.5].forEach((freq, idx) => {
        playTone(ctx, { freq, start: now + idx * 0.075, duration: 0.28, type: 'triangle', volume: 0.14 });
      });
    }
  } catch {
    // 浏览器策略拒绝或设备不支持时静默跳过
  }
}

export function burstConfetti(containerEl, enabled, tier = 'lucky') {
  if (!enabled || isReducedMotion() || !containerEl || tier === 'miss') return;
  try {
    const isSurprise = tier === 'surprise';
    const isGrand = tier === 'grand';
    const palette = isSurprise
      ? ['#FFE49E', '#F3C969', '#FF8BA7', '#FFF9EE', '#FFD166', '#E63946']
      : isGrand
        ? ['#FFE08A', '#F3C969', '#D9322C', '#FFF5E1', '#F7A13C']
        : ['#F3C969', '#FFE08A', '#E04F45', '#FFF5E1'];

    const layer = document.createElement('div');
    layer.className = `confetti-layer is-${tier}`;
    layer.setAttribute('aria-hidden', 'true');

    const count = isSurprise ? 44 : isGrand ? 34 : 20;
    const origins = isSurprise
      ? [
          { x: '50%', y: '34%' },
          { x: '22%', y: '28%' },
          { x: '78%', y: '28%' },
        ]
      : isGrand
        ? [
            { x: '30%', y: '36%' },
            { x: '70%', y: '36%' },
          ]
        : [{ x: '50%', y: '42%' }];

    for (let i = 0; i < count; i += 1) {
      const origin = origins[i % origins.length];
      const piece = document.createElement('span');
      const isSpark = (isSurprise || isGrand) && i % 3 === 0;
      piece.className = isSpark ? 'confetti-piece is-spark' : 'confetti-piece';
      piece.style.left = origin.x;
      piece.style.top = origin.y;

      const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const dist = (isSurprise ? 110 : isGrand ? 95 : 75) + Math.random() * 110;
      const tx = Math.cos(angle) * dist;
      const ty = Math.sin(angle) * dist + (isSurprise ? 18 : 10);

      piece.style.setProperty('--tx', `${tx.toFixed(1)}px`);
      piece.style.setProperty('--ty', `${ty.toFixed(1)}px`);
      piece.style.setProperty('--rot', `${Math.floor(Math.random() * 480)}deg`);
      piece.style.backgroundColor = palette[i % palette.length];
      piece.style.animationDelay = `${(Math.random() * (isSurprise ? 0.3 : 0.14)).toFixed(2)}s`;
      layer.appendChild(piece);
    }

    containerEl.appendChild(layer);
    setTimeout(() => {
      layer.remove();
    }, 1500);
  } catch {
    // 非核心效果失败不影响弹窗展示
  }
}

export function escapeHtml(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function formatShortTime(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  } catch {
    return '';
  }
}
