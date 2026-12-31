// Whole-screen moments: loading (what place, what it does to you, one useful tip), the prologue's words, credits.
const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
const TIPS = ['التركيبة أقوى من الرصاص: ارفع النسخة ثم أشعلها.', 'النسخ تسمع الرصاص. كاتم الصوت يفتح لك طريقًا كاملًا.', 'إصابة الرأس تكسر النسخة أسرع، والحارس البشري يفقد شريحته ولا يموت.', 'في الليل: ما تتركه في المخزن لا يضيع، وما في الحقيبة قد يضيع.', 'الركلة تُسقط النسخ من الأسطح، وتدفع البراميل.', 'اضغط T لترى صديقك من خلف الكتف.', 'في أماكن المدينة البعيدة مخابئ سرّية. انظر خلف الخزائن.', 'المهام على اللوحة تتغيّر كل ليلة وكل نهار.', 'السترة تتلف مع الضربات. أصلحها في الورشة.', 'إن كانت اللعبة بطيئة: الإعدادات، ثم الجودة، ثم منخفضة.'];
const CREDITS = [['القصة والتصميم والبرمجة والأصوات', 'مشروع «القاعدة الأولى: اكسرها». صُنع بمساعدة Claude.'], ['محرّك الرسم', 'three.js — رخصة MIT'], ['الخطوط', 'Rakkas لزينب أكاي، وIBM Plex Sans Arabic، وAref Ruqaa — رخصة SIL OFL'], ['صور السماء والخامات', 'Poly Haven — رخصة CC0'], ['النماذج', 'مصنوعة بسكربتات المشروع في Blender'], ['خادم اللعب الجماعي', 'ws — رخصة MIT'], ['', 'التفاصيل الكاملة في CREDITS.txt'], ['', 'إلى كل من قال لصديقه: لا تقف.']];
export class Screens {
  constructor(root) {
    root.insertAdjacentHTML('beforeend', '<div id="load" class="hidden"><div class="in"><small></small><b></b><span></span><div class="bar"><i></i></div><p></p></div></div><div id="film" class="hidden"><div class="bar1"></div><div class="bar2"></div><div class="blk"></div><div class="ttl"><b>القاعدة الأولى</b><span>اكسرها</span></div><div class="fsub"></div><button class="skip">تخطَّ ⏎</button></div><div class="menu hidden card creds" id="m-creds"><div class="h">الأسماء</div><div class="roll"></div><div class="btns"><button id="cr-back">رجوع</button></div></div>');
    this.l = document.getElementById('load'); this.f = document.getElementById('film'); this.c = document.getElementById('m-creds'); this.tip = Math.floor(Math.random() * TIPS.length);
    const R = this.c.querySelector('.roll'); for (const [a, b] of CREDITS) { const d = mk('div'); if (a) d.append(mk('small', '', a)); d.append(mk('span', '', b)); R.append(d); }
    this.f.querySelector('.skip').onclick = () => this.onSkip?.();
    addEventListener('keydown', (e) => { if (!this.f.classList.contains('hidden') && ['Enter', 'Space', 'Escape'].includes(e.code)) { e.preventDefault(); this.onSkip?.(); } });
  }
  bar(k) { this.l.querySelector('i').style.width = Math.round(Math.min(1, k) * 100) + '%'; }
  // shows the card and lets the browser paint it before the heavy work starts
  async loading(o) { const q = (s) => this.l.querySelector(s); q('small').textContent = o.over || ''; q('b').textContent = o.name || ''; q('span').textContent = o.rule || ''; q('p').textContent = TIPS[this.tip++ % TIPS.length]; q('i').style.width = '35%'; this.l.classList.remove('hidden', 'gone'); this.at = performance.now(); for (let i = 0; i < 2; i++) await new Promise((r) => requestAnimationFrame(r)); q('i').style.width = '40%'; }
  async loaded(min = 900) { this.l.querySelector('i').style.width = '100%'; const w = min - (performance.now() - this.at); if (w > 0) await new Promise((r) => setTimeout(r, w)); this.l.classList.add('gone'); setTimeout(() => { if (this.l.classList.contains('gone')) this.l.classList.add('hidden'); }, 450); }
  film(on) { this.f.classList.toggle('hidden', !on); this.f.classList.remove('named'); this.f.querySelector(".fsub").textContent = ''; document.body.classList.toggle('infilm', on); }
  say(who, text, d) { const s = this.f.querySelector(".fsub"); s.textContent = ''; if (who) s.append(mk('b', '', who + ': ')); s.append(text); clearTimeout(this.sT); this.sT = setTimeout(() => { s.textContent = ''; }, d * 1000); }
  black(on) { this.f.classList.toggle('dark', !!on); }
  title() { this.f.classList.add('named'); }
  credits(back) { this.c.classList.remove('hidden'); document.body.classList.add('inmenu'); document.getElementById('cr-back').onclick = () => { this.c.classList.add('hidden'); back(); }; }
}
