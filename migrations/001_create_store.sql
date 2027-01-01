create table if not exists app_kv (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists x_sessions (
  id text primary key,
  access_token text not null,
  refresh_token text,
  expires_at bigint not null,
  scope text not null
);
