// The upgrade tree: three branches of five, bought with shards carried home. Each node changes how you
// play (a new move, a new reaction), not just a number. Opened from the menu and from Nour's bench.
import * as SAVE from './save.js';
export class Tree {
  constructor(root, data, click) {
    this.D = data.upgrades; this.click = click || (() => { });
    root.insertAdjacentHTML('beforeend', `<div class="menu hidden card tree" id="m-tree"><div class="h">شجرة التطوير</div>
      <div class="bank"><b id="t-bank">0</b> ${this.D.currency} — من النسخ المحطّمة، تُجمع في الأحياء والليالي</div>
      <div class="cols" id="t-cols"></div><div class="tip" id="t-tip">اختر عقدة لتعرف ما تفعل.</div>
      <div class="btns"><button id="t-back">رجوع</button></div></div>`);
    this.e = document.getElementById('m-tree');
    document.getElementById('t-back').onclick = () => { this.click(); this.hide(); this.onClose?.(); };
  }
  // src: where shards and upgrades live. The browser save by default; the co-op server's profile in co-op.
  show(src) { this.src = src || SAVE; this.draw(); this.e.classList.remove('hidden'); document.body.classList.add('inmenu'); }
  hide() { this.e.classList.add('hidden'); }
  get open() { return !this.e.classList.contains('hidden'); }
  draw() {
    const s = this.src.load(), cols = document.getElementById('t-cols'); cols.innerHTML = '';
    document.getElementById('t-bank').textContent = s.bank;
    for (const br of this.D.branches) {
      const c = document.createElement('div'); c.className = 'col'; c.innerHTML = `<div class="bh">${br.name}</div>`;
      for (const n of br.nodes) {
        const own = s.ups.includes(n.id), reqOk = (n.req || []).every((r) => s.ups.includes(r)), can = !own && reqOk && s.bank >= n.cost;
        const k = document.createElement('button'); k.className = 'node' + (own ? ' own' : can ? ' can' : reqOk ? ' poor' : ' lock');
        k.innerHTML = `<span class="nm">${n.name}</span><span class="ct">${own ? '✓' : n.cost}</span>`;
        k.onmouseenter = k.onfocus = () => { document.getElementById('t-tip').textContent = n.desc + (reqOk || own ? '' : ' (تحتاج ما قبلها أولًا)'); };
        k.onclick = () => { if (can && this.src.buy(n)) { this.click(); this.onBuy?.(n); this.draw(); document.getElementById('t-tip').textContent = 'اشتريت: ' + n.name + ' — ' + n.desc; } };
        c.appendChild(k);
      }
      cols.appendChild(c);
    }
  }
}
