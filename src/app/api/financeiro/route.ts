import { NextRequest, NextResponse } from "next/server";
import { clientFromRequest, serviceClient } from "@/lib/supabaseServer";
import { clinicaDoUsuario } from "@/lib/integracoes/servidor";
import { montarResumo, executarPlano } from "@/lib/financeiro";

// Financeiro da clínica + agente financeiro.
// GET  /api/financeiro                      resumo da semana e plano de ação
// POST /api/financeiro?acao=caixa           {valor}
// POST /api/financeiro?acao=lancar          {tipo, descricao, categoria, valor, vencimento, contact_id}
// POST /api/financeiro?acao=pagar           {id}   (soma/subtrai do caixa)
// POST /api/financeiro?acao=apagar          {id}
// POST /api/financeiro?acao=executar        {chaves: string[]}  vira tarefa com a mensagem pronta

export const dynamic = "force-dynamic";

async function contexto(req: NextRequest) {
  const db = serviceClient();
  if (!db) return { erro: NextResponse.json({ error: "Servidor sem SUPABASE_SERVICE_ROLE_KEY." }, { status: 500 }) };
  const { data: u } = await clientFromRequest(req).auth.getUser();
  if (!u.user) return { erro: NextResponse.json({ error: "Faça login de novo." }, { status: 401 }) };
  const { clinicaId, podeEditar } = await clinicaDoUsuario(db, u.user.id);
  if (!clinicaId) return { erro: NextResponse.json({ error: "Usuário sem clínica." }, { status: 403 }) };
  if (!podeEditar) return { erro: NextResponse.json({ error: "O financeiro é só do dono e de quem tem acesso total." }, { status: 403 }) };
  return { db, cid: clinicaId };
}

const semMigration = (m: string) => /financeiro_lancamentos|caixa_atual/.test(m);

export async function GET(req: NextRequest) {
  const c = await contexto(req);
  if ("erro" in c) return c.erro;
  try {
    return NextResponse.json(await montarResumo(c.db, c.cid));
  } catch (e) {
    const m = (e as Error).message;
    return NextResponse.json({ error: semMigration(m) ? "Falta rodar a supabase_migration_032_financeiro.sql no Supabase." : m }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const c = await contexto(req);
  if ("erro" in c) return c.erro;
  const { db, cid } = c;
  const acao = req.nextUrl.searchParams.get("acao");
  const b = await req.json().catch(() => ({}));
  const num = (v: unknown) => Math.round(Number(String(v ?? "").replace(/\./g, "").replace(",", ".")) * 100) / 100;

  if (acao === "caixa") {
    const valor = num(b.valor);
    if (!Number.isFinite(valor)) return NextResponse.json({ error: "Valor inválido." }, { status: 400 });
    const { error } = await db.from("clinicas").update({ caixa_atual: valor, caixa_atualizado_em: new Date().toISOString() }).eq("id", cid);
    if (error) return NextResponse.json({ error: semMigration(error.message) ? "Falta rodar a supabase_migration_032_financeiro.sql no Supabase." : error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (acao === "lancar") {
    const valor = num(b.valor);
    const tipo = b.tipo === "entrada" ? "entrada" : "saida";
    const descricao = typeof b.descricao === "string" ? b.descricao.trim().slice(0, 120) : "";
    const vencimento = typeof b.vencimento === "string" && /^\d{4}-\d{2}-\d{2}$/.test(b.vencimento) ? b.vencimento : null;
    if (!descricao || !vencimento || !(valor > 0)) return NextResponse.json({ error: "Preencha descrição, valor e vencimento." }, { status: 400 });
    const { error } = await db.from("financeiro_lancamentos").insert({
      clinica_id: cid,
      tipo,
      descricao,
      categoria: typeof b.categoria === "string" && b.categoria.trim() ? b.categoria.trim().slice(0, 40) : null,
      valor,
      vencimento,
      contact_id: typeof b.contact_id === "string" && b.contact_id ? b.contact_id : null,
    });
    if (error) return NextResponse.json({ error: semMigration(error.message) ? "Falta rodar a supabase_migration_032_financeiro.sql no Supabase." : error.message }, { status: 500 });
    return NextResponse.json({ ok: true });
  }

  if (acao === "pagar" || acao === "apagar") {
    const { data: l } = await db.from("financeiro_lancamentos").select("id, tipo, valor, pago_em").eq("id", b.id).eq("clinica_id", cid).maybeSingle();
    if (!l) return NextResponse.json({ error: "Lançamento não encontrado." }, { status: 404 });
    if (acao === "apagar") {
      await db.from("financeiro_lancamentos").delete().eq("id", l.id);
      return NextResponse.json({ ok: true });
    }
    if (l.pago_em) return NextResponse.json({ ok: true });
    await db.from("financeiro_lancamentos").update({ pago_em: new Date().toISOString().slice(0, 10) }).eq("id", l.id);
    const { data: clin } = await db.from("clinicas").select("caixa_atual").eq("id", cid).maybeSingle();
    const novo = Number(clin?.caixa_atual ?? 0) + (l.tipo === "entrada" ? 1 : -1) * Number(l.valor);
    await db.from("clinicas").update({ caixa_atual: novo, caixa_atualizado_em: new Date().toISOString() }).eq("id", cid);
    return NextResponse.json({ ok: true });
  }

  if (acao === "executar") {
    const chaves: string[] = Array.isArray(b.chaves) ? b.chaves : [];
    const r = await montarResumo(db, cid);
    const escolhidas = r.plano.filter((a) => chaves.includes(a.chave));
    try {
      const n = await executarPlano(db, cid, escolhidas);
      return NextResponse.json({ ok: true, tarefas: n });
    } catch (e) {
      return NextResponse.json({ error: (e as Error).message }, { status: 500 });
    }
  }

  return NextResponse.json({ error: "Ação desconhecida." }, { status: 400 });
}
