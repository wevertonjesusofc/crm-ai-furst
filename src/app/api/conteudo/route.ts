import { NextRequest, NextResponse } from "next/server";
import { clientFromRequest, serviceClient } from "@/lib/supabaseServer";
import { clinicaDoUsuario } from "@/lib/integracoes/servidor";
import { gerarGrade, normalizarLinha, LINHA_PADRAO, STATUS } from "@/lib/conteudo";

// Esteira de conteúdo guiada pela linha editorial.
// GET  /api/conteudo                    linha editorial + peças (7 dias atrás até 30 à frente)
// POST /api/conteudo?acao=salvar        {linha}  só guarda
// POST /api/conteudo?acao=aplicar       {linha}  guarda e refaz a grade dos próximos 30 dias
// POST /api/conteudo?acao=status        {id, status}

export const dynamic = "force-dynamic";

const FALTA = "Falta rodar a supabase_migration_033_conteudo.sql no Supabase.";
const semMigration = (m: string) => /conteudo_linha_editorial|conteudo_pecas/.test(m);
const iso = (d: Date) => d.toISOString().slice(0, 10);

async function contexto(req: NextRequest) {
  const db = serviceClient();
  if (!db) return { erro: NextResponse.json({ error: "Servidor sem SUPABASE_SERVICE_ROLE_KEY." }, { status: 500 }) };
  const { data: u } = await clientFromRequest(req).auth.getUser();
  if (!u.user) return { erro: NextResponse.json({ error: "Faça login de novo." }, { status: 401 }) };
  const { clinicaId, podeEditar } = await clinicaDoUsuario(db, u.user.id);
  if (!clinicaId) return { erro: NextResponse.json({ error: "Usuário sem clínica." }, { status: 403 }) };
  return { db, cid: clinicaId, podeEditar };
}

export async function GET(req: NextRequest) {
  const c = await contexto(req);
  if ("erro" in c) return c.erro;
  const hoje = new Date();
  const [{ data: le, error: e1 }, { data: pecas, error: e2 }] = await Promise.all([
    c.db.from("conteudo_linha_editorial").select("config, aplicada_em").eq("clinica_id", c.cid).maybeSingle(),
    c.db
      .from("conteudo_pecas")
      .select("id, data, horario, formato, tipo_conteudo, status, titulo, arquivo_url")
      .eq("clinica_id", c.cid)
      .gte("data", iso(new Date(hoje.getTime() - 7 * 86400000)))
      .lte("data", iso(new Date(hoje.getTime() + 31 * 86400000)))
      .order("data")
      .order("horario"),
  ]);
  const erro = e1?.message || e2?.message || "";
  if (erro && !semMigration(erro)) return NextResponse.json({ error: erro }, { status: 500 });
  return NextResponse.json({
    linha: le?.config ? normalizarLinha(le.config) : LINHA_PADRAO,
    aplicadaEm: le?.aplicada_em ?? null,
    pecas: pecas ?? [],
    podeEditar: c.podeEditar,
    semTabela: !!erro,
  });
}

export async function POST(req: NextRequest) {
  const c = await contexto(req);
  if ("erro" in c) return c.erro;
  const { db, cid } = c;
  const acao = req.nextUrl.searchParams.get("acao");
  const b = await req.json().catch(() => ({}));
  const falhou = (m: string) => NextResponse.json({ error: semMigration(m) ? FALTA : m }, { status: 500 });

  if (acao === "status") {
    if (!STATUS.some((s) => s.id === b.status) || typeof b.id !== "string") return NextResponse.json({ error: "Status inválido." }, { status: 400 });
    const extra = b.status === "publicado" ? { publicado_em: new Date().toISOString() } : {};
    const { error } = await db.from("conteudo_pecas").update({ status: b.status, ...extra }).eq("id", b.id).eq("clinica_id", cid);
    return error ? falhou(error.message) : NextResponse.json({ ok: true });
  }

  if (!c.podeEditar) return NextResponse.json({ error: "Só o dono e quem tem acesso total mudam a linha editorial." }, { status: 403 });
  if (acao !== "salvar" && acao !== "aplicar") return NextResponse.json({ error: "Ação desconhecida." }, { status: 400 });

  const linha = normalizarLinha(b.linha);
  if (acao === "aplicar" && !linha.pautas.length) return NextResponse.json({ error: "Coloque pelo menos uma pauta (vídeo ou carrossel) no dia." }, { status: 400 });
  if (acao === "aplicar" && !linha.dias.length) return NextResponse.json({ error: "Escolha pelo menos um dia da semana." }, { status: 400 });

  const agora = new Date().toISOString();
  const { error: e1 } = await db
    .from("conteudo_linha_editorial")
    .upsert({ clinica_id: cid, config: linha, updated_at: agora, ...(acao === "aplicar" ? { aplicada_em: agora } : {}) }, { onConflict: "clinica_id" });
  if (e1) return falhou(e1.message);
  if (acao === "salvar") return NextResponse.json({ ok: true, linha });

  // Aplicar: refaz só o que ainda não começou (planejado, de hoje em diante).
  // Peça que já tem roteiro, gravação ou edição fica como está.
  const hoje = iso(new Date());
  const { error: e2 } = await db.from("conteudo_pecas").delete().eq("clinica_id", cid).eq("status", "planejado").gte("data", hoje);
  if (e2) return falhou(e2.message);
  const { data: ficaram } = await db.from("conteudo_pecas").select("data, horario, formato").eq("clinica_id", cid).gte("data", hoje);
  const ocupado = new Set((ficaram ?? []).map((p) => `${p.data}|${p.horario}|${p.formato}`));
  const novas = gerarGrade(linha)
    .filter((p) => !ocupado.has(`${p.data}|${p.horario}|${p.formato}`))
    .map((p) => ({ ...p, clinica_id: cid }));
  if (novas.length) {
    const { error: e3 } = await db.from("conteudo_pecas").insert(novas);
    if (e3) return falhou(e3.message);
  }
  return NextResponse.json({ ok: true, linha, criadas: novas.length });
}
