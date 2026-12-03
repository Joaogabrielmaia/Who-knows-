#!/usr/bin/env python3
"""
WhoKnows - Radar de Divida de Conhecimento em sistemas legados.

1) Minera o historico do git (deterministico, sem IA): autoria por arquivo, se o
   dono ainda esta ativo, tamanho, complexidade aproximada e truck factor.
2) Calcula um score de risco de conhecimento (0-100) por arquivo.
3) Usa IA (Groq) para escrever um guia de transferencia de conhecimento dos
   arquivos de maior risco. A IA nao participa do score.

Uso:
  python whoknows.py                 abre a interface no navegador
  python whoknows.py <repo> [--top 3]  modo terminal

So usa a biblioteca padrao do Python. Chave da IA em GROQ_API_KEY (arquivo .env).
"""
import argparse
import datetime as dt
import json
import os
import re
import shutil
import stat
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
import uuid
import webbrowser
from collections import defaultdict
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import parse_qs, urlparse

CODE_EXT = {".py", ".js", ".ts", ".jsx", ".tsx", ".java", ".cs", ".php", ".rb",
            ".go", ".c", ".cpp", ".h", ".kt", ".swift", ".vb", ".cbl", ".cob", ".sql"}
BOT_PATTERN = re.compile(r"\[bot\]|dependabot|pre-commit|github-actions", re.I)
DECISION = re.compile(r"\b(if|elif|else if|for|while|case|catch|except|and|or)\b|&&|\|\||\?")

def carregar_env(caminho=".env"):
    """Le o arquivo .env (CHAVE=valor) sem sobrescrever variaveis ja definidas.
    Procura na pasta atual e na pasta do script."""
    for base in (os.getcwd(), os.path.dirname(os.path.abspath(__file__))):
        arq = os.path.join(base, caminho)
        if not os.path.isfile(arq):
            continue
        with open(arq, encoding="utf-8") as f:
            for linha in f:
                linha = linha.strip()
                if not linha or linha.startswith("#") or "=" not in linha:
                    continue
                k, v = linha.split("=", 1)
                os.environ.setdefault(k.strip(), v.strip().strip("\"'"))
        return


carregar_env()

GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
GROQ_MODEL = os.environ.get("GROQ_MODEL", "openai/gpt-oss-120b")

# Pesos do score (0-1). Ficam visiveis no relatorio para serem discutidos.
PESOS = {"concentracao": 0.40, "dono_inativo": 0.30, "complexidade": 0.20, "tamanho": 0.10}
DIAS_INATIVO = 365  # dono sem commits no repo ha mais de 1 ano = inativo


# ----------------------------------------------------------------- git
def git(repo, *args):
    out = subprocess.run(["git", "-C", repo, *args], capture_output=True,
                         text=True, encoding="utf-8", errors="replace")
    if out.returncode != 0:
        sys.exit(f"Erro no git: {out.stderr.strip()}")
    return out.stdout


def unificar_identidades(repo):
    """A mesma pessoa pode aparecer com nomes diferentes (ex.: 'Hugo' e
    'Hugo van Kemenade'). Junta nomes que compartilham o mesmo e-mail e
    escolhe o nome mais usado como nome canonico."""
    pai = {}

    def achar(x):
        pai.setdefault(x, x)
        while pai[x] != x:
            pai[x] = pai[pai[x]]
            x = pai[x]
        return x

    contagem = defaultdict(int)
    for linha in git(repo, "log", "--use-mailmap", "--format=%aN|%aE").splitlines():
        nome, email = linha.split("|", 1)
        contagem[nome] += 1
        pai[achar("n:" + nome)] = achar("e:" + email.lower())
    grupos = defaultdict(list)
    for nome in contagem:
        grupos[achar("n:" + nome)].append(nome)
    canon = {}
    for nomes in grupos.values():
        principal = max(nomes, key=lambda n: contagem[n])
        for n in nomes:
            canon[n] = principal
    return canon


def separar_renomeacao(caminho):
    """'src/{a => b}/x.py' -> ('src/a/x.py', 'src/b/x.py');  'a.py => b.py' -> ('a.py','b.py')"""
    m = re.match(r"(.*)\{(.*) => (.*)\}(.*)", caminho)
    if m:
        pre, a, b, pos = m.groups()
        limpar = lambda x: re.sub(r"/+", "/", x).lstrip("/")
        return limpar(pre + a + pos), limpar(pre + b + pos)
    a, b = caminho.split(" => ", 1)
    return a, b


def minerar_historico(repo, ignorar):
    """Retorna contribuicoes por arquivo e ultima atividade de cada autor."""
    canon = unificar_identidades(repo)
    log = git(repo, "log", "--no-merges", "--numstat", "--use-mailmap",
              "--format=@@%aN|%aI|%s")
    por_arquivo = defaultdict(lambda: defaultdict(int))   # arquivo -> autor -> linhas
    commits_arquivo = defaultdict(list)                   # arquivo -> [(data, autor, msg)]
    ultima_atividade = {}                                 # autor -> data
    renomes = {}                                          # nome antigo -> nome atual
    autor = data = msg = None
    for linha in log.splitlines():
        if linha.startswith("@@"):
            autor, iso, msg = linha[2:].split("|", 2)
            autor = canon.get(autor, autor)
            data = dt.datetime.fromisoformat(iso)
            if BOT_PATTERN.search(autor):
                autor = None
                continue
            if autor not in ultima_atividade or data > ultima_atividade[autor]:
                ultima_atividade[autor] = data
        elif linha.strip() and autor:
            partes = linha.split("\t")
            if len(partes) != 3 or partes[0] == "-":
                continue
            arq = partes[2]
            if " => " in arq:  # renomeacao/movimentacao de arquivo
                antigo, novo = separar_renomeacao(arq)
                # log vem do mais novo para o mais antigo: o nome antigo
                # passa a apontar para o nome atual do arquivo
                renomes[antigo] = renomes.get(novo, novo)
                arq = novo
            arq = renomes.get(arq, arq)
            if ignorar and re.search(ignorar, arq):
                continue
            por_arquivo[arq][autor] += int(partes[0]) + int(partes[1])
            commits_arquivo[arq].append((data, autor, msg))
    return por_arquivo, commits_arquivo, ultima_atividade


def complexidade_aprox(texto):
    """Contagem de pontos de decisao (aproximacao da complexidade ciclomatica,
    independente de linguagem)."""
    sem_coment = re.sub(r"#.*|//.*", "", texto)
    return len(DECISION.findall(sem_coment)) + 1


# ------------------------------------------------------------ analise
def analisar(repo, ignorar, min_linhas=10):
    por_arquivo, commits_arquivo, ultima_atividade = minerar_historico(repo, ignorar)
    atuais = set(git(repo, "ls-files").splitlines())
    hoje = max(ultima_atividade.values())  # "hoje" = ultimo commit do repo
    ativos = {a for a, d in ultima_atividade.items() if (hoje - d).days <= DIAS_INATIVO}

    arquivos = []
    for arq, autores in por_arquivo.items():
        if arq not in atuais or os.path.splitext(arq)[1] not in CODE_EXT:
            continue
        caminho = os.path.join(repo, arq)
        try:
            texto = open(caminho, encoding="utf-8", errors="replace").read()
        except OSError:
            continue
        if texto.count("\n") + 1 < min_linhas:
            continue  # arquivos triviais nao representam risco relevante
        total = sum(autores.values()) or 1
        ranking = sorted(autores.items(), key=lambda x: -x[1])
        dono, linhas_dono = ranking[0]
        # quantos autores sao necessarios para cobrir 50% do conhecimento
        acum, bus = 0, 0
        for _, l in ranking:
            acum += l
            bus += 1
            if acum >= total / 2:
                break
        # parcela do conhecimento que esta com pessoas inativas
        parcela_inativa = sum(l for a, l in autores.items() if a not in ativos) / total
        arquivos.append({
            "arquivo": arq,
            "loc": texto.count("\n") + 1,
            "complexidade": complexidade_aprox(texto),
            "dono": dono,
            "concentracao": linhas_dono / total,
            "dono_ativo": dono in ativos,
            "dono_ultimo_commit": ultima_atividade[dono].date().isoformat(),
            "parcela_inativa": parcela_inativa,
            "bus_factor": bus,
            "autores": [(a, round(l / total * 100, 1)) for a, l in ranking[:5] if l / total >= 0.01],
            "n_autores": len(autores),
            "commits": sorted(commits_arquivo[arq], reverse=True),
            "texto": texto,
        })
    if not arquivos:
        sys.exit("Nenhum arquivo de codigo encontrado no historico.")

    max_loc = max(a["loc"] for a in arquivos)
    max_cx = max(a["complexidade"] for a in arquivos)
    for a in arquivos:
        a["score"] = round(100 * (
            PESOS["concentracao"] * a["concentracao"]
            + PESOS["dono_inativo"] * a["parcela_inativa"]
            + PESOS["complexidade"] * a["complexidade"] / max_cx
            + PESOS["tamanho"] * a["loc"] / max_loc), 1)
        a["nivel"] = "ALTO" if a["score"] >= 60 else "MEDIO" if a["score"] >= 40 else "BAIXO"
    arquivos.sort(key=lambda a: -a["score"])

    return {
        "repo": os.path.basename(os.path.abspath(repo)),
        "data_ref": hoje.date().isoformat(),
        "arquivos": arquivos,
        "truck_factor": truck_factor(arquivos),
        "autores_total": len(ultima_atividade),
        "autores_ativos": len(ativos),
        "pct_dono_inativo": round(100 * sum(not a["dono_ativo"] for a in arquivos) / len(arquivos)),
    }


def truck_factor(arquivos):
    """Algoritmo guloso (inspirado em Avelino et al., 2016): remove os principais
    autores um a um ate que mais de 50% dos arquivos fiquem 'orfaos'
    (sem nenhum autor restante com >= 20% de autoria)."""
    autoria = {a["arquivo"]: dict(a["autores"]) for a in arquivos}
    cobertura = defaultdict(int)
    for donos in autoria.values():
        for autor, pct in donos.items():
            if pct >= 20:
                cobertura[autor] += 1
    removidos = []
    for autor, _ in sorted(cobertura.items(), key=lambda x: -x[1]):
        removidos.append(autor)
        orfaos = sum(1 for d in autoria.values()
                     if not any(p >= 20 and a not in removidos for a, p in d.items()))
        if orfaos > len(autoria) / 2:
            return len(removidos), removidos
    return len(removidos), removidos


# ------------------------------------------------------------------ IA
PROMPT_SISTEMA = """Você é um engenheiro de software sênior ajudando um time a reduzir
DÍVIDA DE CONHECIMENTO em um sistema legado. O conhecimento sobre o arquivo abaixo
está concentrado em poucas pessoas (algumas já saíram do projeto). Escreva um guia de
transferência de conhecimento em português do Brasil para alguém que nunca viu este código.

Formato: Markdown válido, começando direto na primeira seção, sem título, sem introdução
e sem linhas horizontais. Use EXATAMENTE estas cinco seções de nível 2, nesta ordem:

## Propósito
De 2 a 4 frases: o que o arquivo faz e por que ele existe.

## Como funciona
Uma lista numerada com o fluxo principal. Depois, uma tabela com as funções e classes
principais, com as colunas: Nome, O que faz.

## Pontos de atenção
Uma tabela com as colunas: Onde, Problema, Por que importa. Cite funções reais do código.

## Perguntas para o especialista
Uma lista numerada de 3 a 5 perguntas que só quem escreveu o código saberia responder.

## Testes sugeridos antes de alterar
Uma lista numerada de testes de caracterização (que protegem o comportamento atual).
Cada item diz, em uma frase, o que o teste protege.

Regras:
- Tabelas em Markdown válido: uma linha por registro, SEM linhas em branco entre as linhas
  da tabela, com a linha separadora (| --- | --- |).
- Nomes de funções, classes, variáveis e trechos de código sempre entre crases.
- Sem emojis.
- Use só o que está no código e no histórico fornecidos. Quando for suposição, escreva
  (hipótese). Não invente funções.
- Se o código vier truncado, não comente a parte cortada."""

SECOES_GUIA = ("Propósito", "Como funciona", "Pontos de atenção",
               "Perguntas para o especialista", "Testes sugeridos antes de alterar")


def chamar_groq(arq, chave, log=print):
    """Gera o guia de um arquivo. Levanta RuntimeError se a IA falhar."""
    msgs_commit = "\n".join(f"- {d.date()} {a}: {m}" for d, a, m in arq["commits"][:15])
    codigo = arq["texto"]
    if len(codigo) > 14000:
        codigo = codigo[:14000] + "\n# ... (arquivo truncado para caber no contexto)"
    usuario = (f"Arquivo: {arq['arquivo']}\n"
               f"Métricas: {arq['loc']} linhas, complexidade aprox. {arq['complexidade']}, "
               f"dono principal {arq['dono']} ({arq['concentracao']:.0%} da autoria, "
               f"{'ativo' if arq['dono_ativo'] else 'INATIVO desde ' + arq['dono_ultimo_commit']}).\n\n"
               f"Últimos commits:\n{msgs_commit}\n\nCódigo:\n```\n{codigo}\n```")
    pedido = {
        "model": GROQ_MODEL,
        "temperature": 0.2,
        "messages": [{"role": "system", "content": PROMPT_SISTEMA},
                     {"role": "user", "content": usuario}],
    }
    if GROQ_MODEL.startswith("openai/gpt-oss"):
        pedido["reasoning_effort"] = "low"        # menos tokens gastos "pensando"
        pedido["max_completion_tokens"] = 8000    # evita guia cortado no meio
    req = urllib.request.Request(GROQ_URL, data=json.dumps(pedido).encode(), headers={
        "Authorization": f"Bearer {chave}", "Content-Type": "application/json",
        "User-Agent": "whoknows/1.0"})
    for tentativa in range(3):
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                escolha = json.load(r)["choices"][0]
        except urllib.error.HTTPError as e:
            detalhe = e.read().decode()
            if e.code == 429 and tentativa < 2:  # limite do plano gratis: espera e tenta de novo
                m = re.search(r"try again in (?:(\d+)m)?([\d.]+)s", detalhe)
                espera = (int(m.group(1) or 0) * 60 + float(m.group(2)) + 2) if m else 30
                log(f"Limite da API (plano grátis), esperando {espera:.0f}s ...")
                time.sleep(min(espera, 90))
                continue
            raise RuntimeError(f"A IA respondeu com erro HTTP {e.code}: {detalhe[:200]}")
        except Exception as e:  # rede, timeout...
            raise RuntimeError(f"Falha ao chamar a IA: {e}")
        if escolha.get("finish_reason") == "length":
            raise RuntimeError("A resposta da IA foi cortada (muito longa). Tente de novo.")
        texto = (escolha["message"].get("content") or "").strip()
        if not texto:
            raise RuntimeError("A IA devolveu uma resposta vazia.")
        return texto
    raise RuntimeError("Limite da API excedido. Aguarde um minuto e tente de novo.")


# ------------------------------------------------------------ interface web
# Servidor local (so biblioteca padrao). A tela (HTML, CSS e JS) fica na pasta web/
# e cada analise concluida e salva em analises/<id>.json (nada disso vai pro git).
PASTA = os.path.dirname(os.path.abspath(__file__))
PASTA_WEB = os.path.join(PASTA, "web")
TIPOS = {".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
         ".js": "text/javascript; charset=utf-8"}
PASTA_DADOS = os.path.join(PASTA, "analises")
URL_REPO = re.compile(r"^https://(github\.com|gitlab\.com)/[\w.-]+/[\w.-]+?(\.git)?/?$")
IGNORAR_PADRAO = r"(^|/)(docs?|examples?)/|setup\.py$"
ID_VALIDO = re.compile(r"^[0-9a-f]{12}$")
JOBS = {}  # id -> estado da analise em andamento
TRAVA = threading.Lock()
CAMPOS = ("arquivo", "loc", "complexidade", "dono", "concentracao", "dono_ativo",
          "dono_ultimo_commit", "parcela_inativa", "bus_factor", "autores", "n_autores",
          "score", "nivel")


def _rm_forcado(func, path, _exc):
    os.chmod(path, stat.S_IWRITE)  # no Windows, arquivos do .git sao somente leitura
    func(path)


def salvar_analise(dados):
    with TRAVA:
        os.makedirs(PASTA_DADOS, exist_ok=True)
        destino = os.path.join(PASTA_DADOS, dados["id"] + ".json")
        with open(destino, "w", encoding="utf-8") as f:
            json.dump(dados, f, ensure_ascii=False)


def carregar_analise(aid):
    if not ID_VALIDO.match(aid or ""):
        return None
    try:
        with open(os.path.join(PASTA_DADOS, aid + ".json"), encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return None


def listar_analises():
    itens = []
    if os.path.isdir(PASTA_DADOS):
        for nome in os.listdir(PASTA_DADOS):
            d = carregar_analise(nome[:-5]) if nome.endswith(".json") else None
            if d:
                itens.append({"id": d["id"], "repo": d["repo"], "origem": d["origem"],
                              "criado_em": d["criado_em"], "arquivos": len(d["arquivos"]),
                              "guias": len(d["guias"])})
    return sorted(itens, key=lambda x: x["criado_em"], reverse=True)[:8]


def empacotar(aid, r, origem, guias):
    """Dados que a tela precisa (e que bastam para gerar mais guias depois)."""
    arquivos = []
    for a in r["arquivos"]:
        item = {k: a[k] for k in CAMPOS}
        item["texto"] = a["texto"][:15000]
        item["commits"] = [[d.isoformat(), au, m] for d, au, m in a["commits"][:15]]
        arquivos.append(item)
    return {"id": aid, "repo": r["repo"], "origem": origem, "data_ref": r["data_ref"],
            "criado_em": dt.datetime.now().isoformat(timespec="seconds"), "modelo": GROQ_MODEL,
            "truck_factor": [r["truck_factor"][0], r["truck_factor"][1]],
            "autores_total": r["autores_total"], "autores_ativos": r["autores_ativos"],
            "pct_dono_inativo": r["pct_dono_inativo"], "pesos": PESOS,
            "dias_inativo": DIAS_INATIVO, "arquivos": arquivos, "guias": guias}


def rodar_job(aid, job, entrada, top, chave):
    log = job["log"].append
    tmp = None
    try:
        job["etapa"] = 0
        if URL_REPO.match(entrada):
            tmp = tempfile.mkdtemp(prefix="whoknows_")
            log(f"Clonando {entrada} (histórico completo) ...")
            out = subprocess.run(["git", "clone", "--quiet", entrada, tmp],
                                 capture_output=True, text=True, encoding="utf-8", errors="replace")
            if out.returncode != 0:
                raise RuntimeError("Não consegui clonar: " + out.stderr.strip()[:200])
            repo = tmp
        elif os.path.isdir(os.path.join(entrada, ".git")):
            log(f"Abrindo o repositório local {entrada}")
            repo = entrada
        else:
            raise RuntimeError("Informe a URL https de um repositório do GitHub/GitLab "
                               "ou o caminho de uma pasta que tenha um repositório git.")

        job["etapa"] = 1
        log("Lendo o histórico do git: autoria, donos ativos e inativos, complexidade ...")
        r = analisar(repo, IGNORAR_PADRAO, 10)
        if tmp:
            r["repo"] = entrada.rstrip("/").removesuffix(".git").split("/")[-1]
        tf, quem = r["truck_factor"]
        log(f"{len(r['arquivos'])} arquivos analisados. Truck factor = {tf} ({', '.join(quem)})")

        job["etapa"] = 2
        guias = {}
        alvo = r["arquivos"][:top]
        job["guia_n"] = len(alvo)
        for i, a in enumerate(alvo, 1):
            job["guia_i"] = i
            log(f"IA ({GROQ_MODEL}) escrevendo o guia {i}/{len(alvo)}: {a['arquivo']}")
            try:
                guias[a["arquivo"]] = chamar_groq(a, chave, log)
            except RuntimeError as e:  # um guia que falha nao derruba a analise
                log(f"Não consegui gerar o guia de {a['arquivo']}: {e}")
        salvar_analise(empacotar(aid, r, entrada, guias))
        log("Pronto.")
        job["estado"] = "ok"
    except SystemExit as e:  # analisar()/git() usam sys.exit para erros
        job["estado"], job["erro"] = "erro", str(e)
    except Exception as e:
        job["estado"], job["erro"] = "erro", str(e)
    finally:
        if tmp:
            shutil.rmtree(tmp, onerror=_rm_forcado)


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *a):  # silencia o log de cada requisicao
        pass

    def _enviar(self, corpo, tipo="text/html; charset=utf-8"):
        dados = corpo if isinstance(corpo, bytes) else corpo.encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Length", str(len(dados)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(dados)

    def _json(self, obj):
        self._enviar(json.dumps(obj, ensure_ascii=False), "application/json; charset=utf-8")

    def _estatico(self, caminho):
        """Serve os arquivos da pasta web/ (e nada fora dela)."""
        rel = "index.html" if caminho == "/" else caminho.lstrip("/")
        alvo = os.path.realpath(os.path.join(PASTA_WEB, rel))
        ext = os.path.splitext(alvo)[1]
        if not alvo.startswith(os.path.realpath(PASTA_WEB) + os.sep) or ext not in TIPOS                 or not os.path.isfile(alvo):
            return self.send_error(404)
        with open(alvo, "rb") as f:
            self._enviar(f.read(), TIPOS[ext])

    def do_GET(self):
        u = urlparse(self.path)
        aid = parse_qs(u.query).get("id", [""])[0]
        if not u.path.startswith("/api/"):
            return self._estatico(u.path)
        if u.path == "/api/config":
            self._json({"modelo": GROQ_MODEL, "tem_chave": bool(os.environ.get("GROQ_API_KEY"))})
        elif u.path == "/api/recentes":
            self._json(listar_analises())
        elif u.path == "/api/status" and aid in JOBS:
            j = JOBS[aid]
            self._json({k: j.get(k) for k in ("estado", "log", "erro", "etapa", "guia_i", "guia_n")})
        elif u.path == "/api/analise":
            d = carregar_analise(aid)
            if not d:
                return self.send_error(404)
            for a in d["arquivos"]:  # a tela nao precisa do codigo-fonte
                a.pop("texto", None)
            self._json(d)
        else:
            self.send_error(404)

    def do_POST(self):
        try:
            d = json.loads(self.rfile.read(int(self.headers.get("Content-Length", 0))))
        except (ValueError, TypeError):
            return self.send_error(400)
        chave = os.environ.get("GROQ_API_KEY")
        if self.path == "/api/analisar":
            if not chave:
                return self._json({"erro": "Chave da Groq não encontrada. Preencha GROQ_API_KEY no arquivo .env e reinicie."})
            try:
                top = max(1, min(int(d.get("top", 3)), 5))
            except (ValueError, TypeError):
                top = 3
            aid = uuid.uuid4().hex[:12]
            JOBS[aid] = {"estado": "rodando", "log": [], "etapa": 0}
            threading.Thread(target=rodar_job, daemon=True,
                             args=(aid, JOBS[aid], str(d.get("repo", "")).strip(), top, chave)).start()
            self._json({"id": aid})
        elif self.path == "/api/guia":  # gera o guia de um arquivo que ainda nao tem
            dados = carregar_analise(d.get("id"))
            alvo = next((a for a in (dados or {}).get("arquivos", []) if a["arquivo"] == d.get("arquivo")), None)
            if not alvo or not chave:
                return self._json({"erro": "Análise ou arquivo não encontrado (ou sem chave da Groq)."})
            arq = dict(alvo)
            arq["commits"] = [(dt.datetime.fromisoformat(c[0]), c[1], c[2]) for c in alvo["commits"]]
            try:
                dados["guias"][alvo["arquivo"]] = chamar_groq(arq, chave)
            except RuntimeError as e:
                return self._json({"erro": str(e)})
            salvar_analise(dados)
            self._json({"guia": dados["guias"][alvo["arquivo"]]})
        else:
            self.send_error(404)


def servir(porta):
    srv = ThreadingHTTPServer(("127.0.0.1", porta), Handler)  # so a propria maquina acessa
    url = f"http://127.0.0.1:{porta}"
    print(f"WhoKnows rodando em {url}  (Ctrl+C para parar)")
    threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    try:
        srv.serve_forever()
    except KeyboardInterrupt:
        print("\nEncerrado.")


# ------------------------------------------------------------------ main
def main():
    p = argparse.ArgumentParser(
        description="WhoKnows: radar de dívida de conhecimento. Sem argumentos, abre a interface no navegador.")
    p.add_argument("repo", nargs="?", help="caminho de um repositório git (modo terminal)")
    p.add_argument("--porta", type=int, default=8000, help="porta da interface web")
    p.add_argument("--top", type=int, default=3, help="quantos arquivos recebem guia de IA (modo terminal)")
    p.add_argument("--ignorar", default=IGNORAR_PADRAO, help="regex de caminhos a ignorar")
    p.add_argument("--min-linhas", type=int, default=10, help="ignora arquivos menores que isso")
    args = p.parse_args()
    if not args.repo:
        return servir(args.porta)

    chave = os.environ.get("GROQ_API_KEY")
    if not chave:
        sys.exit("GROQ_API_KEY não definida. Preencha o arquivo .env (veja .env.example).")
    print(f"[1/2] Minerando o histórico git de {args.repo} ...")
    r = analisar(args.repo, args.ignorar, args.min_linhas)
    tf, quem = r["truck_factor"]
    print(f"      {len(r['arquivos'])} arquivos | truck factor = {tf} ({', '.join(quem)})\n")
    for a in r["arquivos"][:8]:
        status = "ativo" if a["dono_ativo"] else "INATIVO"
        print(f"   {a['score']:5.1f} [{a['nivel']:5}] {a['arquivo']:<40} dono={a['dono']} "
              f"({a['concentracao']:.0%}, {status})")
    print(f"\n[2/2] Guias de IA ({GROQ_MODEL}) para os {args.top} primeiros ...")
    for a in r["arquivos"][:args.top]:
        print(f"\n===== {a['arquivo']} =====")
        try:
            print(chamar_groq(a, chave))
        except RuntimeError as e:
            print(f"(falhou: {e})")


if __name__ == "__main__":
    main()
