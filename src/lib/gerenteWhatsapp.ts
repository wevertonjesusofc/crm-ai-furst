import { SupabaseClient } from "@supabase/supabase-js";
import { responderComoGerente, Turno } from "@/lib/gerente";
import { transcrever } from "@/lib/transcricao";

// O Gerente pelo WhatsApp: quando a mensagem chega de um número da equipe
// (cadastrado em Sistema › Equipe e empresa), quem responde é o Gerente, e
// não o Inbox de pacientes. O dono pergunta "como tá o dia da minha clínica?"
// e recebe agenda, vendas, caixa e o que fazer primeiro.

const GRAPH = "https://graph.facebook.com/v21.0";

// DDD + 8 últimos dígitos: casa "11 99999-0000" com "5511999990000" e com o
// número sem o nono dígito, que a Meta às vezes manda.
function chave(n: string) {
  const d = n.replace(/\D/g, "").replace(/^55/, "");
  if (d.length < 10) return d;
  return d.slice(0, 2) + d.slice(-8);
}

export async function membroDaEquipe(db: SupabaseClient, cid: string, numero: string) {
  const { data } = await db
    .from("canais_autorizados")
    .select("id, nome, papel, externo_id, sessao_id")
    .eq("clinica_id", cid)
    .eq("canal", "whatsapp")
    .eq("ativo", true);
  return (data ?? []).find((c) => chave(String(c.externo_id)) === chave(numero)) ?? null;
}

async function enviar(phoneId: string, token: string, para: string, texto: string) {
  await fetch(`${GRAPH}/${phoneId}/messages`, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify({ messaging_product: "whatsapp", to: para, type: "text", text: { body: texto.slice(0, 4000) } }),
  }).catch(() => null);
}

async function baixarAudio(token: string, mediaId: string) {
  const meta = await fetch(`${GRAPH}/${mediaId}`, { headers: { authorization: `Bearer ${token}` } }).then((r) => r.json()).catch(() => null);
  if (!meta?.url) return null;
  const r = await fetch(meta.url, { headers: { authorization: `Bearer ${token}` } });
  return r.ok ? { audio: await r.arrayBuffer(), mime: (meta.mime_type as string) ?? "audio/ogg" } : null;
}

export async function responderNoWhatsapp(
  db: SupabaseClient,
  cid: string,
  cfg: Record<string, string>,
  membro: { id: string; nome: string | null; papel: string | null; sessao_id: string | null },
  de: string,
  msg: { type: string; text?: { body?: string }; audio?: { id?: string } }
) {
  const token = cfg.access_token;
  const phoneId = cfg.phone_number_id;
  if (!token || !phoneId) return;

  let pergunta = msg.type === "text" ? (msg.text?.body ?? "").trim() : "";
  if (!pergunta && msg.type === "audio" && msg.audio?.id) {
    const a = await baixarAudio(token, msg.audio.id);
    pergunta = (a && (await transcrever(cid, a.audio, a.mime))) || "";
    if (!pergunta) return enviar(phoneId, token, de, "Não consegui ouvir esse áudio. Pode me escrever?");
  }
  if (!pergunta) return enviar(phoneId, token, de, 'Pode perguntar! Ex.: "como tá o dia da minha clínica?" ou "como tá o caixa da semana?"');

  // Uma sessão por pessoa, para o Gerente lembrar da conversa ("pode" = sim ao plano).
  let sessaoId = membro.sessao_id;
  if (!sessaoId) {
    const { data: g } = await db.from("agentes").select("id").eq("clinica_id", cid).eq("nome", "Gerente").maybeSingle();
    if (g) {
      const { data: s } = await db.from("agente_sessoes").insert({ clinica_id: cid, agente_id: g.id, canal: "whatsapp" }).select("id").single();
      sessaoId = (s?.id as string) ?? null;
      if (sessaoId) await db.from("canais_autorizados").update({ sessao_id: sessaoId }).eq("id", membro.id);
    }
  }
  let historico: Turno[] = [];
  if (sessaoId) {
    const { data } = await db.from("agente_mensagens").select("direction, body").eq("sessao_id", sessaoId).order("created_at", { ascending: false }).limit(16);
    historico = ((data ?? []) as { direction: string; body: string }[]).reverse().map((m) => ({ quem: m.direction === "enviada" ? "pessoa" : "gerente", texto: m.body }));
  }
  historico.push({ quem: "pessoa", texto: pergunta });

  const { data: clin } = await db.from("clinicas").select("nome").eq("id", cid).maybeSingle();
  const ctx = { userId: `whatsapp:${de}`, email: null, admin: false, clinicaId: cid, clinicaNome: (clin?.nome as string) ?? "Clínica" };
  const resposta = await responderComoGerente(db, ctx, historico, membro.nome ?? "", membro.papel ?? "equipe");
  await enviar(phoneId, token, de, resposta);

  if (sessaoId) {
    await db.from("agente_mensagens").insert([
      { clinica_id: cid, sessao_id: sessaoId, direction: "enviada", body: pergunta },
      { clinica_id: cid, sessao_id: sessaoId, direction: "recebida", body: resposta },
    ]);
    await db.from("agente_sessoes").update({ last_message_at: new Date().toISOString() }).eq("id", sessaoId);
  }
}
