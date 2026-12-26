// Candle: {t, o, h, l, c, v} (15 minutos). 96 candles = 24 horas.
function sinal(k, i, p) {
  if (i < 95) return null;
  let lo = Infinity, hi = -Infinity;
  for (let j = i - 95; j <= i; j++) { lo = Math.min(lo, k[j].l); hi = Math.max(hi, k[j].h); }
  const pos = hi > lo ? (k[i].c - lo) / (hi - lo) * 100 : 50;
  const barata = pos <= p.zone, virou = k[i].c > k[i - 1].c, espaco = (hi - lo) / lo * 100 >= p.tgt;
  return { pos, lo, hi, barata, virou, espaco, ok: barata && virou && espaco };
}
function liquido(compra, venda, fee) { return (venda * (1 - fee / 100)) / (compra * (1 + fee / 100)) - 1; }
function testar(k, p) {
  const trades = []; let aberta = null;
  for (let i = 95; i < k.length; i++) {
    const c = k[i];
    if (aberta) {
      const alvo = aberta.e * (1 + p.tgt / 100), stop = p.stop > 0 ? aberta.e * (1 - p.stop / 100) : 0;
      let saida = null, motivo = '';
      // se alvo e limite caem no mesmo candle, assume o pior (limite)
      if (stop && c.l <= stop) { saida = Math.min(c.o, stop); motivo = 'limite'; }
      else if (c.h >= alvo) { saida = alvo; motivo = 'alvo'; }
      else if (p.max && i - aberta.i >= p.max) { saida = c.c; motivo = 'prazo'; }
      if (saida !== null) { trades.push({ r: liquido(aberta.e, saida, p.fee), motivo }); aberta = null; }
    } else {
      const s = sinal(k, i, p);
      if (s && s.ok) aberta = { e: c.c, i };
    }
  }
  const total = trades.reduce((a, t) => a * (1 + t.r), 1) - 1;
  const pendente = aberta ? liquido(aberta.e, k[k.length - 1].c, p.fee) : null;
  return {
    n: trades.length, ganhos: trades.filter(t => t.r > 0).length, perdas: trades.filter(t => t.r <= 0).length,
    total, pendente, comPendente: (1 + total) * (1 + (pendente || 0)) - 1,
    segurar: liquido(k[95].c, k[k.length - 1].c, p.fee)
  };
}
function ifr(closes, n = 14) {
  const out = closes.map(() => null); let g = 0, l = 0;
  for (let i = 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1], up = Math.max(d, 0), dn = Math.max(-d, 0);
    if (i <= n) { g += up / n; l += dn / n; } else { g = (g * (n - 1) + up) / n; l = (l * (n - 1) + dn) / n; }
    if (i >= n) out[i] = l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l);
  }
  return out;
}
if (typeof module !== 'undefined') module.exports = { sinal, testar, liquido, ifr };

function ema(a, n) { const k = 2 / (n + 1); let e = a[0]; return a.map((v, i) => (e = i ? v * k + e * (1 - k) : v)); }
function indicadores(k) {
  const c = k.map(x => x.c), e9 = ema(c, 9), e21 = ema(c, 21), e200 = ema(c, 200);
  const e12 = ema(c, 12), e26 = ema(c, 26), macd = c.map((_, i) => e12[i] - e26[i]), sinalM = ema(macd, 9), hist = macd.map((v, i) => v - sinalM[i]);
  const bm = [], bu = [], bl = [], st = [], compra = [], faixa = [], lo = [], hi = [];
  for (let i = 0; i < k.length; i++) {
    const j = c.slice(Math.max(0, i - 19), i + 1), m = j.reduce((a, b) => a + b, 0) / j.length;
    const d = Math.sqrt(j.reduce((a, b) => a + (b - m) ** 2, 0) / j.length);
    bm.push(m); bu.push(m + 2 * d); bl.push(m - 2 * d);
    const u = k.slice(Math.max(0, i - 13), i + 1), mn = Math.min(...u.map(x => x.l)), mx = Math.max(...u.map(x => x.h));
    st.push(mx > mn ? (c[i] - mn) / (mx - mn) * 100 : 50);
    const p = k.slice(Math.max(0, i - 7), i + 1), v = p.reduce((a, x) => a + x.v, 0);
    compra.push(v ? p.reduce((a, x) => a + x.tb, 0) / v * 100 : 50);
    const dia = k.slice(Math.max(0, i - (k.por24h || 96) + 1), i + 1), a = Math.min(...dia.map(x => x.l)), b = Math.max(...dia.map(x => x.h));
    lo.push(a); hi.push(b); faixa.push(b > a ? (c[i] - a) / (b - a) * 100 : 50);
  }
  return { c, e9, e21, e200, macd, sinalM, hist, bm, bu, bl, st, compra, faixa, lo, hi, rsi: ifr(c) };
}
// Duas perguntas separadas: para onde vai (direção) e se está barata ou esticada (preço). Usa só dados até i.
function analisar(x, i) {
  const c = x.c[i], direcao = [], preco = [];
  const add = (lista, nome, voto, texto) => lista.push({ nome, voto, texto });
  add(direcao, 'Médias 9 e 21', x.e9[i] > x.e21[i] ? 1 : -1, x.e9[i] > x.e21[i] ? 'média curta acima da longa (alta)' : 'média curta abaixo da longa (baixa)');
  add(direcao, 'Tendência maior', c > x.e200[i] ? 1 : -1, c > x.e200[i] ? 'preço acima da média de 200' : 'preço abaixo da média de 200');
  const sobe = x.hist[i] > x.hist[i - 1];
  add(direcao, 'MACD', x.hist[i] > 0 && sobe ? 1 : x.hist[i] < 0 && !sobe ? -1 : 0, (x.hist[i] > 0 ? 'positivo' : 'negativo') + (sobe ? ' e ganhando força' : ' e perdendo força'));
  const fc = x.compra[i];
  add(direcao, 'Pressão de compra', fc > 53 ? 1 : fc < 47 ? -1 : 0, `${Math.round(fc)}% do volume recente foi compra agressiva`);
  const r = x.rsi[i] ?? 50;
  add(preco, 'IFR', r < 35 ? 1 : r > 65 ? -1 : 0, `${Math.round(r)}: ` + (r < 35 ? 'caiu bastante' : r > 65 ? 'subiu bastante' : 'neutro'));
  const s = x.st[i];
  add(preco, 'Estocástico', s < 20 ? 1 : s > 80 ? -1 : 0, `${Math.round(s)}: ` + (s < 20 ? 'perto do fundo recente' : s > 80 ? 'perto do topo recente' : 'no meio'));
  const pb = x.bu[i] > x.bl[i] ? (c - x.bl[i]) / (x.bu[i] - x.bl[i]) : .5;
  add(preco, 'Bandas de Bollinger', pb < .15 ? 1 : pb > .85 ? -1 : 0, pb < .15 ? 'encostada na banda de baixo' : pb > .85 ? 'encostada na banda de cima' : 'dentro das bandas');
  const f = x.faixa[i];
  add(preco, 'Faixa de 24h', f <= 25 ? 1 : f >= 75 ? -1 : 0, `${Math.round(f)}% entre a mínima e a máxima`);
  const d = direcao.reduce((a, v) => a + v.voto, 0), p = preco.reduce((a, v) => a + v.voto, 0);
  let chave, titulo, resumo;
  if (d >= 2 && p <= -2) [chave, titulo, resumo] = ['recuo', '⚠️ Subindo, mas esticada', 'A direção é de alta, porém o preço já andou bastante. Risco de recuo.'];
  else if (d >= 2) [chave, titulo, resumo] = ['subida', '▲ Sinais de possível subida', 'A maioria dos indicadores de direção aponta para cima.'];
  else if (p >= 2 && sobe) [chave, titulo, resumo] = ['virada', '↗ Barata e tentando virar', 'O preço está baixo no período e a queda perde força. Ainda não confirmado.'];
  else if (p >= 2) [chave, titulo, resumo] = ['caindo', '⚠️ Barata, mas ainda caindo', 'Parece barata, só que nada indica que a queda acabou.'];
  else if (d <= -2) [chave, titulo, resumo] = ['queda', '▼ Risco de queda', 'A maioria dos indicadores de direção aponta para baixo.'];
  else if (p <= -2) [chave, titulo, resumo] = ['recuo', '⚠️ Esticada', 'Preço alto no período e sem direção clara. Risco de recuo.'];
  else [chave, titulo, resumo] = ['neutro', '⏸ Sem direção clara', 'Os indicadores discordam. Melhor esperar.'];
  return { chave, titulo, resumo, direcao, preco, d, p };
}
function historico(x, chave, adiante) {
  let n = 0, subiu = 0, tn = 0, ts = 0, ult = -1e9;
  for (let i = 200; i + adiante < x.c.length; i++) {
    const s = x.c[i + adiante] > x.c[i]; tn++; if (s) ts++;
    if (i - ult >= adiante && analisar(x, i).chave === chave) { n++; if (s) subiu++; ult = i; } // sem contar o mesmo movimento várias vezes
  }
  return { n, subiu: n ? subiu / n * 100 : null, geral: tn ? ts / tn * 100 : null };
}
if (typeof module !== 'undefined') Object.assign(module.exports, { ema, indicadores, analisar, historico });
