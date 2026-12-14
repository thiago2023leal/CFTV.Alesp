-- Senha definida pelo administrador + troca da própria senha.
--
-- Contexto: o "Resetar senha" chamava resetPasswordForEmail, mas o Supabase
-- da VPS não tem SMTP configurado — o e-mail nunca saía. Em vez de e-mail:
--   1. o administrador define uma senha provisória para um usuário do seu
--      tenant (admin_definir_senha);
--   2. no próximo acesso o usuário é obrigado a criar a própria senha
--      (flag `cftv_trocar_senha` em auth.users.raw_app_meta_data — o usuário
--      não consegue alterar app_metadata sozinho);
--   3. qualquer usuário troca a própria senha informando a atual
--      (alterar_minha_senha).
--
-- Nenhuma tabela ou coluna nova. As senhas usam bcrypt ($2a$, o mesmo
-- formato que o GoTrue grava), via pgcrypto (schema `extensions`).
--
-- Atenção: auth.users é compartilhado com os outros apps desta instância
-- do Supabase — a senha nova vale para o mesmo e-mail em todos eles.

create or replace function cftv_alesp.admin_definir_senha(p_usuario uuid, p_senha text)
returns void
language plpgsql
security definer
set search_path = cftv_alesp, extensions, pg_temp
as $$
declare
  v_admin uuid := auth.uid();
  v_tenant uuid;
begin
  if v_admin is null then
    raise exception 'Sessão expirada. Entre novamente.' using errcode = '28000';
  end if;

  -- Quem chama precisa ser administrador aprovado. tenant_do_usuario() já
  -- só devolve tenant de perfil aprovado.
  v_tenant := tenant_do_usuario();
  if v_tenant is null or papel_atual() is distinct from 'administrador' then
    raise exception 'Apenas administradores podem redefinir senhas.' using errcode = '42501';
  end if;

  if p_usuario = v_admin then
    raise exception 'Para trocar a sua própria senha, use "Alterar senha" no menu do seu usuário.'
      using errcode = '22023';
  end if;

  -- O alvo precisa ter perfil no CFTV, no mesmo tenant do administrador.
  if not exists (select 1 from perfis where id = p_usuario and tenant_id = v_tenant) then
    raise exception 'Usuário não encontrado na sua organização.' using errcode = '42501';
  end if;

  if p_senha is null or length(p_senha) < 8 then
    raise exception 'A senha precisa ter pelo menos 8 caracteres.' using errcode = '22023';
  end if;
  if length(p_senha) > 72 then
    raise exception 'A senha pode ter no máximo 72 caracteres.' using errcode = '22023';
  end if;

  update auth.users
     set encrypted_password = crypt(p_senha, gen_salt('bf', 10)),
         raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
           || jsonb_build_object(
                'cftv_trocar_senha', true,
                'cftv_senha_redefinida_por', v_admin,
                'cftv_senha_redefinida_em', now()
              ),
         updated_at = now()
   where id = p_usuario;

  -- Derruba as sessões abertas do usuário: quem estava logado com a senha
  -- antiga precisa entrar de novo (os refresh tokens vão junto, em cascata).
  delete from auth.sessions where user_id = p_usuario;
end;
$$;

create or replace function cftv_alesp.alterar_minha_senha(p_senha_atual text, p_nova_senha text)
returns void
language plpgsql
security definer
set search_path = cftv_alesp, extensions, pg_temp
as $$
declare
  v_usuario uuid := auth.uid();
  v_hash text;
  v_sessao uuid := nullif(auth.jwt() ->> 'session_id', '')::uuid;
begin
  if v_usuario is null then
    raise exception 'Sessão expirada. Entre novamente.' using errcode = '28000';
  end if;

  select encrypted_password into v_hash from auth.users where id = v_usuario;
  if v_hash is null or v_hash = '' or crypt(coalesce(p_senha_atual, ''), v_hash) <> v_hash then
    raise exception 'Senha atual incorreta.' using errcode = '28P01';
  end if;

  if p_nova_senha is null or length(p_nova_senha) < 8 then
    raise exception 'A nova senha precisa ter pelo menos 8 caracteres.' using errcode = '22023';
  end if;
  if length(p_nova_senha) > 72 then
    raise exception 'A nova senha pode ter no máximo 72 caracteres.' using errcode = '22023';
  end if;
  if p_nova_senha = p_senha_atual then
    raise exception 'A nova senha precisa ser diferente da atual.' using errcode = '22023';
  end if;

  update auth.users
     set encrypted_password = crypt(p_nova_senha, gen_salt('bf', 10)),
         raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) - 'cftv_trocar_senha',
         updated_at = now()
   where id = v_usuario;

  -- Encerra as outras sessões do usuário; a sessão atual continua.
  delete from auth.sessions
   where user_id = v_usuario
     and (v_sessao is null or id <> v_sessao);
end;
$$;

revoke all on function cftv_alesp.admin_definir_senha(uuid, text) from public, anon;
revoke all on function cftv_alesp.alterar_minha_senha(text, text) from public, anon;
grant execute on function cftv_alesp.admin_definir_senha(uuid, text) to authenticated;
grant execute on function cftv_alesp.alterar_minha_senha(text, text) to authenticated;
