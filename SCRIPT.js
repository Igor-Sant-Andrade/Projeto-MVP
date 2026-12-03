const R = {
  gorila:     { e: '🦍', n: 'Gorila Rei' },
  ninja:      { e: '🐒', n: 'Macaco Ninja' },
  capitao:    { e: '🐵', n: 'Macaco Capitão' },
  embaixador: { e: '🦧', n: 'Orangotango Embaixador' },
  condessa:   { e: '🙈', n: 'Mico Condessa' }
};

const A = {
  renda:      { l: 'Renda (+1 🍌)', c: 0 },
  ajuda:      { l: 'Ajuda externa (+2 🍌)', c: 0, b: ['gorila'] },
  golpe:      { l: 'Golpe (7 🍌)', c: 7, t: 1 },
  taxar:      { l: 'Taxar (+3 🍌)', c: 0, r: 'gorila' },
  assassinar: { l: 'Assassinar (3 🍌)', c: 3, t: 1, r: 'ninja', b: ['condessa'] },
  extorquir:  { l: 'Extorquir (rouba 2 🍌)', c: 0, t: 1, r: 'capitao', b: ['capitao', 'embaixador'] },
  trocar:     { l: 'Trocar cartas', c: 0, r: 'embaixador' }
};

const DIFFICULTY_CONFIG = {
  facil:   { challengeChance: 0.10, bluffChance: 0.25, blockBluffChance: 0.05 },
  normal:  { challengeChance: 0.18, bluffChance: 0.40, blockBluffChance: 0.12 },
  dificil: { challengeChance: 0.32, bluffChance: 0.55, blockBluffChance: 0.25 }
};

class MacacadaEngine {
  constructor() {
    this.players = [];
    this.deck = [];
    this.cur = null;
    this.difficulty = 'normal';
    this.status = 'idle'; 
    this.pendingPrompt = null;
    this.listeners = new Set();
    this.gameId = 0;
    this.history = [];
  }

  subscribe(callback) {
    this.listeners.add(callback);
    return () => this.listeners.delete(callback);
  }

  // Versão do prompt sem funções (segura para JSON / postMessage)
  publicPrompt() {
    if (!this.pendingPrompt) return null;
    const { msg, options } = this.pendingPrompt;
    return { msg, options: options.map(o => ({ value: o.value, label: o.label })) };
  }

  emit(event, payload) {
    const state = this.getState();
    if (event === 'log') {
      this.history.push({ texto: payload.texto, tipo: payload.tipo, jogador: payload.player ? payload.player.name : null, t: Date.now() });
      if (this.history.length > 500) this.history.shift();
    }
    this.listeners.forEach(cb => cb(event, payload, state));
  }


  getState(revealAll = false) {
    return {
      gameId: this.gameId,
      status: this.status,
      difficulty: this.difficulty,
      currentPlayerId: this.cur ? this.cur.id : null,
      pendingPrompt: this.publicPrompt(),
      stats: this.getStats(),
      players: this.players.map(p => ({
        id: p.id,
        name: p.name,
        av: p.av,
        human: !!p.human,
        coins: p.b,
        alive: this.live(p).length > 0,
        cards: p.cards.map(c => ({
          dead: !!c.dead,
          role: (p.human || c.dead || revealAll) ? c.role : null
        }))
      }))
    };
  }


  getStats() {
    try {
      return JSON.parse(localStorage.getItem('macacada_stats')) || { vitorias: 0, derrotas: 0 };
    } catch {
      return { vitorias: 0, derrotas: 0 };
    }
  }

  saveResult(humanWon) {
    const stats = this.getStats();
    if (humanWon) stats.vitorias++;
    else stats.derrotas++;
    localStorage.setItem('macacada_stats', JSON.stringify(stats));
  }

  // Utilitários internos
  sleep = ms => new Promise(r => setTimeout(r, ms));
  rd = a => a[Math.floor(Math.random() * a.length)];
  rname = r => `${R[r].e} ${R[r].n}`;
  live = p => p.cards.filter(c => !c.dead);
  alive = () => this.players.filter(p => this.live(p).length);
  others = p => this.alive().filter(q => q !== p);

  shuffle(a) {
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  log(texto, tipo = 'info', p = null) {
    this.emit('log', { texto, tipo, player: p });
  }


  ask(msg, opts) {
    return new Promise(res => {
      this.status = 'waiting_input';
      this.pendingPrompt = {
        msg,
        options: opts.map(([value, label]) => ({ value, label })),
        resolve: (val) => {
          this.pendingPrompt = null;
          this.status = 'playing';
          this.emit('state_change');
          res(val);
        }
      };
      this.emit('prompt', this.pendingPrompt);
      this.emit('state_change');
    });
  }

   respond(choiceValue) {
    if (!this.pendingPrompt) throw new Error('Nenhuma decisão aguardando resposta no momento.');
    const valid = this.pendingPrompt.options.find(o => o.value === choiceValue);
    if (!valid) throw new Error(`Opção inválida. Valores aceitos: ${this.pendingPrompt.options.map(o => o.value).join(', ')}`);
    this.pendingPrompt.resolve(choiceValue);
  }

  async lose(p, runId) {
    if (runId !== this.gameId) return;
    const al = this.live(p);
    if (!al.length) return;
    let c;
    if (p.human && al.length > 1) {
      const idx = await this.ask('Escolha a carta que você perde:', al.map((x, i) => [i, this.rname(x.role)]));
      c = al[idx];
    } else {
      c = this.rd(al);
    }
    if (runId !== this.gameId) return;
    c.dead = true;
    this.log(`Perdeu a carta ${this.rname(c.role)}.`, 'perda', p);
    if (!this.live(p).length) this.log(`${p.name} foi eliminado da Macacada!`, 'eliminado');
    this.emit('state_change');
    await this.sleep(500);
  }

  async challengeRound(c, role, what, runId) {
    const cfg = DIFFICULTY_CONFIG[this.difficulty] || DIFFICULTY_CONFIG.normal;

    for (const q of this.others(c)) {
      if (runId !== this.gameId) return 'none';
      const yes = q.human
        ? await this.ask(`${c.name} diz ser ${this.rname(role)} (${what}). Desafiar?`, [[1, 'Desafiar! ⚔️'], [0, 'Deixar passar']])
        : Math.random() < cfg.challengeChance;
      if (!yes || runId !== this.gameId) continue;

      this.log(`Duvido que você seja ${this.rname(role)}, ${c.name}!`, 'desafio', q);
      await this.sleep(600);

      const k = this.live(c).find(x => x.role === role);
      if (k) {
        this.log(`Mostrou a carta ${this.rname(role)}. O desafio de ${q.name} falhou!`, 'sucesso', c);
        this.deck.push(k.role);
        this.shuffle(this.deck);
        k.role = this.deck.pop();
        await this.lose(q, runId);
        return 'proved';
      }
      this.log(`Não tinha ${R[role].n}. Blefe descoberto!`, 'desafio', c);
      await this.lose(c, runId);
      return 'failed';
    }
    this.log('Ninguém desafiou.', 'info');
    return 'none';
  }

  async trocar(p, runId) {
    const al = this.live(p);
    const pool = [...al.map(c => c.role), this.deck.pop(), this.deck.pop()];
    const keep = [];
    for (let i = 0; i < al.length; i++) {
      if (runId !== this.gameId) return;
      const k = p.human
        ? await this.ask(`Trocar: escolha a carta ${i + 1} de ${al.length} para ficar:`, pool.map((r, j) => [j, this.rname(r)]))
        : Math.floor(Math.random() * pool.length);
      keep.push(pool.splice(k, 1)[0]);
    }
    this.deck.push(...pool);
    this.shuffle(this.deck);
    al.forEach((c, i) => c.role = keep[i]);
    this.log('Trocou cartas com o baralho.', 'sucesso', p);
  }

  async turn(p, runId) {
    if (runId !== this.gameId) return;
    const cfg = DIFFICULTY_CONFIG[this.difficulty] || DIFFICULTY_CONFIG.normal;
    this.cur = p;
    this.emit('state_change');
    this.log(`Vez de ${p.av} ${p.name}`, 'turno');

    let a, t;
    const ok = Object.keys(A).filter(k => p.b >= A[k].c);

    if (p.human) {
      a = await this.ask('Sua vez! Escolha uma ação:', (p.b >= 10 ? ['golpe'] : ok).map(k => [k, A[k].l]));
    } else {
      this.emit('status_text', `${p.av} ${p.name} está pensando…`);
      await this.sleep(900);
      if (runId !== this.gameId) return;
      const mine = ok.filter(k => A[k].r && this.live(p).some(c => c.role === A[k].r));
      a = (p.b >= 10 || (p.b >= 7 && Math.random() < 0.7))
        ? 'golpe'
        : (mine.length && Math.random() < (1 - cfg.bluffChance) ? this.rd(mine) : this.rd(ok));
    }
    if (runId !== this.gameId) return;

    if (A[a].t) {
      const targets = this.others(p);
      if (p.human) {
        const targetId = await this.ask('Escolha o alvo:', targets.map(q => [q.id, `${q.av} ${q.name}`]));
        t = targets.find(q => q.id === targetId);
      } else {
        t = this.rd(targets);
      }
    }
    if (runId !== this.gameId) return;

    p.b -= A[a].c;
    this.log(`${A[a].l}${t ? ' em ' + t.name : ''}${A[a].r ? ' — digo que sou ' + this.rname(A[a].r) : ''}`, 'acao', p);
    this.emit('state_change');
    await this.sleep(400);

    if (A[a].r) {
      const res = await this.challengeRound(p, A[a].r, A[a].l, runId);
      if (runId !== this.gameId) return;
      if (res === 'failed') {
        p.b += A[a].c;
        this.log(`Ação de ${p.name} cancelada.`, 'info');
        return;
      }
      if (!this.live(p).length || (t && !this.live(t).length)) return;
    }

    const bl = A[a].b;
    if (bl) {
      const candidatos = a === 'ajuda' ? this.others(p) : (t && this.live(t).length ? [t] : []);
      for (const b of candidatos) {
        if (runId !== this.gameId || !this.live(b).length) continue;
        let role = null;

        if (b.human) {
          const r = await this.ask(`Bloquear ${A[a].l} de ${p.name}?`,
            [...bl.map(x => [x, `Bloquear como ${this.rname(x)}`]), ['n', 'Não bloquear']]);
          if (r !== 'n') role = r;
        } else {
          const h = this.live(b).find(c => bl.includes(c.role));
          if (Math.random() < (h ? 0.7 : cfg.blockBluffChance)) role = h ? h.role : this.rd(bl);
        }
        if (runId !== this.gameId) return;

        if (role) {
          this.log(`Bloqueio! Eu sou ${this.rname(role)} e bloqueio ${A[a].l} de ${p.name}.`, 'bloqueio', b);
          const res = await this.challengeRound(b, role, 'bloqueio', runId);
          if (runId !== this.gameId) return;
          if (res !== 'failed') {
            this.log(`Ação de ${p.name} foi bloqueada.`, 'info');
            return;
        }
        this.log('O bloqueio caiu, a ação continua.', 'info');
        }
    }
    }

    if (a === 'renda')  { p.b += 1; this.log('Ganhou +1 🍌', 'sucesso', p); }
    if (a === 'ajuda')  { p.b += 2; this.log('Ganhou +2 🍌', 'sucesso', p); }
    if (a === 'taxar')  { p.b += 3; this.log('Ganhou +3 🍌', 'sucesso', p); }
    if ((a === 'golpe' || a === 'assassinar') && this.live(t).length) await this.lose(t, runId);
    if (a === 'extorquir') {
    const n = Math.min(2, t.b);
t.b -= n;
    p.b += n;
    this.log(`Roubou ${n} 🍌 de ${t.name}.`, 'sucesso', p);
    }
    if (a === 'trocar') await this.trocar(p, runId);
}

stop() {
    this.gameId++;
    this.status = 'idle';
    this.cur = null;
    this.pendingPrompt = null;
    this.emit('stopped');
    this.emit('state_change');
}

async start(difficulty = 'normal') {
    const runId = ++this.gameId;
    if (!DIFFICULTY_CONFIG[difficulty]) difficulty = 'normal';
    this.history = [];
    this.difficulty = difficulty;
    this.status = 'playing';
    this.cur = null;
    this.pendingPrompt = null;
    this.deck = this.shuffle(Object.keys(R).flatMap(r => [r, r, r]));

    this.players = [
    { id: 'p1', name: 'Você', av: '😎', human: 1 },
    { id: 'p2', name: 'Zeca', av: '🐵' },
    { id: 'p3', name: 'Mona', av: '🦧' }
    ].map(p => ({ ...p, b: 2, cards: [this.deck.pop(), this.deck.pop()].map(role => ({ role, dead: false })) }));

    this.emit('reset');
    this.emit('state_change');
    this.log(`A Macacada começou (${difficulty})! Cada macaco tem 2 cartas e 2 🍌.`, 'turno');

    let i = 0, avisou = false;
    while (this.alive().length > 1) {
    if (runId !== this.gameId) return;
    if (!this.live(this.players[0]).length && !avisou) {
        avisou = true;
        this.log('Você foi eliminado, mas a Macacada continua…', 'eliminado');
    }
    const p = this.players[i++ % this.players.length];
    if (this.live(p).length) {
        await this.turn(p, runId);
        if (runId !== this.gameId) return;
        this.emit('state_change');
        await this.sleep(this.live(this.players[0]).length ? 400 : 900);
    }
    }

    if (runId !== this.gameId) return;
    this.cur = null;
    this.status = 'finished';
    const w = this.alive()[0];
    this.saveResult(!!w.human);
    this.emit('state_change');

    const m = w.human ? '🏆 Você venceu a Macacada!' : `Fim de jogo. Vencedor: ${w.av} ${w.name}.`;
    this.log(m, 'turno');
    await this.ask(m, [[1, 'Jogar de novo']]);
    if (runId === this.gameId) this.start(this.difficulty);
}
}


const api = new MacacadaEngine();

/* ============================================================
 *  API PÚBLICA DA MACACADA  (veja API.md)
 *  1) window.MacacadaAPI            -> uso direto na mesma página
 *  2) CustomEvent 'macacada:event'  -> window.addEventListener
 *  3) postMessage                   -> uso via <iframe> (ex.: Play no bar)
 * ============================================================ */
const API_VERSION = '1.0.0';

const RULES = {
  personagens: Object.fromEntries(Object.entries(R).map(([k, v]) => [k, { emoji: v.e, nome: v.n }])),
  acoes: Object.fromEntries(Object.entries(A).map(([k, v]) => [k, {
    rotulo: v.l, custo: v.c, precisaAlvo: !!v.t, personagem: v.r || null, bloqueavelPor: v.b || []
  }])),
  dificuldades: Object.keys(DIFFICULTY_CONFIG)
};

const clone = o => JSON.parse(JSON.stringify(o));

const publicApi = {
  version: API_VERSION,
  start: (dif = 'normal') => { api.start(dif); return clone(api.getState(false)); },
  stop: () => { api.stop(); return clone(api.getState(false)); },
  getState: () => clone(api.getState(false)),
  getStats: () => api.getStats(),
  resetStats: () => { localStorage.removeItem('macacada_stats'); return api.getStats(); },
  getLog: () => clone(api.history),
  getRules: () => clone(RULES),
  respond: (choice) => api.respond(choice),
  subscribe: (fn) => api.subscribe(fn)
};
window.MacacadaAPI = Object.freeze(publicApi);

// Evento sem funções, pronto para JSON
function safeEvent(event, payload, state) {
  let data = payload;
  if (event === 'log') data = { texto: payload.texto, tipo: payload.tipo, jogador: payload.player ? payload.player.name : null };
  else if (event === 'prompt') data = api.publicPrompt();
  return { event, data, state: clone(state) };
}

// (2) CustomEvent no window
api.subscribe((event, payload, state) => {
  window.dispatchEvent(new CustomEvent('macacada:event', { detail: safeEvent(event, payload, state) }));
});

// (3) Ponte postMessage para uso em iframe
const ALLOWED_METHODS = ['start', 'stop', 'getState', 'getStats', 'resetStats', 'getLog', 'getRules', 'respond'];

window.addEventListener('message', (e) => {
  const m = e.data;
  if (!m || m.type !== 'macacada:request' || !e.source) return;
  const target = e.origin === 'null' ? '*' : e.origin;
  const reply = body => e.source.postMessage({ type: 'macacada:response', id: m.id, ...body }, target);
  if (m.method === 'version') return reply({ result: API_VERSION });
  if (!ALLOWED_METHODS.includes(m.method)) return reply({ error: 'Método desconhecido: ' + m.method });
  try {
    reply({ result: publicApi[m.method](...(Array.isArray(m.args) ? m.args : [])) });
  } catch (err) {
    reply({ error: err.message });
  }
});

if (window.parent && window.parent !== window) {
  api.subscribe((event, payload, state) => {
    window.parent.postMessage({ type: 'macacada:event', ...safeEvent(event, payload, state) }, '*');
  });
  window.parent.postMessage({ type: 'macacada:ready', version: API_VERSION }, '*');
}

const $ = id => document.getElementById(id);
const TAGS = {
  acao: '🎬 Ação',
  desafio: '⚔️ Desafio',
  bloqueio: '🛡️ Bloqueio',
  perda: '💥 Carta perdida',
  sucesso: '✅ Resultado'
};

function appendLog({ texto, tipo, player }) {
  const box = $('log');
  const m = document.createElement('div');
  m.className = 'msg ' + tipo + (player ? (player.human ? ' me' : ' bot') : ' sys');

  if (player) {
    const av = document.createElement('span');
    av.className = 'av';
    av.textContent = player.av;

    const bub = document.createElement('div');
    bub.className = 'bubble';

    const who = document.createElement('b');
    who.className = 'who';
    who.textContent = player.name + (TAGS[tipo] ? ' · ' + TAGS[tipo] : '');

    const txt = document.createElement('span');
    txt.textContent = texto;

    bub.append(who, txt);
    m.append(av, bub);
  } else {
    m.textContent = texto;
  }

  box.append(m);
  box.scrollTop = box.scrollHeight;
}

function renderPlayers(state) {
  $('players').innerHTML = state.players.map(p => {
    const isTurn = p.id === state.currentPlayerId;
    const cartas = p.cards.map(c => {
      if (!c.role) return `<div class="c hid"><b>❓</b>oculta</div>`;
      const r = R[c.role];
      return `<div class="c${c.dead ? ' dead' : ''}"><b>${r.e}</b>${r.n}</div>`;
    }).join('');

    return `<div class="pl${isTurn ? ' turn' : ''}${p.alive ? '' : ' out'}">
      <div class="ph">
        <span class="av">${p.av}</span><b>${p.name}</b>
        ${isTurn ? '<span class="vez">na vez</span>' : ''}
        ${p.alive ? '' : '<em>eliminado</em>'}
        <span class="coins">${p.coins} 🍌</span>
      </div>
      <div class="cards">${cartas}</div>
    </div>`;
  }).join('');
}

function renderPrompt(prompt) {
  const panel = $('panel'), b = $('btns'), msg = $('msg');
  b.innerHTML = '';

  if (!prompt) {
    panel.classList.remove('wait');
    msg.textContent = '';
    return;
  }

  panel.classList.add('wait');
  msg.textContent = prompt.msg;
  prompt.options.forEach(opt => {
    const btn = document.createElement('button');
    btn.textContent = opt.label;
    btn.onclick = () => window.MacacadaAPI.respond(opt.value);
    b.append(btn);
  });
}


window.MacacadaAPI.subscribe((event, payload, state) => {
  if (event === 'stopped') renderPrompt(null);
  if (event === 'reset') {
    $('log').innerHTML = '';
    renderPrompt(null);
  }
  if (event === 'log') appendLog(payload);
  if (event === 'status_text') $('msg').textContent = payload;
  if (event === 'prompt') renderPrompt(payload);
  if (event === 'state_change') renderPlayers(state);
});


$('dif').addEventListener('change', (e) => {
  window.MacacadaAPI.start(e.target.value);
});


const qDif = new URLSearchParams(location.search).get('dif');
if (qDif && DIFFICULTY_CONFIG[qDif]) $('dif').value = qDif;
window.MacacadaAPI.start($('dif').value);
