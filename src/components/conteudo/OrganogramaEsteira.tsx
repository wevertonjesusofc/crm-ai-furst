"use client";

// Organograma da esteira de conteúdo, desenhado (não uma lista).
// No topo está a LINHA EDITORIAL: tudo embaixo dela lê os horários e as
// quantidades que o criador aplicou. Do lado, o Cérebro (aprende com cada
// ajuste e com as métricas) e o Instagram conectado (publica no horário).

import { useEffect, useState } from "react";
import Link from "next/link";
import { Pencil } from "lucide-react";
import { LINHA_PADRAO, DIAS_LONGO, contar, horaBonita, rotinaDoDia, type LinhaEditorial } from "@/lib/conteudo";
import { apiConteudo } from "./api";

type Estilo = "card" | "raiz" | "decisao" | "entrega" | "lado";
type No = { id: string; x: number; y: number; w: number; h?: number; icone: string; titulo: string; sub: string; estilo?: Estilo; selo?: string };
type Aresta = { de: string; para: string; tracejada?: boolean; rotulo?: string; via?: "direita" | "esquerda" | "lado" };

const W = 1120;
const H = 1760;
const OURO = "#C9A96E";
const VERDE = "#0F7A5A";

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
const horas = (hs: string[]) => hs.map(horaBonita).join(" e ");

function diasTexto(dias: number[]) {
  if (dias.length === 7) return "todos os dias";
  if (dias.join() === "1,2,3,4,5") return "de segunda a sexta";
  if (dias.join() === "1,2,3,4,5,6") return "de segunda a sábado";
  return dias.map((d) => DIAS_LONGO[d]).join(", ");
}

function montar(l: LinhaEditorial): { nos: No[]; arestas: Aresta[] } {
  const { videos, carrosseis } = contar(l);
  const qtd = [videos ? plural(videos, "vídeo", "vídeos") : "", carrosseis ? plural(carrosseis, "carrossel", "carrosséis") : ""].filter(Boolean).join(" + ");
  const horasDe = (f: "video" | "carrossel") => horas(l.pautas.filter((p) => p.formato === f).map((p) => p.horario));
  const formatos = l.formatos.map((f) => f.nome.split("·").pop()!.trim()).join(" · ");
  const nos: No[] = [
    { id: "raiz", x: 560, y: 30, w: 400, h: 132, icone: "🧭", titulo: "Linha editorial", sub: `${qtd || "nada"} por dia, ${diasTexto(l.dias)}`, estilo: "raiz", selo: "você aplica, tudo gira em volta" },
    { id: "zernio", x: 150, y: 48, w: 240, h: 96, icone: "📱", titulo: "Instagram conectado", sub: "via Zernio · publica no horário", estilo: "lado" },
    { id: "cerebro", x: 970, y: 48, w: 240, h: 96, icone: "🧠", titulo: "Cérebro do criador", sub: "perfil · referências · regras · exemplos", estilo: "lado" },
    { id: "pesquisa", x: 560, y: 235, w: 310, icone: "🔎", titulo: "Agente de pesquisa", sub: `todo dia ${horaBonita(l.rotina.pesquisa)} · referências, notícias e o que está bombando` },
    { id: "ganchos", x: 560, y: 405, w: 310, icone: "💡", titulo: "Ganchos e roteiros", sub: `${horaBonita(l.rotina.ganchos)} · ideia vira vídeo ou carrossel` },
    { id: "aprova", x: 560, y: 580, w: 340, icone: "✅", titulo: "Você aprova", sub: "com um toque, no Telegram", estilo: "decisao" },
    { id: "carrossel", x: 270, y: 770, w: 300, icone: "🖼️", titulo: "Agente de carrossel", sub: l.pautas.filter((p) => p.formato === "carrossel").map((p) => `${horaBonita(p.horario)} ${p.nome.split("·")[0].trim().toLowerCase()}`).join(" · ") || "nenhum por enquanto" },
    { id: "grava", x: 850, y: 770, w: 300, icone: "🎙️", titulo: "Você grava em lote", sub: `${DIAS_LONGO[l.rotina.gravacaoDia]} ${horaBonita(l.rotina.gravacaoHora)} · grava o mês de uma vez` },
    { id: "telas", x: 270, y: 940, w: 300, icone: "👀", titulo: "Aprova as telas", sub: "ou pede ajuste por texto ou áudio" },
    { id: "edicao", x: 850, y: 940, w: 300, icone: "🎬", titulo: "Agente de edição", sub: formatos },
    { id: "ajuste", x: 850, y: 1110, w: 300, icone: "🔁", titulo: "Aprova ou pede ajuste", sub: "texto ou áudio · o ajuste vira regra" },
    { id: "biblioteca", x: 560, y: 1290, w: 360, icone: "📚", titulo: "Biblioteca", sub: "aprovado fica salvo, pronto pra baixar", estilo: "entrega" },
    {
      id: "publica",
      x: 560,
      y: 1460,
      w: 360,
      icone: "🚀",
      titulo: "Publicação na grade",
      sub: [videos ? `vídeo ${horasDe("video")}` : "", carrosseis ? `carrossel ${horasDe("carrossel")}` : ""].filter(Boolean).join(" · "),
    },
    { id: "analise", x: 560, y: 1630, w: 360, icone: "📊", titulo: "Análise de métricas", sub: `${horaBonita(l.rotina.analise)} · o que deu bom, o que não deu e por quê` },
  ];
  const arestas: Aresta[] = [
    { de: "raiz", para: "pesquisa" },
    { de: "pesquisa", para: "ganchos" },
    { de: "ganchos", para: "aprova", rotulo: "Telegram" },
    { de: "aprova", para: "carrossel", rotulo: "ideias de carrossel" },
    { de: "aprova", para: "grava", rotulo: "roteiros" },
    { de: "carrossel", para: "telas" },
    { de: "grava", para: "edicao", rotulo: "vídeo bruto · Telegram" },
    { de: "edicao", para: "ajuste" },
    { de: "telas", para: "biblioteca" },
    { de: "ajuste", para: "biblioteca", rotulo: "aprovado" },
    { de: "biblioteca", para: "publica" },
    { de: "publica", para: "analise" },
    { de: "raiz", para: "cerebro", tracejada: true, via: "lado" },
    { de: "raiz", para: "zernio", tracejada: true, via: "lado" },
    { de: "ajuste", para: "cerebro", tracejada: true, via: "direita", rotulo: "ajuste vira regra" },
    { de: "analise", para: "cerebro", tracejada: true, via: "direita", rotulo: "o que funcionou" },
    { de: "zernio", para: "publica", tracejada: true, via: "esquerda", rotulo: "publica sozinho" },
  ];
  return { nos, arestas };
}

const alt = (n: No) => n.h ?? 104;

function caminho(a: Aresta, nos: Map<string, No>) {
  const p = nos.get(a.de)!;
  const q = nos.get(a.para)!;
  let P0: [number, number], P1: [number, number], P2: [number, number], P3: [number, number];
  if (a.via === "lado") {
    // Da lateral da raiz até a lateral do nó do lado.
    const dir = q.x > p.x ? 1 : -1;
    P0 = [p.x + (dir * p.w) / 2, p.y + alt(p) / 2];
    P3 = [q.x - (dir * q.w) / 2, q.y + alt(q) / 2];
    P1 = [P0[0] + dir * 40, P0[1]];
    P2 = [P3[0] - dir * 40, P3[1]];
  } else if (a.via === "direita") {
    // Sobe pela margem direita até o Cérebro.
    P0 = [p.x + p.w / 2, p.y + alt(p) / 2];
    P3 = [q.x, q.y + alt(q)];
    P1 = [W - 30, P0[1]];
    P2 = [W - 30 + (a.de === "analise" ? 0 : -20), q.y + alt(q) + 260];
  } else if (a.via === "esquerda") {
    // Desce pela margem esquerda até a publicação.
    P0 = [p.x, p.y + alt(p)];
    P3 = [q.x - q.w / 2, q.y + alt(q) / 2];
    P1 = [p.x - 40, P0[1] + 700];
    P2 = [40, P3[1]];
  } else {
    P0 = [p.x, p.y + alt(p)];
    P3 = [q.x, q.y];
    const m = (P0[1] + P3[1]) / 2;
    P1 = [P0[0], m];
    P2 = [P3[0], m];
  }
  const d = `M ${P0[0]} ${P0[1]} C ${P1[0]} ${P1[1]}, ${P2[0]} ${P2[1]}, ${P3[0]} ${P3[1]}`;
  const meio: [number, number] = [(P0[0] + 3 * P1[0] + 3 * P2[0] + P3[0]) / 8, (P0[1] + 3 * P1[1] + 3 * P2[1] + P3[1]) / 8];
  return { d, meio, fim: P3 };
}

function Cartao({ n }: { n: No }) {
  const e = n.estilo ?? "card";
  const base = "absolute rounded-2xl flex flex-col items-center justify-center text-center px-4 py-3 shadow-[0_6px_20px_-8px_rgba(11,74,59,0.35)]";
  const cor =
    e === "raiz"
      ? "bg-[#0B4A3B] text-white ring-4 ring-[#C9A96E]/40"
      : e === "decisao"
        ? "bg-[#0B4A3B] text-white ring-4 ring-[#0B4A3B]/15"
        : e === "entrega"
          ? "bg-[#C9A96E] text-[#1d1a14]"
          : e === "lado"
            ? "bg-white/80 text-[#14231e] border-2 border-dashed border-[#0F7A5A]/50"
            : "bg-white text-[#14231e] border border-[#e8e1d1]";
  const sub = e === "raiz" || e === "decisao" ? "text-[#E9D8B4]" : e === "entrega" ? "text-[#3b3121]" : "text-[#5b6b64]";
  return (
    <div className={`${base} ${cor}`} style={{ left: n.x - n.w / 2, top: n.y, width: n.w, height: alt(n) }}>
      <div className="text-xl leading-none">{n.icone}</div>
      <div className={`font-bold mt-1 ${e === "raiz" ? "text-[26px] font-serif" : "text-[17px]"}`}>{n.titulo}</div>
      <div className={`text-[12.5px] leading-snug mt-0.5 ${sub}`}>{n.sub}</div>
      {n.selo && <div className="mt-1.5 text-[11px] uppercase tracking-wider text-[#C9A96E] font-semibold">{n.selo}</div>}
    </div>
  );
}

export default function OrganogramaEsteira() {
  const [linha, setLinha] = useState<LinhaEditorial>(LINHA_PADRAO);
  const [aviso, setAviso] = useState("");
  const [aplicada, setAplicada] = useState<string | null>(null);

  useEffect(() => {
    apiConteudo()
      .then((d) => {
        setLinha(d.linha);
        setAplicada(d.aplicadaEm);
        if (d.semTabela) setAviso("Mostrando a linha editorial padrão: falta rodar a supabase_migration_033_conteudo.sql no Supabase.");
      })
      .catch((e) => setAviso((e as Error).message));
  }, []);

  const { nos, arestas } = montar(linha);
  const mapa = new Map(nos.map((n) => [n.id, n]));
  const dia = rotinaDoDia(linha);

  return (
    <div className="mx-4 sm:mx-8 pt-8 pb-10">
      <div className="flex items-start justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-semibold text-white">Organograma da esteira</h1>
          <p className="text-muted text-sm mt-0.5">
            Da pesquisa à análise: tudo segue a sua linha editorial.{" "}
            {aplicada ? `Aplicada em ${new Date(aplicada).toLocaleDateString("pt-BR")}.` : "Ainda não aplicada: mostrando o padrão."}
          </p>
        </div>
        <Link href="/conteudo/linha-editorial" className="inline-flex items-center gap-2 bg-accent text-bg text-sm font-medium px-4 py-2 rounded-full">
          <Pencil size={15} /> Editar linha editorial
        </Link>
      </div>
      {aviso && <p className="mt-3 text-amber-300 text-sm">{aviso}</p>}

      <div className="mt-6 rounded-3xl overflow-x-auto border border-border">
        <div
          className="relative mx-auto"
          style={{
            width: W,
            height: H,
            backgroundColor: "#F5F1E8",
            backgroundImage: "linear-gradient(#e9e2d2 1px, transparent 1px), linear-gradient(90deg, #e9e2d2 1px, transparent 1px)",
            backgroundSize: "40px 40px",
          }}
        >
          <svg className="absolute inset-0" width={W} height={H} aria-hidden>
            <defs>
              <marker id="seta" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
                <circle cx="5" cy="5" r="4" fill={OURO} />
              </marker>
            </defs>
            {arestas.map((a) => {
              const c = caminho(a, mapa);
              return (
                <path
                  key={a.de + a.para}
                  d={c.d}
                  fill="none"
                  stroke={a.tracejada ? VERDE : OURO}
                  strokeWidth={a.tracejada ? 2.5 : 3.5}
                  strokeDasharray={a.tracejada ? "3 7" : undefined}
                  strokeLinecap="round"
                  markerEnd={a.tracejada ? undefined : "url(#seta)"}
                />
              );
            })}
          </svg>
          {arestas
            .filter((a) => a.rotulo)
            .map((a) => {
              const { meio } = caminho(a, mapa);
              return (
                <span
                  key={"r" + a.de + a.para}
                  className="absolute -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full border-2 border-[#0F7A5A] bg-white px-3 py-0.5 text-[12.5px] font-semibold text-[#0F7A5A]"
                  style={{ left: meio[0], top: meio[1] }}
                >
                  {a.rotulo}
                </span>
              );
            })}
          {nos.map((n) => (
            <Cartao key={n.id} n={n} />
          ))}
        </div>
      </div>

      {/* Um dia normal com essa linha editorial */}
      <section className="mt-6 rounded-3xl border border-border bg-panel p-5">
        <h2 className="text-[11px] uppercase tracking-[0.2em] text-accent font-semibold">Seu dia com essa linha editorial</h2>
        <div className="mt-4 overflow-x-auto">
          <ol className="relative flex min-w-max gap-0">
            {dia.map((m, i) => (
              <li key={i} className="relative w-44 pr-4">
                <div className="flex items-center">
                  <span className={`w-3.5 h-3.5 rounded-full shrink-0 ${m.tipo === "publica" ? "bg-accent" : m.tipo === "voce" ? "bg-white" : "bg-esmeralda"}`} />
                  {i < dia.length - 1 && <span className="h-0.5 flex-1 bg-white/15" />}
                </div>
                <div className="mt-2 font-serif text-2xl text-white">{horaBonita(m.hora)}</div>
                <div className="text-sm text-white mt-0.5">
                  {m.icone} {m.titulo}
                </div>
                <div className="text-xs text-muted mt-0.5 leading-snug">{m.detalhe}</div>
              </li>
            ))}
          </ol>
        </div>
        <p className="text-xs text-muted mt-4">
          E {DIAS_LONGO[linha.rotina.gravacaoDia]} às {horaBonita(linha.rotina.gravacaoHora)} você grava em lote: manda os vídeos no Telegram e a edição volta para você aprovar.
        </p>
      </section>

      <div className="mt-6 rounded-2xl bg-[#0B4A3B] px-5 py-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-white text-[15px] font-semibold">
        <span>🧭 linha editorial</span>→<span>🔎 pesquisa</span>→<span>✅ você aprova</span>→<span>🖼️ carrossel · 🎬 vídeo</span>→<span>📚 biblioteca</span>→
        <span>🚀 publica</span>→<span>📊 analisa e aprende</span>
      </div>
    </div>
  );
}
