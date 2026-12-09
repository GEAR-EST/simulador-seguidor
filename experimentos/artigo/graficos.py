"""Figuras do artigo, a partir dos arquivos gerados em experimentos/artigo/atividades.

Uso: npm run atividades:figuras (ou python experimentos/artigo/graficos.py [A1 A5 ...])
"""
import csv
import json
import math
import sys
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.legend_handler import HandlerTuple
from matplotlib.lines import Line2D
from matplotlib.patches import Patch
from matplotlib.ticker import FuncFormatter, ScalarFormatter

RAIZ = Path(__file__).resolve().parent
DADOS = RAIZ / "atividades"
PISTAS = RAIZ.parent.parent / "src" / "pistas"

CM = 1 / 2.54
LARGURA = 14 * CM
PRETO, CINZA, CLARO = "#000000", "#777777", "#bbbbbb"
AZUL, LARANJA = "#0072B2", "#D55E00"
ESTILOS = [(PRETO, "-"), (CINZA, "--"), (AZUL, "-."), (LARANJA, (0, (1, 1)))]

plt.rcParams.update({
    "font.family": "serif",
    "font.serif": ["Times New Roman", "DejaVu Serif"],
    "mathtext.fontset": "stix",
    "font.size": 9,
    "axes.labelsize": 9,
    "axes.titlesize": 9,
    "xtick.labelsize": 9,
    "ytick.labelsize": 9,
    "legend.fontsize": 9,
    "legend.frameon": False,
    "lines.linewidth": 1.2,
    "axes.linewidth": 0.6,
    "pdf.fonttype": 42,
    "savefig.dpi": 300,
})


def virgula(v, _=None):
    return f"{v:g}".replace(".", ",")


FMT = FuncFormatter(virgula)


def eixos_br(ax, x=True, y=True):
    if x:
        ax.xaxis.set_major_formatter(FMT)
    if y:
        ax.yaxis.set_major_formatter(FMT)


def ler(atividade, nome):
    with open(DADOS / atividade / nome, encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def ler_json(atividade, nome):
    with open(DADOS / atividade / nome, encoding="utf-8") as f:
        return json.load(f)


def n(v):
    if v == "inf":
        return math.inf
    return float(v) if v not in ("", None) else math.nan


def salvar(fig, atividade, nome):
    # Metadados sem data, para que a mesma entrada gere o mesmo arquivo.
    fig.savefig(DADOS / atividade / f"{nome}.pdf", metadata={"CreationDate": None})
    fig.savefig(DADOS / atividade / f"{nome}.png")
    plt.close(fig)
    print(f"{atividade}/{nome}.pdf e .png")


def linha_pista(identificador):
    """Pontos (x, y, s) da linha central, a partir da definição em JSON."""
    with open(PISTAS / f"{identificador}.json", encoding="utf-8") as f:
        d = json.load(f)
    x, y, th = d["inicio"]["x"], d["inicio"]["y"], math.radians(d["inicio"]["angulo"])
    pontos, s = [], 0.0
    for seg in d["segmentos"]:
        if seg["tipo"] == "reta":
            comp, curv = seg["comprimento"], 0.0
        else:
            comp = seg["raio"] * abs(math.radians(seg["angulo"]))
            curv = math.copysign(1 / seg["raio"], seg["angulo"])
        m = max(1, math.ceil(comp / 0.01))
        passo = comp / m
        for _ in range(m):
            pontos.append((x, y, s))
            x += passo * math.cos(th + curv * passo / 2)
            y += passo * math.sin(th + curv * passo / 2)
            th += curv * passo
            s += passo
    pontos.append((x, y, s))
    return pontos


# Trecho da Média A mostrado nos rastros: largada, curva de 270 graus e a curva seguinte.
TRECHO = (0.35, 4.6)


def desenhar_trecho(ax):
    p = [q for q in linha_pista("media") if TRECHO[0] <= q[2] <= TRECHO[1]]
    ax.plot([q[0] for q in p], [q[1] for q in p], color=CLARO, linewidth=4, solid_capstyle="butt", zorder=1)
    ax.set_aspect("equal", adjustable="datalim")
    ax.set_xlabel("x (m)")
    ax.set_ylabel("y (m)")
    eixos_br(ax)


def desenhar_rastro(ax, linhas, cor, estilo, rotulo):
    p = [q for q in linhas if TRECHO[0] <= n(q["s"]) <= TRECHO[1]]
    if not p:
        return
    x, y = [n(q["x"]) for q in p], [n(q["y"]) for q in p]
    ax.plot(x, y, color=cor, linestyle=estilo, linewidth=1.1, label=rotulo, zorder=2)
    # Marca o ponto em que o rastro termina quando o robô não passa do trecho.
    if max(n(q["s"]) for q in linhas) < TRECHO[1]:
        ax.plot(x[-1], y[-1], marker="x", color=cor, markersize=6, zorder=3)


def a1():
    d = ler("A1", "varredura_kp_ideal.csv")
    escolhas = ler_json("A1", "resumo.json")["escolhas"]
    fig, (e, d2) = plt.subplots(1, 2, figsize=(LARGURA, 7 * CM), layout="constrained")
    kp = [n(r["kp"]) for r in d]
    e.plot(kp, [n(r["pct_completas"]) for r in d], color=PRETO, marker="o", markersize=3)
    e.set_xscale("log")
    e.set_xlabel(r"$K_p$ (m/s)")
    e.set_ylabel("Voltas completas (%)")
    e.xaxis.set_major_formatter(FMT)
    e2 = e.twinx()
    e2.plot(kp, [n(r["erro_rms"]) for r in d], color=AZUL, linestyle="--", marker="s", markersize=3)
    e2.set_ylabel("Erro RMS médio (adimensional)")
    eixos_br(e2, x=False)
    for letra in "abc":
        if escolhas[letra] is not None:
            e.axvline(escolhas[letra], color=CLARO, linewidth=0.8, zorder=0)
            e.text(escolhas[letra], 1.01, f"({letra})", transform=e.get_xaxis_transform(), ha="center", va="bottom")
    e.legend(handles=[
        Line2D([], [], color=PRETO, marker="o", markersize=3, label="completas"),
        Line2D([], [], color=AZUL, linestyle="--", marker="s", markersize=3, label="erro RMS"),
    ], loc="upper left", handlelength=1.1, handletextpad=0.3, borderaxespad=0.2)

    rastros = ler("A1", "rastros.csv")
    desenhar_trecho(d2)
    for letra, (cor, estilo) in zip("abc", [(PRETO, "-"), (AZUL, "--"), (LARANJA, (0, (1, 1)))]):
        if escolhas[letra] is None:
            continue
        rot = f"({letra}) " + f"{escolhas[letra]:.2f}".replace(".", ",")
        desenhar_rastro(d2, [r for r in rastros if r["rotulo"] == letra], cor, estilo, rot)
    d2.legend(loc="upper center", bbox_to_anchor=(0.5, 1.16), ncol=3, handlelength=1.4, columnspacing=0.8)
    salvar(fig, "A1", "figA1_proporcional")


def a2():
    fig, ax = plt.subplots(figsize=(LARGURA, 7 * CM), layout="constrained")
    melhores = ler_json("A2", "resumo.json")["melhores"]
    series = [("ideal", "ideal", PRETO, "-", "o"), ("real", "real", AZUL, "--", "s"),
              ("real_kp_ideal", "real", CINZA, "-.", "^")]
    for serie, modo, cor, estilo, marca in series:
        d = ler("A2", f"varredura_kd_{serie}.csv")
        kd = [n(r["kd"]) for r in d]
        rms = [n(r["erro_rms"]) for r in d]
        rotulo = f"{modo}, " + r"$K_p$ = " + f"{n(d[0]['kp']):.2f}".replace(".", ",")
        ax.plot(kd, rms, color=cor, linestyle=estilo, label=rotulo)
        # Marcador vazado: configuração que não completa todas as voltas.
        for x, y, r in zip(kd, rms, d):
            cheio = n(r["pct_completas"]) == 100
            ax.plot(x, y, marker=marca, markersize=3.5, color=cor, markerfacecolor=cor if cheio else "white", linestyle="none")
        # Sem nenhuma volta completa, o mínimo não é marcado.
        if all(n(r["pct_completas"]) == 0 for r in d):
            continue
        melhor = melhores[serie]["kd"]
        y = rms[min(range(len(kd)), key=lambda i: abs(kd[i] - melhor))]
        ax.plot(melhor, y, marker="*", markersize=11, color=LARANJA, linestyle="none", zorder=4)
    ax.set_xlabel(r"$K_d$ (m)")
    ax.set_ylabel("Erro RMS médio (adimensional)")
    eixos_br(ax)
    h, _ = ax.get_legend_handles_labels()
    h += [
        Line2D([], [], marker="*", markersize=9, color=LARANJA, linestyle="none", label="menor erro"),
        Line2D([], [], marker="o", markersize=4, color=CINZA, markerfacecolor="white", linestyle="none", label="menos de 100% completas"),
    ]
    fig.legend(handles=h, loc="outside upper center", ncol=3, columnspacing=1.0)
    salvar(fig, "A2", "figA2_derivativo")


def a3():
    series = ler("A3", "series.csv")
    resumo = ler_json("A3", "resumo.json")
    curva = resumo["curva"]
    fig, (e, i) = plt.subplots(2, 1, figsize=(LARGURA, 10 * CM), sharex=True, layout="constrained")
    kis = sorted({n(r["ki"]) for r in series})
    t_entrada = t_saida = None
    for ki, (cor, estilo) in zip(kis, [(PRETO, "-"), (AZUL, "--"), (LARANJA, "-.")]):
        d = [r for r in series if n(r["ki"]) == ki and r["saturacao"] == "1"]
        entrada = next((n(r["t"]) for r in d if n(r["s"]) >= curva["inicio"]), None)
        if entrada is None:
            continue
        saida = next((n(r["t"]) for r in d if n(r["s"]) >= curva["fim"]), None)
        if saida is not None and t_saida is None:
            t_saida = saida - entrada
        d = [r for r in d if curva["inicio"] - 0.3 <= n(r["s"]) <= curva["fim"] + 1.5]
        t = [n(r["t"]) - entrada for r in d]
        rot = r"$K_i$ = " + f"{ki:.2f}".rstrip("0").rstrip(".").replace(".", ",")
        e.plot(t, [n(r["e"]) for r in d], color=cor, linestyle=estilo, linewidth=0.9, label=rot)
        i.plot(t, [n(r["I"]) for r in d], color=cor, linestyle=estilo, label=rot)
        t_entrada = 0
    for ax in (e, i):
        for t in (t_entrada, t_saida):
            if t is not None:
                ax.axvline(t, color=CLARO, linewidth=0.8, zorder=0)
        eixos_br(ax)
    e.set_ylabel("Erro e (adimensional)")
    i.set_ylabel("Parcela I (m/s)")
    i.set_xlabel("Tempo desde a entrada na curva (s)")
    e.legend(ncol=3, loc="lower center", bbox_to_anchor=(0.5, 1.0))
    salvar(fig, "A3", "figA3_integral")
    a3_saturacao(curva)


def a3_saturacao(curva):
    """Complemento da A3: com e sem o limite de roda reduzido, para cada Ki > 0."""
    resumo = ler_json("A3", "saturacao_resumo.json")
    limite = resumo["limite_figura"]
    if limite is None:
        return
    series = ler("A3", "saturacao_series.csv")
    kis = sorted({n(r["ki"]) for r in series} - {0.0})
    fig, eixos = plt.subplots(2, len(kis), figsize=(LARGURA, 10 * CM), sharex=True, sharey="row", layout="constrained")
    rot_limite = f"limite de {virgula(limite)} m/s por roda"
    for coluna, ki in enumerate(kis):
        e, i = eixos[0][coluna], eixos[1][coluna]
        for saturacao, cor, estilo, rotulo in (("0", PRETO, "-", "sem limite"), ("1", LARANJA, "--", rot_limite)):
            d = [r for r in series if n(r["ki"]) == ki and r["saturacao"] == saturacao
                 and curva["inicio"] - 0.3 <= n(r["s"]) <= curva["fim"] + 1.0]
            x = [n(r["s"]) - curva["inicio"] for r in d]
            e.plot(x, [n(r["e"]) for r in d], color=cor, linestyle=estilo, linewidth=0.8, label=rotulo)
            i.plot(x, [n(r["I"]) for r in d], color=cor, linestyle=estilo, label=rotulo)
        for ax in (e, i):
            for s in (0, curva["fim"] - curva["inicio"]):
                ax.axvline(s, color=CLARO, linewidth=0.8, zorder=0)
            eixos_br(ax)
        letra = "ab"[coluna]
        valor = f"{ki:.2f}".rstrip("0").rstrip(".").replace(".", ",")
        i.set_xlabel(f"Distância desde o início da curva (m)\n({letra}) " + r"$K_i$ = " + valor)
    eixos[0][0].set_ylabel("Erro e (adimensional)")
    eixos[1][0].set_ylabel("Parcela I (m/s)")
    fig.legend(*eixos[0][0].get_legend_handles_labels(), loc="outside upper center", ncol=2)
    salvar(fig, "A3", "figA3_saturacao")


def a4():
    ensaios = ler("A4", "ensaios_ideal_1.5.csv")
    res = ler_json("A4", "resumo.json")["ideal_1.5"]
    fig, (e, d) = plt.subplots(1, 2, figsize=(LARGURA, 6.5 * CM), layout="constrained")
    finitos = [(n(r["kp"]), n(r["razao"])) for r in ensaios if math.isfinite(n(r["razao"]))]
    topo = max(1.5, max(v for _, v in finitos) * 1.05)
    e.plot([k for k, _ in finitos], [v for _, v in finitos], color=PRETO, marker="o", markersize=3.5, linestyle="none", label="ensaio")
    divergem = [n(r["kp"]) for r in ensaios if not math.isfinite(n(r["razao"]))]
    if divergem:
        e.plot(divergem, [topo] * len(divergem), color=CINZA, marker="^", linestyle="none", label="diverge")
    e.axhline(1, color=CINZA, linestyle="--", linewidth=0.9)
    e.axvline(res["ku"], color=LARANJA, linestyle="-.", linewidth=0.9)
    e.text(res["ku"], 0.06, r"$K_u$ = " + f"{res['ku']:.2f} ".replace(".", ","), transform=e.get_xaxis_transform(), ha="right", color=LARANJA)
    e.set_xscale("log")
    e.set_xlabel(r"$K_p$ (m/s)")
    e.set_ylabel("Razão de amplitudes por ciclo")
    e.xaxis.set_major_formatter(FMT)
    e.xaxis.set_minor_formatter(FuncFormatter(lambda v, _: ""))
    e.set_xticks([0.1, 0.3, 1, 3])
    eixos_br(e, x=False)
    e.legend(loc="upper left")

    s = ler("A4", "serie_ku_ideal_1.5.csv")
    t = [n(r["t"]) for r in s]
    err = [n(r["e"]) for r in s]
    fim = min(t[-1], 0.3 + 6 * res["pu"])
    d.plot([x for x in t if x <= fim], [y for x, y in zip(t, err) if x <= fim], color=PRETO)
    d.axhline(0, color=CLARO, linewidth=0.8, zorder=0)
    amp = max(abs(y) for x, y in zip(t, err) if 0.3 <= x <= fim)
    # Período entre dois picos do mesmo sinal.
    picos = [p for p in res["picos"] if p["t"] <= fim]
    if len(picos) >= 3:
        a = picos[0]
        y = abs(a["e"]) * 1.0 + 0.28 * amp
        d.annotate("", xy=(a["t"] + res["pu"], y), xytext=(a["t"], y), arrowprops={"arrowstyle": "<->", "color": LARANJA, "lw": 0.9})
        d.text(a["t"] + res["pu"] / 2, y + 0.08 * amp, r"$P_u$ = " + f"{res['pu']:.3f} s".replace(".", ","), ha="center", color=LARANJA)
    d.set_xlim(0, fim)
    d.set_ylim(-1.25 * amp, max(1.25 * amp, 1.9 * amp))
    d.set_xlabel("Tempo (s)")
    d.set_ylabel("Erro e (adimensional)")
    eixos_br(d)
    salvar(fig, "A4", "figA4_ziegler_nichols")


def a5():
    g = ler("A5", "grade.csv")
    fig, eixos = plt.subplots(1, 2, figsize=(LARGURA, 8 * CM), sharey=True, layout="constrained")
    classes = [
        (("1", "1"), "o", PRETO, PRETO, "estável nos dois casos"),
        (("1", "0"), "o", PRETO, "white", "só no contínuo"),
        (("0", "1"), "s", AZUL, "white", "só no amostrado"),
        (("0", "0"), "x", CINZA, CINZA, "não estabilizável"),
    ]
    usadas = []
    for ax, tau in zip(eixos, [0.05, 0.07]):
        mapa = {}
        for r in g:
            if abs(n(r["tau_m"]) - tau) < 1e-9:
                mapa.setdefault((n(r["v"]), n(r["L_mm"])), {})[r["caso"]] = r["estabilizavel"]
        for chave, marca, borda, face, rotulo in classes:
            p = [k for k, v in mapa.items() if (v["continuo"], v["amostrado"]) == chave]
            if not p:
                continue
            ax.plot([k[0] for k in p], [k[1] for k in p], marker=marca, linestyle="none", markersize=3.2,
                    markeredgecolor=borda, markerfacecolor=face, markeredgewidth=0.7)
            if rotulo not in [u.get_label() for u in usadas]:
                usadas.append(Line2D([], [], marker=marca, linestyle="none", markersize=4, markeredgecolor=borda, markerfacecolor=face, label=rotulo))
        v = [0, 4.1]
        ax.plot(v, [tau * x * 1000 for x in v], color=LARANJA, linewidth=1.1)
        ax.set_xlim(0, 4.15)
        ax.set_ylim(30, 262)
        ax.set_xlabel("Velocidade v (m/s)")
        ax.text(0.03, 0.97, r"$\tau_m$ = " + f"{tau:.2f} s".replace(".", ","), transform=ax.transAxes, va="top",
                bbox={"facecolor": "white", "edgecolor": "none", "pad": 1.5})
        eixos_br(ax)
    eixos[0].set_ylabel("Distância dos sensores L (mm)")
    usadas.append(Line2D([], [], color=LARANJA, label=r"$L = \tau_m v$"))
    fig.legend(handles=usadas, loc="outside upper center", ncol=3, handletextpad=0.4, columnspacing=1.0)
    salvar(fig, "A5", "figA5_routh")


def a6():
    d = ler("A6", "ku.csv")
    fig, ax = plt.subplots(figsize=(LARGURA, 8 * CM), layout="constrained")
    for atraso, (cor, estilo), marca in zip(range(4), ESTILOS, ["o", "s", "^", "D"]):
        p = [r for r in d if int(r["d"]) == atraso]
        T = [n(r["T_ms"]) for r in p]
        ax.plot(T, [n(r["ku_previsto"]) for r in p], color=cor, linestyle=estilo)
        ax.plot(T, [n(r["ku_medido"]) for r in p], color=cor, marker=marca, markersize=4.5, markerfacecolor="white", linestyle="none")
    ax.set_xscale("log")
    ax.set_yscale("log")
    ax.set_xticks([1, 2, 5, 10, 20])
    ax.xaxis.set_minor_formatter(FuncFormatter(lambda v, _: ""))
    ax.set_xlabel("Período de amostragem T (ms)")
    ax.set_ylabel(r"Ganho crítico $K_u$ (m/s)")
    eixos_br(ax)
    h = [Line2D([], [], color=c, linestyle=e, marker=m, markersize=4.5, markerfacecolor="white", label=f"d = {a}")
         for a, ((c, e), m) in enumerate(zip(ESTILOS, ["o", "s", "^", "D"]))]
    h += [Line2D([], [], color=PRETO, label="previsto (Jury)"),
          Line2D([], [], color=PRETO, marker="o", markerfacecolor="white", linestyle="none", label="medido (ZN)")]
    ax.legend(handles=h, ncol=2, loc="lower left")
    salvar(fig, "A6", "figA6_amostragem")


def a7():
    conv = ler("A7", "convergencia.csv")
    melhores = ler("A7", "melhores.csv")
    pareto = ler("A7", "pareto_conjunto.csv")
    fig, (e, d) = plt.subplots(1, 2, figsize=(LARGURA, 7 * CM), layout="constrained")
    g = [n(r["geracao"]) for r in conv]
    for chave, cor, estilo, rotulo in [("melhor", PRETO, "-", "melhor"), ("media_completas", AZUL, "--", "média")]:
        m = [n(r[f"{chave}_media"]) for r in conv]
        s = [n(r[f"{chave}_dp"]) for r in conv]
        e.plot(g, m, color=cor, linestyle=estilo, label=rotulo)
        e.fill_between(g, [a - b for a, b in zip(m, s)], [a + b for a, b in zip(m, s)], color=cor, alpha=0.18, linewidth=0)
    e.set_xlabel("Geração")
    e.set_ylabel("Aptidão F (menor é melhor)")
    e.legend()
    eixos_br(e)

    d.step([n(r["tempo_s"]) for r in pareto], [n(r["erro_rms"]) for r in pareto], where="post", color=CINZA, linewidth=0.9, label="Pareto (treino)")
    semente = min(int(r["semente"]) for r in melhores)
    pontos = sorted([r for r in melhores if int(r["semente"]) == semente], key=lambda r: n(r["s"]))
    for r, marca in zip(pontos, ["o", "s", "^", "D", "v"]):
        completo = n(r["pct_completas"]) == 100
        d.plot(n(r["tempo"]), n(r["erro_rms"]), marker=marca, linestyle="none", color=LARANJA, markersize=5,
               markerfacecolor=LARANJA if completo else "white", label=f"s = {virgula(n(r['s']))}")
    d.set_xlabel("Tempo de volta (s)")
    d.set_ylabel("Erro RMS (adimensional)")
    eixos_br(d)
    d.legend(handletextpad=0.4)
    salvar(fig, "A7", "figA7_genetico")


def a8():
    rastros = ler("A8", "rastros.csv")
    res = ler("A8", "resultados.csv")
    equipes = [q for q in ["Base", "Manual", "ZN", "AG"] if any(r["equipe"] == q for r in res)]
    estilo = {"Base": (PRETO, "-"), "Manual": (CINZA, "--"), "ZN": (AZUL, "-."), "AG": (LARANJA, (0, (1, 1)))}
    barra = {"Base": ("white", ""), "Manual": (CLARO, ""), "ZN": (AZUL, "////"), "AG": (LARANJA, "....")}
    fig, eixos = plt.subplots(2, 2, figsize=(LARGURA, 13 * CM), layout="constrained", height_ratios=[1.35, 1])
    for col, cond in enumerate(["C1", "C2"]):
        ax = eixos[0][col]
        desenhar_trecho(ax)
        for q in equipes:
            desenhar_rastro(ax, [r for r in rastros if r["condicao"] == cond and r["equipe"] == q], *estilo[q], q)
        ax.text(0.5, 1.01, cond, transform=ax.transAxes, ha="center", va="bottom")

        b = eixos[1][col]
        pistas = ["facil", "media", "dificil"]
        largura = 0.8 / len(equipes)
        for k, q in enumerate(equipes):
            linhas = {r["pista"]: n(r["pct_completas"]) for r in res if r["condicao"] == cond and r["equipe"] == q}
            if not linhas:  # equipe ausente nesta condição
                continue
            v = [linhas[p] for p in pistas]
            x = [i - 0.4 + largura * (k + 0.5) for i in range(len(pistas))]
            face, hachura = barra[q]
            b.bar(x, v, largura, color=face, hatch=hachura, edgecolor=PRETO, linewidth=0.6)
            # Barra de altura zero fica invisível: escreve o valor.
            for xi, vi in zip(x, v):
                if vi == 0:
                    b.text(xi, 1, "0", ha="center", va="bottom", fontsize=7)
        b.set_xticks(range(len(pistas)), ["Fácil A", "Média A", "Difícil A"])
        b.set_xlabel(f"Pista ({cond})")
        b.set_ylim(0, 108)
        b.set_ylabel("Voltas completas (%)")
    # Uma entrada por equipe: a hachura da barra e a linha do rastro.
    marcas = [(Patch(facecolor=barra[q][0], hatch=barra[q][1], edgecolor=PRETO, linewidth=0.6),
               Line2D([], [], color=estilo[q][0], linestyle=estilo[q][1])) for q in equipes]
    fig.legend(marcas, equipes, handler_map={tuple: HandlerTuple(ndivide=None, pad=0.5)}, handlelength=4,
               loc="outside upper center", ncol=len(equipes), columnspacing=1.2)
    salvar(fig, "A8", "figA8_comparacao")


TODAS = {"A1": a1, "A2": a2, "A3": a3, "A4": a4, "A5": a5, "A6": a6, "A7": a7, "A8": a8}

if __name__ == "__main__":
    pedidas = [a.upper() for a in sys.argv[1:]] or list(TODAS)
    for atividade in pedidas:
        if not (DADOS / atividade / "secao.md").exists():
            print(f"{atividade}: sem dados; rode npm run atividade -- {atividade}")
            continue
        TODAS[atividade]()
