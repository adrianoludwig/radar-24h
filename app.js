const API = 'https://data-api.binance.vision/api/v3/klines';
const MOEDAS = { BTC: 'Bitcoin', ETH: 'Ethereum', SUI: 'Sui', LINK: 'Chainlink', PEPE: 'Pepe', ZEC: 'Zcash', BNB: 'BNB', XRP: 'XRP', SOL: 'Solana', HYPE: 'Hyperliquid', UNI: 'Uniswap', ONDO: 'Ondo', FET: 'Artificial Superintelligence Alliance' };
const TEMPOS = { '5m': { nome: '5 min', por24h: 288, adiante: 12, depois: '1 hora' }, '15m': { nome: '15 min', por24h: 96, adiante: 16, depois: '4 horas' }, '1h': { nome: '1 hora', por24h: 24, adiante: 12, depois: '12 horas' } };
const $ = id => document.getElementById(id);
let moeda = 'BTC', tempo = '15m', dados = null, pedido = 0;
const usd = v => 'US$ ' + (v >= 1 ? v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: v >= 100 ? 2 : 4 }) : v.toLocaleString('pt-BR', { maximumSignificantDigits: 4 }));
const curto = v => Math.abs(v) >= 10000 ? (v / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' mil' : v.toLocaleString('pt-BR', { maximumSignificantDigits: 4 });
const pct = v => (v > 0 ? '+' : '') + v.toLocaleString('pt-BR', { maximumFractionDigits: 2, minimumFractionDigits: 2 }) + '%';
const hora = t => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const linha = (a, v) => `<tr><td>${a}</td><td>${v}</td></tr>`;

async function velas(sym, intervalo, limit, fim) {
  const r = await fetch(`${API}?symbol=${sym}USDT&interval=${intervalo}&limit=${limit}${fim ? '&endTime=' + fim : ''}`, { cache: 'no-store' });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return (await r.json()).map(a => ({ t: a[0], o: +a[1], h: +a[2], l: +a[3], c: +a[4], v: +a[5], fim: a[6], tb: +a[9] }));
}
// Guarda as velas e, nas próximas vezes, baixa só as 5 últimas.
const guardadas = {}, DURACAO = { '5m': 3e5, '15m': 9e5, '1h': 36e5 };
async function velasVivas(sym, iv, limit) {
  const chave = sym + iv + limit, antes = guardadas[chave];
  if (antes && Date.now() - antes[antes.length - 1].t < DURACAO[iv] * 4) {
    const novas = await velas(sym, iv, 5), resto = antes.filter(c => c.t < novas[0].t);
    if (antes[antes.length - 1].t >= novas[0].t) return guardadas[chave] = [...resto, ...novas].slice(-limit);
  }
  return guardadas[chave] = await velas(sym, iv, limit);
}
const fechadas = k => k.filter(c => c.fim < Date.now());
function calc(k, iv) { k.por24h = TEMPOS[iv].por24h; return indicadores(k); }
const regra = () => ({ zone: +$('zone').value || 25, tgt: +$('tgt').value || 2, stop: Math.max(0, +$('stop').value || 0), fee: Math.max(0, +$('fee').value || 0), max: +$('max').value });

// o: {h, series:[{y,cor,nome}], velas, barras:{y,cores}, linhas:[{v,nome}], min, max, tip, fmt}
function grafico(el, t, o) {
  const W = 340, H = o.h || 160, L = 4, R = 54, T = 8, B = 20, n = t.length;
  const todos = [...(o.series || []).flatMap(s => s.y), ...(o.velas || []).flatMap(c => [c.l, c.h]), ...(o.barras ? o.barras.y : []), ...(o.linhas || []).map(l => l.v)];
  let min = o.min ?? Math.min(...todos), max = o.max ?? Math.max(...todos);
  if (max === min) max = min + 1;
  const emBarra = o.velas || o.barras, passo = (W - L - R) / (emBarra ? n : n - 1);
  const x = i => L + passo * (i + (emBarra ? .5 : 0)), y = v => T + (H - T - B) * (1 - (v - min) / (max - min));
  let s = '';
  for (const v of o.ticks || [min, (min + max) / 2, max]) s += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${W - R + 4}" y="${y(v) + 4}">${curto(v)}</text>`;
  if (o.velas) o.velas.forEach((c, i) => { const cor = c.c >= c.o ? 'var(--good)' : 'var(--bad)'; s += `<line x1="${x(i)}" x2="${x(i)}" y1="${y(c.h)}" y2="${y(c.l)}" stroke="${cor}"/><rect x="${x(i) - passo * .35}" width="${passo * .7}" y="${y(Math.max(c.o, c.c))}" height="${Math.max(1, Math.abs(y(c.o) - y(c.c)))}" fill="${cor}"/>`; });
  if (o.barras) o.barras.y.forEach((v, i) => { const z = y(Math.max(min, 0)); s += `<rect x="${x(i) - passo * .35}" width="${passo * .7}" y="${Math.min(y(v), z)}" height="${Math.abs(z - y(v))}" fill="${o.barras.cores[i]}"/>`; });
  for (const l of o.linhas || []) s += `<line x1="${L}" x2="${W - R}" y1="${y(l.v)}" y2="${y(l.v)}" stroke="var(--mut)" stroke-dasharray="4 4"/>`;
  for (const q of o.series || []) s += `<polyline fill="none" stroke="${q.cor}" stroke-width="2" stroke-linejoin="round" points="${q.y.map((v, i) => x(i) + ',' + y(v)).join(' ')}"/>`;
  s += `<text x="${L}" y="${H - 4}">${hora(t[0])}</text><text x="${W - R}" y="${H - 4}" text-anchor="end">${hora(t[n - 1])}</text><line class="cur" y1="${T}" y2="${H - B}" stroke="var(--ink)" opacity="0"/>`;
  el.innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img">${s}</svg>`;
  const svg = el.firstChild, cur = svg.querySelector('.cur');
  const mover = e => {
    const r = svg.getBoundingClientRect(), px = (e.clientX - r.left) / r.width * W;
    const i = Math.max(0, Math.min(n - 1, Math.round((px - L) / passo - (emBarra ? .5 : 0))));
    cur.setAttribute('x1', x(i)); cur.setAttribute('x2', x(i)); cur.setAttribute('opacity', .5);
    $(o.tip).textContent = `${hora(t[i])} · ${o.fmt(i)}`;
  };
  svg.addEventListener('pointermove', mover); svg.addEventListener('pointerdown', mover);
}

const GRAFICOS = [['g1', 'Candles e médias'], ['g2', 'Bandas de Bollinger'], ['g3', 'MACD'], ['g4', 'IFR (força do movimento)'], ['g5', 'Estocástico'], ['g6', 'Volume (verde: subiu, vermelho: caiu)'], ['g7', 'Pressão de compra'], ['g8', 'Suporte e resistência (24h)'], ['g9', 'Contra o Bitcoin (variação em %)'], ['g10', 'Últimos 7 dias'], ['g11', 'Últimos 30 dias']];
$('graficos').innerHTML = GRAFICOS.map(([id, nome]) => `<section class="card"><h2>${nome}</h2><div id="${id}l" style="font-size:14px;font-weight:600"></div><p class="exp" id="${id}e"></p><div class="mut" id="${id}t">Toque para ver o valor</div><div id="${id}"></div><div class="leg" id="${id}k"></div></section>`).join('');
const legenda = (id, itens) => $(id + 'k').innerHTML = itens.map(([cor, nome]) => `<b style="background:${cor}"></b>${nome}`).join('');
const leitura = (id, txt) => $(id + 'l').textContent = txt.charAt(0).toUpperCase() + txt.slice(1);
const explicar = (id, oQue, agora) => $(id + 'e').innerHTML = `<b>O que é:</b> ${oQue}<br><b>Agora:</b> ${agora}`;
function explicacoes(x, i, a, v) {
  const sobeCurta = x.e9[i] > x.e21[i], sobe = x.hist[i] > x.hist[i - 1], r = x.rsi[i] ?? 50, e = x.st[i], fc = x.compra[i];
  explicar('g1', 'cada barrinha é um período: verde fechou mais alto, vermelha mais baixo. As linhas mostram o preço médio recente.',
    sobeCurta ? 'o preço dos últimos períodos está, em média, acima do anterior. Sinal de força.' : 'o preço dos últimos períodos está, em média, abaixo do anterior. Sinal de fraqueza.');
  const b = a.preco[2].voto;
  explicar('g2', 'um "corredor" por onde o preço costuma andar. Fora do meio, ele está incomum.',
    b > 0 ? 'o preço está no chão do corredor: barato para o padrão recente, mas pode continuar descendo.' : b < 0 ? 'o preço está no teto do corredor: caro para o padrão recente, pode recuar.' : 'o preço está dentro do normal.');
  explicar('g3', 'mostra se o movimento está ganhando ou perdendo fôlego.',
    x.hist[i] > 0 ? (sobe ? 'a alta está ganhando fôlego.' : 'ainda há alta, mas ela está cansando.') : (sobe ? 'ainda há queda, mas ela está perdendo força.' : 'a queda está ganhando força.'));
  explicar('g4', 'um termômetro de 0 a 100. Abaixo de 35, caiu rápido; acima de 65, subiu rápido.',
    r < 35 ? 'caiu muito em pouco tempo. Pode reagir, mas não é garantido.' : r > 65 ? 'subiu muito em pouco tempo. Cuidado ao comprar agora.' : 'sem exagero para nenhum lado.');
  explicar('g5', 'mostra se o preço está perto do fundo (0) ou do topo (100) das últimas horas.',
    e < 20 ? 'está perto do fundo recente.' : e > 80 ? 'está perto do topo recente.' : 'está no meio do caminho.');
  explicar('g6', 'quanto da moeda foi negociado. Movimento com muito volume tem mais peso.', v);
  explicar('g7', 'quem está com mais pressa: compradores (acima de 50%) ou vendedores (abaixo).',
    fc > 53 ? 'os compradores estão mais ativos.' : fc < 47 ? 'os vendedores estão mais ativos.' : 'há equilíbrio entre os dois.');
  const f = x.faixa[i];
  explicar('g8', 'suporte é o menor preço das 24h (chão) e resistência é o maior (teto).',
    f <= 25 ? 'perto do chão. Se romper para baixo, a queda pode aumentar.' : f >= 75 ? 'perto do teto. Muita gente costuma vender aqui.' : 'entre o chão e o teto.');
}

function desenhar() {
  if (!dados) return;
  const { k, k7, k30, btc } = dados, x = calc(k, tempo), i = k.length - 1, a = analisar(x, i);
  const n = 80, fim = v => v.slice(-n), t = fim(k).map(c => c.t), atual = dados.preco;
  const ha24 = k[Math.max(0, k.length - TEMPOS[tempo].por24h)].o;
  $('price').textContent = usd(atual);
  $('chg').textContent = `${pct((atual / ha24 - 1) * 100)} em 24h`;
  $('upd').textContent = `${MOEDAS[moeda]} · candles de ${TEMPOS[tempo].nome} · atualizado às ${new Date().toLocaleTimeString('pt-BR')}`;
  const cor = { subida: '--goodbg', virada: '--goodbg', queda: '--warnbg', recuo: '--warnbg', caindo: '--warnbg' }[a.chave] || '--line';
  $('status').style.background = `var(${cor})`;
  $('status').innerHTML = `${a.titulo}<small>${a.resumo}</small>`;
  const tab = (nome, lista) => `<h2 style="margin-top:12px">${nome}</h2><table>${lista.map(v => `<tr><td>${v.voto > 0 ? '🟢' : v.voto < 0 ? '🔴' : '⚪'} ${v.nome}</td><td>${v.texto}</td></tr>`).join('')}</table>`;
  $('motivos').innerHTML = tab('Para onde está indo', a.direcao) + tab('Barata ou esticada', a.preco);
  const h = historico(x, a.chave, TEMPOS[tempo].adiante);
  $('hist').textContent = h.n >= 5 ? `Teste desta leitura no histórico recente: em ${h.n} ocorrências, o preço estava mais alto ${TEMPOS[tempo].depois} depois em ${Math.round(h.subiu)}% das vezes. Em um momento qualquer: ${Math.round(h.geral)}%. Se os dois números são parecidos, a leitura não está ajudando.` : 'Histórico recente com poucos casos desta leitura para avaliar.';

  const C = fim(k), S = (v, cor) => ({ y: fim(v), cor });
  const azul = 'var(--blue)', lar = 'var(--orange)', cinza = 'var(--mut)';
  grafico($('g1'), t, { h: 220, velas: C, series: [S(x.e9, azul), S(x.e21, lar)], tip: 'g1t', fmt: j => `fechou ${usd(C[j].c)}` });
  legenda('g1', [[azul, 'média 9'], [lar, 'média 21']]); leitura('g1', a.direcao[0].texto);
  grafico($('g2'), t, { series: [S(x.c, azul), S(x.bu, cinza), S(x.bm, lar), S(x.bl, cinza)], tip: 'g2t', fmt: j => `${usd(C[j].c)} · banda ${usd(fim(x.bl)[j])} a ${usd(fim(x.bu)[j])}` });
  legenda('g2', [[azul, 'preço'], [lar, 'média 20'], [cinza, 'bandas']]); leitura('g2', a.preco[2].texto);
  grafico($('g3'), t, { barras: { y: fim(x.hist), cores: fim(x.hist).map(v => v >= 0 ? 'var(--good)' : 'var(--bad)') }, series: [S(x.macd, azul), S(x.sinalM, lar)], linhas: [{ v: 0 }], tip: 'g3t', fmt: j => `diferença ${curto(fim(x.hist)[j])}` });
  legenda('g3', [[azul, 'MACD'], [lar, 'sinal']]); leitura('g3', a.direcao[2].texto);
  grafico($('g4'), t, { h: 130, series: [{ y: fim(x.rsi).map(v => v ?? 50), cor: azul }], min: 0, max: 100, ticks: [30, 50, 70], tip: 'g4t', fmt: j => 'IFR ' + Math.round(fim(x.rsi)[j] ?? 50) });
  leitura('g4', a.preco[0].texto);
  grafico($('g5'), t, { h: 130, series: [S(x.st, azul)], min: 0, max: 100, ticks: [20, 50, 80], tip: 'g5t', fmt: j => 'estocástico ' + Math.round(fim(x.st)[j]) });
  leitura('g5', a.preco[1].texto);
  const vol = C.map(c => c.v), media = vol.slice(-20).reduce((s, v) => s + v, 0) / 20;
  grafico($('g6'), t, { h: 130, barras: { y: vol, cores: C.map(c => c.c >= c.o ? 'var(--good)' : 'var(--bad)') }, min: 0, tip: 'g6t', fmt: j => `${curto(vol[j])} ${moeda}` });
  leitura('g6', vol[n - 1] > media * 1.5 ? 'Último candle com volume bem acima do normal' : vol[n - 1] < media * .5 ? 'Volume fraco: o movimento convence menos' : 'Volume dentro do normal');
  grafico($('g7'), t, { h: 130, series: [S(x.compra, azul)], linhas: [{ v: 50 }], tip: 'g7t', fmt: j => Math.round(fim(x.compra)[j]) + '% compra' });
  leitura('g7', a.direcao[3].texto);
  const sup = x.lo[i], res = x.hi[i];
  grafico($('g8'), t, { series: [S(x.c, azul)], linhas: [{ v: sup }, { v: res }], tip: 'g8t', fmt: j => usd(C[j].c) });
  leitura('g8', `Suporte ${usd(sup)} (${pct((sup / atual - 1) * 100)}) · resistência ${usd(res)} (${pct((res / atual - 1) * 100)})`);
  const base = v => v.slice(-TEMPOS[tempo].por24h).map((c, _, arr) => (c.c / arr[0].c - 1) * 100);
  const eu = base(k), bt = base(btc), m = Math.min(eu.length, bt.length);
  grafico($('g9'), k.slice(-m).map(c => c.t), { series: [{ y: eu.slice(-m), cor: azul }, { y: bt.slice(-m), cor: lar }], linhas: [{ v: 0 }], tip: 'g9t', fmt: j => `${moeda} ${pct(eu[j])} · BTC ${pct(bt[j])}` });
  legenda('g9', moeda === 'BTC' ? [[lar, 'BTC']] : [[azul, moeda], [lar, 'BTC']]);
  leitura('g9', moeda === 'BTC' ? 'O Bitcoin costuma puxar as outras moedas' : eu[eu.length - 1] > bt[bt.length - 1] ? 'Nas últimas 24h está mais forte que o Bitcoin' : 'Nas últimas 24h está mais fraca que o Bitcoin');
  for (const [id, v] of [['g10', k7], ['g11', k30]]) {
    const med = v.reduce((s, c) => s + c.c, 0) / v.length;
    grafico($(id), v.map(c => c.t), { series: [{ y: v.map(c => c.c), cor: azul }], linhas: [{ v: med }], tip: id + 't', fmt: j => usd(v[j].c) });
    leitura(id, `${pct((atual / v[0].o - 1) * 100)} no período · ${atual > med ? 'acima' : 'abaixo'} da média`);
  }
  const volTxt = vol[n - 1] > media * 1.5 ? 'muita gente negociando: o movimento tem mais peso.' : vol[n - 1] < media * .5 ? 'pouca gente negociando: não dê muito peso ao movimento.' : 'movimento normal de negociação.';
  explicacoes(x, i, a, volTxt);
  const dif = eu[eu.length - 1] - bt[bt.length - 1];
  explicar('g9', 'compara a moeda com o Bitcoin nas últimas 24h.', moeda === 'BTC' ? 'você está vendo o próprio Bitcoin, a referência do mercado.' : dif > 0 ? 'está indo melhor que o Bitcoin.' : 'está indo pior que o Bitcoin.');
  for (const [id, lista, dias] of [['g10', k7, 7], ['g11', k30, 30]]) {
    const sobeu = atual > lista[0].o;
    explicar(id, `o caminho do preço nos últimos ${dias} dias, para não olhar só o dia de hoje.`, sobeu ? `está mais caro que há ${dias} dias.` : `está mais barato que há ${dias} dias: o movimento maior é de queda.`);
  }
  calcular();
}

function calcular() {
  const b = +$('buy').value, p = regra();
  if (!(b > 0)) { $('calc').innerHTML = ''; return; }
  const alvo = b * (1 + p.tgt / 100);
  let h = linha('Vender com ganho em', usd(alvo)) + linha('Ganho líquido', pct(liquido(b, alvo, p.fee) * 100));
  if (p.stop) { const s = b * (1 - p.stop / 100); h += linha('Sair com perda em', usd(s)) + linha('Perda líquida', pct(liquido(b, s, p.fee) * 100)); }
  $('calc').innerHTML = h + linha('Preço para empatar', usd(b * (1 + p.fee / 100) / (1 - p.fee / 100)));
}

async function atualizar() {
  const n = ++pedido, sym = moeda, iv = tempo;
  try {
    const [bruto, k1h, k30, btcB] = await Promise.all([velas(sym, iv, 1000), velasVivas(sym, '1h', 1000), velas(sym, '4h', 180), velas('BTC', iv, 1000)]);
    if (n !== pedido) return;
    dados = { k: fechadas(bruto), k1h, k7: k1h.slice(-168), k30, btc: fechadas(btcB), preco: bruto[bruto.length - 1].c }; desenhar(); window.aoAtualizar?.();
  } catch (e) {
    if (n !== pedido) return;
    $('upd').textContent = `Sem atualização para ${MOEDAS[sym]}: não consegui buscar os preços (${e.message}).`;
    $('status').style.background = 'var(--line)'; $('status').textContent = 'Sem sinal: dados desatualizados'; window.aoAtualizar?.(e);
  }
}

const ler = (c, padrao) => { try { return JSON.parse(localStorage.getItem(c)) ?? padrao; } catch (e) { return padrao; } };
const gravar = (c, v) => { try { localStorage.setItem(c, JSON.stringify(v)); } catch (e) {} };
const VISIVEIS = 5;
let itens = {}, editando = false, verTodas = false, cores = ler('cores', {}), modo = ler('modo', 'minha');
let ordem = ler('ordem', []).filter(s => MOEDAS[s]);
ordem = ordem.concat(Object.keys(MOEDAS).filter(s => !ordem.includes(s)));

const ETIQUETAS = { subida: '▲ POSSÍVEL ALTA', queda: '▼ POSSÍVEL QUEDA', recuo: '⚠ ESTICADA: pode cair', caindo: '⚠ AINDA CAINDO', virada: '↗ TENTANDO VIRAR', neutro: '⏸ sem direção' };
const etiqueta = a => a ? `<span class="tag ${a.chave}">${ETIQUETAS[a.chave]}</span>` : '<span class="tag neutro">—</span>';
function pintarLista() {
  const peso = ['subida', 'virada', 'recuo', 'neutro', 'caindo', 'queda'];
  const p = s => itens[s]?.a ? peso.indexOf(itens[s].a.chave) : 9;
  const seq = modo === 'analise' && !editando ? [...ordem].sort((a, b) => p(a) - p(b)) : ordem;
  $('lista').innerHTML = (verTodas || editando ? seq : seq.slice(0, VISIVEIS)).map((s, i) => {
    const v = itens[s] || {}, cor = cores[s], estilo = cor ? `style="background:${cor}33;border-left:6px solid ${cor}"` : '';
    const nome = `<span><strong>${s}</strong><br><span class="mut">${v.preco ? usd(v.preco) : 'sem dados'}</span></span>`;
    return editando
      ? `<div class="moeda" ${estilo}>${nome}<span class="ctl"><input type="color" data-cor="${s}" value="${cor || '#888888'}" aria-label="Cor de ${s}"><button data-limpa="${s}" aria-label="Tirar cor de ${s}">✕</button><button data-mv="-1" data-s="${s}" ${i ? '' : 'disabled'} aria-label="Subir ${s}">↑</button><button data-mv="1" data-s="${s}" ${i < seq.length - 1 ? '' : 'disabled'} aria-label="Descer ${s}">↓</button><button data-topo="${s}" aria-label="Levar ${s} ao topo">⤒</button></span></div>`
      : `<button class="moeda" data-abrir="${s}" ${estilo}>${nome}${etiqueta(v.a)}</button>`;
  }).join('');
  $('editar').textContent = editando ? '✓ Concluir' : '✎ Ordem e cores';
  $('modo').textContent = modo === 'analise' ? 'Ordenando por sinal' : 'Na minha ordem';
  $('modo').hidden = editando;
  $('maisMoedas').hidden = editando;
  $('maisMoedas').textContent = verTodas ? 'Mostrar menos' : `Mostrar mais ${seq.length - VISIVEIS} moedas`;
}
function mover(s, destino) {
  ordem.splice(ordem.indexOf(s), 1); ordem.splice(destino, 0, s); gravar('ordem', ordem); pintarLista();
}
$('lista').addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b) return;
  const d = b.dataset;
  if (d.abrir) { escolher(d.abrir); $('detalhe').scrollIntoView(); }
  else if (d.mv) mover(d.s, ordem.indexOf(d.s) + +d.mv);
  else if (d.topo) mover(d.topo, 0);
  else if (d.limpa) { delete cores[d.limpa]; gravar('cores', cores); pintarLista(); }
});
$('lista').addEventListener('change', e => {
  const s = e.target.dataset.cor; if (!s) return;
  cores[s] = e.target.value; gravar('cores', cores); pintarLista();
});
$('maisMoedas').onclick = () => { verTodas = !verTodas; pintarLista(); };
$('editar').onclick = () => { editando = !editando; pintarLista(); };
$('modo').onclick = () => { modo = modo === 'analise' ? 'minha' : 'analise'; gravar('modo', modo); pintarLista(); };

async function listar() {
  const iv = tempo, novos = {};
  await Promise.all(Object.keys(MOEDAS).map(async s => {
    try { const [bruto, k1h] = await Promise.all([velasVivas(s, iv, 400), velasVivas(s, '1h', 1000)]), k = fechadas(bruto), x = calc(k, iv); novos[s] = { a: analisar(x, k.length - 1), preco: bruto[bruto.length - 1].c, k1h }; }
    catch (e) { novos[s] = {}; }
  }));
  if (iv !== tempo) return;
  itens = novos;
  $('listaUpd').textContent = `Candles de ${TEMPOS[iv].nome} · ${new Date().toLocaleTimeString('pt-BR')} · toque para ver os gráficos`;
  window.aoListar?.();
  if (!editando) pintarLista(); // não redesenha enquanto a pessoa escolhe cor
}

function escolher(sym) {
  moeda = sym; dados = null;
  $('price').textContent = '—'; $('chg').textContent = ''; $('motivos').innerHTML = ''; $('hist').textContent = ''; $('status').textContent = 'Aguardando dados'; $('status').style.background = 'var(--line)';
  $('upd').textContent = `Carregando ${MOEDAS[sym]}…`; $('bt').textContent = `Toque em Testar para simular ${MOEDAS[sym]}.`;
  try { $('buy').value = localStorage.getItem('buyUSD' + sym) || ''; } catch (e) { $('buy').value = ''; }
  calcular(); window.aoEscolher?.(); atualizar();
}

async function rodarTeste() {
  const sym = moeda, p = regra();
  $('run').disabled = true; $('bt').textContent = 'Buscando 30 dias de preços…';
  try {
    let k = [], fim;
    for (let i = 0; i < 3; i++) { const parte = await velas(sym, '15m', 1000, fim); k = parte.concat(k); if (!parte.length) break; fim = parte[0].t - 1; }
    k = fechadas(k).slice(-(30 * 96 + 95));
    const r = testar(k, p);
    let h = linha('Operações encerradas', r.n) + linha('Com ganho', r.ganhos) + linha('Com perda', r.perdas) + linha('Resultado das encerradas, com taxas', pct(r.total * 100));
    if (r.pendente !== null) h += linha('Compra ainda não vendida', pct(r.pendente * 100)) + linha('Resultado incluindo ela', pct(r.comPendente * 100));
    h += linha('Só comprar no início e segurar', pct(r.segurar * 100));
    $('bt').innerHTML = `<strong>${MOEDAS[sym]}, 30 dias</strong><table>${h}</table><p>Este teste usa só a sua regra (parte de baixo da faixa e candle de alta), não o resumo dos indicadores. Não considera atraso para você agir.</p>`;
  } catch (e) { $('bt').textContent = 'Não consegui buscar o histórico (' + e.message + ').'; }
  $('run').disabled = false;
}

for (const [iv, v] of Object.entries(TEMPOS)) {
  const b = document.createElement('button'); b.textContent = v.nome; b.setAttribute('aria-pressed', iv === tempo);
  b.onclick = () => { tempo = iv; [...$('tabs').children].forEach(y => y.setAttribute('aria-pressed', y === b)); $('listaUpd').textContent = 'Analisando…'; itens = {}; pintarLista(); window.aoListar?.(); escolher(moeda); listar(); };
  $('tabs').appendChild(b);
}
for (const id of ['zone', 'tgt', 'stop', 'fee', 'max', 'buy']) {
  const chave = () => id === 'buy' ? 'buyUSD' + moeda : id;
  try { const v = localStorage.getItem(chave()); if (v !== null) $(id).value = v; } catch (e) {}
  $(id).addEventListener('input', () => { try { localStorage.setItem(chave(), $(id).value); } catch (e) {} calcular(); });
}
$('run').onclick = rodarTeste;
pintarLista(); atualizar(); listar(); calcular();
setInterval(atualizar, 30000); setInterval(listar, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { atualizar(); listar(); } });
