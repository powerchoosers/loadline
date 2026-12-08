// The same annotating pointer and click as the desktop app (electron/browser-annotation-page.mjs).
const arrow = 'M6 6 26 13.5 17 17 13.5 26Z';
const pointer = `<svg xmlns='http://www.w3.org/2000/svg' width='32' height='32' viewBox='0 0 32 32' stroke-linejoin='round' stroke-linecap='round'>`
  + `<defs><linearGradient id='m' x1='0' y1='0' x2='1' y2='1'><stop offset='0' stop-color='#d2f5e5'/><stop offset='.55' stop-color='#9dd9bf'/><stop offset='1' stop-color='#72c0a0'/></linearGradient></defs>`
  + `<path d='${arrow}' transform='translate(.4 1.8)' fill='black' stroke='black' stroke-width='5' opacity='.26'/>`
  + `<path d='${arrow}' fill='#2f6e55' stroke='#2f6e55' stroke-width='5.4'/>`
  + `<path d='${arrow}' fill='url(#m)' stroke='url(#m)' stroke-width='3'/>`
  + `<path d='M10.4 16.6 7.2 8Q6.6 6.6 8 7.2L19.5 11.5' fill='none' stroke='white' stroke-width='1.2' opacity='.75'/></svg>`;

export const cursor = `url("data:image/svg+xml,${encodeURIComponent(pointer)}") 5 5, crosshair`;

export function burst(x: number, y: number) {
  if (!document.body.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const dot = (css: string) => {
    const node = document.createElement('div');
    node.setAttribute('aria-hidden', 'true');
    node.style.cssText = `position:fixed;left:${x - 22}px;top:${y - 22}px;width:44px;height:44px;box-sizing:border-box;border-radius:50%;pointer-events:none;z-index:2147483647;${css}`;
    document.body.append(node);
    return node;
  };
  const ease = 'cubic-bezier(.22,1,.36,1)';
  const bloom = dot('background:rgb(157 217 191 / 55%)');
  const ring = dot('border:1.5px solid #9dd9bf;box-shadow:0 0 0 1px rgb(0 0 0 / 12%)');
  bloom.animate([{ transform: 'scale(.25)', opacity: 1, filter: 'blur(0px)' }, { transform: 'scale(.9)', opacity: 0, filter: 'blur(9px)' }], { duration: 460, easing: ease, fill: 'both' }).onfinish = () => bloom.remove();
  ring.animate([{ transform: 'scale(.3)', opacity: .9 }, { transform: 'scale(1)', opacity: 0 }], { duration: 520, delay: 40, easing: ease, fill: 'both' }).onfinish = () => ring.remove();
}
