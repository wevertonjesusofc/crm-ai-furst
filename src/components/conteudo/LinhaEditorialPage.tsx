"use client";

// Linha editorial: o criador monta as pautas fixas do dia (formato, horário e
// objetivo), os dias, a rotina do agente e o posicionamento. "Aplicar" gera a
// grade do mês e todo o sistema passa a girar em volta disso. Sempre editável.

import { useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Trash2, Check, Video, LayoutGrid, Sparkles, RotateCcw } from "lucide-react";
import {
  LINHA_PADRAO,
  LINHA_EM_BRANCO,
  DIAS_CURTO,
  DIAS_LONGO,
  MAX_PAUTAS,
  contar,
  horaBonita,
  normalizarLinha,
  resumoDoMes,
  rotinaDoDia,
  type LinhaEditorial,
  type Pauta,
} from "@/lib/conteudo";
import { apiConteudo } from "./api";

const campo = "w-full bg-bg/60 border border-border rounded-lg px-3 py-2 text-sm text-white placeholder:text-white/30 focus:outline-none focus:border-accent";
const rotulo = "text-xs text-muted mb-1 block";

function Secao({ n, titulo, sub, children }: { n: number; titulo: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-border bg-panel p-5">
      <div className="flex items-baseline gap-2">
        <span className="text-accent font-serif text-xl">{n}</span>
        <h2 className="text-white font-semibold">{titulo}</h2>
      </div>
      {sub && <p className="text-muted text-xs mt-0.5">{sub}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function LinhaEditorialPage() {
  const [l, setL] = useState<LinhaEditorial>(LINHA_PADRAO);
  const [carregado, setCarregado] = useState(false);
  const [podeEditar, setPodeEditar] = useState(true);
  const [semTabela, setSemTabela] = useState(false);
  const [aplicadaEm, setAplicadaEm] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; txt: string } | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    apiConteudo()
      .then((d) => {
        setL(d.linha);
        setPodeEditar(d.podeEditar);
        setSemTabela(d.semTabela);
        setAplicadaEm(d.aplicadaEm);
      })
      .catch((e) => setMsg({ ok: false, txt: (e as Error).message }))
      .finally(() => setCarregado(true));
  }, []);

  const set = <K extends keyof LinhaEditorial>(k: K, v: LinhaEditorial[K]) => setL((x) => ({ ...x, [k]: v }));
  const setRotina = (k: keyof LinhaEditorial["rotina"], v: string | number) => setL((x) => ({ ...x, rotina: { ...x.rotina, [k]: v } }));
  const setPauta = (id: string, mud: Partial<Pauta>) => setL((x) => ({ ...x, pautas: x.pautas.map((p) => (p.id === id ? { ...p, ...mud } : p)) }));

  function novaPauta(formato: Pauta["formato"]) {
    const id = `p${Date.now().toString(36)}`;
    set("pautas", [...l.pautas, { id, formato, horario: "16:00", nome: formato === "video" ? "Novo vídeo" : "Novo carrossel", objetivo: "" }]);
  }

  async function enviar(acao: "salvar" | "aplicar") {
    setOcupado(true);
    setMsg(null);
    try {
      const r = await apiConteudo<{ linha: LinhaEditorial; criadas?: number }>(acao, { linha: l });
      setL(normalizarLinha(r.linha));
      if (acao === "aplicar") {
        setAplicadaEm(new Date().toISOString());
        setMsg({ ok: true, txt: `Linha editorial aplicada. ${r.criadas ?? 0} peças entraram na grade dos próximos 30 dias, e a pesquisa, os ganchos, a publicação e a análise seguem esses horários.` });
      } else setMsg({ ok: true, txt: "Rascunho salvo. Aperte Aplicar quando quiser que a grade siga essa linha." });
    } catch (e) {
      setMsg({ ok: false, txt: (e as Error).message });
    } finally {
      setOcupado(false);
    }
  }

  const { videos, carrosseis } = contar(l);
  const mes = resumoDoMes(l);
  const dia = rotinaDoDia(l);
  const travado = !podeEditar;

  return (
    <div className="mx-4 sm:mx-8 pt-8 pb-16 max-w-6xl">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-white">Linha editorial</h1>
          <p className="text-muted text-sm mt-0.5">
            Você define o que sai todo dia e em que horário. Ao aplicar, todo o sistema gira em volta disso.{" "}
            <Link href="/conteudo/organograma" className="text-accent underline-offset-2 hover:underline">
              Ver o organograma
            </Link>
          </p>
        </div>
        <div className="flex gap-2 flex-wrap">
          <button
            disabled={travado}
            onClick={() => {
              if (confirm("Começar uma linha editorial do zero? O que está na tela será trocado (nada é apagado até você aplicar).")) setL(LINHA_EM_BRANCO);
            }}
            className="inline-flex items-center gap-1.5 text-sm text-white/80 border border-border px-3 py-2 rounded-full disabled:opacity-40"
          >
            <RotateCcw size={14} /> Começar do zero
          </button>
          <button disabled={travado || ocupado} onClick={() => enviar("salvar")} className="text-sm text-white border border-accent/50 px-4 py-2 rounded-full disabled:opacity-40">
            Salvar rascunho
          </button>
          <button disabled={travado || ocupado} onClick={() => enviar("aplicar")} className="inline-flex items-center gap-1.5 bg-accent text-bg text-sm font-semibold px-4 py-2 rounded-full disabled:opacity-40">
            <Check size={15} /> {ocupado ? "Aplicando…" : "Aplicar linha editorial"}
          </button>
        </div>
      </div>

      {semTabela && <p className="mt-3 text-amber-300 text-sm">Falta rodar a supabase_migration_033_conteudo.sql no Supabase. Dá para montar aqui, mas só salva depois dela.</p>}
      {travado && <p className="mt-3 text-amber-300 text-sm">Só o dono e quem tem acesso total mudam a linha editorial.</p>}
      {msg && (
        <p className={`mt-3 text-sm ${msg.ok ? "text-emerald-300" : "text-red-400"}`}>
          {msg.txt}{" "}
          {msg.ok && aplicadaEm && (
            <Link href="/conteudo" className="text-accent underline">
              Ver a esteira do mês
            </Link>
          )}
        </p>
      )}

      <div className={`mt-6 grid gap-6 lg:grid-cols-[1fr_320px] ${carregado ? "" : "opacity-50"}`}>
        <div className="space-y-6 min-w-0">
          <Secao n={1} titulo="O que sai todo dia" sub="Cada pauta tem um horário e um objetivo. O agente segue o objetivo para criar o gancho, o roteiro e as telas.">
            <div className="space-y-3">
              {l.pautas.map((p) => (
                <div key={p.id} className="rounded-xl border border-border bg-panelmuted/60 p-4">
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex rounded-full bg-bg/60 p-0.5">
                      {(["carrossel", "video"] as const).map((f) => (
                        <button
                          key={f}
                          disabled={travado}
                          onClick={() => setPauta(p.id, { formato: f })}
                          className={`inline-flex items-center gap-1 text-xs px-3 py-1.5 rounded-full ${p.formato === f ? "bg-accent text-bg font-semibold" : "text-white/70"}`}
                        >
                          {f === "video" ? <Video size={13} /> : <LayoutGrid size={13} />} {f === "video" ? "Vídeo" : "Carrossel"}
                        </button>
                      ))}
                    </div>
                    <input
                      type="time"
                      aria-label="Horário de publicação"
                      disabled={travado}
                      value={p.horario}
                      onChange={(e) => setPauta(p.id, { horario: e.target.value })}
                      className="bg-bg/60 border border-border rounded-lg px-2 py-1.5 text-sm text-white focus:outline-none focus:border-accent"
                    />
                    <input
                      aria-label="Nome da pauta"
                      disabled={travado}
                      value={p.nome}
                      onChange={(e) => setPauta(p.id, { nome: e.target.value })}
                      className={`${campo} flex-1 min-w-[180px]`}
                      placeholder="Ex.: Educativo · IA nas vendas"
                    />
                    <button
                      disabled={travado}
                      aria-label="Tirar pauta"
                      onClick={() => set("pautas", l.pautas.filter((x) => x.id !== p.id))}
                      className="p-2 text-white/50 hover:text-red-300 disabled:opacity-30"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                  <textarea
                    aria-label="Objetivo da pauta"
                    disabled={travado}
                    value={p.objetivo}
                    onChange={(e) => setPauta(p.id, { objetivo: e.target.value })}
                    rows={3}
                    className={`${campo} mt-3 resize-y`}
                    placeholder="O que esse conteúdo precisa fazer? Ex.: capa com notícia que choca, segunda linha quebra a expectativa e mostra que foi feito com IA."
                  />
                </div>
              ))}
            </div>
            {l.pautas.length < MAX_PAUTAS && !travado && (
              <div className="flex gap-2 mt-3">
                <button onClick={() => novaPauta("carrossel")} className="inline-flex items-center gap-1 text-sm text-accent border border-accent/40 px-3 py-1.5 rounded-full">
                  <Plus size={14} /> Carrossel
                </button>
                <button onClick={() => novaPauta("video")} className="inline-flex items-center gap-1 text-sm text-accent border border-accent/40 px-3 py-1.5 rounded-full">
                  <Plus size={14} /> Vídeo
                </button>
              </div>
            )}
          </Secao>

          <Secao n={2} titulo="Em que dias" sub="As pautas acima saem em todos os dias marcados.">
            <div className="flex flex-wrap gap-2">
              {[1, 2, 3, 4, 5, 6, 0].map((d) => {
                const on = l.dias.includes(d);
                return (
                  <button
                    key={d}
                    disabled={travado}
                    onClick={() => set("dias", on ? l.dias.filter((x) => x !== d) : [...l.dias, d].sort())}
                    className={`w-14 py-2 rounded-xl text-sm ${on ? "bg-accent text-bg font-semibold" : "bg-bg/60 text-white/60 border border-border"}`}
                  >
                    {DIAS_CURTO[d]}
                  </button>
                );
              })}
            </div>
          </Secao>

          <Secao n={3} titulo="Rotina do agente" sub="Quando o agente trabalha e quando você entra.">
            <div className="grid sm:grid-cols-2 gap-4">
              <label>
                <span className={rotulo}>🔎 Pesquisa (referências e notícias)</span>
                <input type="time" disabled={travado} value={l.rotina.pesquisa} onChange={(e) => setRotina("pesquisa", e.target.value)} className={campo} />
              </label>
              <label>
                <span className={rotulo}>💡 Ganchos e roteiros chegam no Telegram</span>
                <input type="time" disabled={travado} value={l.rotina.ganchos} onChange={(e) => setRotina("ganchos", e.target.value)} className={campo} />
              </label>
              <div>
                <span className={rotulo}>🎙️ Dia de gravar em lote</span>
                <div className="flex gap-2">
                  <select
                    aria-label="Dia de gravar"
                    disabled={travado}
                    value={l.rotina.gravacaoDia}
                    onChange={(e) => setRotina("gravacaoDia", Number(e.target.value))}
                    className={campo}
                  >
                    {DIAS_LONGO.map((n, i) => (
                      <option key={i} value={i}>
                        {n}
                      </option>
                    ))}
                  </select>
                  <input type="time" aria-label="Hora de gravar" disabled={travado} value={l.rotina.gravacaoHora} onChange={(e) => setRotina("gravacaoHora", e.target.value)} className={`${campo} w-32`} />
                </div>
              </div>
              <label>
                <span className={rotulo}>📊 Análise de métricas</span>
                <input type="time" disabled={travado} value={l.rotina.analise} onChange={(e) => setRotina("analise", e.target.value)} className={campo} />
              </label>
            </div>
          </Secao>

          <Secao n={4} titulo="Posicionamento" sub="O agente usa isso em tudo que cria.">
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="sm:col-span-2">
                <span className={rotulo}>Sobre o que é o seu conteúdo</span>
                <input disabled={travado} value={l.nicho} onChange={(e) => set("nicho", e.target.value)} className={campo} placeholder="Ex.: IA aplicada a marketing e vendas" />
              </label>
              <label className="sm:col-span-2">
                <span className={rotulo}>Para quem você fala</span>
                <input disabled={travado} value={l.publico} onChange={(e) => set("publico", e.target.value)} className={campo} placeholder="Ex.: donos de clínica que querem vender mais" />
              </label>
              <label>
                <span className={rotulo}>Tom de voz</span>
                <input disabled={travado} value={l.tom} onChange={(e) => set("tom", e.target.value)} className={campo} />
              </label>
              <label>
                <span className={rotulo}>Chamada padrão (CTA)</span>
                <input disabled={travado} value={l.cta} onChange={(e) => set("cta", e.target.value)} className={campo} placeholder="Ex.: Comenta IA que eu te mando" />
              </label>
            </div>
          </Secao>

          <Secao n={5} titulo="Formatos de edição" sub="Os jeitos de editar seus vídeos. No treino, o agente aprende cada um com as suas referências.">
            <div className="space-y-3">
              {l.formatos.map((f, i) => (
                <div key={i} className="flex gap-2 items-start">
                  <div className="flex-1 grid sm:grid-cols-[220px_1fr] gap-2">
                    <input
                      aria-label="Nome do formato"
                      disabled={travado}
                      value={f.nome}
                      onChange={(e) => set("formatos", l.formatos.map((x, j) => (j === i ? { ...x, nome: e.target.value } : x)))}
                      className={campo}
                    />
                    <input
                      aria-label="Como é o formato"
                      disabled={travado}
                      value={f.descricao}
                      onChange={(e) => set("formatos", l.formatos.map((x, j) => (j === i ? { ...x, descricao: e.target.value } : x)))}
                      className={campo}
                    />
                  </div>
                  <button disabled={travado} aria-label="Tirar formato" onClick={() => set("formatos", l.formatos.filter((_, j) => j !== i))} className="p-2 text-white/50 hover:text-red-300 disabled:opacity-30">
                    <Trash2 size={16} />
                  </button>
                </div>
              ))}
            </div>
            {!travado && (
              <button
                onClick={() => set("formatos", [...l.formatos, { nome: `Formato ${l.formatos.length + 1} · `, descricao: "" }])}
                className="mt-3 inline-flex items-center gap-1 text-sm text-accent border border-accent/40 px-3 py-1.5 rounded-full"
              >
                <Plus size={14} /> Formato
              </button>
            )}
          </Secao>
        </div>

        {/* Prévia: o mês e o dia */}
        <aside className="space-y-4 lg:sticky lg:top-6 self-start">
          <div className="rounded-2xl border border-accent/30 bg-gradient-to-br from-accent/10 to-esmeralda/10 p-5">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wide text-accent font-semibold">
              <Sparkles size={14} /> Seus próximos 30 dias
            </div>
            <div className="grid grid-cols-2 gap-3 mt-3">
              <div>
                <div className="font-serif text-3xl text-white">{mes.videos}</div>
                <div className="text-xs text-muted">vídeos</div>
              </div>
              <div>
                <div className="font-serif text-3xl text-white">{mes.carrosseis}</div>
                <div className="text-xs text-muted">carrosséis</div>
              </div>
            </div>
            <p className="text-xs text-white/70 mt-3">
              {videos} vídeo{videos === 1 ? "" : "s"} e {carrosseis} carross{carrosseis === 1 ? "el" : "éis"} por dia, em {mes.diasAtivos} dias.
            </p>
          </div>
          <div className="rounded-2xl border border-border bg-panel p-5">
            <div className="text-[11px] uppercase tracking-wide text-accent font-semibold">Como fica o seu dia</div>
            <ol className="mt-3 space-y-3">
              {dia.map((m, i) => (
                <li key={i} className="flex gap-3">
                  <span className="font-serif text-lg text-white w-12 shrink-0">{horaBonita(m.hora)}</span>
                  <span className="min-w-0">
                    <span className="block text-sm text-white">
                      {m.icone} {m.titulo}
                    </span>
                    <span className="block text-xs text-muted leading-snug">{m.detalhe}</span>
                  </span>
                </li>
              ))}
              <li className="flex gap-3 pt-2 border-t border-border">
                <span className="font-serif text-lg text-white w-12 shrink-0">{horaBonita(l.rotina.gravacaoHora)}</span>
                <span className="text-sm text-white">🎙️ {DIAS_LONGO[l.rotina.gravacaoDia]}: você grava em lote</span>
              </li>
            </ol>
          </div>
        </aside>
      </div>
    </div>
  );
}
