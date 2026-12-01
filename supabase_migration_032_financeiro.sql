-- CRM AURA — 032: Financeiro (entradas e saídas) e o caixa da clínica.
--
-- financeiro_lancamentos  contas a pagar (saída) e a receber (entrada), com
--                         vencimento e data em que foi pago. Uma entrada pode
--                         estar ligada ao paciente (para a cobrança sair certa).
-- clinicas.caixa_atual    quanto tem em caixa hoje. O dono informa uma vez e o
--                         sistema soma/subtrai quando marca algo como pago.
--
-- Rode depois da 031. Pode rodar mais de uma vez.

create table if not exists public.financeiro_lancamentos (
  id uuid primary key default gen_random_uuid(),
  clinica_id uuid not null default public.current_clinica_id() references public.clinicas(id) on delete cascade,
  tipo text not null check (tipo in ('entrada', 'saida')),
  descricao text not null,
  categoria text,                         -- aluguel, folha, fornecedor, procedimento…
  valor numeric(12,2) not null check (valor >= 0),
  vencimento date not null,
  pago_em date,
  contact_id uuid references public.contacts(id) on delete set null,
  deal_id uuid references public.deals(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists fin_lanc_venc_idx on public.financeiro_lancamentos (clinica_id, vencimento) where pago_em is null;

alter table public.financeiro_lancamentos enable row level security;
drop policy if exists clinica_isolada on public.financeiro_lancamentos;
create policy clinica_isolada on public.financeiro_lancamentos for all to authenticated
  using (clinica_id = public.current_clinica_id())
  with check (clinica_id = public.current_clinica_id());

alter table public.clinicas add column if not exists caixa_atual numeric(12,2) not null default 0;
alter table public.clinicas add column if not exists caixa_atualizado_em timestamptz;
