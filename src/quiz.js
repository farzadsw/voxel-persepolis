// "Find it!" quiz: a clue appears, the player clicks or taps the place it describes.
// 2 points on the first try, 1 on the second; after two misses the answer is shown.
// Hover only outlines buildings (no names) while a question is open.
import { t } from './i18n.js';

// clue key -> accepted place ids
const QUESTIONS = [
  ['apadana', ['apadana']], ['gate', ['gate']], ['tachara', ['tachara']], ['throne', ['throne']],
  ['treasury', ['treasury']], ['stair', ['stair']], ['tomb', ['tombN', 'tombS']], ['hadish', ['hadish']],
  ['garden', ['garden']], ['market', ['market']], ['unfinished', ['unfinished']], ['tripylon', ['tripylon']],
  ['harem', ['harem']], ['admin', ['admin']], ['camp', ['camp', 'royalTent']], ['apadanaStair', ['apadanaStair']],
];
const ROUND = 8;

export class Quiz {
  constructor({ picker, focus, overview, onExit, onEnvoy }) {
    Object.assign(this, { picker, focus, overview, onExit, onEnvoy });
    this.el = document.getElementById('quiz');
    this.active = false;
  }

  start() {
    const pool = QUESTIONS.slice();
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
    this.qs = pool.slice(0, ROUND);
    this.i = 0; this.score = 0; this.tries = 0;
    this.state = 'ask'; // ask | answered | end
    this.msg = null;
    this.active = true;
    document.body.classList.add('m-quiz');
    this.picker.hide();
    this.render();
  }

  get locked() { return this.active && this.state !== 'ask'; }

  best() { try { return Number(localStorage.getItem('persepolis.quizBest') ?? 0); } catch { return 0; } }

  render() {
    const max = ROUND * 2;
    if (this.state === 'end') {
      const b = Math.max(this.best(), this.score);
      try { localStorage.setItem('persepolis.quizBest', String(b)); } catch { /* storage blocked */ }
      const rank = this.score >= max * 0.8 ? 3 : this.score >= max * 0.45 ? 2 : 1;
      this.el.innerHTML = `<h3>${t('quiz.end', { s: this.score, m: max })}</h3><p>${t('quiz.rank' + rank)}</p><p class="hint">${t('quiz.best', { b })}</p>
        <div class="row"><button data-a="again">${t('quiz.again')}</button><button data-a="envoy">${t('mode.envoy')}</button><button class="ghost" data-a="exit">${t('quiz.exit')}</button></div>`;
    } else {
      const [key] = this.qs[this.i];
      const fb = this.msg ? `<p class="fb ${this.msg.ok ? 'ok' : 'no'}">${this.msg.text}</p>` : '';
      const btn = this.state === 'answered' ? `<button data-a="next">${t('quiz.next')}</button>` : `<button class="ghost" data-a="show">${t('quiz.show')}</button>`;
      this.el.innerHTML = `<div class="top"><span class="step">${t('quiz.title')} · ${t('quiz.q', { i: this.i + 1, n: ROUND })}</span><span class="dist">${t('quiz.score', { s: this.score })}</span></div>
        <h3>${t('q.' + key)}</h3>${this.i === 0 && !this.msg ? `<p class="hint">${t('quiz.intro')}</p>` : ''}${fb}
        <div class="row">${btn}<button class="ghost" data-a="exit">${t('quiz.exit')}</button></div>`;
    }
    this.el.classList.add('on');
    const on = (a, fn) => this.el.querySelector(`[data-a=${a}]`)?.addEventListener('click', fn);
    on('next', () => this.next());
    on('show', () => this.reveal());
    on('exit', () => this.exit());
    on('again', () => this.start());
    on('envoy', () => { this.exit(); this.onEnvoy(); });
  }

  // a click / tap at screen point (px, py)
  answer(px, py) {
    if (this.state !== 'ask') return;
    const r = this.picker.pick(px, py, { people: false });
    if (!r) return;
    const [, ok] = this.qs[this.i];
    const id = r.p.id;
    if (ok.includes(id)) {
      const pts = this.tries === 0 ? 2 : 1;
      this.score += pts;
      this.state = 'answered';
      this.msg = { ok: true, text: t('quiz.correct', { p: pts }) };
      this.picker.show(px, py, true, { people: false });
    } else {
      this.tries++;
      this.msg = { ok: false, text: t('quiz.wrong', { name: t('place.' + id)[0] }) };
      if (this.tries >= 2) { this.render(); this.reveal(true); return; }
    }
    this.render();
  }

  reveal(afterMiss = false) {
    const [, ok] = this.qs[this.i];
    const f = this.picker.rectFor(ok[0]);
    this.state = 'answered';
    const name = t('place.' + ok[0])[0];
    this.msg = { ok: false, text: (afterMiss && this.msg ? this.msg.text + ' ' : '') + t('quiz.reveal', { name }) };
    const qi = this.i;
    // the card appears once the camera arrives, unless the player has moved on meanwhile
    this.moved = true;
    if (f) this.focus(f.rect, () => { if (this.active && this.i === qi && this.state === 'answered') this.picker.showPlace(ok[0], window.innerWidth / 2 + 30, window.innerHeight / 2 + 30); });
    this.render();
  }

  next() {
    this.picker.hide();
    // after a reveal flew the camera to the answer, return to the overview for the next clue
    if (this.moved) { this.moved = false; this.overview(); }
    this.i++; this.tries = 0; this.msg = null;
    this.state = this.i >= ROUND ? 'end' : 'ask';
    this.render();
  }

  refresh() {
    if (!this.active) return;
    if (this.msg && this.state === 'answered') this.msg = null; // the stored feedback was in the old language
    this.render();
  }

  exit() {
    this.active = false;
    this.el.classList.remove('on');
    document.body.classList.remove('m-quiz');
    this.picker.hide();
    this.onExit();
  }
}
