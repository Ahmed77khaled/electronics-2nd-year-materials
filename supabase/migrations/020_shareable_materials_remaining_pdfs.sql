begin;

-- This allowlist contains only PDF IDs checked against public Drive previews.
with reviewed(drive_id) as (
  values
    ('135P2UIG24qkbUP6ByZzBm7AoeO6LVk7T'),
    ('16zrJOXlX034IayQ_M69oWoC9DMIdiW1W'),
    ('1pCe2h9l_Ka1AOX-TXF7Qw2KdeF9x6qp2'),
    ('1q1hAiA5gFIKDM7eIgWar4zrefjJFPdj5'),
    ('1aoySjdpWh721u5-6T3cpe5j3ind8yImv'),
    ('1qlsCOXLMuUWp50G0EnhLI7cO9fOLeJh4'),
    ('101PC2dfjnTCTb-QNwhRpzgdacsl1vjyh'),
    ('1VwcgdtxsIsRMcSs1QXlqDGAP1yyJTVlT'),
    ('19Ce_jmN5GMt3LkfQ2PJfRdmJIe-4LEwg'),
    ('1zQJ3CeDaP3WAicyEX2SQu0uUZjoqLIj5'),
    ('14CV1egPCk9bFJ5IygtxbK9GARP_J1UrL'),
    ('18Iq0UIaMGAqUZw_eX7VPR4Wv0BIjNexq'),
    ('1xo_WY5fqNzkVaHJ4VnCXPpPTo81C-CFc'),
    ('1G0OYXLATrOgXQ3Rg_38Ww1MXM5OkncYt'),
    ('1ysnMA2fea4MOe04PvKB3L0Nh3Q8Z1fCH'),
    ('17IgZ7rPUNTVzQt9fTwvjnrK-DBtnV6Wo'),
    ('16AVTHFHi03NuSfF7sAJfJUgPHaA6RIR1'),
    ('1N3ht2ZXVJnGy3l_SM6W6Vy3idrvnmhbZ'),
    ('18DF1eMZQtagDGttfYxae1tAOniohTb64'),
    ('1R6ToWmekD3XjVp9rdH5U4zDuY_uID-LC'),
    ('13VhAG6GJSAL52GJrUlRixbFaEOkpIObD'),
    ('13h5wOX1VaTZAmYdm_fMoSpCvqrsXG-68'),
    ('1q9v7VxQxB0XO6o9IgX5HflTs4tKAkXbU'),
    ('1I35q01q8vztC8wvTJzqldRnkTN8_hT0o'),
    ('1Wwre6o45NZCxTmGDIy92xNGRsSiWw4Vu'),
    ('1BINxg0h-VxVpuw6BEp0qVYxDdSFyiCSn'),
    ('1gtzpRfcR9ZeZAwyxbcvlDrU1rvL2sX6o'),
    ('1tN5cfWaFAen4LB7nuW4zQuphwSN8oASY'),
    ('1XZPO24FmAqrDehi6QMsQjlnMYn_I06Ut'),
    ('1gvW5kniOSRe2c4hixp2nmrUNU8paLhi-'),
    ('1X7_zXPvw-NEO5-DnqarNSuyB_9HGhKQQ'),
    ('1yZa5LfiQZWtF4FSV-6ywOgxfMUJwUHUI'),
    ('1dhOzF1jxhbDRLHJaJMfAhyntw0RyV6T3'),
    ('1WszTD0FXYhXmHgtmD4yWWA5eF4sgRfXH'),
    ('15bV-0nXCSlT-tq9h5M3hl-55I5LhiKaq'),
    ('1DEcPmyaoi5wH0f71BXtcPKVxrt9TRywp'),
    ('10zqMkuHslygqEJc0heC1WJORFdpp6ILc'),
    ('1PoMTlHosIyKcNRD_alVJBsGbyYtldGnP'),
    ('1iMdWs6jECk1M4uaqpH_QBYtZX1fFbL9w'),
    ('1KELYusxODYR3T_5rUt1h24DNG43LGZB2'),
    ('1dmoFhSzzPD4PVpmhzFm-H6a2igPs3JrM'),
    ('1DZOmNpRyccSr1j_GPMTCY9I03JWBTdL1'),
    ('17pq9lmk2UVoqGCYRPGSKtooayTBDhAe_'),
    ('1CIBaBdZ5My27UTQyuJdlKC9tVxc2hvsg'),
    ('17Nxpg4jzttqIikF6wjuQLlJS1BxRiAJ0'),
    ('1b2UFz2Z-SI2eQx4quXEOH8xmfR9vWqTX'),
    ('1-8oHSNzfcYFNNk5BRODB8zHfIL6D6VQJ'),
    ('1s3x-VJukfGGEGPBRz8FpBWesHeVYonOu'),
    ('1RCvcoePN9BLUPerubL4lsshtLvhCCWvS'),
    ('1IaM3uK_8Hvt-UPLrBIIN4Ludpko-Q-K2'),
    ('1qFJpIBmzNmd4oDRZDlDmx50B_TBcjsg4'),
    ('1rJsVWzDn1Upjce4qGA-xl67NqcJnB4RT'),
    ('15AmwxkfMZ6b5h9gH3AJpY9uY3ozFziDM')
), matched as (
  select f.drive_id, f.name, folder.id as parent_id, folder.course_id, folder.resource_key,
    count(*) over (partition by f.drive_id) as folder_matches
  from reviewed
  join public.drive_import_files f using (drive_id)
  join public.get_drive_import_sources() source on source.drive_folder_id = f.drive_folder_id
  join public.resources folder on folder.resource_key = source.folder_key and folder.is_active
  join public.courses course on course.id = folder.course_id and course.is_active and course.term_key = 'year-2-t1'
  where f.last_seen_at = source.scanned_at and f.dismissed_at is null and f.name ~* '[.]pdf$'
    and not exists (
      select 1 from public.resources existing where existing.resource_key = f.resource_key
        or substring(existing.url from '/file/(?:u/[0-9]+/)?d/([A-Za-z0-9_-]+)') = f.drive_id
        or substring(existing.url from '[?&]id=([A-Za-z0-9_-]+)') = f.drive_id
    )
)
insert into public.resources (
  course_id, parent_resource_id, resource_key, title, resource_type, url, published_at, notify_students
)
select course_id, parent_id, resource_key || '_FILE_' || drive_id,
  coalesce(nullif(btrim(regexp_replace(regexp_replace(name, '[.]pdf$', '', 'i'), '[_[:space:]]+', ' ', 'g')), ''), name),
  'drive', 'https://drive.google.com/file/d/' || drive_id || '/view', now(), false
from matched
where folder_matches = 1
on conflict (resource_key) do nothing;

commit;
