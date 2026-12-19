-- Rückbau Klassenchat (löscht ALLE Chatdaten). Im SQL-Editor ausführen.
drop table if exists public.class_chat_reads;
drop table if exists public.class_chat_mutes;
drop table if exists public.class_chat_reports;
drop table if exists public.class_chat_helpful;
drop table if exists public.class_chat_reactions;
drop table if exists public.class_chat_hidden;
drop table if exists public.class_chat_messages;
drop table if exists public.class_chat_settings;
drop function if exists public.chat_can_post(uuid);
drop function if exists public.chat_is_open(timestamptz);
drop function if exists public.chat_is_member(uuid);
drop function if exists public.chat_is_teacher(uuid);
drop function if exists public.chat_message_class(uuid);
drop function if exists public.chat_message_author(uuid);
