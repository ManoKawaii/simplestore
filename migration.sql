create extension if not exists pgcrypto;

create table if not exists public.products (
    id uuid primary key default gen_random_uuid(),
    source_id integer unique,
    name text not null,
    category text not null,
    category_name text not null,
    price numeric(12, 2) not null check (price >= 0),
    description text not null default '',
    image_path text not null default '',
    tag text not null default '',
    is_featured boolean not null default false,
    is_active boolean not null default true,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.profiles (
    id uuid primary key references auth.users(id) on delete cascade,
    display_name text not null default '',
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
);

create table if not exists public.contact_messages (
    id uuid primary key default gen_random_uuid(),
    name text not null check (char_length(name) between 1 and 120),
    email text not null check (char_length(email) between 3 and 320),
    message text not null check (char_length(message) between 1 and 5000),
    created_at timestamptz not null default now()
);

create table if not exists public.orders (
    id uuid primary key default gen_random_uuid(),
    user_id uuid not null references auth.users(id) on delete cascade,
    status text not null default 'placed' check (status in ('placed', 'processing', 'fulfilled', 'cancelled')),
    total numeric(12, 2) not null check (total >= 0),
    created_at timestamptz not null default now()
);

create table if not exists public.order_items (
    id uuid primary key default gen_random_uuid(),
    order_id uuid not null references public.orders(id) on delete cascade,
    product_id uuid references public.products(id) on delete set null,
    product_name text not null,
    unit_price numeric(12, 2) not null check (unit_price >= 0),
    quantity integer not null check (quantity > 0)
);

create index if not exists products_active_category_idx on public.products (is_active, category);
create index if not exists orders_user_created_idx on public.orders (user_id, created_at desc);
create index if not exists order_items_order_idx on public.order_items (order_id);

alter table public.products enable row level security;
alter table public.profiles enable row level security;
alter table public.contact_messages enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;

drop policy if exists "Active products are readable by everyone" on public.products;
create policy "Active products are readable by everyone"
    on public.products for select
    using (is_active);

drop policy if exists "Users can read their own profile" on public.profiles;
create policy "Users can read their own profile"
    on public.profiles for select to authenticated
    using (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
    on public.profiles for update to authenticated
    using (auth.uid() = id)
    with check (auth.uid() = id);

drop policy if exists "Anyone can send a contact message" on public.contact_messages;
create policy "Anyone can send a contact message"
    on public.contact_messages for insert to anon, authenticated
    with check (true);

drop policy if exists "Users can read their own orders" on public.orders;
create policy "Users can read their own orders"
    on public.orders for select to authenticated
    using (auth.uid() = user_id);

drop policy if exists "Users can create their own orders" on public.orders;
create policy "Users can create their own orders"
    on public.orders for insert to authenticated
    with check (auth.uid() = user_id);

drop policy if exists "Users can read items from their own orders" on public.order_items;
create policy "Users can read items from their own orders"
    on public.order_items for select to authenticated
    using (exists (
        select 1 from public.orders
        where orders.id = order_items.order_id and orders.user_id = auth.uid()
    ));

drop policy if exists "Users can add items to their own orders" on public.order_items;
create policy "Users can add items to their own orders"
    on public.order_items for insert to authenticated
    with check (exists (
        select 1 from public.orders
        where orders.id = order_items.order_id and orders.user_id = auth.uid()
    ));

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
    insert into public.profiles (id, display_name)
    values (
        new.id,
        coalesce(new.raw_user_meta_data ->> 'display_name', '')
    )
    on conflict (id) do nothing;
    return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
    after insert on auth.users
    for each row execute procedure public.handle_new_user();

create or replace function public.place_order(p_items jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
    v_user_id uuid := auth.uid();
    v_order_id uuid := gen_random_uuid();
    v_total numeric(12, 2);
    v_count integer;
begin
    if v_user_id is null then
        raise exception 'Authentication required';
    end if;
    if jsonb_typeof(p_items) <> 'array'
       or jsonb_array_length(p_items) = 0
       or jsonb_array_length(p_items) > 100 then
        raise exception 'Invalid order items';
    end if;

    select count(*), coalesce(sum(p.price * i.quantity), 0)
      into v_count, v_total
      from jsonb_to_recordset(p_items) as i(source_id integer, quantity integer)
      join public.products p on p.source_id = i.source_id and p.is_active;

    if v_count <> jsonb_array_length(p_items)
       or exists (
            select 1
            from jsonb_to_recordset(p_items) as i(source_id integer, quantity integer)
            where i.source_id is null or i.quantity is null or i.quantity < 1
       ) then
        raise exception 'One or more products are unavailable or quantities are invalid';
    end if;

    insert into public.orders (id, user_id, total)
    values (v_order_id, v_user_id, v_total);

    insert into public.order_items (order_id, product_id, product_name, unit_price, quantity)
    select v_order_id, p.id, p.name, p.price, i.quantity
      from jsonb_to_recordset(p_items) as i(source_id integer, quantity integer)
      join public.products p on p.source_id = i.source_id and p.is_active;

    return v_order_id;
end;
$$;

drop policy if exists "Users can create their own orders" on public.orders;
drop policy if exists "Users can add items to their own orders" on public.order_items;

grant select on public.products to anon, authenticated;
grant select, update on public.profiles to authenticated;
grant insert on public.contact_messages to anon, authenticated;
grant select on public.orders, public.order_items to authenticated;
grant execute on function public.place_order(jsonb) to authenticated;
