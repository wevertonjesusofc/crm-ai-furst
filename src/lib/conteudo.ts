// Esteira de conteúdo: tudo gira em volta da LINHA EDITORIAL.
// O criador monta as pautas fixas do dia (formato, horário e o objetivo de
// cada uma), escolhe os dias e a rotina do agente. Ao "Aplicar", o sistema gera
// a grade do mês e todo o resto (pesquisa, ganchos, gravação, publicação e
// análise) passa a seguir esses horários. Sempre editável pelo criador.
// Arquivo puro: usado na tela e no servidor.

export type Formato = "video" | "carrossel";
export type StatusPeca = "planejado" | "roteiro" | "gravar" | "editando" | "aprovar" | "aprovado" | "publicado" | "analisado";

export type Pauta = {
  id: string;
  formato: Formato;
  horario: string; // "07:00"
  nome: string; // ex.: "Educativo · IA no marketing e vendas"
  objetivo: string; // o briefing que o agente segue para essa pauta
};

export type LinhaEditorial = {
  nicho: string;
  publico: string;
  tom: string;
  cta: string;
  dias: number[]; // 0 = domingo … 6 = sábado
  pautas: Pauta[];
  rotina: {
    pesquisa: string; // agente pesquisa referências e notícias
    ganchos: string; // manda ganchos e roteiros no Telegram para aprovar
    gravacaoDia: number; // dia da semana em que grava em lote
    gravacaoHora: string;
    analise: string; // olha as métricas do que foi ao ar
  };
  formatos: { nome: string; descricao: string }[];
};

export type Peca = {
  id?: string;
  data: string;
  horario: string;
  formato: Formato;
  tipo_conteudo: string | null;
  status: StatusPeca;
  titulo?: string | null;
  arquivo_url?: string | null;
};

export const DIAS_CURTO = ["Dom", "Seg", "Ter", "Qua", "Qui", "Sex", "Sáb"];
export const DIAS_LONGO = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];

export const STATUS: { id: StatusPeca; nome: string; cor: string }[] = [
  { id: "planejado", nome: "Planejado", cor: "bg-white/10 text-white/70" },
  { id: "roteiro", nome: "Roteiro", cor: "bg-sky-500/15 text-sky-300" },
  { id: "gravar", nome: "Gravar", cor: "bg-violet-500/15 text-violet-300" },
  { id: "editando", nome: "Editando", cor: "bg-amber-500/15 text-amber-300" },
  { id: "aprovar", nome: "Aprovar", cor: "bg-orange-500/15 text-orange-300" },
  { id: "aprovado", nome: "Aprovado · baixar", cor: "bg-accent/20 text-accent" },
  { id: "publicado", nome: "Publicado", cor: "bg-esmeralda/30 text-emerald-200" },
  { id: "analisado", nome: "Analisado", cor: "bg-emerald-400/20 text-emerald-300" },
];

// A primeira linha editorial (a do Weverton). Serve de ponto de partida e o
// criador muda tudo na tela.
export const LINHA_PADRAO: LinhaEditorial = {
  nicho: "IA aplicada a marketing e vendas para donos de negócio",
  publico: "Empresários, médicos e donos de clínica que querem vender mais usando IA no marketing e no comercial",
  tom: "Direto, próximo e conversado, mostrando na prática",
  cta: "Comenta a palavra que eu te mando",
  dias: [0, 1, 2, 3, 4, 5, 6],
  pautas: [
    {
      id: "p1",
      formato: "carrossel",
      horario: "07:00",
      nome: "Educativo · IA no marketing e vendas",
      objetivo:
        "Ensinar uma coisa prática de como usar IA dentro do negócio, no marketing e nas vendas. O leitor termina o carrossel sabendo o que fazer amanhã na empresa dele.",
    },
    {
      id: "p2",
      formato: "video",
      horario: "13:00",
      nome: "Conexão · curiosidade",
      objetivo:
        "Vídeo para trazer gente nova para o perfil: curiosidade e conexão (história, bastidor, opinião). Gancho forte nos primeiros 3 segundos, sem cara de aula.",
    },
    {
      id: "p3",
      formato: "carrossel",
      horario: "18:00",
      nome: "Quebra de padrão · IA gerando resultado",
      objetivo:
        "Capa com uma 'notícia' que choca e dá raiva (ex.: 'O banco X foi roubado e se você tem conta lá perdeu dinheiro sem saber'). Na segunda linha quebra tudo: 'Se você parou aqui, isso foi criado com IA. O banco não foi roubado.' Depois mostra como a IA fez aquilo e como usar no negócio. Sempre quebrando uma objeção, e aprendendo com as métricas quais capas param mais gente.",
    },
  ],
  rotina: { pesquisa: "08:00", ganchos: "09:00", gravacaoDia: 1, gravacaoHora: "14:00", analise: "21:00" },
  formatos: [
    { nome: "Formato 1 · Fala com legenda", descricao: "Você falando para a câmera, cortes secos e legenda da marca." },
    { nome: "Formato 2 · React", descricao: "Notícia ou vídeo de fora em cima, você reagindo embaixo." },
    { nome: "Formato 3 · Animação", descricao: "Desenho ou motion explicando enquanto você narra." },
  ],
};

// Para quem quer começar do zero (cliente novo do SaaS).
export const LINHA_EM_BRANCO: LinhaEditorial = {
  ...LINHA_PADRAO,
  nicho: "",
  publico: "",
  cta: "",
  pautas: [
    { id: "p1", formato: "carrossel", horario: "07:00", nome: "Carrossel da manhã", objetivo: "" },
    { id: "p2", formato: "video", horario: "12:00", nome: "Vídeo do dia", objetivo: "" },
  ],
};

const HORA = /^([01]\d|2[0-3]):[0-5]\d$/;
const hora = (v: unknown, padrao: string) => (typeof v === "string" && HORA.test(v) ? v : padrao);
const texto = (v: unknown, max = 300) => (typeof v === "string" ? v.slice(0, max) : "");
const entre = (v: unknown, min: number, max: number, padrao: number) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : padrao;
};

export const MAX_PAUTAS = 8;

// Limpa o que veio da tela (ou do banco) e completa com o padrão.
export function normalizarLinha(v: unknown): LinhaEditorial {
  const l = (v && typeof v === "object" ? v : {}) as Partial<LinhaEditorial>;
  const p = LINHA_PADRAO;
  const r = (l.rotina ?? {}) as Partial<LinhaEditorial["rotina"]>;
  const dias = Array.isArray(l.dias) ? Array.from(new Set(l.dias.map((d) => entre(d, 0, 6, -1)).filter((d) => d >= 0))).sort() : p.dias;
  const pautas = (Array.isArray(l.pautas) ? l.pautas : p.pautas)
    .slice(0, MAX_PAUTAS)
    .map((x, i) => ({
      id: texto(x?.id, 20) || `p${i + 1}`,
      formato: (x?.formato === "video" ? "video" : "carrossel") as Formato,
      horario: hora(x?.horario, "12:00"),
      nome: texto(x?.nome, 80).trim() || (x?.formato === "video" ? "Vídeo" : "Carrossel"),
      objetivo: texto(x?.objetivo, 1200),
    }))
    .sort((a, b) => a.horario.localeCompare(b.horario));
  const formatos = Array.isArray(l.formatos)
    ? l.formatos.map((f) => ({ nome: texto(f?.nome, 60).trim(), descricao: texto(f?.descricao, 300) })).filter((f) => f.nome)
    : p.formatos;
  return {
    nicho: texto(l.nicho ?? p.nicho, 160),
    publico: texto(l.publico ?? p.publico, 300),
    tom: texto(l.tom ?? p.tom, 200),
    cta: texto(l.cta ?? p.cta, 200),
    dias,
    pautas,
    rotina: {
      pesquisa: hora(r.pesquisa, p.rotina.pesquisa),
      ganchos: hora(r.ganchos, p.rotina.ganchos),
      gravacaoDia: entre(r.gravacaoDia, 0, 6, p.rotina.gravacaoDia),
      gravacaoHora: hora(r.gravacaoHora, p.rotina.gravacaoHora),
      analise: hora(r.analise, p.rotina.analise),
    },
    formatos: formatos.length ? formatos : p.formatos,
  };
}

export const contar = (l: LinhaEditorial) => ({
  videos: l.pautas.filter((p) => p.formato === "video").length,
  carrosseis: l.pautas.filter((p) => p.formato === "carrossel").length,
});

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// A grade do mês: cada dia escolhido recebe as pautas nos horários.
export function gerarGrade(linha: LinhaEditorial, inicio = new Date(), dias = 30): Peca[] {
  const pecas: Peca[] = [];
  for (let i = 0; i < dias; i++) {
    const d = new Date(inicio.getFullYear(), inicio.getMonth(), inicio.getDate() + i);
    if (!linha.dias.includes(d.getDay())) continue;
    for (const p of linha.pautas) pecas.push({ data: iso(d), horario: p.horario, formato: p.formato, tipo_conteudo: p.nome, status: "planejado" });
  }
  return pecas;
}

export type Momento = { hora: string; titulo: string; detalhe: string; icone: string; tipo: "agente" | "voce" | "publica" };

// Como fica um dia normal com essa linha editorial (o que o sistema faz e quando).
export function rotinaDoDia(linha: LinhaEditorial): Momento[] {
  const m: Momento[] = [
    { hora: linha.rotina.pesquisa, titulo: "Pesquisa", detalhe: "Referências, notícias e o que está bombando no seu nicho", icone: "🔎", tipo: "agente" },
    { hora: linha.rotina.ganchos, titulo: "Ganchos e roteiros no Telegram", detalhe: "Você aprova com um toque", icone: "💡", tipo: "voce" },
    ...linha.pautas.map((p) => ({
      hora: p.horario,
      titulo: `${p.formato === "video" ? "Vídeo" : "Carrossel"} no ar`,
      detalhe: p.nome,
      icone: p.formato === "video" ? "🎬" : "🖼️",
      tipo: "publica" as const,
    })),
    { hora: linha.rotina.analise, titulo: "Análise de métricas", detalhe: "O que deu bom, o que não deu e por quê", icone: "📊", tipo: "agente" },
  ];
  return m.sort((a, b) => a.hora.localeCompare(b.hora));
}

export function resumoDoMes(linha: LinhaEditorial, dias = 30) {
  const g = gerarGrade(linha, new Date(), dias);
  return {
    videos: g.filter((p) => p.formato === "video").length,
    carrosseis: g.filter((p) => p.formato === "carrossel").length,
    diasAtivos: new Set(g.map((p) => p.data)).size,
  };
}

export const horaBonita = (h: string) => (h.endsWith(":00") ? `${Number(h.slice(0, 2))}h` : h.replace(":", "h"));
