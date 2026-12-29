"""Lê RSS de veículos confiáveis e bancos centrais e grava noticias.json. Uso: noticias.py anterior.json saida.json"""
import json, re, sys, time, urllib.parse, urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from email.utils import parsedate_to_datetime

BR_ECO = 'valor.globo.com reuters.com infomoney.com.br cnnbrasil.com.br g1.globo.com folha.uol.com.br estadao.com.br agenciabrasil.ebc.com.br bcb.gov.br'
EN_ECO = 'reuters.com bloomberg.com ft.com wsj.com cnbc.com apnews.com bbc.com imf.org'
BR_CRI = 'infomoney.com.br valor.globo.com exame.com cnnbrasil.com.br br.cointelegraph.com portaldobitcoin.uol.com.br livecoins.com.br moneytimes.com.br'
EN_CRI = 'coindesk.com reuters.com bloomberg.com cnbc.com theblock.co decrypt.co cointelegraph.com forbes.com'
EXTRA = 'blockworks.co dlnews.com investing.com beincrypto.com criptofacil.com uol.com.br'
CONFIAVEIS = tuple(' '.join([BR_ECO, EN_ECO, BR_CRI, EN_CRI, EXTRA]).split())
CRI = ' (cripto OR crypto OR blockchain)'
NAO_NOTICIA = re.compile(r'stock price|price today|latest news|converter|market cap|most traded|what price will|to usd|cotação hoje|como comprar|how to buy|___|price on \w+ \d|prices$', re.I)
# busca no Google Notícias e palavras que o título precisa ter
MOEDAS = {
    'BTC': ('"Bitcoin"', r'bitcoin(?! cash)|\bBTC\b'), 'ETH': ('"Ethereum"', r'ethereum|\bether\b|\bETH\b'), 'SUI': ('("Sui Network" OR "SUI token" OR "SUI price" OR "Mysten Labs" OR "Sui blockchain")', r'\bSui\b|\bSUI\b'),
    'LINK': ('"Chainlink"', r'chainlink'), 'PEPE': ('"Pepe"' + CRI, r'\bpepe\b'), 'ZEC': ('"Zcash"', r'zcash|\bZEC\b'), 'BNB': ('("BNB Chain" OR "Binance Coin" OR "BNB price" OR "preço do BNB" OR "BNB" Binance)', r'binance coin|(?=.*\bBNB\b)(?=.*(binance|chain|cripto|crypto|token|preço|price|\betf\b|bitcoin|\bBTC\b|solana|yzi))'),
    'XRP': ('"XRP"', r'\bXRP\b|\bripple\b'), 'SOL': ('"Solana"', r'solana'), 'TRX': ('("TRON" OR "TRX")' + CRI, r'\btron\b|\bTRX\b'),
    'HYPE': ('"Hyperliquid"', r'hyperliquid'), 'DOGE': ('"Dogecoin"', r'dogecoin|\bDOGE\b'), 'ADA': ('"Cardano"', r'cardano'),
    'XLM': ('("Stellar Lumens" OR "XLM" OR "Stellar blockchain" OR "Stellar network")', r'\bXLM\b|\bstellar\b'), 'BCH': ('"Bitcoin Cash"', r'bitcoin cash|\bBCH\b'), 'LTC': ('"Litecoin"', r'litecoin|\bLTC\b'),
    'NEAR': ('"NEAR Protocol"', r'near protocol|\bNEAR\b'), 'AVAX': ('("AVAX" OR "Avalanche")' + CRI, r'\bAVAX\b|avalanche'), 'UNI': ('"Uniswap"', r'uniswap'),
}
SIGLA = {'NEAR', 'SUI'}  # palavras comuns em outros sentidos: diferencia maiúsculas

GRANDES = {'BTC', 'ETH', 'SOL', 'XRP'}  # têm notícia todo dia: 7 dias bastam; as outras usam 30
dias = lambda k: 2 if k.startswith('macro') else 7 if k in GRANDES else 30

def google(busca, sites, prazo, ingles):
    q = busca + (f" ({' OR '.join('site:' + s for s in sites.split())})" if sites else '') + f' when:{prazo}'
    return 'https://news.google.com/rss/search?' + urllib.parse.urlencode({'q': q, **({'hl': 'en-US', 'gl': 'US', 'ceid': 'US:en'} if ingles else {'hl': 'pt-BR', 'gl': 'BR', 'ceid': 'BR:pt-419'})})

def ler(url, fonte=None):
    for tentativa in range(2):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; RSS reader)'}), timeout=20) as r:
                raiz = ET.fromstring(r.read(3_000_000))
            break
        except Exception as e:
            erro = e; time.sleep(3)
    else:
        print('falhou:', fonte or urllib.parse.unquote_plus(url)[:110], erro); return None
    itens = []
    for i in raiz.iter('item'):
        titulo, link, quando = [(i.findtext(c) or '').strip() for c in ('title', 'link', 'pubDate')]
        origem = i.find('source')
        nome = fonte or (i.findtext('source') or '').strip()
        site = urllib.parse.urlparse(origem.get('url', '') if origem is not None else '').hostname or ''
        if not fonte and not any(site == c or site.endswith('.' + c) for c in CONFIAVEIS): continue
        if NAO_NOTICIA.search(titulo): continue
        if not fonte and nome and titulo.endswith(' - ' + nome): titulo = titulo[:-len(nome) - 3]
        try: t = int(parsedate_to_datetime(quando).timestamp() * 1000)
        except Exception: continue
        if titulo and link.startswith('https://'): itens.append({'titulo': titulo, 'fonte': nome, 'link': link, 't': t})
    return itens

def juntar(listas, dias, maximo=15, palavra=None):
    vistos, saida, limite = set(), [], (time.time() - dias * 86400) * 1000
    for n in sorted((n for l in listas if l for n in l), key=lambda n: -n['t']):
        chave = re.sub(r'\W+', '', n['titulo'].lower())[:60]
        if n['t'] < limite or n['t'] > time.time() * 1000 + 3600000 or chave in vistos or (palavra and not palavra.search(n['titulo'])): continue
        vistos.add(chave); saida.append(n)
    return saida[:maximo]

def main(anterior, destino):
    try: antes = json.load(open(anterior, encoding='utf8'))
    except Exception: antes = {}
    fontes = {
        'macro-br': [google('(Copom OR Selic OR inflação OR juros OR "Banco Central" OR "Federal Reserve" OR PIB OR dólar)', BR_ECO, '2d', False)],
        'macro-mundo': [google('("Federal Reserve" OR ECB OR inflation OR "interest rates" OR "jobs report" OR GDP OR tariffs)', EN_ECO, '2d', True),
                        ('https://www.federalreserve.gov/feeds/press_monetary.xml', 'Federal Reserve'), ('https://www.ecb.europa.eu/rss/press.html', 'Banco Central Europeu'),
                        ('https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=20910258', 'CNBC')],
    }
    for s, (busca, _) in MOEDAS.items(): fontes[s] = [google(busca, BR_CRI, f'{dias(s)}d', False), google(busca, EN_CRI, f'{dias(s)}d', True)]
    for s, (busca, _) in MOEDAS.items():  # moedas menores: busca aberta, filtrada depois por CONFIAVEIS
        if s not in GRANDES: fontes[s] += [google(busca, '', '30d', False), google(busca, '', '30d', True)]
    tarefas = [(k, *(f if isinstance(f, tuple) else (f, None))) for k, l in fontes.items() for f in l]
    with ThreadPoolExecutor(4) as p: lidos = list(p.map(lambda x: ler(x[1], x[2]), tarefas))
    saida, falhas = {}, 0
    for k in fontes:
        listas = [r for (c, *_), r in zip(tarefas, lidos) if c == k]
        falhas += sum(l is None for l in listas)
        if any(l is None for l in listas): listas.append(antes.get('listas', {}).get(k, []))  # fonte fora do ar: mantém o que já tinha
        palavra = MOEDAS.get(k) and re.compile(MOEDAS[k][1], 0 if k in SIGLA else re.I)
        saida[k] = juntar(listas, dias(k), palavra=palavra)
    print({k: len(v) for k, v in saida.items()}, 'falhas:', falhas, 'de', len(tarefas))
    if falhas == len(tarefas): sys.exit('nenhuma fonte respondeu')
    json.dump({'t': int(time.time() * 1000), 'listas': saida}, open(destino, 'w', encoding='utf8'), ensure_ascii=False)

if __name__ == '__main__': main(*sys.argv[1:3])
