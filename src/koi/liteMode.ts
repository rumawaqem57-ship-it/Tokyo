/**
 * 精简渲染模式（lite）检测：与 index.html 首帧脚本保持一致。
 * 低端机或开启系统「减少动态效果」时自动启用，关闭粒子与高耗能滤镜。
 */
export function isLiteMode(): boolean {
  try {
    if (document.documentElement.dataset.lite === 'true') return true;
    if (document.documentElement.dataset.lite === 'false') return false;
    const forced = localStorage.getItem('koi-force-lite');
    if (forced === '1') return true;
    if (forced === '0') return false;
    if (new URLSearchParams(location.search).get('lite') === '1') return true;
    const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    const cores = navigator.hardwareConcurrency || 8;
    const mem = (navigator as Navigator & { deviceMemory?: number }).deviceMemory || 8;
    return reduced || cores <= 4 || mem <= 4;
  } catch {
    return false;
  }
}

export function applyLiteMode(): void {
  try {
    document.documentElement.dataset.lite = isLiteMode() ? 'true' : 'false';
  } catch {
    // 忽略受限环境
  }
}
