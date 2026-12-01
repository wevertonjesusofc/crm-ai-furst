import type { SupabaseClient } from "@supabase/supabase-js";

// Agente financeiro: olha o caixa, as contas da semana e, quando falta
// dinheiro, monta um plano para cobrir a diferença com o que já existe no
// CRM (cobranças atrasadas, retornos vencendo, negócios quase fechados que
// ficaram parados e orçamentos sem resposta).

export type Lancamento = {
  id: string;
  tipo: "entrada" | "saida";
  descricao: string;
  categoria: string | null;
  valor: number;
  vencimento: string;
  pago_em: string | null;
  contact_id: string | null;
  contacts?: { name: string; whatsapp: string | null; phone: string | null } | null;
};

export type TipoAcao = "cobranca" | "retorno" | "retomar" | "orcamento";
export type Acao = {
  chave: string;
  tipo: TipoAcao;
  contato_id: string | null;
  nome: string;
  telefone: string | null;
  valor: number;
  motivo: string;
  mensagem: string;
  deal_id?: string | null;
};

export type Resumo = {
  caixa: number;
  caixaAtualizadoEm: string | null;
  aPagarSemana: number;
  aReceberSemana: number;
  atrasadoPagar: number;
  atrasadoReceber: number;
  falta: number;
  lancamentos: Lancamento[];
  plano: Acao[];
  planoTotal: number;
  fala: string;
  semTabela: boolean;
};

const DIA = 86400000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
const reais = (v: number) => Number(v || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
const primeiro = (n: string) => (n || "").trim().split(/\s+/)[0] || "tudo bem";

export async function montarResumo(db: SupabaseClient, cid: string): Promise<Resumo> {
  const hoje = new Date();
  const hojeISO = iso(hoje);
  const fimSemana = iso(new Date(hoje.getTime() + 7 * DIA));
  const daqui14 = iso(new Date(hoje.getTime() + 14 * DIA));
  const ha3dias = new Date(hoje.getTime() - 3 * DIA).toISOString();

  const [{ data: clin }, { data: lanc, error: erroLanc }, { data: retornos }, { data: deals }, { data: etapas }, { data: orcs }] = await Promise.all([
    db.from("clinicas").select("caixa_atual, caixa_atualizado_em").eq("id", cid).maybeSingle(),
    db
      .from("financeiro_lancamentos")
      .select("id, tipo, descricao, categoria, valor, vencimento, pago_em, contact_id, contacts(name, whatsapp, phone)")
      .eq("clinica_id", cid)
      .order("vencimento"),
    db
      .from("procedimentos_realizados")
      .select("id, nome, valor, retorno_em, contact_id, contacts(name, whatsapp, phone)")
      .eq("clinica_id", cid)
      .eq("retorno_status", "pendente")
      .lte("retorno_em", daqui14),
    db
      .from("deals")
      .select("id, title, value, updated_at, stage_id, contact_id, contacts(name, whatsapp, phone)")
      .eq("clinica_id", cid)
      .eq("status", "open")
      .gt("value", 0)
      .lt("updated_at", ha3dias),
    db.from("pipeline_stages").select("id, name, position").eq("clinica_id", cid),
    db
      .from("orcamentos")
      .select("id, descricao, valor, enviado_em, contact_id, contacts(name, whatsapp, phone)")
      .eq("clinica_id", cid)
      .eq("status", "pendente")
      .lt("enviado_em", ha3dias),
  ]);

  const semTabela = !!erroLanc;
  const lancamentos = ((lanc ?? []) as unknown as Lancamento[]).map((l) => ({ ...l, valor: Number(l.valor) }));
  const abertos = lancamentos.filter((l) => !l.pago_em);
  const soma = (xs: Lancamento[]) => xs.reduce((s, l) => s + l.valor, 0);
  const caixa = Number(clin?.caixa_atual ?? 0);
  const aPagarSemana = soma(abertos.filter((l) => l.tipo === "saida" && l.vencimento <= fimSemana));
  const atrasadoPagar = soma(abertos.filter((l) => l.tipo === "saida" && l.vencimento < hojeISO));
  // O que entra na semana sem precisar fazer nada (ainda não venceu).
  const aReceberSemana = soma(abertos.filter((l) => l.tipo === "entrada" && l.vencimento >= hojeISO && l.vencimento <= fimSemana));
  const atrasadoReceber = soma(abertos.filter((l) => l.tipo === "entrada" && l.vencimento < hojeISO));
  const falta = Math.max(0, aPagarSemana - caixa - aReceberSemana);

  // Candidatos a gerar dinheiro, do mais certo para o menos certo.
  type C = { name: string; whatsapp: string | null; phone: string | null } | null;
  const tel = (c: C) => c?.whatsapp || c?.phone || null;
  const acoes: Acao[] = [];

  for (const l of abertos.filter((x) => x.tipo === "entrada" && x.vencimento < hojeISO)) {
    const c = l.contacts ?? null;
    const dias = Math.round((hoje.getTime() - new Date(l.vencimento + "T12:00:00").getTime()) / DIA);
    acoes.push({
      chave: `cobranca:${l.id}`,
      tipo: "cobranca",
      contato_id: l.contact_id,
      nome: c?.name ?? l.descricao,
      telefone: tel(c),
      valor: l.valor,
      motivo: `${l.descricao} · venceu há ${dias} dia${dias === 1 ? "" : "s"}`,
      mensagem: `Oi, ${primeiro(c?.name ?? "")}! Tudo bem? Passando para lembrar do pagamento de ${reais(l.valor)} referente a ${l.descricao.toLowerCase()}, que venceu dia ${l.vencimento.split("-").reverse().join("/")}. Consegue acertar hoje? Se ficar mais fácil, te mando o Pix por aqui.`,
    });
  }

  const posicao = new Map((etapas ?? []).map((e) => [e.id as string, Number(e.position)]));
  const maxPos = Math.max(1, ...Array.from(posicao.values()));
  for (const d of deals ?? []) {
    const c = d.contacts as unknown as C;
    const pos = posicao.get(d.stage_id as string) ?? 0;
    // "Quase fechado": da metade do funil para frente.
    if (pos < maxPos / 2) continue;
    const dias = Math.round((hoje.getTime() - new Date(d.updated_at as string).getTime()) / DIA);
    acoes.push({
      chave: `retomar:${d.id}`,
      tipo: "retomar",
      contato_id: d.contact_id as string,
      deal_id: d.id as string,
      nome: c?.name ?? (d.title as string),
      telefone: tel(c),
      valor: Number(d.value),
      motivo: `Estava quase fechado e ficou ${dias} dias sem resposta da clínica`,
      mensagem: `Oi, ${primeiro(c?.name ?? "")}! Aqui é da clínica. Quero te pedir desculpa pela demora em te dar retorno, falhamos com você. Ainda faz sentido a gente seguir com o seu tratamento? Consigo te encaixar ainda esta semana.`,
    });
  }

  for (const o of orcs ?? []) {
    const c = o.contacts as unknown as C;
    acoes.push({
      chave: `orcamento:${o.id}`,
      tipo: "orcamento",
      contato_id: o.contact_id as string,
      nome: c?.name ?? "Paciente",
      telefone: tel(c),
      valor: Number(o.valor),
      motivo: `Orçamento de ${o.descricao} sem resposta`,
      mensagem: `Oi, ${primeiro(c?.name ?? "")}! Tudo bem? Ficou alguma dúvida sobre o orçamento de ${String(o.descricao).toLowerCase()}? Se quiser, consigo uma condição especial para fechar esta semana.`,
    });
  }

  for (const r of retornos ?? []) {
    const c = r.contacts as unknown as C;
    acoes.push({
      chave: `retorno:${r.id}`,
      tipo: "retorno",
      contato_id: r.contact_id as string,
      nome: c?.name ?? "Paciente",
      telefone: tel(c),
      valor: Number(r.valor),
      motivo: `Retorno de ${r.nome} ${String(r.retorno_em) < hojeISO ? "atrasado" : "vencendo"} (${String(r.retorno_em).split("-").reverse().join("/")})`,
      mensagem: `Oi, ${primeiro(c?.name ?? "")}! Está chegando a hora do seu retorno de ${String(r.nome).toLowerCase()}. Quer que eu já reserve um horário para você esta semana?`,
    });
  }

  // Ordem: cobrança (dinheiro que já é seu), depois quase fechados, orçamentos e retornos.
  const peso: Record<TipoAcao, number> = { cobranca: 0, retomar: 1, orcamento: 2, retorno: 3 };
  acoes.sort((a, b) => peso[a.tipo] - peso[b.tipo] || b.valor - a.valor);

  let plano = acoes;
  if (falta > 0) {
    // Pega até cobrir a falta com folga de 20% (nem todo mundo vai responder).
    plano = [];
    let soma = 0;
    for (const a of acoes) {
      plano.push(a);
      soma += a.valor;
      if (soma >= falta * 1.2) break;
    }
  }
  const planoTotal = plano.reduce((s, a) => s + a.valor, 0);

  let fala: string;
  if (semTabela)
    fala = `O financeiro ainda não está ligado no banco (falta rodar a supabase_migration_032_financeiro.sql). Enquanto isso, já achei ${reais(acoes.reduce((s, a) => s + a.valor, 0))} parado em cobranças, retornos e negócios esquecidos.`;
  else if (aPagarSemana === 0 && caixa === 0)
    fala = "Ainda não tenho os números da clínica. Me diga quanto tem em caixa hoje e lance as contas a pagar e a receber, que eu acompanho a semana com você.";
  else if (falta > 0)
    fala =
      `Essa semana você tem ${reais(aPagarSemana)} em contas a pagar e ${reais(caixa)} em caixa` +
      (aReceberSemana ? `, mais ${reais(aReceberSemana)} para entrar` : "") +
      `. Faltam ${reais(falta)}. ` +
      (plano.length
        ? `Montei um plano com ${plano.length} ação${plano.length === 1 ? "" : "ões"} que somam ${reais(planoTotal)}. Posso colocar em prática?`
        : "Não achei cobranças, retornos ou negócios parados para cobrir isso. Vale olhar o funil e as contas que dá para adiar.");
  else
    fala =
      `Semana tranquila: ${reais(aPagarSemana)} a pagar e ${reais(caixa + aReceberSemana)} entre caixa e o que vai entrar. ` +
      (acoes.length ? `Mesmo assim, tem ${reais(acoes.reduce((s, a) => s + a.valor, 0))} parado em cobranças, retornos e negócios esquecidos.` : "");

  return {
    caixa,
    caixaAtualizadoEm: (clin?.caixa_atualizado_em as string) ?? null,
    aPagarSemana,
    aReceberSemana,
    atrasadoPagar,
    atrasadoReceber,
    falta,
    lancamentos,
    plano,
    planoTotal,
    fala,
    semTabela,
  };
}

const TITULO: Record<TipoAcao, string> = {
  cobranca: "Cobrar",
  retomar: "Retomar (pedir desculpa pela demora)",
  orcamento: "Retomar orçamento",
  retorno: "Agendar retorno",
};

// "Pode": vira tarefa para o time, com a mensagem pronta.
export async function executarPlano(db: SupabaseClient, cid: string, plano: Acao[]) {
  const hoje = iso(new Date());
  const linhas = plano.map((a) => ({
    clinica_id: cid,
    contact_id: a.contato_id,
    deal_id: a.deal_id ?? null,
    title: `${TITULO[a.tipo]}: ${a.nome} (${reais(a.valor)})`,
    due_date: hoje,
    done: false,
  }));
  if (!linhas.length) return 0;
  const { error } = await db.from("tasks").insert(linhas);
  if (error) throw new Error(error.message);
  // Registra a mensagem sugerida no histórico do paciente.
  const notas = plano
    .filter((a) => a.contato_id)
    .map((a) => ({ clinica_id: cid, contact_id: a.contato_id, deal_id: a.deal_id ?? null, type: "note", description: `Agente financeiro · ${a.motivo}\nMensagem sugerida: ${a.mensagem}` }));
  if (notas.length) await db.from("activities").insert(notas);
  return linhas.length;
}
