-- ============================================================
-- ClassHaven · Klassenchat
-- ------------------------------------------------------------
-- Ein Kanal pro Klasse. Lesen und schreiben: die Kinder der Klasse
-- und ihre Lehrpersonen. Eltern haben KEINEN Zugriff.
--
-- Alle Schutzregeln stehen hier in der Datenbank, nicht nur in der
-- Oberfläche:
--   · Freigabe pro Klasse (class_chat_settings.enabled). Ohne Zeile
--     bzw. enabled = false kann niemand schreiben. Die 1b bekommt
--     bewusst noch KEINE Zeile (dort zeigt die App „Kommt bald“).
--   · Öffnungszeiten für Kinder: Mo–Fr 07:00–19:00 Wiener Zeit
--     (Gegenstück in lib/chat.ts, gleiche Werte!).
--   · Pause der ganzen Klasse, Stummschaltung einzelner Kinder.
--   · Ausgeblendete Nachrichten sehen nur Lehrpersonen.
--
-- Ausblenden ist eine eigene Tabelle statt einer Spalte: Die
-- Realtime-Meldung „wurde ausgeblendet“ muss die Kinder erreichen.
-- Eine Spalte am Nachrichtensatz ginge nicht, weil die Kinder die
-- Zeile danach nicht mehr lesen dürfen und Realtime die Änderung
-- deshalb gar nicht an sie ausliefert.
--
-- Idempotent. Im Supabase SQL-Editor ausführen.
-- Rückbau: supabase/rollback-klassenchat.sql
-- ============================================================

-- ---- 1) Tabellen ----

create table if not exists public.class_chat_settings (
  class_id   uuid primary key references public.classes(id) on delete cascade,
  enabled    boolean not null default false,
  paused     boolean not null default false,
  pause_text text check (pause_text is null or char_length(pause_text) <= 200),
  updated_at timestamptz not null default now()
);

create table if not exists public.class_chat_messages (
  id          uuid primary key default gen_random_uuid(),
  class_id    uuid not null references public.classes(id) on delete cascade,
  author_id   uuid references public.profiles(id) on delete set null,
  body        text not null check (char_length(btrim(body)) between 1 and 500),
  reply_to    uuid references public.class_chat_messages(id) on delete set null,
  homework_id uuid references public.homework(id) on delete set null,
  created_at  timestamptz not null default now()
);
create index if not exists class_chat_messages_class_idx on public.class_chat_messages (class_id, created_at desc);
create index if not exists class_chat_messages_reply_idx on public.class_chat_messages (reply_to);

create table if not exists public.class_chat_hidden (
  message_id uuid primary key references public.class_chat_messages(id) on delete cascade,
  class_id   uuid not null references public.classes(id) on delete cascade,
  hidden_by  uuid references public.profiles(id) on delete set null,
  hidden_at  timestamptz not null default now()
);
create index if not exists class_chat_hidden_class_idx on public.class_chat_hidden (class_id);

create table if not exists public.class_chat_reactions (
  message_id uuid not null references public.class_chat_messages(id) on delete cascade,
  user_id    uuid not null references public.profiles(id) on delete cascade,
  class_id   uuid not null references public.classes(id) on delete cascade,
  emoji      text not null check (emoji in ('👍','😂','❤️','😮','🙏','🔥')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index if not exists class_chat_reactions_class_idx on public.class_chat_reactions (class_id);

-- „Hat geholfen!“: das fragende Kind markiert eine Antwort.
create table if not exists public.class_chat_helpful (
  message_id uuid not null references public.class_chat_messages(id) on delete cascade,
  marked_by  uuid not null references public.profiles(id) on delete cascade,
  class_id   uuid not null references public.classes(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, marked_by)
);
create index if not exists class_chat_helpful_class_idx on public.class_chat_helpful (class_id);

create table if not exists public.class_chat_reports (
  id          uuid primary key default gen_random_uuid(),
  message_id  uuid not null references public.class_chat_messages(id) on delete cascade,
  class_id    uuid not null references public.classes(id) on delete cascade,
  reported_by uuid not null references public.profiles(id) on delete cascade,
  created_at  timestamptz not null default now(),
  resolved_at timestamptz,
  unique (message_id, reported_by)
);
create index if not exists class_chat_reports_class_idx on public.class_chat_reports (class_id);

create table if not exists public.class_chat_mutes (
  class_id uuid not null references public.classes(id) on delete cascade,
  user_id  uuid not null references public.profiles(id) on delete cascade,
  until    timestamptz not null,
  muted_by uuid references public.profiles(id) on delete set null,
  primary key (class_id, user_id)
);

create table if not exists public.class_chat_reads (
  user_id      uuid not null references public.profiles(id) on delete cascade,
  class_id     uuid not null references public.classes(id) on delete cascade,
  last_read_at timestamptz not null default now(),
  primary key (user_id, class_id)
);

-- ---- 2) Hilfsfunktionen ----

create or replace function public.chat_is_teacher(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.teacher_classes where teacher_id = auth.uid() and class_id = cid)
$$;

-- Mitglied = Kind dieser Klasse oder Lehrperson dieser Klasse. Eltern nie.
create or replace function public.chat_is_member(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.chat_is_teacher(cid)
      or exists (select 1 from public.profiles where id = auth.uid() and role = 'student' and class_id = cid)
$$;

-- Öffnungszeiten (für Kinder). Gleiche Werte wie CHAT_OEFFNUNG in lib/chat.ts.
create or replace function public.chat_is_open(ts timestamptz default now())
returns boolean language sql stable as $$
  select extract(isodow from (ts at time zone 'Europe/Vienna')) between 1 and 5
     and (ts at time zone 'Europe/Vienna')::time >= time '07:00'
     and (ts at time zone 'Europe/Vienna')::time <  time '19:00'
$$;

-- Darf ich jetzt in dieser Klasse schreiben (auch: reagieren, markieren)?
-- Lehrpersonen: sobald der Chat freigegeben ist (auch nachts, auch in der Pause).
-- Kinder: zusätzlich geöffnet, nicht pausiert, nicht stummgeschaltet.
create or replace function public.chat_can_post(cid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.class_chat_settings s where s.class_id = cid and s.enabled)
     and (
       public.chat_is_teacher(cid)
       or (
         exists (select 1 from public.profiles where id = auth.uid() and role = 'student' and class_id = cid)
         and public.chat_is_open()
         and not exists (select 1 from public.class_chat_settings s where s.class_id = cid and s.paused)
         and not exists (select 1 from public.class_chat_mutes m where m.class_id = cid and m.user_id = auth.uid() and m.until > now())
       )
     )
$$;

create or replace function public.chat_message_class(mid uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select class_id from public.class_chat_messages where id = mid
$$;

create or replace function public.chat_message_author(mid uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select author_id from public.class_chat_messages where id = mid
$$;

grant execute on function public.chat_is_teacher(uuid)    to authenticated;
grant execute on function public.chat_is_member(uuid)     to authenticated;
grant execute on function public.chat_is_open(timestamptz) to authenticated;
grant execute on function public.chat_can_post(uuid)      to authenticated;
grant execute on function public.chat_message_class(uuid)  to authenticated;
grant execute on function public.chat_message_author(uuid) to authenticated;

-- ---- 3) Zugriffsregeln ----

alter table public.class_chat_settings  enable row level security;
alter table public.class_chat_messages  enable row level security;
alter table public.class_chat_hidden    enable row level security;
alter table public.class_chat_reactions enable row level security;
alter table public.class_chat_helpful   enable row level security;
alter table public.class_chat_reports   enable row level security;
alter table public.class_chat_mutes     enable row level security;
alter table public.class_chat_reads     enable row level security;

-- Einstellungen: Mitglieder lesen, Lehrpersonen ändern Pause und Text.
-- Anlegen/Freigeben (enabled) bewusst NUR per SQL-Editor, nicht aus der App.
drop policy if exists chat_settings_read on public.class_chat_settings;
create policy chat_settings_read on public.class_chat_settings for select to authenticated
  using (public.chat_is_member(class_id));
drop policy if exists chat_settings_update on public.class_chat_settings;
create policy chat_settings_update on public.class_chat_settings for update to authenticated
  using (public.chat_is_teacher(class_id))
  with check (public.chat_is_teacher(class_id));

-- Nachrichten lesen: Mitglieder; ausgeblendete nur Lehrpersonen.
drop policy if exists chat_messages_read on public.class_chat_messages;
create policy chat_messages_read on public.class_chat_messages for select to authenticated
  using (
    public.chat_is_member(class_id)
    and (
      public.chat_is_teacher(class_id)
      or not exists (select 1 from public.class_chat_hidden h where h.message_id = class_chat_messages.id)
    )
  );

-- Nachrichten schreiben: nur als man selbst, nur wenn erlaubt; verknüpfte
-- HÜ und beantwortete Nachricht müssen aus derselben Klasse sein.
drop policy if exists chat_messages_insert on public.class_chat_messages;
create policy chat_messages_insert on public.class_chat_messages for insert to authenticated
  with check (
    author_id = auth.uid()
    and public.chat_can_post(class_id)
    and (homework_id is null or exists (select 1 from public.homework hw where hw.id = homework_id and hw.class_id = class_chat_messages.class_id))
    and (reply_to is null or public.chat_message_class(reply_to) = class_id)
  );
-- Kein UPDATE, kein DELETE aus der App: Nachrichten werden nur ausgeblendet.

-- Ausblenden: alle Mitglieder sehen, WAS ausgeblendet ist (nur die id),
-- nur Lehrpersonen blenden aus oder wieder ein.
drop policy if exists chat_hidden_read on public.class_chat_hidden;
create policy chat_hidden_read on public.class_chat_hidden for select to authenticated
  using (public.chat_is_member(class_id));
drop policy if exists chat_hidden_insert on public.class_chat_hidden;
create policy chat_hidden_insert on public.class_chat_hidden for insert to authenticated
  with check (public.chat_is_teacher(class_id) and public.chat_message_class(message_id) = class_id and hidden_by = auth.uid());
drop policy if exists chat_hidden_delete on public.class_chat_hidden;
create policy chat_hidden_delete on public.class_chat_hidden for delete to authenticated
  using (public.chat_is_teacher(class_id));

-- Reaktionen: eine pro Person und Nachricht, nur eigene ändern.
drop policy if exists chat_reactions_read on public.class_chat_reactions;
create policy chat_reactions_read on public.class_chat_reactions for select to authenticated
  using (public.chat_is_member(class_id));
drop policy if exists chat_reactions_insert on public.class_chat_reactions;
create policy chat_reactions_insert on public.class_chat_reactions for insert to authenticated
  with check (user_id = auth.uid() and public.chat_message_class(message_id) = class_id and public.chat_can_post(class_id));
drop policy if exists chat_reactions_update on public.class_chat_reactions;
create policy chat_reactions_update on public.class_chat_reactions for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.chat_message_class(message_id) = class_id and public.chat_can_post(class_id));
drop policy if exists chat_reactions_delete on public.class_chat_reactions;
create policy chat_reactions_delete on public.class_chat_reactions for delete to authenticated
  using (user_id = auth.uid() and public.chat_can_post(class_id));

-- „Hat geholfen!“: nur wer gefragt hat, markiert eine Antwort auf die EIGENE
-- Nachricht, und nie die eigene Antwort.
drop policy if exists chat_helpful_read on public.class_chat_helpful;
create policy chat_helpful_read on public.class_chat_helpful for select to authenticated
  using (public.chat_is_member(class_id));
drop policy if exists chat_helpful_insert on public.class_chat_helpful;
create policy chat_helpful_insert on public.class_chat_helpful for insert to authenticated
  with check (
    marked_by = auth.uid()
    and public.chat_message_class(message_id) = class_id
    and public.chat_can_post(class_id)
    and public.chat_message_author(message_id) is distinct from auth.uid()
    and exists (
      select 1 from public.class_chat_messages a
      join public.class_chat_messages q on q.id = a.reply_to
      where a.id = class_chat_helpful.message_id and q.author_id = auth.uid()
    )
  );
drop policy if exists chat_helpful_delete on public.class_chat_helpful;
create policy chat_helpful_delete on public.class_chat_helpful for delete to authenticated
  using (marked_by = auth.uid());

-- Melden: jedes Mitglied darf melden (auch nachts: ein Kind soll nie mit
-- etwas Verletzendem allein bleiben). Meldungen sieht nur die Lehrperson
-- und das meldende Kind die eigenen.
drop policy if exists chat_reports_read on public.class_chat_reports;
create policy chat_reports_read on public.class_chat_reports for select to authenticated
  using (reported_by = auth.uid() or public.chat_is_teacher(class_id));
drop policy if exists chat_reports_insert on public.class_chat_reports;
create policy chat_reports_insert on public.class_chat_reports for insert to authenticated
  with check (reported_by = auth.uid() and public.chat_is_member(class_id) and public.chat_message_class(message_id) = class_id);
drop policy if exists chat_reports_update on public.class_chat_reports;
create policy chat_reports_update on public.class_chat_reports for update to authenticated
  using (public.chat_is_teacher(class_id))
  with check (public.chat_is_teacher(class_id));

-- Stummschaltung: Lehrperson verwaltet, das Kind sieht die eigene.
drop policy if exists chat_mutes_read on public.class_chat_mutes;
create policy chat_mutes_read on public.class_chat_mutes for select to authenticated
  using (user_id = auth.uid() or public.chat_is_teacher(class_id));
drop policy if exists chat_mutes_write on public.class_chat_mutes;
create policy chat_mutes_write on public.class_chat_mutes for all to authenticated
  using (public.chat_is_teacher(class_id))
  with check (
    public.chat_is_teacher(class_id)
    and exists (select 1 from public.profiles p where p.id = user_id and p.role = 'student' and p.class_id = class_chat_mutes.class_id)
  );

-- Lesestand: nur der eigene.
drop policy if exists chat_reads_own on public.class_chat_reads;
create policy chat_reads_own on public.class_chat_reads for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid() and public.chat_is_member(class_id));

-- ---- 4) GRANTs (seit 30.10. nötig, sonst „permission denied“) ----
grant select, update                 on public.class_chat_settings  to authenticated;
grant select, insert                 on public.class_chat_messages  to authenticated;
grant select, insert, delete         on public.class_chat_hidden    to authenticated;
grant select, insert, update, delete on public.class_chat_reactions to authenticated;
grant select, insert, delete         on public.class_chat_helpful   to authenticated;
grant select, insert, update         on public.class_chat_reports   to authenticated;
grant select, insert, update, delete on public.class_chat_mutes     to authenticated;
grant select, insert, update, delete on public.class_chat_reads     to authenticated;
grant all on public.class_chat_settings, public.class_chat_messages, public.class_chat_hidden,
             public.class_chat_reactions, public.class_chat_helpful, public.class_chat_reports,
             public.class_chat_mutes, public.class_chat_reads to service_role;

-- ---- 5) Realtime ----
do $$
declare t text;
begin
  foreach t in array array['class_chat_messages','class_chat_hidden','class_chat_reactions','class_chat_helpful','class_chat_settings','class_chat_mutes'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---- 6) Freigabe: nur die Testklasse 1t ----
insert into public.class_chat_settings (class_id, enabled)
values ('b0f8dcdf-7660-4423-b1c4-cb6a34c792a4', true)
on conflict (class_id) do update set enabled = true;

-- ---- Kontrolle ----
select c.name, s.enabled, s.paused
from public.class_chat_settings s join public.classes c on c.id = s.class_id;
