"use client";

// Financeiro: caixa, contas a pagar e a receber da semana, e o agente
// financeiro, que avisa quando vai faltar dinheiro e monta o plano para
// cobrir a diferença com o que já está no CRM.

import { useEffect, useMemo, useState } from "react";
import { Wallet, ArrowDownCircle, ArrowUpCircle, AlertTriangle, Sparkles, Check, Trash2, MessageCircle, Plus, Pencil } from "lucide-react";
import { supabase } from "@/lib/supabase";
import type { Resumo, Acao, Lancamento } from "@/lib/financeiro";

const brl = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const data = (d: string) => d.split("-").reverse().join("/");
const hojeISO = () => new Date().toISOString().slice(0, 10);
const campo = "w-full bg-bg/60 border border-border rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-accent";

const ROTULO: Record<Acao["tipo"], { txt: string; cor: string }> = {
  cobranca: { txt: "Cobrança atrasada", cor: "bg-red-500/15 text-red-300" },
  retomar: { txt: "Quase fechado, esquecido", cor: "bg-amber-500/15 text-amber-300" },
  orcamento: { txt: "Orçamento sem resposta", cor: "bg-sky-500/15 text-sky-300" },
  retorno: { txt: "Retorno", cor: "bg-accent/15 text-accent" },
};

async function api(caminho: string, corpo?: unknown) {
  const { data: s } = await supabase.auth.getSession();
  const r = await fetch(caminho, {
    method: corpo === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${s.session?.access_token ?? ""}` },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? "Não deu certo.");
  return d;
}

function linkZap(tel: string | null, msg: string) {
  if (!tel) return null;
  let n = tel.replace(/\D/g, "");
  if (n.length <= 11) n = "55" + n;
  return `https://wa.me/${n}?text=${encodeURIComponent(msg)}`;
}

export default function FinanceiroPage() {
  const [r, setR] = useState<Resumo | null>(null);
  const [erro, setErro] = useState("");
  const [aviso, setAviso] = useState("");
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [verPlano, setVerPlano] = useState(false);
  const [executando, setExecutando] = useState(false);
  const [editCaixa, setEditCaixa] = useState(false);
  const [caixaTxt, setCaixaTxt] = useState("");
  const [aba, setAba] = useState<"pagar" | "receber" | "pagos">("pagar");
  const [novo, setNovo] = useState({ tipo: "saida", descricao: "", categoria: "", valor: "", vencimento: hojeISO(), paciente: "" });
  const [contatos, setContatos] = useState<{ id: string; name: string }[]>([]);

  async function carregar() {
    try {
      const d: Resumo = await api("/api/financeiro");
      setR(d);
      setMarcadas(new Set(d.plano.map((a) => a.chave)));
      setErro("");
    } catch (e) {
      setErro((e as Error).message);
    }
  }
  useEffect(() => {
    carregar();
    supabase.from("contacts").select("id, name").order("name").limit(1000).then(({ data }) => setContatos((data as { id: string; name: string }[]) ?? []));
  }, []);

  const lista = useMemo(() => {
    const ls = r?.lancamentos ?? [];
    if (aba === "pagos") return ls.filter((l) => l.pago_em).reverse();
    return ls.filter((l) => !l.pago_em && l.tipo === (aba === "pagar" ? "saida" : "entrada"));
  }, [r, aba]);

  const totalMarcado = (r?.plano ?? []).filter((a) => marcadas.has(a.chave)).reduce((s, a) => s + a.valor, 0);

  async function salvarCaixa() {
    try {
      await api("/api/financeiro?acao=caixa", { valor: caixaTxt });
      setEditCaixa(false);
      carregar();
    } catch (e) {
      setAviso((e as Error).message);
    }
  }

  async function lancar(e: React.FormEvent) {
    e.preventDefault();
    const contato = contatos.find((c) => c.name.toLowerCase() === novo.paciente.trim().toLowerCase());
    try {
      await api("/api/financeiro?acao=lancar", { ...novo, contact_id: contato?.id ?? null });
      setNovo({ ...novo, descricao: "", categoria: "", valor: "", paciente: "" });
      setAviso("Lançado.");
      carregar();
    } catch (err) {
      setAviso((err as Error).message);
    }
  }

  async function acaoLanc(l: Lancamento, acao: "pagar" | "apagar") {
    if (acao === "apagar" && !confirm(`Apagar "${l.descricao}"?`)) return;
    try {
      await api(`/api/financeiro?acao=${acao}`, { id: l.id });
      carregar();
    } catch (err) {
      setAviso((err as Error).message);
    }
  }

  async function executar() {
    setExecutando(true);
    try {
      const d = await api("/api/financeiro?acao=executar", { chaves: Array.from(marcadas) });
      setAviso(`Plano em andamento: ${d.tarefas} tarefa${d.tarefas === 1 ? "" : "s"} criada${d.tarefas === 1 ? "" : "s"} para hoje, com a mensagem pronta no histórico de cada paciente. Use o botão do WhatsApp para mandar.`);
    } catch (err) {
      setAviso((err as Error).message);
    }
    setExecutando(false);
  }

  if (erro)
    return (
      <div className="mx-4 sm:mx-8 pt-8">
        <h1 className="text-2xl font-semibold text-white">Financeiro</h1>
        <p className="text-red-400 text-sm mt-3">{erro}</p>
      </div>
    );

  return (
    <div className="mx-4 sm:mx-8 pt-8 pb-10 max-w-5xl">
      <h1 className="text-2xl font-semibold text-white">Financeiro</h1>
      <p className="text-muted text-sm mt-0.5">Entradas e saídas da clínica e o agente que cuida do caixa com você.</p>

      {/* Agente financeiro */}
      <section className="mt-6 rounded-2xl border border-accent/30 bg-gradient-to-br from-accent/10 to-esmeralda/10 p-5">
        <div className="flex gap-3">
          <span className="w-10 h-10 rounded-full bg-accent text-bg flex items-center justify-center shrink-0"><Sparkles size={18} /></span>
          <div className="min-w-0">
            <div className="text-[11px] uppercase tracking-wide text-accent font-semibold">Agente financeiro</div>
            <p className="text-white text-[15px] leading-relaxed mt-1">{r ? r.fala : "Olhando o caixa e as contas da semana…"}</p>
            {r && r.plano.length > 0 && !verPlano && (
              <div className="flex gap-2 mt-3 flex-wrap">
                <button onClick={() => setVerPlano(true)} className="bg-accent text-bg text-sm font-medium px-4 py-2 rounded-full">
                  {r.falta > 0 ? "Pode, monta o plano" : "Ver o que está parado"}
                </button>
              </div>
            )}
          </div>
        </div>

        {r && verPlano && (
          <div className="mt-4 space-y-2">
            {r.plano.map((a) => {
              const zap = linkZap(a.telefone, a.mensagem);
              const on = marcadas.has(a.chave);
              return (
                <div key={a.chave} className={`rounded-xl border p-3 ${on ? "border-accent/40 bg-panel" : "border-border bg-panel/50 opacity-60"}`}>
                  <div className="flex items-start gap-3">
                    <input
                      type="checkbox"
                      aria-label={`Incluir ${a.nome}`}
                      checked={on}
                      onChange={() => {
                        const s = new Set(marcadas);
                        if (on) s.delete(a.chave);
                        else s.add(a.chave);
                        setMarcadas(s);
                      }}
                      className="mt-1 accent-[#C9A96E]"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-white text-sm font-medium">{a.nome}</span>
                        <span className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${ROTULO[a.tipo].cor}`}>{ROTULO[a.tipo].txt}</span>
                      </div>
                      <div className="text-[12px] text-muted mt-0.5">{a.motivo}</div>
                      <div className="text-[12px] text-white/80 mt-2 bg-bg/50 rounded-lg p-2 italic">&ldquo;{a.mensagem}&rdquo;</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-white font-semibold text-sm">{brl(a.valor)}</div>
                      {zap ? (
                        <a href={zap} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-[11px] text-emerald-300 hover:text-emerald-200">
                          <MessageCircle size={12} /> WhatsApp
                        </a>
                      ) : (
                        <span className="mt-2 block text-[10px] text-muted">sem telefone</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
            <div className="flex items-center justify-between gap-3 flex-wrap pt-2">
              <div className="text-sm text-white">
                Somando: <b className="text-accent">{brl(totalMarcado)}</b>
                {r.falta > 0 && <span className="text-muted"> · faltam {brl(r.falta)}</span>}
              </div>
              <button disabled={executando || marcadas.size === 0} onClick={executar} className="bg-accent text-bg text-sm font-medium px-4 py-2 rounded-full disabled:opacity-60">
                {executando ? "Colocando em prática…" : "Pode, coloca em prática"}
              </button>
            </div>
          </div>
        )}
        {aviso && <p className="text-xs text-accent mt-3">{aviso}</p>}
      </section>

      {/* Números da semana */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mt-5">
        <div className="bg-panel border border-border rounded-2xl p-4">
          <div className="text-[11px] text-muted flex items-center gap-1.5"><Wallet size={12} /> Em caixa hoje</div>
          {editCaixa ? (
            <div className="flex gap-1.5 mt-1">
              <input autoFocus aria-label="Valor em caixa" value={caixaTxt} onChange={(e) => setCaixaTxt(e.target.value)} onKeyDown={(e) => e.key === "Enter" && salvarCaixa()} placeholder="60000" className={`${campo} py-1`} />
              <button onClick={salvarCaixa} aria-label="Salvar caixa" className="text-accent"><Check size={16} /></button>
            </div>
          ) : (
            <button onClick={() => { setCaixaTxt(String(r?.caixa ?? "")); setEditCaixa(true); }} className="text-white text-xl font-semibold mt-1 flex items-center gap-2 hover:text-accent">
              {brl(r?.caixa ?? 0)} <Pencil size={12} className="text-muted" />
            </button>
          )}
        </div>
        <div className="bg-panel border border-border rounded-2xl p-4">
          <div className="text-[11px] text-muted flex items-center gap-1.5"><ArrowUpCircle size={12} /> A pagar em 7 dias</div>
          <div className="text-white text-xl font-semibold mt-1">{brl(r?.aPagarSemana ?? 0)}</div>
          {!!r?.atrasadoPagar && <div className="text-[11px] text-red-300">{brl(r.atrasadoPagar)} atrasado</div>}
        </div>
        <div className="bg-panel border border-border rounded-2xl p-4">
          <div className="text-[11px] text-muted flex items-center gap-1.5"><ArrowDownCircle size={12} /> A receber em 7 dias</div>
          <div className="text-white text-xl font-semibold mt-1">{brl(r?.aReceberSemana ?? 0)}</div>
          {!!r?.atrasadoReceber && <div className="text-[11px] text-amber-300">+ {brl(r.atrasadoReceber)} atrasado para cobrar</div>}
        </div>
        <div className={`rounded-2xl p-4 border ${r && r.falta > 0 ? "bg-red-500/10 border-red-500/30" : "bg-panel border-border"}`}>
          <div className="text-[11px] text-muted flex items-center gap-1.5"><AlertTriangle size={12} /> Falta na semana</div>
          <div className={`text-xl font-semibold mt-1 ${r && r.falta > 0 ? "text-red-300" : "text-accent"}`}>{r && r.falta > 0 ? brl(r.falta) : "Nada"}</div>
        </div>
      </div>

      {/* Lançamentos */}
      <section className="bg-panel border border-border rounded-2xl p-5 mt-5">
        <div className="flex items-center gap-2 flex-wrap">
          {([["pagar", "A pagar"], ["receber", "A receber"], ["pagos", "Pagos"]] as const).map(([k, t]) => (
            <button key={k} onClick={() => setAba(k)} className={`text-sm px-3 py-1.5 rounded-full ${aba === k ? "bg-accent text-bg font-medium" : "text-muted hover:text-white"}`}>{t}</button>
          ))}
        </div>

        <div className="mt-3 divide-y divide-border">
          {r && lista.length === 0 && <p className="text-sm text-muted py-3">Nada aqui ainda.</p>}
          {lista.map((l) => {
            const atrasado = !l.pago_em && l.vencimento < hojeISO();
            return (
              <div key={l.id} className="py-2.5 flex items-center gap-3">
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-white">{l.descricao}{l.contacts?.name ? <span className="text-muted"> · {l.contacts.name}</span> : null}</div>
                  <div className={`text-[11px] ${atrasado ? "text-red-300" : "text-muted"}`}>
                    {l.pago_em ? `Pago em ${data(l.pago_em)}` : `${atrasado ? "Venceu" : "Vence"} em ${data(l.vencimento)}`}
                    {l.categoria ? ` · ${l.categoria}` : ""}
                  </div>
                </div>
                <div className={`text-sm font-semibold ${l.tipo === "entrada" ? "text-emerald-300" : "text-white"}`}>{l.tipo === "entrada" ? "+" : "−"} {brl(l.valor)}</div>
                {!l.pago_em && (
                  <button onClick={() => acaoLanc(l, "pagar")} className="text-[11px] border border-border rounded-full px-2.5 py-1 text-muted hover:text-white">
                    {l.tipo === "entrada" ? "Recebi" : "Paguei"}
                  </button>
                )}
                <button onClick={() => acaoLanc(l, "apagar")} aria-label={`Apagar ${l.descricao}`} className="text-muted hover:text-red-300 p-1"><Trash2 size={13} /></button>
              </div>
            );
          })}
        </div>

        <form onSubmit={lancar} className="mt-4 rounded-xl bg-panelmuted p-4">
          <div className="text-sm text-white font-medium flex items-center gap-2 mb-3"><Plus size={14} className="text-accent" /> Novo lançamento</div>
          <div className="flex gap-2 mb-3">
            {([["saida", "Conta a pagar"], ["entrada", "Valor a receber"]] as const).map(([k, t]) => (
              <button type="button" key={k} onClick={() => setNovo({ ...novo, tipo: k })} className={`text-xs px-3 py-1.5 rounded-full border ${novo.tipo === k ? "border-accent text-accent" : "border-border text-muted"}`}>{t}</button>
            ))}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input required aria-label="Descrição" placeholder={novo.tipo === "saida" ? "Ex.: Aluguel, fornecedor de toxina" : "Ex.: 2ª parcela harmonização"} value={novo.descricao} onChange={(e) => setNovo({ ...novo, descricao: e.target.value })} className={campo} />
            <input required aria-label="Valor" inputMode="decimal" placeholder="Valor (R$)" value={novo.valor} onChange={(e) => setNovo({ ...novo, valor: e.target.value })} className={campo} />
            <input required type="date" aria-label="Vencimento" value={novo.vencimento} onChange={(e) => setNovo({ ...novo, vencimento: e.target.value })} className={campo} />
            {novo.tipo === "entrada" ? (
              <>
                <input aria-label="Paciente" list="fin-pacientes" placeholder="Paciente (para a cobrança)" value={novo.paciente} onChange={(e) => setNovo({ ...novo, paciente: e.target.value })} className={campo} />
                <datalist id="fin-pacientes">{contatos.map((c) => <option key={c.id} value={c.name} />)}</datalist>
              </>
            ) : (
              <input aria-label="Categoria" placeholder="Categoria (ex.: aluguel, folha, insumos)" value={novo.categoria} onChange={(e) => setNovo({ ...novo, categoria: e.target.value })} className={campo} />
            )}
          </div>
          <button className="mt-3 bg-accent text-bg text-sm font-medium px-4 py-2 rounded-full">Lançar</button>
        </form>
      </section>
    </div>
  );
}
