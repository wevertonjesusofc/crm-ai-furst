"use client";

// Esteira do mês: cada vídeo e carrossel da grade gerada pela linha editorial,
// do planejado até o analisado. Aprovado fica pronto para baixar.

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Download, Pencil, Video, LayoutGrid } from "lucide-react";
import { STATUS, DIAS_LONGO, gerarGrade, horaBonita, type Peca, type StatusPeca } from "@/lib/conteudo";
import { apiConteudo, type DadosConteudo } from "./api";

const hojeISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

function rotuloDia(data: string) {
  const d = new Date(data + "T12:00:00");
  const hoje = hojeISO();
  const amanha = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  const nome = data === hoje ? "Hoje" : data === amanha ? "Amanhã" : DIAS_LONGO[d.getDay()][0].toUpperCase() + DIAS_LONGO[d.getDay()].slice(1);
  return `${nome} · ${data.split("-").reverse().slice(0, 2).join("/")}`;
}

export default function EsteiraPage() {
  const [d, setD] = useState<DadosConteudo | null>(null);
  const [erro, setErro] = useState("");
  const [filtro, setFiltro] = useState<StatusPeca | "todos">("todos");

  const carregar = () =>
    apiConteudo()
      .then(setD)
      .catch((e) => setErro((e as Error).message));
  useEffect(() => {
    carregar();
  }, []);

  // Sem grade aplicada ainda: mostra a prévia do que a linha editorial vai gerar.
  const previa = !!d && d.pecas.length === 0;
  const pecas: (Peca & { id?: string })[] = useMemo(() => {
    if (!d) return [];
    return previa ? gerarGrade(d.linha) : d.pecas.filter((p) => p.data >= hojeISO());
  }, [d, previa]);

  const contagem = useMemo(() => {
    const m = new Map<StatusPeca, number>();
    for (const p of pecas) m.set(p.status, (m.get(p.status) ?? 0) + 1);
    return m;
  }, [pecas]);

  const porDia = useMemo(() => {
    const m = new Map<string, typeof pecas>();
    for (const p of pecas.filter((x) => filtro === "todos" || x.status === filtro)) m.set(p.data, [...(m.get(p.data) ?? []), p]);
    return Array.from(m.entries());
  }, [pecas, filtro]);

  async function mudar(id: string, status: StatusPeca) {
    setD((x) => (x ? { ...x, pecas: x.pecas.map((p) => (p.id === id ? { ...p, status } : p)) } : x));
    try {
      await apiConteudo("status", { id, status });
    } catch (e) {
      setErro((e as Error).message);
      carregar();
    }
  }

  return (
    <div className="mx-4 sm:mx-8 pt-8 pb-16 max-w-5xl">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-white">Esteira do mês</h1>
          <p className="text-muted text-sm mt-0.5">Tudo que a sua linha editorial colocou na grade, do roteiro até a análise.</p>
        </div>
        <Link href="/conteudo/linha-editorial" className="inline-flex items-center gap-2 border border-accent/50 text-white text-sm px-4 py-2 rounded-full">
          <Pencil size={14} /> Linha editorial
        </Link>
      </div>
      {erro && <p className="mt-3 text-red-400 text-sm">{erro}</p>}
      {d?.semTabela && <p className="mt-3 text-amber-300 text-sm">Prévia: falta rodar a supabase_migration_033_conteudo.sql no Supabase para a grade ficar salva.</p>}
      {previa && !d?.semTabela && (
        <p className="mt-3 text-amber-300 text-sm">
          Prévia da grade. Aperte <Link href="/conteudo/linha-editorial" className="underline">Aplicar linha editorial</Link> para ela valer.
        </p>
      )}

      {/* Funil da esteira */}
      <div className="mt-6 flex gap-2 overflow-x-auto pb-1">
        <button onClick={() => setFiltro("todos")} className={`shrink-0 rounded-xl px-3 py-2 text-left border ${filtro === "todos" ? "border-accent bg-accent/10" : "border-border bg-panel"}`}>
          <div className="font-serif text-xl text-white">{pecas.length}</div>
          <div className="text-[11px] text-muted">Tudo</div>
        </button>
        {STATUS.map((s) => (
          <button
            key={s.id}
            onClick={() => setFiltro(s.id)}
            className={`shrink-0 rounded-xl px-3 py-2 text-left border ${filtro === s.id ? "border-accent bg-accent/10" : "border-border bg-panel"}`}
          >
            <div className="font-serif text-xl text-white">{contagem.get(s.id) ?? 0}</div>
            <div className="text-[11px] text-muted whitespace-nowrap">{s.nome}</div>
          </button>
        ))}
      </div>

      <div className="mt-6 space-y-5">
        {!d && !erro && <p className="text-muted text-sm">Carregando a grade…</p>}
        {d && porDia.length === 0 && <p className="text-muted text-sm">Nada nessa etapa.</p>}
        {porDia.map(([data, lista]) => (
          <section key={data}>
            <h2 className="text-[11px] uppercase tracking-[0.18em] text-accent font-semibold">{rotuloDia(data)}</h2>
            <div className="mt-2 space-y-2">
              {lista.map((p, i) => {
                const s = STATUS.find((x) => x.id === p.status)!;
                return (
                  <div key={p.id ?? `${data}-${i}`} className="flex items-center gap-3 rounded-xl border border-border bg-panel px-4 py-3">
                    <span className="font-serif text-lg text-white w-12 shrink-0">{horaBonita(p.horario)}</span>
                    <span className="w-8 h-8 rounded-full bg-bg/60 flex items-center justify-center text-accent shrink-0">
                      {p.formato === "video" ? <Video size={15} /> : <LayoutGrid size={15} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm text-white truncate">{p.titulo || p.tipo_conteudo || (p.formato === "video" ? "Vídeo" : "Carrossel")}</div>
                      <div className="text-xs text-muted">{p.formato === "video" ? "Vídeo" : "Carrossel"}{p.titulo && p.tipo_conteudo ? ` · ${p.tipo_conteudo}` : ""}</div>
                    </div>
                    {p.arquivo_url && (
                      <a href={p.arquivo_url} target="_blank" rel="noreferrer" aria-label="Baixar" className="p-2 text-accent">
                        <Download size={16} />
                      </a>
                    )}
                    {p.id && d?.podeEditar !== undefined ? (
                      <select
                        aria-label="Etapa"
                        value={p.status}
                        onChange={(e) => mudar(p.id!, e.target.value as StatusPeca)}
                        className={`text-xs rounded-full px-2.5 py-1 border-0 focus:outline-none ${s.cor}`}
                      >
                        {STATUS.map((x) => (
                          <option key={x.id} value={x.id} className="bg-panel text-white">
                            {x.nome}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span className={`text-xs rounded-full px-2.5 py-1 ${s.cor}`}>{s.nome}</span>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
