begin;

create table if not exists studio_offers (
  id uuid primary key,
  number text not null unique,
  client_id uuid not null references clients(id),
  project_id uuid references projects(id),
  items jsonb not null,
  payment_terms text not null default '',
  due_date date,
  valid_until date,
  status text not null default 'draft'
    check (status in ('draft','sent','accepted','rejected')),
  updated_at timestamptz not null default now()
);

create table if not exists studio_documents (
  id uuid primary key,
  project_id uuid not null references projects(id),
  filename text not null,
  byte_count integer not null check (byte_count between 1 and 3000000),
  created_at timestamptz not null default now()
);

commit;
