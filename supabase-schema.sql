-- =====================================================================
-- Ronda Sanitária — estrutura do banco de dados (Supabase)
-- Cole tudo no Supabase → SQL Editor → New query → Run.
-- No final do arquivo, crie o primeiro administrador.
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;
create schema if not exists private;

-- ---------------------------------------------------------------------
-- PERFIS: um por pessoa. Login = usuário + senha de 5 números (sem e-mail).
-- Por baixo, o Supabase usa o e-mail interno <usuario>@ronda.local
-- e a senha <5 números>-ronda (o app completa isso sozinho).
-- ---------------------------------------------------------------------
create table if not exists public.perfis (
  id        uuid primary key references auth.users(id) on delete cascade,
  usuario   text not null unique check (usuario ~ '^[a-z0-9._-]{3,30}$'),
  nome      text not null check (length(trim(nome)) >= 2),
  admin     boolean not null default false,
  ativo     boolean not null default true,
  criado_em timestamptz not null default now()
);
alter table public.perfis enable row level security;

drop policy if exists "ler perfis" on public.perfis;
create policy "ler perfis" on public.perfis
  for select to authenticated using (true);
-- Nenhuma política de escrita: perfis só mudam pelas funções abaixo.

-- Funções auxiliares (schema privado, não expostas na API)
create or replace function private.eh_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.admin and p.ativo from public.perfis p where p.id = (select auth.uid())), false);
$$;

create or replace function private.eh_ativo()
returns boolean language sql stable security definer set search_path = '' as $$
  select coalesce((select p.ativo from public.perfis p where p.id = (select auth.uid())), false);
$$;

create or replace function private.nome_do_usuario()
returns text language sql stable security definer set search_path = '' as $$
  select p.nome from public.perfis p where p.id = (select auth.uid());
$$;

grant usage on schema private to authenticated;
revoke execute on all functions in schema private from public, anon;
grant execute on function private.eh_admin(), private.eh_ativo(), private.nome_do_usuario() to authenticated;

-- ---------------------------------------------------------------------
-- GESTÃO DE USUÁRIOS (só administrador; ou pelo SQL Editor do Supabase)
-- ---------------------------------------------------------------------
create or replace function public.criar_usuario(p_usuario text, p_nome text, p_pin text, p_admin boolean default false)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_id    uuid := gen_random_uuid();
  v_u     text := lower(trim(p_usuario));
  v_email text;
begin
  -- auth.uid() nulo = executado pelo SQL Editor/servidor (usado para criar o 1º admin)
  if (select auth.uid()) is not null and not private.eh_admin() then
    raise exception 'Apenas administradores podem cadastrar usuários';
  end if;
  if v_u !~ '^[a-z0-9._-]{3,30}$' then
    raise exception 'Usuário inválido: use de 3 a 30 letras ou números, sem espaços';
  end if;
  if p_pin !~ '^[0-9]{5}$' then
    raise exception 'A senha precisa ter exatamente 5 números';
  end if;
  if length(trim(coalesce(p_nome,''))) < 2 then
    raise exception 'Informe o nome';
  end if;
  if exists (select 1 from public.perfis where usuario = v_u) then
    raise exception 'Já existe o usuário "%"', v_u;
  end if;

  v_email := v_u || '@ronda.local';

  insert into auth.users (
    instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
    raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
    confirmation_token, recovery_token, email_change_token_new, email_change,
    email_change_token_current, phone_change, phone_change_token, reauthentication_token
  ) values (
    '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
    extensions.crypt(p_pin || '-ronda', extensions.gen_salt('bf')), now(),
    '{"provider":"email","providers":["email"]}'::jsonb,
    jsonb_build_object('nome', trim(p_nome)), now(), now(),
    '', '', '', '', '', '', '', ''
  );

  insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), v_id, v_id::text,
          jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
          'email', now(), now(), now());

  insert into public.perfis (id, usuario, nome, admin) values (v_id, v_u, trim(p_nome), coalesce(p_admin, false));
  return v_id;
end $$;

create or replace function public.redefinir_pin(p_usuario text, p_pin text)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null and not private.eh_admin() then
    raise exception 'Apenas administradores podem trocar senhas';
  end if;
  if p_pin !~ '^[0-9]{5}$' then
    raise exception 'A senha precisa ter exatamente 5 números';
  end if;
  update auth.users u
     set encrypted_password = extensions.crypt(p_pin || '-ronda', extensions.gen_salt('bf')), updated_at = now()
    from public.perfis p
   where p.id = u.id and p.usuario = lower(trim(p_usuario));
  if not found then raise exception 'Usuário não encontrado'; end if;
end $$;

create or replace function public.definir_ativo(p_usuario text, p_ativo boolean)
returns void language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  if (select auth.uid()) is not null and not private.eh_admin() then
    raise exception 'Apenas administradores podem bloquear usuários';
  end if;
  select id into v_id from public.perfis where usuario = lower(trim(p_usuario));
  if v_id is null then raise exception 'Usuário não encontrado'; end if;
  if v_id = (select auth.uid()) then raise exception 'Você não pode bloquear a si mesmo'; end if;
  update public.perfis set ativo = p_ativo where id = v_id;
  update auth.users set banned_until = case when p_ativo then null else 'infinity'::timestamptz end where id = v_id;
end $$;

revoke execute on function public.criar_usuario(text,text,text,boolean), public.redefinir_pin(text,text), public.definir_ativo(text,boolean) from public, anon;
grant  execute on function public.criar_usuario(text,text,text,boolean), public.redefinir_pin(text,text), public.definir_ativo(text,boolean) to authenticated;

-- ---------------------------------------------------------------------
-- APLICAÇÕES
-- ---------------------------------------------------------------------
create table if not exists public.aplicacoes (
  id               uuid primary key default gen_random_uuid(),
  data             date not null,
  curral           text not null,
  linha            text not null,
  -- lista de medicações: [{"medicacao": "Ivermectina 1%", "dose_ml": 10}, ...]
  medicacoes       jsonb not null check (jsonb_typeof(medicacoes) = 'array' and jsonb_array_length(medicacoes) > 0),
  motivo           text,                                -- ex.: Pneumonia, Casco leve, Casco grave
  brinco           text,
  caravana         text,
  fotos            jsonb not null default '[]'::jsonb check (jsonb_typeof(fotos) = 'array' and jsonb_array_length(fotos) <= 5),  -- caminhos no bucket "fotos"
  responsavel      text not null,
  obs              text,
  criado_por       uuid not null default auth.uid() references auth.users(id),
  lancado_em       timestamptz not null default now(),  -- hora em que foi lançado no celular (pode ser offline)
  criado_em        timestamptz not null default now(),  -- hora em que chegou na nuvem
  cancelado        boolean not null default false,
  cancelado_motivo text,
  cancelado_por    text,
  cancelado_em     timestamptz,
  editado_em       timestamptz,
  editado_por      text
);

-- (para bancos criados antes desta versão)
alter table public.aplicacoes add column if not exists lancado_em timestamptz not null default now();
alter table public.aplicacoes add column if not exists motivo text;
alter table public.aplicacoes add column if not exists brinco text;
alter table public.aplicacoes add column if not exists caravana text;
alter table public.aplicacoes add column if not exists fotos jsonb not null default '[]'::jsonb;
-- dados do animal/curral no momento da aplicação (vindos do cadastro de animais)
alter table public.aplicacoes add column if not exists animal_id text;
alter table public.aplicacoes add column if not exists lote text;
alter table public.aplicacoes add column if not exists dono text;
alter table public.aplicacoes add column if not exists dias integer;
create index if not exists aplicacoes_brinco_idx on public.aplicacoes (brinco) where brinco is not null;
alter table public.aplicacoes add column if not exists editado_em timestamptz;
alter table public.aplicacoes add column if not exists editado_por text;

-- Histórico de edições: guarda a versão anterior de cada aplicação editada
create table if not exists public.aplicacoes_edicoes (
  id            bigint generated always as identity primary key,
  aplicacao_id  uuid not null references public.aplicacoes(id),
  alterado_em   timestamptz not null default now(),
  alterado_por  text,
  anterior      jsonb not null
);
create index if not exists aplicacoes_edicoes_apl_idx on public.aplicacoes_edicoes (aplicacao_id);
alter table public.aplicacoes_edicoes enable row level security;
drop policy if exists "admin le edicoes" on public.aplicacoes_edicoes;
create policy "admin le edicoes" on public.aplicacoes_edicoes
  for select to authenticated using ((select private.eh_admin()));

drop index if exists aplicacoes_data_idx;
create index if not exists aplicacoes_data_lanc_idx on public.aplicacoes (data desc, lancado_em desc);
create index if not exists aplicacoes_criado_por_idx on public.aplicacoes (criado_por);

alter table public.aplicacoes enable row level security;

drop policy if exists "ler aplicacoes" on public.aplicacoes;
create policy "ler aplicacoes" on public.aplicacoes
  for select to authenticated using ((select private.eh_ativo()));

drop policy if exists "lancar aplicacoes" on public.aplicacoes;
create policy "lancar aplicacoes" on public.aplicacoes
  for insert to authenticated
  with check (criado_por = (select auth.uid()) and (select private.eh_ativo()));

-- Quem lançou edita/cancela a própria aplicação; o administrador, qualquer uma
drop policy if exists "cancelar aplicacao" on public.aplicacoes;
create policy "cancelar aplicacao" on public.aplicacoes
  for update to authenticated
  using (criado_por = (select auth.uid()) or (select private.eh_admin()));

-- Sem política de DELETE: nada é apagado, só cancelado.

-- Ao lançar: o id e a hora vêm do celular (permite lançar offline e enviar depois, sem duplicar);
-- responsável = nome do perfil; data e hora não podem ser futuras
create or replace function private.aplicacao_ao_inserir()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.criado_em   := now();
  if new.lancado_em is null or new.lancado_em > now() + interval '10 minutes' then
    new.lancado_em := now();
  end if;
  new.responsavel := coalesce(private.nome_do_usuario(), new.responsavel);
  if new.data is null then
    new.data := (now() at time zone 'America/Asuncion')::date;
  end if;
  if new.data > (now() at time zone 'America/Asuncion')::date + 1 then
    raise exception 'A data não pode ser no futuro';
  end if;
  new.cancelado := false;
  new.cancelado_motivo := null; new.cancelado_por := null; new.cancelado_em := null;
  return new;
end $$;

drop trigger if exists trg_aplicacao_inserir on public.aplicacoes;
create trigger trg_aplicacao_inserir before insert on public.aplicacoes
  for each row execute function private.aplicacao_ao_inserir();

-- Alterações permitidas: EDITAR (data, curral, linha, motivo, medicações, observação)
-- ou CANCELAR (com motivo). Toda edição guarda a versão anterior em aplicacoes_edicoes.
create or replace function private.aplicacao_so_cancelar()
returns trigger language plpgsql security definer set search_path = '' as $$
declare v_nome text := private.nome_do_usuario();
begin
  if old.cancelado then
    raise exception 'Aplicação cancelada não pode ser alterada';
  end if;
  if new.id is distinct from old.id
     or new.responsavel is distinct from old.responsavel
     or new.criado_por is distinct from old.criado_por
     or new.criado_em is distinct from old.criado_em
     or new.lancado_em is distinct from old.lancado_em then
    raise exception 'Este campo não pode ser alterado';
  end if;
  new.editado_em := old.editado_em; new.editado_por := old.editado_por;

  if new.cancelado then
    -- cancelamento: nada mais pode mudar junto
    if new.data is distinct from old.data or new.curral is distinct from old.curral
       or new.linha is distinct from old.linha or new.medicacoes is distinct from old.medicacoes
       or new.motivo is distinct from old.motivo or new.obs is distinct from old.obs
       or new.brinco is distinct from old.brinco or new.caravana is distinct from old.caravana
       or new.fotos is distinct from old.fotos
       or new.animal_id is distinct from old.animal_id or new.lote is distinct from old.lote
       or new.dono is distinct from old.dono or new.dias is distinct from old.dias then
      raise exception 'Cancele ou edite, não os dois ao mesmo tempo';
    end if;
    if length(trim(coalesce(new.cancelado_motivo,''))) = 0 then
      raise exception 'Informe o motivo do cancelamento';
    end if;
    new.cancelado_por := coalesce(v_nome, new.cancelado_por);
    new.cancelado_em  := now();
    return new;
  end if;

  -- edição
  new.cancelado_motivo := null; new.cancelado_por := null; new.cancelado_em := null;
  if new.data > (now() at time zone 'America/Asuncion')::date + 1 then
    raise exception 'A data não pode ser no futuro';
  end if;
  if (new.data, new.curral, new.linha, new.medicacoes, new.motivo, new.obs, new.brinco, new.caravana, new.fotos, new.animal_id, new.lote, new.dono, new.dias)
     is not distinct from (old.data, old.curral, old.linha, old.medicacoes, old.motivo, old.obs, old.brinco, old.caravana, old.fotos, old.animal_id, old.lote, old.dono, old.dias) then
    return new;  -- nada mudou
  end if;
  insert into public.aplicacoes_edicoes (aplicacao_id, alterado_por, anterior)
  values (old.id, v_nome, to_jsonb(old));
  new.editado_em  := now();
  new.editado_por := v_nome;
  return new;
end $$;

drop trigger if exists trg_aplicacao_cancelar on public.aplicacoes;
create trigger trg_aplicacao_cancelar before update on public.aplicacoes
  for each row execute function private.aplicacao_so_cancelar();

-- ---------------------------------------------------------------------
-- FOTOS (Supabase Storage): bucket privado "fotos", só JPEG, até 5 MB.
-- Arquivo: fotos/<id da aplicação>/<id da foto>.jpg
-- Equipe ativa vê e envia fotos; ninguém altera nem apaga pelo app.
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos', 'fotos', false, 5242880, array['image/jpeg'])
on conflict (id) do update set public = false, file_size_limit = 5242880, allowed_mime_types = array['image/jpeg'];

drop policy if exists "fotos: equipe ve" on storage.objects;
create policy "fotos: equipe ve" on storage.objects
  for select to authenticated
  using (bucket_id = 'fotos' and (select private.eh_ativo()));

drop policy if exists "fotos: equipe envia" on storage.objects;
create policy "fotos: equipe envia" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fotos' and (select private.eh_ativo()));

-- ---------------------------------------------------------------------
-- ANIMAIS: cópia do cadastro do BOVINOS OS (ou de planilha importada).
-- A equipe só lê; o administrador importa pelo app; a integração automática
-- grava com a chave secreta do servidor (nunca no app).
-- ---------------------------------------------------------------------
create table if not exists public.animais (
  id            text primary key,            -- código do animal no sistema de origem
  brinco        text,                        -- número completo do brinco visual
  caravana      text,                        -- caravana eletrônica (RFID)
  lote          text,
  linha         text,
  curral        text,
  data_entrada  date,                        -- para calcular os dias de confinamento
  dono          text,
  fornecedor    text,
  ativo         boolean not null default true,
  atualizado_em timestamptz not null default now()
);
create index if not exists animais_brinco_idx   on public.animais (brinco);
create index if not exists animais_caravana_idx on public.animais (caravana);
create index if not exists animais_curral_idx   on public.animais (linha, curral) where ativo;
alter table public.animais enable row level security;

drop policy if exists "animais: equipe le" on public.animais;
create policy "animais: equipe le" on public.animais
  for select to authenticated using ((select private.eh_ativo()));
drop policy if exists "animais: admin importa" on public.animais;
create policy "animais: admin importa" on public.animais
  for insert to authenticated with check ((select private.eh_admin()));
drop policy if exists "animais: admin atualiza" on public.animais;
create policy "animais: admin atualiza" on public.animais
  for update to authenticated using ((select private.eh_admin())) with check ((select private.eh_admin()));

-- Marca como inativos (saída/abate) os animais que não vieram na última importação
create or replace function public.animais_desativar_ausentes(p_ids text[])
returns integer language plpgsql security definer set search_path = '' as $$
declare n integer;
begin
  if (select auth.uid()) is not null and not private.eh_admin() then
    raise exception 'Apenas administradores podem alterar o cadastro de animais';
  end if;
  update public.animais set ativo = false, atualizado_em = now()
   where ativo and not (id = any(p_ids));
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function public.animais_desativar_ausentes(text[]) from public, anon;
grant  execute on function public.animais_desativar_ausentes(text[]) to authenticated;

-- ---------------------------------------------------------------------
-- PERMISSÕES DA API: libera as tabelas só para quem está logado.
-- (Projetos novos do Supabase não liberam as tabelas automaticamente.)
-- O que cada pessoa pode ver ou mudar continua controlado pelas regras (RLS) acima.
-- ---------------------------------------------------------------------
grant usage on schema public to authenticated;
grant select on public.perfis to authenticated;
grant select, insert, update on public.aplicacoes to authenticated;
grant select on public.aplicacoes_edicoes to authenticated;
grant select, insert, update on public.animais to authenticated;
revoke all on public.perfis, public.aplicacoes, public.aplicacoes_edicoes, public.animais from anon;

-- =====================================================================
-- PRIMEIRO ADMINISTRADOR
-- Troque usuário, nome e senha (5 números) e rode só esta linha uma vez:
--
--   select public.criar_usuario('devincenzi', 'Rodrigo Devincenzi', 'SUA_SENHA_DE_5_NUMEROS', true);
--
-- Depois disso, cadastre a equipe pelo próprio app, na aba "Usuários".
-- =====================================================================
