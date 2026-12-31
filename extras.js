// Plano de compra e venda, notícias e ficha de cada moeda. Usa as funções de regra.js e app.js.

// ---------- Contas ----------
// Preço bom de compra: parte de baixo da faixa das últimas 24h (mesma % de "Minha regra"). Se já está abaixo disso, vale o preço de agora.
function precoBom(k, i, zona) {
  let lo = Infinity, hi = -Infinity;
  for (let j = Math.max(0, i - 23); j <= i; j++) { lo = Math.min(lo, k[j].l); hi = Math.max(hi, k[j].h); }
  return { lo, hi, teto: lo + (hi - lo) * zona / 100 };
}
// Preço de venda para sobrar o lucro pedido depois das duas taxas.
const precoVenda = (compra, lucro, taxa) => compra * (1 + lucro / 100) * (1 + taxa / 100) / (1 - taxa / 100);
// No passado: quem comprou no preço bom chegou ao lucro em até `horas`? Usa só dados anteriores para definir o preço bom.
function acerto(k, zona, lucro, taxa, horas) {
  let n = 0, ok = 0, soma = 0;
  for (let i = 24; i + horas < k.length; i++) {
    const { teto } = precoBom(k, i - 1, zona);
    if (k[i].l > teto) continue;
    const e = Math.min(k[i].o, teto), alvo = precoVenda(e, lucro, taxa);
    let bateu = false;
    for (let j = i + 1; j <= i + horas && !bateu; j++) bateu = k[j].h >= alvo;
    n++; if (bateu) ok++; else soma += liquido(e, k[i + horas].c, taxa) * 100;
  }
  return { n, pct: n ? ok / n * 100 : null, resto: n > ok ? soma / (n - ok) : null };
}
// Nota para o ranking: resultado médio em 7 dias de quem comprou no preço bom (ganhos no alvo e perdas de quem não chegou lá).
function avaliar(k, atual, analise, p, lucro) {
  const { teto } = precoBom(k, k.length - 1, p.zone), h = acerto(k, p.zone, lucro, p.fee, 168);
  if (h.n < 20) return null;
  const compra = Math.min(atual, teto), media = h.pct / 100 * lucro + (1 - h.pct / 100) * (h.resto || 0);
  const naFaixa = atual <= teto, caindo = analise.chave === 'queda' || analise.chave === 'caindo';
  // 0: comprar agora; 1: barata, mas caindo; 2: esperar o preço; 3: no passado recente deu prejuízo na média
  const grupo = media <= 0 ? 3 : !naFaixa ? 2 : caindo ? 1 : 0;
  return { compra, venda: precoVenda(compra, lucro, p.fee), falta: (teto / atual - 1) * 100, pct: h.pct, media, grupo, naFaixa, caindo };
}
const ordenar = l => l.sort((a, b) => a.grupo - b.grupo || (a.grupo === 2 ? b.falta - a.falta : b.media - a.media));
if (typeof module !== 'undefined') module.exports = { precoBom, precoVenda, acerto, avaliar, ordenar };

if (typeof document !== 'undefined') (() => {
  const seguro = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');

  // ---------- Comprar e vender ----------
  let lucro = Math.min(10, Math.max(1, Math.round(+ler('lucro', 2)) || 2));
  $('planoMoeda').innerHTML = Object.entries(MOEDAS).map(([s, nome]) => `<option value="${s}">${nome === s ? s : `${nome} (${s})`}</option>`).join('');
  $('planoMoeda').onchange = e => escolher(e.target.value);
  $('lucros').innerHTML = Array.from({ length: 10 }, (_, i) => `<button data-l="${i + 1}">${i + 1}%</button>`).join('');
  $('lucros').onclick = e => { const l = +e.target.dataset.l; if (l) { lucro = l; gravar('lucro', l); plano(); ranking(); } };

  // ---------- Ranking ----------
  function ranking() {
    const p = regra(), l = [];
    for (const s of Object.keys(MOEDAS)) { const v = itens[s]; if (v?.a && v.k1h) { const r = avaliar(v.k1h, v.preco, v.a, p, lucro); if (r) l.push({ s, ...r }); } }
    if (!l.length) { $('rankUpd').textContent = ''; $('ranking').innerHTML = `<p class="mut">${Object.keys(itens).length ? 'Não consegui buscar os preços agora. Tento de novo em 1 minuto.' : 'Comparando as moedas…'}</p>`; return; }
    const top = ordenar(l).slice(0, 5), boas = l.filter(r => r.grupo === 0).length;
    const sinal = r => r.grupo === 0 ? ['bom', '✓ Boa para comprar agora'] : r.grupo === 1 ? ['med', '⚠ Barata, mas ainda caindo'] : r.grupo === 2 ? ['med', `⏳ Espere cair ${pct(-r.falta).replace('+', '')}`] : ['ruim', '✕ Na média, deu prejuízo'];
    $('rankUpd').textContent = `Atualizado às ${new Date().toLocaleTimeString('pt-BR')} · muda a cada minuto`;
    $('ranking').innerHTML = (boas ? '' : `<p class="exp"><b>Nenhuma moeda está boa para comprar agora com lucro de ${lucro}%.</b> Estas são as mais perto do preço bom:</p>`)
      + top.map((r, i) => { const [cor, txt] = sinal(r); return `<button class="rk" data-rk="${r.s}" aria-pressed="${r.s === moeda}"><b>${i + 1}</b><span><strong>${r.s}</strong> <span style="color:var(--mut)">${MOEDAS[r.s] === r.s ? '' : MOEDAS[r.s]}</span><em class="${cor}">${txt}</em>Comprar até ${usd(r.compra)}<br>Vender em ${usd(r.venda)}<span class="mut">Chegou a ${lucro}% em ${Math.round(r.pct)}% dos casos · média ${pct(r.media)}</span></span></button>`; }).join('')
      + '<p class="mut">Ordem: primeiro as que já estão no preço bom, depois as que faltam cair menos. As que deram prejuízo na média em até 7 dias, nos últimos 42 dias, ficam por último. O passado não garante lucro.</p>';
  }
  $('ranking').onclick = e => { const s = e.target.closest('[data-rk]')?.dataset.rk; if (s) { escolher(s); $('planoCard').scrollIntoView({ behavior: 'smooth' }); } };
  window.aoListar = ranking;

  function plano(erro) {
    $('planoMoeda').value = moeda;
    [...$('lucros').children].forEach(b => b.setAttribute('aria-pressed', +b.dataset.l === lucro));
    if (!dados) { $('plano').innerHTML = `<p class="mut">${erro ? 'Não consegui buscar os preços agora. Tento de novo em 30 segundos.' : 'Calculando…'}</p>`; return; }
    const p = regra(), k = dados.k1h, atual = dados.preco, { lo, hi, teto } = precoBom(k, k.length - 1, p.zone);
    const naFaixa = atual <= teto, compra = Math.min(atual, teto), venda = precoVenda(compra, lucro, p.fee);
    const x = calc(dados.k, tempo), a = analisar(x, dados.k.length - 1);
    const caindo = a.chave === 'queda' || a.chave === 'caindo';
    const aviso = naFaixa
      ? (caindo ? ['--warnbg', '⚠️ Preço baixo, mas ainda caindo', 'Está na faixa boa das últimas 24h, só que os indicadores apontam queda. Pode ficar mais barata.'] : ['--goodbg', '✓ O preço de agora está na faixa boa', 'Está na parte de baixo do que a moeda custou nas últimas 24h.'])
      : ['--line', `⏳ Espere cair ${pct((teto / atual - 1) * 100).replace('-', '')}`, `Agora custa ${usd(atual)}, acima da faixa boa das últimas 24h.` + (caindo ? ' Os indicadores apontam queda.' : '')];
    const h = acerto(k, p.zone, lucro, p.fee, 168), dias = Math.round(k.length / 24);
    $('plano').innerHTML = `<div class="duo"><div><span class="mut">Comprar até</span><strong>${usd(compra)}</strong></div><div><span class="mut">Vender em</span><strong>${usd(venda)}</strong></div></div>
      <div class="status" style="background:var(${aviso[0]})">${aviso[1]}<small>${aviso[2]}</small></div>
      <p class="exp">A venda já desconta a taxa de ${p.fee.toLocaleString('pt-BR')}% na compra e na venda, para sobrarem ${lucro}% de lucro.</p>
      <p class="exp">${h.n >= 20 ? `<b>Isso funcionou antes?</b> Nos últimos ${dias} dias, comprando nessa faixa, o lucro de ${lucro}% chegou em até 7 dias em <b>${Math.round(h.pct)}%</b> dos casos.` + (h.resto !== null ? ` Quando não chegou, o resultado médio depois de 7 dias foi ${pct(h.resto)}.` : '') : 'Histórico curto demais para dizer se esse alvo costuma ser atingido.'}</p>
      <p class="mut">Faixa de 24h: ${usd(lo)} a ${usd(hi)}. É uma conta com preços passados, não uma garantia nem recomendação de investimento.${erro ? ' <b>Preços desatualizados: a última busca falhou.</b>' : ''}</p>`;
  }

  // ---------- Notícias ----------
  // O GitHub Actions deste repositório (noticias.py) lê os RSS e publica noticias.json na branch "noticias".
  const NOTICIAS = 'https://raw.githubusercontent.com/adrianoludwig/radar-24h/noticias/noticias.json';
  let jornal = ler('noticias', { t: 0, listas: {} }), jornalTentou = 0, jornalBusca = null;
  // Confere junto com os preços, no máximo uma vez por minuto. Se falhar, mantém as últimas notícias.
  function buscarJornal() {
    if (jornalBusca || Date.now() - jornalTentou < 55000) return jornalBusca;
    jornalTentou = Date.now();
    return jornalBusca = fetch(NOTICIAS, { cache: 'no-cache' }).then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(j => { jornal = j; gravar('noticias', j); }, () => { jornal.falhou = true; }).finally(() => { jornalBusca = null; macro(); noticiasMoeda(); });
  }
  const ha = t => { const m = Math.max(1, Math.round((Date.now() - t) / 60000)); return m < 60 ? `há ${m} min` : m < 1440 ? `há ${Math.round(m / 60)} h` : `há ${Math.round(m / 1440)} d`; };
  const abertas = {};
  function pintarNoticias(id, chave, vazio) {
    const m = { itens: (jornal.listas[chave] || []).filter(n => /^https:\/\//.test(n.link)), t: jornal.t, falhou: jornal.falhou };
    if (!m.t && !m.falhou) return; // primeira busca ainda em andamento
    const max = abertas[id] ? 99 : 5;
    $(id).innerHTML = (m.itens.length ? m.itens.slice(0, max).map(n => `<a class="not" href="${seguro(n.link)}" target="_blank" rel="noopener noreferrer">${seguro(n.titulo)}<span class="mut">${seguro(n.fonte)}${n.t ? ' · ' + ha(n.t) : ''}</span></a>`).join('') : `<p class="mut">${m.falhou ? 'Não consegui buscar as notícias agora. Tento de novo em instantes.' : vazio}</p>`)
      + (m.itens.length > 5 ? `<button class="mais" data-mais="${id}">${abertas[id] ? 'Mostrar menos' : 'Mostrar mais notícias'}</button>` : '');
    $(id + 'Upd').textContent = m.t ? `Atualizadas ${ha(m.t)}` : '';
  }
  let aba = ler('macroAba', 'br') === 'mundo' ? 'mundo' : 'br';
  function macro() {
    [...$('macroAbas').children].forEach(b => b.setAttribute('aria-pressed', b.dataset.aba === aba));
    pintarNoticias('macro', 'macro-' + aba, 'Nenhuma notícia nas últimas 48 horas.');
  }
  $('macroAbas').onclick = e => { const b = e.target.dataset.aba; if (b) { aba = b; gravar('macroAba', b); macro(); } };
  document.addEventListener('click', e => { const id = e.target.dataset?.mais; if (id) { abertas[id] = !abertas[id]; id === 'macro' ? macro() : noticiasMoeda(); } });
  function noticiasMoeda() {
    pintarNoticias('notMoeda', moeda, `Nenhuma notícia sobre ${MOEDAS[moeda]} recente nos veículos acompanhados.`);
  }

  // ---------- Ficha da moeda ----------
  const FICHA = {
    BTC: ['bitcoin', 'A primeira criptomoeda, de 2009. Só vão existir 21 milhões de unidades. Costuma puxar o preço das outras.'],
    ETH: ['ethereum', 'Rede onde rodam contratos e aplicativos. O ether paga as taxas de uso dessa rede.'],
    SUI: ['sui', 'Rede criada por ex-engenheiros da Meta, voltada a transações rápidas e aplicativos.'],
    LINK: ['chainlink', 'Leva dados do mundo real, como preços, para dentro de contratos nas redes de cripto.'],
    PEPE: ['pepe', 'Memecoin inspirada em um personagem da internet. Não tem função própria: o preço depende da empolgação das pessoas e oscila muito.'],
    ZEC: ['zcash', 'Moeda com foco em privacidade: permite esconder valores e endereços das transações.'],
    BNB: ['binancecoin', 'Moeda ligada à corretora Binance e à rede BNB Chain. Dá desconto em taxas.'],
    XRP: ['ripple', 'Usada em transferências internacionais rápidas. É ligada à empresa Ripple.'],
    SOL: ['solana', 'Rede conhecida por transações rápidas e baratas, muito usada para aplicativos e memecoins.'],
    HYPE: ['hyperliquid', 'Moeda da Hyperliquid, corretora descentralizada de contratos futuros.'],
    UNI: ['uniswap', 'Moeda da Uniswap, uma das maiores corretoras descentralizadas. Dá voto nas decisões do projeto.'],
    ONDO: ['ondo-finance', 'Ligada à Ondo Finance, que leva investimentos tradicionais, como títulos do governo dos EUA, para as redes de cripto.'],
    FET: ['fetch-ai', 'Moeda da aliança de projetos de inteligência artificial que nasceu da Fetch.ai. Na corretora aparece como FET.']
  };
  let mercado = null, mercadoT = 0, mercadoTentou = 0;
  const grande = v => 'US$ ' + v.toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
  function pintarFicha() {
    const [id, texto] = FICHA[moeda], c = mercado?.find(m => m.id === id);
    $('fichaTitulo').textContent = `Só sobre ${MOEDAS[moeda]}`;
    $('fichaTexto').textContent = texto;
    if (!c) { $('ficha').innerHTML = linha('Dados de mercado', mercadoTentou ? 'indisponíveis agora' : 'carregando…'); return; }
    const l = [];
    if (c.market_cap_rank) l.push(['Posição entre as criptos', c.market_cap_rank + 'ª maior']);
    if (c.market_cap) l.push(['Valor de mercado', grande(c.market_cap)]);
    if (c.total_volume) l.push(['Negociado em 24h', grande(c.total_volume)]);
    for (const [campo, nome] of [['7d', '7 dias'], ['30d', '30 dias'], ['1y', '1 ano']]) { const v = c[`price_change_percentage_${campo}_in_currency`]; if (v != null) l.push(['Variação em ' + nome, pct(v)]); }
    if (c.ath) l.push(['Maior preço da história', `${usd(c.ath)} (${new Date(c.ath_date).toLocaleDateString('pt-BR')})`], ['Distância desse recorde', pct(c.ath_change_percentage)]);
    if (c.circulating_supply) l.push(['Unidades em circulação', c.circulating_supply.toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 }) + (c.max_supply ? ` de ${c.max_supply.toLocaleString('pt-BR', { notation: 'compact', maximumFractionDigits: 1 })}` : '')]);
    $('ficha').innerHTML = l.map(([a, v]) => linha(a, v)).join('');
  }
  async function buscarMercado() {
    if (Date.now() - mercadoT < 5 * 60000 || Date.now() - mercadoTentou < 60000) return;
    mercadoTentou = Date.now();
    try {
      const r = await fetch('https://api.coingecko.com/api/v3/coins/markets?vs_currency=usd&price_change_percentage=7d,30d,1y&ids=' + Object.values(FICHA).map(f => f[0]).join(','));
      if (!r.ok) throw new Error('HTTP ' + r.status);
      mercado = await r.json(); mercadoT = Date.now();
    } catch (e) { /* mantém os últimos dados */ }
    pintarFicha();
  }

  // ---------- Junto com os preços ----------
  const tudo = () => { buscarJornal(); macro(); noticiasMoeda(); buscarMercado(); };
  window.aoAtualizar = erro => { plano(erro); tudo(); };
  window.aoEscolher = () => { abertas.notMoeda = false; $('notMoeda').innerHTML = '<p class="mut">Buscando…</p>'; $('notMoedaUpd').textContent = ''; plano(); ranking(); pintarFicha(); noticiasMoeda(); };
  for (const id of ['zone', 'fee']) $(id).addEventListener('input', () => { plano(); ranking(); });
  aoEscolher(); tudo();
})();
