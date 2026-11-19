#!/usr/bin/env python3
"""E2E da #191 (anexos com arquivo no storage S3), contra o docker compose real.

Ambiente: `docker compose -p mdca-pr243 up -d db storage auth-service management-service financial-service`
(financial-service com ATTACHMENT_CLEANUP_INTERVAL=5s), semente do management aplicada.
Usa só a biblioteca padrão; o banco é consultado via `docker exec postgres_db psql`.
Saída: resultados.json ao lado do script e o log no stdout.
"""
import json, os, subprocess, sys, time, uuid, urllib.request, urllib.error, urllib.parse

API = os.environ.get("API", "http://localhost:8080/api/v1")
AUTH = os.environ.get("AUTH", "http://localhost:8082/api/v1")
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "resultados.json")

PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n" + os.urandom(64)
PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
TXT = b"isto nao e um pdf, so texto\n" * 4


def http(method, url, body=None, headers=None):
    req = urllib.request.Request(url, data=body, method=method, headers=headers or {})
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, dict(r.headers), r.read()
    except urllib.error.HTTPError as e:
        return e.code, dict(e.headers), e.read()


def sql(q):
    out = subprocess.run(
        ["docker", "exec", "postgres_db", "psql", "-U", "user", "-d", "mydb", "-tAc", q],
        capture_output=True, text=True, check=True)
    return out.stdout.strip()


def multipart(filename, data, ctype="application/octet-stream", field="file"):
    b = "----e2e" + uuid.uuid4().hex
    body = (f"--{b}\r\nContent-Disposition: form-data; name=\"{field}\"; filename=\"{filename}\"\r\n"
            f"Content-Type: {ctype}\r\n\r\n").encode() + data + f"\r\n--{b}--\r\n".encode()
    return body, f"multipart/form-data; boundary={b}"


results = []


def scenario(cid, title):
    def wrap(fn):
        print(f"\n=== {cid} — {title}")
        try:
            detail = fn() or ""
            results.append({"id": cid, "title": title, "ok": True, "detail": detail})
            print(f"    OK  {detail}")
        except AssertionError as e:
            results.append({"id": cid, "title": title, "ok": False, "detail": str(e)})
            print(f"    FALHOU  {e}")
        return fn
    return wrap


def check(cond, msg):
    if not cond:
        raise AssertionError(msg)


# ---- preparação: login, categoria, conta, lançamento --------------------------------
st, _, b = http("POST", f"{AUTH}/login", json.dumps({"email": "admin@example.com", "password": os.environ.get("ADMIN_PASSWORD", "change-me-admin")}).encode(), {"content-type": "application/json"})
assert st == 200, (st, b)
TOKEN = json.loads(b)["access_token"]
H = {"Authorization": f"Bearer {TOKEN}"}
J = {**H, "content-type": "application/json"}


def api(method, path, payload=None):
    st, hd, body = http(method, API + path, json.dumps(payload).encode() if payload is not None else None, J)
    return st, (json.loads(body) if body and body[:1] in b"[{" else body)


def upload(tx, filename, data, ctype="application/octet-stream", field="file"):
    body, ct = multipart(filename, data, ctype, field)
    st, _, b = http("POST", f"{API}/transactions/{tx}/attachments", body, {**H, "content-type": ct})
    return st, (json.loads(b) if b[:1] in b"[{" else b)


st, cat = api("POST", "/categories", {"name": f"E2E anexos {uuid.uuid4().hex[:6]}", "kind": "despesa"})
assert st == 201, (st, cat)
st, projects = api("GET", "/projects")
assert st == 200 and projects, (st, projects)
st, acc = api("POST", f"/projects/{projects[0]['id']}/accounts", {"name": "Conta E2E", "number": uuid.uuid4().hex[:8], "bank": "Banco E2E", "agency": "0001"})
assert st == 201, (st, acc)


def new_tx(desc):
    st, tx = api("POST", "/transactions", {"type": "saida", "description": desc, "amount": "123.45", "date": "2026-11-19",
                                           "categoryId": cat["id"], "projectId": projects[0]["id"], "accountId": acc["id"], "status": "pendente"})
    assert st == 201, (st, tx)
    return tx["id"]


TX = new_tx("E2E #191 anexos")
print(f"preparação: categoria {cat['id']}, conta {acc['id']}, projeto {projects[0]['id']}, lançamento {TX}")
state = {}


@scenario("C1", "Upload de PDF grava o arquivo no storage e devolve URL assinada")
def c1():
    st, dto = upload(TX, "nota fiscal.pdf", PDF)
    check(st == 201, f"status {st} {dto}")
    check(dto["name"] == "nota fiscal.pdf", f"nome {dto['name']}")
    u = urllib.parse.urlparse(dto["url"])
    q = urllib.parse.parse_qs(u.query)
    check(u.netloc == "localhost:9000" and u.path.startswith(f"/attachments/transactions/{TX}/") and u.path.endswith(".pdf"), f"url {dto['url']}")
    check("X-Amz-Signature" in q and q.get("X-Amz-Expires") == ["3600"], f"assinatura/expiração {q}")
    row = sql(f"select object_key||'|'||content_type||'|'||size_bytes from attachments where id={dto['id']}")
    key, ctype, size = row.split("|")
    check(ctype == "application/pdf" and int(size) == len(PDF) and key == u.path[len('/attachments/'):], f"linha {row}")
    state.update(pdf=dto, key=key)
    return f"id {dto['id']}, chave {key}, {size} bytes, X-Amz-Expires=3600"


@scenario("C2", "A URL assinada baixa exatamente o arquivo enviado, com o nome original")
def c2():
    st, hd, body = http("GET", state["pdf"]["url"])
    check(st == 200, f"status {st} {body[:200]}")
    check(body == PDF, "conteúdo diferente do enviado")
    cd = {k.lower(): v for k, v in hd.items()}.get("content-disposition", "")
    ct = {k.lower(): v for k, v in hd.items()}.get("content-type", "")
    check('filename="nota fiscal.pdf"' in cd and ct == "application/pdf", f"headers cd={cd!r} ct={ct!r}")
    return f"200, {len(body)} bytes idênticos, Content-Type {ct}, Content-Disposition {cd}"


@scenario("C3", "Sem assinatura (ou com assinatura adulterada) o bucket recusa")
def c3():
    u = state["pdf"]["url"]
    plain = u.split("?")[0]
    st1, _, _ = http("GET", plain)
    sig = urllib.parse.parse_qs(urllib.parse.urlparse(u).query)["X-Amz-Signature"][0]
    bad = sig[:-1] + ("0" if sig[-1] != "0" else "1")  # mesma forma, valor errado
    st2, _, _ = http("GET", u.replace(sig, bad))
    check(st1 == 403 and st2 == 403, f"sem assinatura {st1}, adulterada {st2}")
    return f"sem assinatura → {st1}; assinatura adulterada → {st2}"


@scenario("C4", "GET do lançamento lista o anexo com uma URL assinada nova")
def c4():
    time.sleep(1.1)  # X-Amz-Date muda de segundo: a URL tem que ser regerada
    st, tx = api("GET", f"/transactions/{TX}")
    check(st == 200, f"status {st}")
    atts = tx["attachments"]
    check(len(atts) == 1 and atts[0]["id"] == state["pdf"]["id"], f"anexos {atts}")
    check(atts[0]["url"] != state["pdf"]["url"] and "X-Amz-Signature" in atts[0]["url"], "URL não foi re-assinada")
    st2, _, body = http("GET", atts[0]["url"])
    check(st2 == 200 and body == PDF, f"download pela URL do GET: {st2}")
    return "1 anexo; URL re-assinada a cada leitura e baixável (200)"


@scenario("C5", "PNG e JPG são aceitos e guardados com o tipo detectado")
def c5():
    out = []
    for name, data, want in (("foto.png", PNG, "image/png"), ("recibo.jpg", JPG, "image/jpeg")):
        st, dto = upload(TX, name, data)
        check(st == 201, f"{name}: {st} {dto}")
        ctype = sql(f"select content_type from attachments where id={dto['id']}")
        check(ctype == want, f"{name}: content_type {ctype}")
        st2, hd, body = http("GET", dto["url"])
        check(st2 == 200 and body == data, f"{name}: download {st2}")
        out.append(f"{name}→{ctype}")
    return ", ".join(out)


@scenario("C6", "Tipo não aceito, arquivo > 5 MB e campo errado são recusados sem gravar nada")
def c6():
    before_rows = sql(f"select count(*) from attachments where transaction_id={TX}")
    cases = [
        ("texto.txt", TXT, "text/plain", "file", "Tipo de arquivo não aceito. Envie PDF, PNG ou JPG."),
        ("grande.pdf", b"%PDF-1.4\n" + b"0" * (5 * 1024 * 1024), "application/pdf", "file", "Arquivo maior que 5 MB."),
        ("nota.pdf", PDF, "application/pdf", "arquivo", 'Envie o arquivo no campo "file".'),
    ]
    out = []
    for name, data, ctype, field, msg in cases:
        st, dto = upload(TX, name, data, ctype, field)
        check(st == 400 and dto.get("error") == msg, f"{name}/{field}: {st} {dto}")
        out.append(f"{name}→400")
    after_rows = sql(f"select count(*) from attachments where transaction_id={TX}")
    check(before_rows == after_rows, f"linhas {before_rows}→{after_rows}")
    return ", ".join(out) + f"; linhas de anexo continuam {after_rows}"


@scenario("C7", "Upload para lançamento inexistente responde 404")
def c7():
    st, dto = upload(999999, "nota.pdf", PDF)
    check(st == 404 and dto.get("error") == "Lançamento não encontrado.", f"{st} {dto}")
    return "404 Lançamento não encontrado."


@scenario("C8", "Excluir o anexo apaga a linha, enfileira a chave e o worker remove o arquivo do storage")
def c8():
    att, key, url = state["pdf"]["id"], state["key"], state["pdf"]["url"]
    st, _ = api("DELETE", f"/transactions/{TX}/attachments/{att}")
    check(st == 204, f"delete {st}")
    check(sql(f"select count(*) from attachments where id={att}") == "0", "linha ainda existe")
    t0 = time.time()
    while time.time() - t0 < 20:
        queued = sql(f"select count(*) from attachment_deletions where object_key='{key}'")
        gone = http("GET", url)[0] == 404
        if queued == "0" and gone:
            return f"204; fila drenada e GET da URL antiga → 404 em {time.time()-t0:.1f}s"
        time.sleep(1)
    raise AssertionError(f"após 20s: fila={queued}, GET={http('GET', url)[0]}")


@scenario("C9", "Excluir o lançamento no banco (ON DELETE CASCADE) também remove os arquivos")
def c9():
    tx2 = new_tx("E2E #191 cascade")
    st, dto = upload(tx2, "cascade.pdf", PDF)
    check(st == 201, f"upload {st}")
    key = sql(f"select object_key from attachments where id={dto['id']}")
    check(http("GET", dto["url"])[0] == 200, "arquivo não está no storage")
    sql(f"delete from transactions where id={tx2}")
    t0 = time.time()
    while time.time() - t0 < 20:
        if sql(f"select count(*) from attachment_deletions where object_key='{key}'") == "0" and http("GET", dto["url"])[0] == 404:
            return f"cascade enfileirou {key}; removido do storage em {time.time()-t0:.1f}s"
        time.sleep(1)
    raise AssertionError("arquivo do cascade não foi removido em 20s")


@scenario("C10", "Excluir anexo de outro lançamento responde 404 e não mexe no arquivo")
def c10():
    st, dto = upload(TX, "fica.pdf", PDF)
    check(st == 201, f"upload {st}")
    other = new_tx("E2E #191 outro")
    st, body = api("DELETE", f"/transactions/{other}/attachments/{dto['id']}")
    check(st == 404, f"delete cruzado {st} {body}")
    time.sleep(6)
    check(http("GET", dto["url"])[0] == 200, "arquivo sumiu")
    return "404; arquivo continua baixável depois de um ciclo do worker"


@scenario("C11", "Storage fora do ar: o worker registra a falha, não segura transação longa e drena quando volta")
def c11():
    subprocess.run(["docker", "stop", "storage"], capture_output=True, check=True)
    try:
        sql("insert into attachment_deletions(object_key) select 'transactions/0/e2e-outage-'||g from generate_series(1,150) g")
        t0 = time.time()
        worst = 0.0
        tried = "0"
        while time.time() - t0 < 30:
            age = sql("select coalesce(max(extract(epoch from now()-xact_start)),0) from pg_stat_activity "
                      "where datname='mydb' and pid<>pg_backend_pid() and xact_start is not null")
            worst = max(worst, float(age))
            tried = sql("select count(*) from attachment_deletions where attempts>0 and object_key like 'transactions/0/e2e-outage-%'")
            time.sleep(1)
        check(worst < 15, f"transação do worker ficou aberta {worst:.0f}s (lote inteiro esperando o storage)")
        check(int(tried) >= 1, "nenhuma tentativa foi registrada (commit) com o storage fora")
        check(int(tried) <= 10, f"{tried} itens tentados em 30s: o worker não está esperando o próximo ciclo")
    finally:
        subprocess.run(["docker", "start", "storage"], capture_output=True, check=True)
    t1 = time.time()
    while time.time() - t1 < 90:
        left = sql("select count(*) from attachment_deletions where object_key like 'transactions/0/e2e-outage-%'")
        if left == "0":
            return f"fora do ar: transação mais longa {worst:.0f}s, {tried} tentativa(s) registrada(s) em 30s; storage de volta → fila de 150 drenada em {time.time()-t1:.0f}s"
        time.sleep(2)
    raise AssertionError(f"fila não drenou após o storage voltar: {left} restantes")


summary = {"ok": sum(r["ok"] for r in results), "total": len(results)}
json.dump({"pr": 243, "issue": 191, "when": time.strftime("%Y-%m-%dT%H:%M:%S%z"), "summary": summary, "scenarios": results},
          open(OUT, "w"), ensure_ascii=False, indent=2)
print(f"\n{summary['ok']}/{summary['total']} cenários OK → {OUT}")
sys.exit(0 if summary["ok"] == summary["total"] else 1)
