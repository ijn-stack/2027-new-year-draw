/**
 * 原创内联 SVG 图形与内置小图标（无外部素材、无版权争议）。
 */

export function getSheepMascotSvg() {
  return `
    <svg class="sheep-mascot" viewBox="0 0 180 120" width="168" height="112" aria-hidden="true" focusable="false">
      <!-- 祥云 -->
      <path d="M18 96c-6 0-10-4-10-9 0-4 3-8 7-9 2-5 7-8 12-8 6 0 11 4 12 9 4 1 7 4 7 8 0 5-4 9-9 9H18z" fill="#FCE5B6" opacity="0.72"/>
      <path d="M138 92c-5 0-9-3-9-8 0-4 3-7 6-8 2-4 6-7 11-7 5 0 9 3 10 8 4 1 6 3 6 7 0 4-4 8-8 8h-16z" fill="#FCE5B6" opacity="0.65"/>
      <!-- 身子（绒毛团） -->
      <g fill="#FFF8EE" stroke="#E5C07B" stroke-width="2">
        <circle cx="72" cy="74" r="21"/>
        <circle cx="94" cy="70" r="24"/>
        <circle cx="114" cy="76" r="19"/>
        <circle cx="84" cy="84" r="18"/>
        <circle cx="104" cy="84" r="17"/>
      </g>
      <!-- 小蹄子 -->
      <rect x="74" y="96" width="8" height="14" rx="4" fill="#6D3B2B"/>
      <rect x="104" y="96" width="8" height="14" rx="4" fill="#6D3B2B"/>
      <!-- 红围巾 -->
      <path d="M68 72c10 9 28 10 38 1l2 9c-12 8-30 8-42-1l2-9z" fill="#C62828"/>
      <path d="M98 76l10 17-7 3-8-16z" fill="#D93B3B"/>
      <circle cx="90" cy="81" r="4" fill="#F3C969" stroke="#C68A1F" stroke-width="1"/>
      <!-- 羊角 -->
      <path d="M74 36c-9-11-18-3-14 6 2 5 7 6 10 3" fill="none" stroke="#DF9B32" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M106 36c9-11 18-3 14 6-2 5-7 6-10 3" fill="none" stroke="#DF9B32" stroke-width="5.5" stroke-linecap="round"/>
      <!-- 耳朵 -->
      <ellipse cx="64" cy="54" rx="9" ry="5" transform="rotate(-24 64 54)" fill="#F9DFC6" stroke="#D9A77F" stroke-width="1.5"/>
      <ellipse cx="116" cy="54" rx="9" ry="5" transform="rotate(24 116 54)" fill="#F9DFC6" stroke="#D9A77F" stroke-width="1.5"/>
      <!-- 头与刘海 -->
      <ellipse cx="90" cy="56" rx="22" ry="19" fill="#FFF0DF" stroke="#D9A77F" stroke-width="1.8"/>
      <g fill="#FFF8EE" stroke="#E5C07B" stroke-width="1.6">
        <circle cx="79" cy="40" r="8"/>
        <circle cx="90" cy="37" r="9.5"/>
        <circle cx="101" cy="40" r="8"/>
      </g>
      <!-- 眼睛与腮红 -->
      <circle cx="82" cy="55" r="2.8" fill="#3B2314"/>
      <circle cx="98" cy="55" r="2.8" fill="#3B2314"/>
      <circle cx="81.2" cy="54.1" r="0.9" fill="#FFFFFF"/>
      <circle cx="97.2" cy="54.1" r="0.9" fill="#FFFFFF"/>
      <ellipse cx="76" cy="61" rx="4" ry="2.4" fill="#F29E9B" opacity="0.72"/>
      <ellipse cx="104" cy="61" rx="4" ry="2.4" fill="#F29E9B" opacity="0.72"/>
      <!-- 笑脸 -->
      <path d="M87 60c1.5 2 4.5 2 6 0" fill="none" stroke="#8C4A32" stroke-width="1.8" stroke-linecap="round"/>
      <!-- 金色小福帽 -->
      <path d="M80 28l10-9 10 9z" fill="#C62828" stroke="#F3C969" stroke-width="1.5"/>
      <circle cx="90" cy="18" r="3" fill="#F3C969"/>
      <!-- 左上小元宝装饰 -->
      <g transform="translate(26 24)">
        <path d="M0 10c4-4 16-4 20 0 1 6-3 10-10 10S-1 16 0 10z" fill="#F3C969" stroke="#C68A1F" stroke-width="1.4"/>
        <ellipse cx="10" cy="8" rx="6" ry="3.5" fill="#FFE6A3"/>
      </g>
      <!-- 右上小红灯笼 -->
      <g transform="translate(142 18)">
        <line x1="10" y1="-8" x2="10" y2="2" stroke="#F3C969" stroke-width="1.5"/>
        <rect x="6" y="1" width="8" height="3" rx="1" fill="#F3C969"/>
        <ellipse cx="10" cy="12" rx="9" ry="8" fill="#D9322C" stroke="#F3C969" stroke-width="1.4"/>
        <rect x="6" y="19" width="8" height="3" rx="1" fill="#F3C969"/>
        <line x1="10" y1="22" x2="10" y2="30" stroke="#F3C969" stroke-width="1.6"/>
      </g>
    </svg>
  `;
}

export function getLanternSvg(className = 'decor-lantern') {
  return `
    <svg class="${className}" viewBox="0 0 36 60" width="28" height="46" aria-hidden="true" focusable="false">
      <line x1="18" y1="0" x2="18" y2="10" stroke="#F3C969" stroke-width="2"/>
      <rect x="11" y="9" width="14" height="4" rx="1.5" fill="#F3C969"/>
      <ellipse cx="18" cy="25" rx="14" ry="13" fill="#C62828" stroke="#F3C969" stroke-width="2"/>
      <ellipse cx="18" cy="25" rx="6" ry="13" fill="none" stroke="#F3C969" stroke-width="1" opacity="0.55"/>
      <rect x="11" y="37" width="14" height="4" rx="1.5" fill="#F3C969"/>
      <line x1="18" y1="41" x2="18" y2="55" stroke="#F3C969" stroke-width="2"/>
      <circle cx="18" cy="55" r="2.2" fill="#F3C969"/>
    </svg>
  `;
}

const BUILTIN_ICON_SVG_MAP = {
  goat: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><circle cx="20" cy="21" r="12" fill="#FFF8EE" stroke="#C68A1F" stroke-width="2"/><circle cx="16" cy="20" r="1.8" fill="#3B2314"/><circle cx="24" cy="20" r="1.8" fill="#3B2314"/><path d="M17 25c1.5 2 4.5 2 6 0" fill="none" stroke="#8C4A32" stroke-width="1.6" stroke-linecap="round"/><path d="M10 13c-4-5-8 1-4 5M30 13c4-5 8 1 4 5" fill="none" stroke="#DF9B32" stroke-width="3" stroke-linecap="round"/></svg>',
  lantern:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><rect x="14" y="6" width="12" height="4" rx="1.5" fill="#F3C969"/><ellipse cx="20" cy="21" rx="11" ry="11" fill="#D9322C" stroke="#F3C969" stroke-width="2"/><rect x="14" y="30" width="12" height="4" rx="1.5" fill="#F3C969"/></svg>',
  ingot:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path d="M5 20c5-6 25-6 30 0 2 9-4 13-15 13S3 29 5 20z" fill="#F3C969" stroke="#B67B14" stroke-width="2"/><ellipse cx="20" cy="17" rx="8" ry="4.5" fill="#FFE6A3"/></svg>',
  cloud:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><path d="M10 29c-4 0-7-3-7-6.5 0-3 2-5.5 5-6 1.5-4 5-6.5 9.5-6.5 5 0 9 3.5 10 8 3 .5 5.5 3 5.5 6 0 3-2.5 5-6 5H10z" fill="#FFECC4" stroke="#D99B29" stroke-width="2"/></svg>',
  firework:
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><g stroke="#FFF3C4" stroke-width="2.6" stroke-linecap="round"><line x1="20" y1="6" x2="20" y2="14"/><line x1="20" y1="26" x2="20" y2="34"/><line x1="6" y1="20" x2="14" y2="20"/><line x1="26" y1="20" x2="34" y2="20"/><line x1="10" y1="10" x2="15" y2="15"/><line x1="25" y1="25" x2="30" y2="30"/><line x1="30" y1="10" x2="25" y2="15"/><line x1="15" y1="25" x2="10" y2="30"/></g><circle cx="20" cy="20" r="3.5" fill="#F3C969"/></svg>',
  star: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 40 40"><polygon points="20,4 24.8,14.2 36,15.6 27.8,23.4 29.9,34.6 20,29.1 10.1,34.6 12.2,23.4 4,15.6 15.2,14.2" fill="#FFE08A" stroke="#B67B14" stroke-width="2" stroke-linejoin="round"/></svg>',
};

export function getPrizeIconDataUri(iconId) {
  if (!iconId || !BUILTIN_ICON_SVG_MAP[iconId]) return null;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(BUILTIN_ICON_SVG_MAP[iconId])}`;
}
