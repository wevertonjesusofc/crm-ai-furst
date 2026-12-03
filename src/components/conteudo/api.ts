import { supabase } from "@/lib/supabase";
import type { LinhaEditorial, Peca } from "@/lib/conteudo";

export type DadosConteudo = {
  linha: LinhaEditorial;
  aplicadaEm: string | null;
  pecas: (Peca & { id: string })[];
  podeEditar: boolean;
  semTabela: boolean;
};

export async function apiConteudo<T = DadosConteudo>(acao?: string, corpo?: unknown): Promise<T> {
  const { data: s } = await supabase.auth.getSession();
  const r = await fetch(acao ? `/api/conteudo?acao=${acao}` : "/api/conteudo", {
    method: corpo === undefined ? "GET" : "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${s.session?.access_token ?? ""}` },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const d = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(d.error ?? "Não deu certo.");
  return d as T;
}
