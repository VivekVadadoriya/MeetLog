-- Attachments of any file type + voice notes.
-- Run in Supabase Dashboard → SQL Editor.

-- Original file name / type / size for attachments ("doc" kind).
alter table public.media add column if not exists file_name text;
alter table public.media add column if not exists mime_type text;
alter table public.media add column if not exists size_bytes bigint;

-- Accept any file type (attachments can be PPT, DOCX, XLSX, ...), up to 25 MB each.
update storage.buckets
set allowed_mime_types = null,
    file_size_limit = 26214400
where id = 'media';
