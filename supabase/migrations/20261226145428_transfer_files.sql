-- File transfer: besides texts and screenshots, any file up to 50 MB (the most the free plan stores in one file).
-- It lies in the same private bucket under a random name; its own name is kept here, because storage paths take no Cyrillic.

alter table public.transfers
  add column file_path text unique,
  add column file_name text check (char_length(file_name) between 1 and 255),
  add column file_size bigint check (file_size > 0),
  drop constraint transfers_check,
  add constraint transfers_check check (num_nonnulls(body, image_path, file_path) = 1),
  add constraint transfers_file_check check (num_nonnulls(file_path, file_name, file_size) in (0, 3));

update storage.buckets set file_size_limit = 52428800, allowed_mime_types = null where id = 'transfers';
