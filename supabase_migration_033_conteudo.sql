-- CRM AURA — 033: Esteira de conteúdo guiada pela linha editorial.
--
-- conteudo_linha_editorial  uma por clínica (tenant). Guarda o que o criador
--                           definiu: quantos vídeos e carrosséis por dia, em
--                           que dias, os horários de publicação e a rotina do
--                           agente (pesquisa, ganchos, gravação, análise).
--                           Ao "Aplicar", o sistema gera a grade do mês.
-- conteudo_pecas            cada vídeo ou carrossel da grade, do planejado
--                           até o analisado (status da esteira).
--
-- Rode depois da 032. Pode rodar mais de uma vez.

create table if not exists public.conteudo_linha_editorial (
  clinica_id uuid primary key default public.current_clinica_id() references public.clinicas(id) on delete cascade,
  config jsonb not null default '{}'::jsonb,
  aplicada_em timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.conteudo_linha_editorial enable row level security;
drop policy if exists clinica_isolada on public.conteudo_linha_editorial;
create policy clinica_isolada on public.conteudo_linha_editorial for all to authenticated
  using (clinica_id = public.current_clinica_id())
  with check (clinica_id = public.current_clinica_id());

create table if not exists public.conteudo_pecas (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null default public.current_clinica_id() references public.clinicas(id) on delete cascade,
  data date not null,
  horario text not null,                 -- "07:00"
  formato text not null check (formato in ('video', 'carrossel')),
  tipo_conteudo text,                    -- informativo, explicativo, conexão…
  status text not null default 'planejado'
    check (status in ('planejado', 'roteiro', 'gravar', 'editando', 'aprovar', 'aprovado', 'publicado', 'analisado')),
  titulo text,
  gancho text,
  roteiro text,
  arquivo_url text,                      -- edição aprovada, pronta para baixar
  publicado_em timestamptz,
  metricas jsonb,                        -- views, curtidas, comentários, envios, salvos
  analise text,                          -- por que deu bom / por que não deu
  created_at timestamptz not null default now(),
  unique (clinica_id, data, horario, formato)
);
create index if not exists conteudo_pecas_data_idx on public.conteudo_pecas (clinica_id, data);

alter table public.conteudo_pecas enable row level security;
drop policy if exists clinica_isolada on public.conteudo_pecas;
create policy clinica_isolada on public.conteudo_pecas for all to authenticated
  using (clinica_id = public.current_clinica_id())
  with check (clinica_id = public.current_clinica_id());
