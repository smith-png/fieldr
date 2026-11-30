# Fieldr live schema snapshot

**REFERENCE ONLY. NEVER RE-RUN ANY OF THIS.** This file describes the live Supabase project
(Mumbai) as it was on 30 Nov 2026. It is a description, not a migration script.

Source: three read-only queries (public columns, RLS policies for `public` and `storage`,
public function definitions), exported as CSV from the Supabase SQL Editor.

Not included in this snapshot: CHECK constraints, triggers (the trigger functions are listed in
section 3, but not which table fires them), views, indexes, foreign keys, grants and the Edge
Function `manage-owner`.

Indentation inside the function bodies was normalised when this file was assembled.

## 1. Tables and columns

30 relations, 279 columns.

### `athletes`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |
| `athlete_code` | integer | NO | nextval('athlete_code_seq'::regclass) |
| `name` | text | NO |  |
| `photo_url` | text | YES |  |
| `photo_thumb_url` | text | YES |  |
| `roll_no` | text | YES |  |
| `notes` | text | YES |  |
| `created_at` | timestamp with time zone | YES | now() |
| `academic_year` | text | YES |  |

### `auction_bids`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |
| `season_id` | uuid | NO |  |
| `player_id` | uuid | NO |  |
| `team_id` | uuid | NO |  |
| `amount` | numeric | NO |  |
| `voided` | boolean | NO | false |
| `created_by` | uuid | YES |  |
| `created_at` | timestamp with time zone | NO | now() |

### `auction_queue`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |
| `season_id` | uuid | NO |  |
| `sport` | text | NO |  |
| `player_id` | uuid | NO |  |
| `sort_order` | integer | NO |  |
| `added_at` | timestamp with time zone | NO | now() |

### `auction_sales`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |
| `season_id` | uuid | NO |  |
| `player_id` | uuid | NO |  |
| `team_id` | uuid | NO |  |
| `price` | numeric | NO |  |
| `sold_by` | uuid | YES |  |
| `created_at` | timestamp with time zone | NO | now() |
| `reversed_at` | timestamp with time zone | YES |  |

### `auction_settings`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `season_id` | uuid | NO |  |
| `bid_increments` | ARRAY | NO | '{5,10,25}'::numeric[] |
| `max_squad_size` | integer | YES |  |
| `updated_at` | timestamp with time zone | YES | now() |
| `secured_enabled` | boolean | NO | true |
| `secured_duration_seconds` | numeric | NO | 5.6 |
| `price_countup_seconds` | numeric | NO | 1.8 |
| `bid_update_ms` | integer | NO | 600 |
| `catchup_window_seconds` | integer | NO | 15 |

### `carousel_items`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |
| `text` | text | NO |  |
| `sort_order` | integer | NO | 0 |
| `active` | boolean | NO | true |
| `season_id` | uuid | YES |  |
| `created_at` | timestamp with time zone | YES | now() |

### `credits_people`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |
| `kind` | text | NO |  |
| `name` | text | NO |  |
| `role` | text | YES |  |
| `description` | text | YES |  |
| `photo_url` | text | YES |  |
| `sort_order` | integer | NO | 0 |
| `created_at` | timestamp with time zone | NO | now() |

### `handbook_settings`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | integer | NO | 1 |
| `access_code` | text | NO | ''::text |

### `handbooks`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |
| `title` | text | NO |  |
| `file_path` | text | NO |  |
| `created_at` | timestamp with time zone | NO | now() |

### `owner_announcements`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |
| `season_id` | uuid | NO |  |
| `message` | text | NO |  |
| `is_active` | boolean | NO | true |
| `created_by` | uuid | YES | auth.uid() |
| `created_at` | timestamp with time zone | NO | now() |

### `owner_shortlist`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |
| `owner_user_id` | uuid | NO | auth.uid() |
| `season_id` | uuid | NO |  |
| `player_id` | uuid | NO |  |
| `note` | text | YES |  |
| `created_at` | timestamp with time zone | NO | now() |
| `updated_at` | timestamp with time zone | NO | now() |

### `player_code_counters`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `season_id` | uuid | NO |  |
| `last_value` | integer | NO | 0 |

### `players`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |
| `season_id` | uuid | NO |  |
| `name` | text | NO |  |
| `sport` | text | NO |  |
| `playing_role` | text | NO |  |
| `year_batch` | text | YES |  |
| `roll_no` | text | YES |  |
| `photo_url` | text | YES |  |
| `base_points` | numeric | NO | 100 |
| `status` | text | NO | 'available'::text |
| `team_id` | uuid | YES |  |
| `purchase_price` | numeric | YES |  |
| `notes` | text | YES |  |
| `created_at` | timestamp with time zone | YES | now() |
| `academic_year` | text | YES |  |
| `photo_thumb_url` | text | YES |  |
| `player_code` | text | YES |  |
| `athlete_id` | uuid | YES |  |

### `profiles`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO |  |
| `role` | text | NO |  |
| `created_at` | timestamp with time zone | YES | now() |

### `projector_state`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `season_id` | uuid | NO |  |
| `mode` | text | NO | 'idle'::text |
| `player_id` | uuid | YES |  |
| `team_id` | uuid | YES |  |
| `updated_at` | timestamp with time zone | YES | now() |
| `current_bid` | numeric | YES |  |
| `sale_event_id` | uuid | YES |  |
| `sale_player_id` | uuid | YES |  |
| `sale_team_id` | uuid | YES |  |
| `sale_price` | numeric | YES |  |
| `sale_at` | timestamp with time zone | YES |  |
| `auto_sport` | text | YES |  |
| `auto_filter` | text | NO | 'all'::text |
| `auto_interval_seconds` | integer | NO | 8 |
| `auto_started_at` | timestamp with time zone | YES |  |
| `broadcast_message` | text | YES |  |
| `confetti_at` | timestamp with time zone | YES |  |

### `public_players`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | YES |  |
| `player_code` | text | YES |  |
| `athlete_code` | integer | YES |  |
| `name` | text | YES |  |
| `photo_thumb_url` | text | YES |  |
| `photo_url` | text | YES |  |
| `academic_year` | text | YES |  |
| `sport` | text | YES |  |
| `playing_role` | text | YES |  |
| `season_id` | uuid | YES |  |
| `athlete_id` | uuid | YES |  |

### `public_results`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `season_id` | uuid | YES |  |
| `season_name` | text | YES |  |
| `player_id` | uuid | YES |  |
| `athlete_code` | integer | YES |  |
| `name` | text | YES |  |
| `photo_thumb_url` | text | YES |  |
| `sport` | text | YES |  |
| `playing_role` | text | YES |  |
| `base_points` | numeric | YES |  |
| `status` | text | YES |  |
| `team_name` | text | YES |  |
| `team_color` | character varying | YES |  |
| `sale_price` | numeric | YES |  |
| `sold_at` | timestamp with time zone | YES |  |

### `public_squads`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `player_id` | uuid | YES |  |
| `season_id` | uuid | YES |  |
| `sport` | text | YES |  |
| `player_code` | text | YES |  |
| `name` | text | YES |  |
| `photo_thumb_url` | text | YES |  |
| `photo_url` | text | YES |  |
| `academic_year` | text | YES |  |
| `playing_role` | text | YES |  |
| `purchase_price` | numeric | YES |  |
| `team_id` | uuid | YES |  |
| `team_name` | text | YES |  |
| `team_short_code` | character varying | YES |  |
| `team_color` | character varying | YES |  |
| `team_logo_url` | text | YES |  |

### `public_teams`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | YES |  |
| `season_id` | uuid | YES |  |
| `sport` | text | YES |  |
| `name` | text | YES |  |
| `short_code` | character varying | YES |  |
| `color` | character varying | YES |  |
| `logo_url` | text | YES |  |
| `owner_display_name` | text | YES |  |
| `created_at` | timestamp with time zone | YES |  |
| `owner_photo_url` | text | YES |  |

### `purse_transactions`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |
| `season_id` | uuid | NO |  |
| `team_id` | uuid | NO |  |
| `type` | text | NO |  |
| `amount` | numeric | NO |  |
| `balance_after` | numeric | NO |  |
| `reason` | text | YES |  |
| `created_at` | timestamp with time zone | YES | now() |
| `created_by` | text | YES | 'admin'::text |

### `reel_settings`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | integer | NO | 1 |
| `is_visible` | boolean | NO | false |
| `is_open` | boolean | NO | false |
| `opens_at` | timestamp with time zone | YES |  |
| `closes_at` | timestamp with time zone | YES |  |
| `title` | text | NO | 'Reel Competition'::text |
| `tagline` | text | NO | ''::text |
| `theme` | text | NO | ''::text |
| `description_md` | text | NO | ''::text |
| `rules_md` | text | NO | ''::text |
| `eligibility_md` | text | NO | ''::text |
| `instructions_md` | text | NO | ''::text |
| `prizes` | jsonb | NO | '[]'::jsonb |
| `criteria` | jsonb | NO | '[]'::jsonb |
| `key_dates` | jsonb | NO | '[]'::jsonb |
| `faqs` | jsonb | NO | '[]'::jsonb |
| `contact_text` | text | NO | ''::text |
| `confirmation_message` | text | NO | 'Submitted. Your reel link has been received.'::text |
| `closed_message` | text | NO | 'Reel submissions are not open right now.'::text |
| `consent_text` | text | NO | 'I confirm this reel is my own original work.'::text |
| `categories` | jsonb | NO | '["General"]'::jsonb |
| `allowed_hosts` | jsonb | NO | '["instagram.com", "youtube.com", "youtu.be", "drive.google.com"]'::jsonb |
| `max_per_roll` | integer | NO | 1 |
| `max_team_size` | integer | NO | 4 |
| `show_gallery` | boolean | NO | false |
| `updated_at` | timestamp with time zone | NO | now() |

### `reel_submissions`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |
| `full_name` | text | NO |  |
| `roll_no` | text | NO |  |
| `academic_year` | text | NO |  |
| `whatsapp` | text | NO |  |
| `participation` | text | NO |  |
| `team_name` | text | NO | ''::text |
| `team_members` | jsonb | NO | '[]'::jsonb |
| `reel_title` | text | NO |  |
| `reel_url` | text | NO |  |
| `category` | text | NO |  |
| `description` | text | NO | ''::text |
| `music_credit` | text | NO | ''::text |
| `consent_original` | boolean | NO |  |
| `consent_rules` | boolean | NO |  |
| `consent_share` | boolean | NO |  |
| `status` | text | NO | 'pending'::text |
| `admin_note` | text | NO | ''::text |
| `created_at` | timestamp with time zone | NO | now() |
| `reviewed_at` | timestamp with time zone | YES |  |

### `registration_attempts`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | bigint | NO | nextval('registration_attempts_id_seq'::regclass) |
| `roll_no_norm` | text | NO |  |
| `attempted_at` | timestamp with time zone | NO | now() |

### `registration_settings`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | integer | NO |  |
| `is_open` | boolean | NO | false |
| `opens_at` | timestamp with time zone | YES |  |
| `closes_at` | timestamp with time zone | YES |  |
| `registration_code` | text | NO | ''::text |
| `accepted_sports` | ARRAY | NO | ARRAY['cricket'::text, 'futsal'::text, 'volleyball'::text] |
| `default_base_points` | integer | NO | 100 |
| `instructions_md` | text | NO | 'Complete your details below, select every sport you are entering, and upload a recent portrait photo. Have the registration code from the organizers ready.'::text |
| `confirmation_message` | text | NO | 'Submitted. An admin will review your entry.'::text |
| `updated_at` | timestamp with time zone | NO | now() |

### `registrations`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |
| `season_id` | uuid | NO |  |
| `full_name` | text | NO |  |
| `roll_no` | text | NO |  |
| `roll_no_norm` | text | NO |  |
| `academic_year` | text | NO |  |
| `sport_entries` | jsonb | NO |  |
| `consent_given` | boolean | NO |  |
| `pending_photo_path` | text | YES |  |
| `pending_thumb_path` | text | YES |  |
| `photo_uploaded` | boolean | NO | false |
| `status` | text | NO | 'pending'::text |
| `rejection_reason` | text | YES |  |
| `approved_athlete_id` | uuid | YES |  |
| `reviewed_at` | timestamp with time zone | YES |  |
| `reviewed_by` | uuid | YES |  |
| `created_at` | timestamp with time zone | NO | now() |

### `rules_documents`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |
| `title` | text | NO |  |
| `file_path` | text | NO |  |
| `created_at` | timestamp with time zone | NO | now() |

### `seasons`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |
| `name` | text | NO |  |
| `is_active` | boolean | YES | false |
| `created_at` | timestamp with time zone | YES | now() |
| `start_date` | date | YES |  |
| `end_date` | date | YES |  |
| `description` | text | YES |  |
| `is_rehearsal` | boolean | NO | false |

### `site_settings`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `key` | text | NO |  |
| `value` | jsonb | NO |  |
| `updated_at` | timestamp with time zone | YES | now() |

### `sports`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | text | NO |  |
| `name` | text | NO |  |
| `roles` | ARRAY | NO |  |

### `teams`

| Column | Type | Nullable | Default |
|---|---|---|---|
| `id` | uuid | NO | gen_random_uuid() |
| `season_id` | uuid | NO |  |
| `sport` | text | NO |  |
| `name` | text | NO |  |
| `short_code` | character varying | NO |  |
| `color` | character varying | NO |  |
| `logo_url` | text | YES |  |
| `owner_display_name` | text | YES |  |
| `owner_user_id` | uuid | YES |  |
| `starting_purse` | numeric | NO | 1000 |
| `current_purse` | numeric | NO | 1000 |
| `created_at` | timestamp with time zone | YES | now() |
| `owner_photo_url` | text | YES |  |

## 2. Row-level security policies

66 policies. `is_admin()` and `handbook_is_admin()` are defined in section 3. Policies on `objects` are on `storage.objects` (one per bucket action).

### `athletes`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admin manage athletes | ALL | {public} | is_admin() | is_admin() |

### `auction_bids`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admin manage auction_bids | ALL | {authenticated} | is_admin() | is_admin() |
| Authenticated read auction_bids | SELECT | {authenticated} | true |  |

### `auction_queue`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| aq_admin_select | SELECT | {public} | handbook_is_admin() |  |

### `auction_sales`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admin manage auction_sales | ALL | {authenticated} | is_admin() | is_admin() |
| Authenticated read auction_sales | SELECT | {authenticated} | true |  |

### `auction_settings`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admin manage auction_settings | ALL | {authenticated} | is_admin() | is_admin() |
| Authenticated read auction_settings | SELECT | {authenticated} | true |  |

### `carousel_items`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admin manage carousel_items | ALL | {public} | is_admin() | is_admin() |
| Allow public read carousel_items | SELECT | {public} | true |  |

### `credits_people`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| credits_admin_delete | DELETE | {authenticated} | is_admin() |  |
| credits_admin_insert | INSERT | {authenticated} |  | is_admin() |
| credits_admin_update | UPDATE | {authenticated} | is_admin() | is_admin() |
| credits_public_read | SELECT | {anon,authenticated} | true |  |

### `handbook_settings`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| hb_settings_admin | ALL | {public} | handbook_is_admin() | handbook_is_admin() |

### `handbooks`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| hb_admin | ALL | {public} | handbook_is_admin() | handbook_is_admin() |

### `storage.objects`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| credits_admin_delete | DELETE | {authenticated} | ((bucket_id = 'credits'::text) AND is_admin()) |  |
| credits_admin_insert | INSERT | {authenticated} |  | ((bucket_id = 'credits'::text) AND is_admin()) |
| credits_admin_select | SELECT | {authenticated} | ((bucket_id = 'credits'::text) AND is_admin()) |  |
| credits_admin_update | UPDATE | {authenticated} | ((bucket_id = 'credits'::text) AND is_admin()) | ((bucket_id = 'credits'::text) AND is_admin()) |
| fieldr_assets_admin_delete | DELETE | {authenticated} | ((bucket_id = 'fieldr-assets'::text) AND is_admin()) |  |
| fieldr_assets_admin_insert | INSERT | {authenticated} |  | ((bucket_id = 'fieldr-assets'::text) AND is_admin()) |
| fieldr_assets_admin_select | SELECT | {authenticated} | ((bucket_id = 'fieldr-assets'::text) AND is_admin()) |  |
| fieldr_assets_admin_update | UPDATE | {authenticated} | ((bucket_id = 'fieldr-assets'::text) AND is_admin()) | ((bucket_id = 'fieldr-assets'::text) AND is_admin()) |
| handbooks_admin_delete | DELETE | {authenticated} | ((bucket_id = 'handbooks'::text) AND handbook_is_admin()) |  |
| handbooks_admin_insert | INSERT | {authenticated} |  | ((bucket_id = 'handbooks'::text) AND handbook_is_admin()) |
| handbooks_admin_select | SELECT | {authenticated} | ((bucket_id = 'handbooks'::text) AND handbook_is_admin()) |  |
| regpending_admin_delete | DELETE | {authenticated} | ((bucket_id = 'registration-pending'::text) AND is_admin()) |  |
| regpending_admin_select | SELECT | {authenticated} | ((bucket_id = 'registration-pending'::text) AND is_admin()) |  |
| regpending_anon_insert | INSERT | {anon,authenticated} |  | ((bucket_id = 'registration-pending'::text) AND can_upload_registration_pending_object(name)) |
| rules_admin_delete | DELETE | {authenticated} | ((bucket_id = 'rules'::text) AND is_admin()) |  |
| rules_admin_insert | INSERT | {authenticated} |  | ((bucket_id = 'rules'::text) AND is_admin()) |
| rules_admin_select | SELECT | {authenticated} | ((bucket_id = 'rules'::text) AND is_admin()) |  |
| rules_admin_update | UPDATE | {authenticated} | ((bucket_id = 'rules'::text) AND is_admin()) | ((bucket_id = 'rules'::text) AND is_admin()) |

### `owner_announcements`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admin manage owner_announcements | ALL | {authenticated} | is_admin() | is_admin() |
| Owner read own season announcements | SELECT | {authenticated} | is_owner_in_season(season_id) |  |

### `owner_shortlist`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Owner delete own shortlist | DELETE | {authenticated} | ((owner_user_id = auth.uid()) AND is_owner_in_season(season_id)) |  |
| Owner insert own shortlist | INSERT | {authenticated} |  | ((owner_user_id = auth.uid()) AND is_owner_in_season(season_id)) |
| Owner read own shortlist | SELECT | {authenticated} | ((owner_user_id = auth.uid()) AND is_owner_in_season(season_id)) |  |
| Owner update own shortlist | UPDATE | {authenticated} | ((owner_user_id = auth.uid()) AND is_owner_in_season(season_id)) | ((owner_user_id = auth.uid()) AND is_owner_in_season(season_id)) |

### `players`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admin manage players | ALL | {public} | is_admin() |  |
| Authenticated read players | SELECT | {public} | (auth.role() = 'authenticated'::text) |  |

### `profiles`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admin manage profiles | ALL | {public} | is_admin() |  |
| Authenticated read profiles | SELECT | {public} | (auth.role() = 'authenticated'::text) |  |

### `projector_state`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admin manage projector_state | ALL | {public} | is_admin() |  |
| Authenticated read projector_state | SELECT | {public} | (auth.role() = 'authenticated'::text) |  |

### `purse_transactions`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admin manage purse_transactions | ALL | {public} | is_admin() |  |
| Authenticated read purse_transactions | SELECT | {public} | (auth.role() = 'authenticated'::text) |  |

### `reel_settings`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| reel_settings_admin_write | ALL | {authenticated} | ( SELECT is_admin() AS is_admin) | ( SELECT is_admin() AS is_admin) |
| reel_settings_public_read | SELECT | {anon,authenticated} | true |  |

### `reel_submissions`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| reel_submissions_admin_all | ALL | {authenticated} | ( SELECT is_admin() AS is_admin) | ( SELECT is_admin() AS is_admin) |

### `registration_attempts`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admins read registration attempts | ALL | {authenticated} | (EXISTS ( SELECT 1 FROM profiles WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'admin'::text)))) | (EXISTS ( SELECT 1 FROM profiles WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'admin'::text)))) |

### `registration_settings`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admins manage registration settings | ALL | {authenticated} | (EXISTS ( SELECT 1 FROM profiles WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'admin'::text)))) | (EXISTS ( SELECT 1 FROM profiles WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'admin'::text)))) |

### `registrations`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admins manage registrations | ALL | {authenticated} | (EXISTS ( SELECT 1 FROM profiles WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'admin'::text)))) | (EXISTS ( SELECT 1 FROM profiles WHERE ((profiles.id = auth.uid()) AND (profiles.role = 'admin'::text)))) |

### `rules_documents`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| rules_admin_write | ALL | {public} | handbook_is_admin() | handbook_is_admin() |
| rules_public_read | SELECT | {public} | true |  |

### `seasons`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admin manage seasons | ALL | {public} | is_admin() |  |
| Authenticated read seasons | SELECT | {public} | (auth.role() = 'authenticated'::text) |  |
| Public read seasons | SELECT | {anon} | true |  |

### `site_settings`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admin manage site_settings | ALL | {public} | is_admin() | is_admin() |
| Allow public read site_settings | SELECT | {public} | true |  |

### `sports`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admin manage sports | ALL | {public} | is_admin() |  |
| Authenticated read sports | SELECT | {public} | (auth.role() = 'authenticated'::text) |  |
| Public read access on sports | SELECT | {anon,authenticated} | true |  |

### `teams`

| Policy | Command | Roles | USING | WITH CHECK |
|---|---|---|---|---|
| Admin manage teams | ALL | {public} | is_admin() |  |
| Authenticated read teams | SELECT | {public} | (auth.role() = 'authenticated'::text) |  |

## 3. Functions

51 functions in `public`, listed alphabetically.

### `admin_activity_log`

```sql
CREATE OR REPLACE FUNCTION public.admin_activity_log(p_season_id uuid, p_limit integer DEFAULT 1000, p_offset integer DEFAULT 0)
RETURNS TABLE(occurred_at timestamp with time zone, action text, player_name text, team_name text, amount numeric, balance_after numeric, note text, actor text)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
begin
if not public.is_admin() then
raise exception 'Unauthorized: administrator access required';
end if;
return query
select * from (
select b.created_at as occurred_at,
case when b.voided then 'Bid cleared' else 'Bid placed' end as action,
p.name::text as player_name,
t.name::text as team_name,
b.amount::numeric as amount,
null::numeric as balance_after,
null::text as note,
b.created_by::text as actor
from public.auction_bids b
left join public.players p on p.id = b.player_id
left join public.teams t on t.id = b.team_id
where b.season_id = p_season_id
union all
select s.created_at,
'Sold',
p.name::text,
t.name::text,
s.price::numeric,
null::numeric,
null::text,
s.sold_by::text
from public.auction_sales s
left join public.players p on p.id = s.player_id
left join public.teams t on t.id = s.team_id
where s.season_id = p_season_id
union all
select s.reversed_at,
'Sale reversed',
p.name::text,
t.name::text,
s.price::numeric,
null::numeric,
null::text,
null::text
from public.auction_sales s
left join public.players p on p.id = s.player_id
left join public.teams t on t.id = s.team_id
where s.season_id = p_season_id and s.reversed_at is not null
union all
select x.created_at,
'Purse ' || x.type::text,
null::text,
t.name::text,
x.amount::numeric,
x.balance_after::numeric,
x.reason::text,
x.created_by::text
from public.purse_transactions x
left join public.teams t on t.id = x.team_id
where x.season_id = p_season_id
) log
order by log.occurred_at desc nulls last
limit least(greatest(p_limit, 1), 1000)
offset greatest(p_offset, 0);
end;
$function$
```

### `admin_delete_account`

```sql
CREATE OR REPLACE FUNCTION public.admin_delete_account(p_user_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
declare v_role text;
begin
if not public.is_admin() then
raise exception 'not allowed';
end if;
if p_user_id = auth.uid() then
raise exception 'cannot delete your own account';
end if;
select role into v_role from public.profiles where id = p_user_id;
if v_role in ('admin', 'projector') then
raise exception 'admin and projector accounts cannot be deleted here';
end if;
delete from auth.users where id = p_user_id;
end;
$function$
```

### `admin_list_accounts`

```sql
CREATE OR REPLACE FUNCTION public.admin_list_accounts()
RETURNS TABLE(user_id uuid, login_id text, role text, team_id uuid, team_name text, created_at timestamp with time zone, last_sign_in_at timestamp with time zone)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
begin
if not public.is_admin() then
raise exception 'not allowed';
end if;
return query
select
u.id::uuid,
(case when u.email::text like '%@owners.fieldr.app'
then split_part(u.email::text, '@', 1)
else u.email::text end)::text,
p.role::text,
t.id::uuid,
t.name::text,
u.created_at::timestamptz,
u.last_sign_in_at::timestamptz
from auth.users u
left join public.profiles p on p.id = u.id
left join public.teams t on t.owner_user_id = u.id
order by u.created_at;
end;
$function$
```

### `admin_list_admin_sessions`

```sql
CREATE OR REPLACE FUNCTION public.admin_list_admin_sessions()
RETURNS TABLE(session_id uuid, user_agent text, created_at timestamp with time zone, last_active_at timestamp with time zone)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'auth'
AS $function$
begin
if not public.is_admin() then
raise exception 'not allowed';
end if;
return query
select s.id,
s.user_agent,
s.created_at,
coalesce(s.refreshed_at, s.updated_at, s.created_at)
from auth.sessions s
join public.profiles p on p.id = s.user_id
where p.role = 'admin'
and (s.not_after is null or s.not_after > now())
order by 4 desc;
end;
$function$
```

### `approve_athlete_registration`

```sql
CREATE OR REPLACE FUNCTION public.approve_athlete_registration(p_registration_id uuid, p_full_name text, p_roll_no text, p_academic_year text, p_sport_entries jsonb, p_photo_url text DEFAULT NULL::text, p_photo_thumb_url text DEFAULT NULL::text, p_replace_photo boolean DEFAULT false)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
v_reg public.registrations%ROWTYPE;
v_name text := trim(COALESCE(p_full_name, ''));
v_roll text := trim(COALESCE(p_roll_no, ''));
v_roll_norm text := lower(regexp_replace(trim(COALESCE(p_roll_no, '')), '\s+', '', 'g'));
v_year text := trim(COALESCE(p_academic_year, ''));
v_base_points integer := 100;
v_athlete_id uuid;
v_athlete_code integer;
v_created_athlete boolean := false;
v_players_created integer := 0;
v_players_skipped integer := 0;
v_entry jsonb;
v_sport_in text;
v_role_in text;
v_sport_row record;
v_matched_role text;
v_seen_sports text[] := ARRAY[]::text[];
v_clean_entries jsonb := '[]'::jsonb;
BEGIN
IF NOT EXISTS (
SELECT 1 FROM public.profiles
WHERE id = auth.uid() AND role = 'admin'
) THEN
RAISE EXCEPTION 'Admin access required.';
END IF;
SELECT * INTO v_reg
FROM public.registrations
WHERE id = p_registration_id
FOR UPDATE;
IF NOT FOUND THEN
RAISE EXCEPTION 'Registration not found.';
END IF;
IF v_reg.status <> 'pending' THEN
RAISE EXCEPTION 'Registration has already been reviewed.';
END IF;
IF char_length(v_name) < 2 OR char_length(v_name) > 100 THEN
RAISE EXCEPTION 'Full name must be between 2 and 100 characters.';
END IF;
IF char_length(v_roll) < 2 OR char_length(v_roll) > 40 THEN
RAISE EXCEPTION 'Roll number must be between 2 and 40 characters.';
END IF;
IF v_year NOT IN ('1st', '2nd', '3rd', 'Final') THEN
RAISE EXCEPTION 'Invalid academic year.';
END IF;
IF p_sport_entries IS NULL
OR jsonb_typeof(p_sport_entries) <> 'array'
OR jsonb_array_length(p_sport_entries) < 1 THEN
RAISE EXCEPTION 'At least one sport entry is required.';
END IF;
SELECT COALESCE(default_base_points, 100) INTO v_base_points
FROM public.registration_settings
WHERE id = 1;
-- Validate sport entries against configured sports and roles
FOR v_entry IN SELECT * FROM jsonb_array_elements(p_sport_entries)
LOOP
v_sport_in := trim(COALESCE(v_entry->>'sport', ''));
v_role_in := trim(COALESCE(v_entry->>'playing_role', ''));
SELECT sp.id, sp.name, to_jsonb(sp.roles) AS roles_json
INTO v_sport_row
FROM public.sports sp
WHERE lower(sp.name) = lower(v_sport_in) OR lower(sp.id) = lower(v_sport_in)
LIMIT 1;
IF v_sport_row.id IS NULL THEN
RAISE EXCEPTION 'Unknown sport: %', v_sport_in;
END IF;
IF lower(v_sport_row.name) = ANY (v_seen_sports) THEN
RAISE EXCEPTION 'Duplicate sport entry: %', v_sport_row.name;
END IF;
SELECT r_txt INTO v_matched_role
FROM jsonb_array_elements_text(v_sport_row.roles_json) AS r_txt
WHERE lower(r_txt) = lower(v_role_in)
LIMIT 1;
IF v_matched_role IS NULL THEN
RAISE EXCEPTION 'Invalid playing role "%" for %', v_role_in, v_sport_row.name;
END IF;
v_seen_sports := array_append(v_seen_sports, lower(v_sport_row.name));
v_clean_entries := v_clean_entries || jsonb_build_array(
jsonb_build_object('sport', v_sport_row.name, 'playing_role', v_matched_role)
);
END LOOP;
-- Match existing athlete by normalized roll number, or create a new athlete using existing athlete_code default/sequence
SELECT a.id, a.athlete_code::integer
INTO v_athlete_id, v_athlete_code
FROM public.athletes a
WHERE a.roll_no IS NOT NULL
AND lower(regexp_replace(trim(a.roll_no), '\s+', '', 'g')) = v_roll_norm
ORDER BY a.created_at ASC
LIMIT 1;
IF v_athlete_id IS NOT NULL THEN
UPDATE public.athletes
SET
name = v_name,
academic_year = v_year,
roll_no = v_roll,
photo_url = CASE
WHEN p_replace_photo AND p_photo_url IS NOT NULL THEN p_photo_url
ELSE photo_url
END,
photo_thumb_url = CASE
WHEN p_replace_photo AND p_photo_thumb_url IS NOT NULL THEN p_photo_thumb_url
ELSE photo_thumb_url
END
WHERE id = v_athlete_id;
ELSE
v_created_athlete := true;
INSERT INTO public.athletes (
name,
academic_year,
roll_no,
photo_url,
photo_thumb_url
)
VALUES (
v_name,
v_year,
v_roll,
p_photo_url,
p_photo_thumb_url
)
RETURNING id, athlete_code::integer INTO v_athlete_id, v_athlete_code;
END IF;
-- Create season player entries (skip any sport already registered for this athlete in this season)
FOR v_entry IN SELECT * FROM jsonb_array_elements(v_clean_entries)
LOOP
IF EXISTS (
SELECT 1
FROM public.players p
WHERE p.season_id = v_reg.season_id
AND p.athlete_id = v_athlete_id
AND lower(p.sport) = lower(v_entry->>'sport')
) THEN
v_players_skipped := v_players_skipped + 1;
ELSE
INSERT INTO public.players (
season_id,
athlete_id,
sport,
playing_role,
academic_year,
base_points,
status
)
VALUES (
v_reg.season_id,
v_athlete_id,
v_entry->>'sport',
v_entry->>'playing_role',
v_year,
v_base_points,
'available'
);
v_players_created := v_players_created + 1;
END IF;
END LOOP;
-- Mark registration approved and clear pending paths
UPDATE public.registrations
SET
full_name = v_name,
roll_no = v_roll,
roll_no_norm = v_roll_norm,
academic_year = v_year,
sport_entries = v_clean_entries,
status = 'approved',
approved_athlete_id = v_athlete_id,
reviewed_at = now(),
reviewed_by = auth.uid(),
pending_photo_path = NULL,
pending_thumb_path = NULL
WHERE id = p_registration_id;
RETURN jsonb_build_object(
'athlete_id', v_athlete_id,
'athlete_code', v_athlete_code,
'created_athlete', v_created_athlete,
'players_created', v_players_created,
'players_skipped', v_players_skipped
);
END;
$function$
```

### `aq_cleanup`

```sql
CREATE OR REPLACE FUNCTION public.aq_cleanup()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
begin
if new.status in ('sold','unsold') then
delete from public.auction_queue where player_id = new.id;
end if;
return new;
end $function$
```

### `attach_registration_photo`

```sql
CREATE OR REPLACE FUNCTION public.attach_registration_photo(p_registration_id uuid, p_photo_path text, p_thumb_path text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
v_expected_photo text := p_registration_id::text || '/photo.jpg';
v_expected_thumb text := p_registration_id::text || '/thumb.jpg';
v_updated integer;
BEGIN
IF p_photo_path IS DISTINCT FROM v_expected_photo
OR p_thumb_path IS DISTINCT FROM v_expected_thumb THEN
RAISE EXCEPTION 'Invalid photo path for registration.';
END IF;
IF NOT EXISTS (
SELECT 1
FROM storage.objects o
WHERE o.bucket_id = 'registration-pending'
AND o.name = v_expected_photo
AND COALESCE(o.metadata->>'mimetype', 'image/jpeg') = 'image/jpeg'
AND COALESCE((o.metadata->>'size')::bigint, 0) <= 614400
) THEN
RAISE EXCEPTION 'Uploaded photo not found or invalid.';
END IF;
IF NOT EXISTS (
SELECT 1
FROM storage.objects o
WHERE o.bucket_id = 'registration-pending'
AND o.name = v_expected_thumb
AND COALESCE(o.metadata->>'mimetype', 'image/jpeg') = 'image/jpeg'
AND COALESCE((o.metadata->>'size')::bigint, 0) <= 614400
) THEN
RAISE EXCEPTION 'Uploaded thumbnail not found or invalid.';
END IF;
UPDATE public.registrations
SET
pending_photo_path = v_expected_photo,
pending_thumb_path = v_expected_thumb,
photo_uploaded = true
WHERE id = p_registration_id
AND status = 'pending'
AND photo_uploaded = false
AND created_at > now() - interval '1 hour';
GET DIAGNOSTICS v_updated = ROW_COUNT;
IF v_updated = 0 THEN
RAISE EXCEPTION 'Pending registration not found or already finalized.';
END IF;
END;
$function$
```

### `auction_bring_to_stage`

```sql
CREATE OR REPLACE FUNCTION public.auction_bring_to_stage(p_player_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
v_player public.players%rowtype;
begin
if not public.is_admin() then
raise exception 'Unauthorized: administrator access required';
end if;
select * into v_player from public.players where id = p_player_id for update;
if not found then
raise exception 'Player not found';
end if;
if coalesce(v_player.status, 'available') not in ('available', 'unsold') then
raise exception 'Player is not available for auction (status: %)', v_player.status;
end if;
update public.auction_bids set voided = true where player_id = p_player_id and not voided;
update public.projector_state
set mode = 'auction', player_id = p_player_id, team_id = null,
current_bid = coalesce(v_player.base_points, 0), updated_at = now()
where season_id = v_player.season_id;
if not found then
insert into public.projector_state (season_id, mode, player_id, team_id, current_bid, updated_at)
values (v_player.season_id, 'auction', p_player_id, null, coalesce(v_player.base_points, 0), now());
end if;
end;
$function$
```

### `auction_clear_bid`

```sql
CREATE OR REPLACE FUNCTION public.auction_clear_bid(p_season_id uuid, p_expected_player_id uuid DEFAULT NULL::uuid, p_expected_bid numeric DEFAULT NULL::numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
v_state public.projector_state%rowtype;
v_player public.players%rowtype;
begin
if not public.is_admin() then
raise exception 'Unauthorized: administrator access required';
end if;
select * into v_state from public.projector_state where season_id = p_season_id for update;
if not found or v_state.mode is distinct from 'auction' or v_state.player_id is null then
raise exception 'No player is on stage';
end if;
if p_expected_player_id is not null and v_state.player_id is distinct from p_expected_player_id then
raise exception 'Stale: the player on stage has changed. Refresh and check before retrying.';
end if;
if p_expected_bid is not null and coalesce(v_state.current_bid, 0) is distinct from p_expected_bid then
raise exception 'Stale: the bid has changed. Refresh and check before retrying.';
end if;
select * into v_player from public.players where id = v_state.player_id;
update public.auction_bids set voided = true where player_id = v_player.id and not voided;
update public.projector_state
set team_id = null, current_bid = coalesce(v_player.base_points, 0), updated_at = now()
where season_id = p_season_id;
end;
$function$
```

### `auction_mark_unsold`

```sql
CREATE OR REPLACE FUNCTION public.auction_mark_unsold(p_season_id uuid, p_expected_player_id uuid DEFAULT NULL::uuid, p_expected_bid numeric DEFAULT NULL::numeric)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
v_state public.projector_state%rowtype;
begin
if not public.is_admin() then
raise exception 'Unauthorized: administrator access required';
end if;
select * into v_state from public.projector_state where season_id = p_season_id for update;
if not found or v_state.mode is distinct from 'auction' or v_state.player_id is null then
raise exception 'No player is on stage';
end if;
if p_expected_player_id is not null and v_state.player_id is distinct from p_expected_player_id then
raise exception 'Stale: the player on stage has changed. Refresh and check before retrying.';
end if;
if p_expected_bid is not null and coalesce(v_state.current_bid, 0) is distinct from p_expected_bid then
raise exception 'Stale: the bid has changed. Refresh and check before retrying.';
end if;
update public.players set status = 'unsold', team_id = null, purchase_price = null
where id = v_state.player_id;
update public.auction_bids set voided = true where player_id = v_state.player_id and not voided;
update public.projector_state
set mode = 'unsold', team_id = null, updated_at = now()
where season_id = p_season_id;
end;
$function$
```

### `auction_place_bid`

```sql
CREATE OR REPLACE FUNCTION public.auction_place_bid(p_team_id uuid, p_amount numeric, p_expected_player_id uuid DEFAULT NULL::uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
v_team public.teams%rowtype;
v_state public.projector_state%rowtype;
v_player public.players%rowtype;
v_limit integer;
v_squad integer;
begin
if not public.is_admin() then
raise exception 'Unauthorized: administrator access required';
end if;
select * into v_team from public.teams where id = p_team_id;
if not found then
raise exception 'Team not found';
end if;
select * into v_state from public.projector_state where season_id = v_team.season_id for update;
if not found or v_state.mode is distinct from 'auction' or v_state.player_id is null then
raise exception 'No player is on stage';
end if;
if p_expected_player_id is not null and v_state.player_id is distinct from p_expected_player_id then
raise exception 'Stale: the player on stage has changed. Refresh and check before retrying.';
end if;
select * into v_player from public.players where id = v_state.player_id;
if lower(v_player.sport) <> lower(v_team.sport) then
raise exception 'This team plays %, but the player is in %', v_team.sport, v_player.sport;
end if;
if v_state.team_id is null then
if p_amount < coalesce(v_player.base_points, 0) then
raise exception 'Opening bid must be at least %', coalesce(v_player.base_points, 0);
end if;
elsif p_amount <= coalesce(v_state.current_bid, 0) then
raise exception 'Bid must be higher than the current bid of %', v_state.current_bid;
end if;
if p_amount > v_team.current_purse then
raise exception 'Team purse is too low (% available)', v_team.current_purse;
end if;
select max_squad_size into v_limit from public.auction_settings where season_id = v_team.season_id;
if v_limit is not null then
select count(*) into v_squad from public.players where team_id = p_team_id and status = 'sold';
if v_squad >= v_limit then
raise exception 'Squad is full (% of % players)', v_squad, v_limit;
end if;
end if;
insert into public.auction_bids (season_id, player_id, team_id, amount, created_by)
values (v_team.season_id, v_player.id, p_team_id, p_amount, auth.uid());
update public.projector_state
set team_id = p_team_id, current_bid = p_amount, updated_at = now()
where season_id = v_team.season_id;
end;
$function$
```

### `auction_secure`

```sql
CREATE OR REPLACE FUNCTION public.auction_secure(p_season_id uuid, p_expected_player_id uuid DEFAULT NULL::uuid, p_expected_bid numeric DEFAULT NULL::numeric)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
v_state public.projector_state%rowtype;
v_player public.players%rowtype;
v_team public.teams%rowtype;
v_price numeric;
v_limit integer;
v_squad integer;
v_balance numeric;
v_sale_id uuid;
v_event uuid := gen_random_uuid();
begin
if not public.is_admin() then
raise exception 'Unauthorized: administrator access required';
end if;
select * into v_state from public.projector_state where season_id = p_season_id for update;
if not found or v_state.mode is distinct from 'auction' or v_state.player_id is null then
raise exception 'No player is on stage';
end if;
if p_expected_player_id is not null and v_state.player_id is distinct from p_expected_player_id then
raise exception 'Stale: the player on stage has changed. Refresh and check before retrying.';
end if;
if p_expected_bid is not null and coalesce(v_state.current_bid, 0) is distinct from p_expected_bid then
raise exception 'Stale: the bid has changed. Refresh and check before retrying.';
end if;
if v_state.team_id is null then
raise exception 'No bid has been placed yet';
end if;
select * into v_player from public.players where id = v_state.player_id for update;
if coalesce(v_player.status, 'available') not in ('available', 'unsold') then
raise exception 'Player is already %', v_player.status;
end if;
select * into v_team from public.teams where id = v_state.team_id for update;
if v_player.season_id <> p_season_id or v_team.season_id <> p_season_id then
raise exception 'Player and team must belong to this season';
end if;
if lower(v_player.sport) <> lower(v_team.sport) then
raise exception 'Team and player sports do not match';
end if;
v_price := coalesce(v_state.current_bid, 0);
if v_price > v_team.current_purse then
raise exception 'Team purse is too low (% available)', v_team.current_purse;
end if;
select max_squad_size into v_limit from public.auction_settings where season_id = p_season_id;
if v_limit is not null then
select count(*) into v_squad from public.players where team_id = v_team.id and status = 'sold';
if v_squad >= v_limit then
raise exception 'Squad is full (% of % players)', v_squad, v_limit;
end if;
end if;
update public.players
set status = 'sold', team_id = v_team.id, purchase_price = v_price
where id = v_player.id;
v_balance := v_team.current_purse - v_price;
update public.teams set current_purse = v_balance where id = v_team.id;
insert into public.purse_transactions (season_id, team_id, type, amount, balance_after, reason, created_by)
values (p_season_id, v_team.id, 'purchase', v_price, v_balance, 'Auction: ' || v_player.name, auth.uid()::text);
insert into public.auction_sales (season_id, player_id, team_id, price, sold_by)
values (p_season_id, v_player.id, v_team.id, v_price, auth.uid())
returning id into v_sale_id;
update public.projector_state
set mode = 'sold', sale_event_id = v_event, sale_player_id = v_player.id,
sale_team_id = v_team.id, sale_price = v_price, sale_at = now(), updated_at = now()
where season_id = p_season_id;
return jsonb_build_object(
'sale_id', v_sale_id, 'player_id', v_player.id, 'team_id', v_team.id,
'price', v_price, 'balance_after', v_balance
);
end;
$function$
```

### `auction_undo_last_sale`

```sql
CREATE OR REPLACE FUNCTION public.auction_undo_last_sale(p_season_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
v_sale public.auction_sales%rowtype;
v_team public.teams%rowtype;
v_name text;
v_balance numeric;
begin
if not public.is_admin() then
raise exception 'Unauthorized: administrator access required';
end if;
select * into v_sale from public.auction_sales
where season_id = p_season_id and reversed_at is null
order by created_at desc limit 1 for update;
if not found then
raise exception 'There is no sale to undo';
end if;
select * into v_team from public.teams where id = v_sale.team_id for update;
select name into v_name from public.players where id = v_sale.player_id;
update public.players
set status = 'available', team_id = null, purchase_price = null
where id = v_sale.player_id;
v_balance := v_team.current_purse + v_sale.price;
update public.teams set current_purse = v_balance where id = v_team.id;
insert into public.purse_transactions (season_id, team_id, type, amount, balance_after, reason, created_by)
values (p_season_id, v_team.id, 'refund', v_sale.price, v_balance, 'Sale reversed: ' || coalesce(v_name, 'player'), auth.uid()::text);
update public.auction_sales set reversed_at = now() where id = v_sale.id;
update public.projector_state
set mode = 'idle', player_id = null, team_id = null, current_bid = null, updated_at = now()
where season_id = p_season_id and player_id = v_sale.player_id and mode = 'sold';
return jsonb_build_object('player_id', v_sale.player_id, 'team_id', v_team.id,
'refunded', v_sale.price, 'balance_after', v_balance);
end;
$function$
```

### `can_upload_registration_pending_object`

```sql
CREATE OR REPLACE FUNCTION public.can_upload_registration_pending_object(p_object_name text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
v_reg_id uuid;
BEGIN
IF p_object_name IS NULL OR p_object_name !~ '^[0-9a-fA-F-]{36}/(photo|thumb)\.jpg$' THEN
RETURN false;
END IF;
v_reg_id := split_part(p_object_name, '/', 1)::uuid;
RETURN EXISTS (
SELECT 1
FROM public.registrations r
WHERE r.id = v_reg_id
AND r.status = 'pending'
AND r.photo_uploaded = false
AND r.pending_photo_path IS NULL
AND r.created_at > now() - interval '1 hour'
);
EXCEPTION WHEN others THEN
RETURN false;
END;
$function$
```

### `clear_registration_history`

```sql
CREATE OR REPLACE FUNCTION public.clear_registration_history(p_scope text DEFAULT 'approved'::text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
v_paths text[];
v_deleted integer;
BEGIN
IF NOT EXISTS (
SELECT 1 FROM public.profiles p
WHERE p.id = auth.uid() AND p.role = 'admin'
) THEN
RAISE EXCEPTION 'Admin access required.';
END IF;
IF p_scope NOT IN ('approved', 'rejected', 'all') THEN
RAISE EXCEPTION 'Invalid scope. Use approved, rejected or all.';
END IF;
WITH doomed AS (
DELETE FROM public.registrations r
WHERE (p_scope IN ('approved', 'all') AND r.status = 'approved')
OR (p_scope IN ('rejected', 'all') AND r.status = 'rejected')
RETURNING r.id, r.pending_photo_path, r.pending_thumb_path
),
collected_paths AS (
SELECT pending_photo_path AS path FROM doomed WHERE pending_photo_path IS NOT NULL
UNION
SELECT pending_thumb_path AS path FROM doomed WHERE pending_thumb_path IS NOT NULL
UNION
SELECT (id::text || '/photo.jpg') AS path FROM doomed
UNION
SELECT (id::text || '/thumb.jpg') AS path FROM doomed
)
SELECT
(SELECT count(*)::integer FROM doomed),
COALESCE((SELECT array_agg(path) FROM collected_paths), ARRAY[]::text[])
INTO v_deleted, v_paths;
RETURN jsonb_build_object(
'deleted_count', COALESCE(v_deleted, 0),
'storage_paths', to_jsonb(COALESCE(v_paths, ARRAY[]::text[]))
);
END;
$function$
```

### `credits_limit_core`

```sql
CREATE OR REPLACE FUNCTION public.credits_limit_core()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
begin
if new.kind = 'core' and (
select count(*) from public.credits_people
where kind = 'core' and id is distinct from new.id
) >= 5 then
raise exception 'Only 5 main people are allowed';
end if;
return new;
end;
$function$
```

### `delete_season`

```sql
CREATE OR REPLACE FUNCTION public.delete_season(p_season_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
v_is_active boolean;
v_total int;
begin
if not public.is_admin() then
raise exception 'Unauthorized: administrator access required';
end if;
select is_active into v_is_active from public.seasons where id = p_season_id;
if not found then
raise exception 'Season not found';
end if;
if v_is_active then
raise exception 'Cannot delete the active season. Make another season active first.';
end if;
select count(*) into v_total from public.seasons;
if v_total <= 1 then
raise exception 'Cannot delete the only remaining season.';
end if;
delete from public.purse_transactions where season_id = p_season_id;
delete from public.projector_state where season_id = p_season_id;
delete from public.carousel_items where season_id = p_season_id;
delete from public.player_code_counters where season_id = p_season_id;
delete from public.players where season_id = p_season_id;
delete from public.teams where season_id = p_season_id;
delete from public.seasons where id = p_season_id;
end;
$function$
```

### `execute_purse_transaction`

```sql
CREATE OR REPLACE FUNCTION public.execute_purse_transaction(p_team_id uuid, p_season_id uuid, p_type text, p_amount numeric, p_reason text, p_created_by text DEFAULT 'admin'::text)
RETURNS numeric
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
v_current numeric;
v_new numeric;
begin
if not public.is_admin() then
raise exception 'Admin only';
end if;
select current_purse into v_current
from public.teams
where id = p_team_id
for update;
if not found then
raise exception 'Team not found';
end if;
if p_type = 'add' then
v_new := v_current + p_amount;
elsif p_type = 'deduct' then
v_new := v_current - p_amount;
elsif p_type = 'set' or p_type = 'initial' then
v_new := p_amount;
else
raise exception 'Invalid transaction type: %', p_type;
end if;
if v_new < 0 then
raise exception 'Insufficient purse balance. Resulting balance would be negative (%)', v_new;
end if;
update public.teams
set current_purse = v_new
where id = p_team_id;
insert into public.purse_transactions (
season_id, team_id, type, amount, balance_after, reason, created_by
) values (
p_season_id, p_team_id, p_type, p_amount, v_new, p_reason, p_created_by
);
return v_new;
end;
$function$
```

### `get_pending_registrations_count`

```sql
CREATE OR REPLACE FUNCTION public.get_pending_registrations_count()
RETURNS integer
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
v_count integer;
BEGIN
IF NOT EXISTS (
SELECT 1 FROM public.profiles p
WHERE p.id = auth.uid() AND p.role = 'admin'
) THEN
RAISE EXCEPTION 'Admin access required.';
END IF;
SELECT count(*)::integer INTO v_count
FROM public.registrations r
WHERE r.status = 'pending'
AND (r.photo_uploaded = true OR r.created_at > now() - interval '1 hour');
RETURN COALESCE(v_count, 0);
END;
$function$
```

### `get_public_reel_gallery`

```sql
CREATE OR REPLACE FUNCTION public.get_public_reel_gallery()
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
select coalesce(jsonb_agg(x order by x.reviewed_at desc nulls last), '[]'::jsonb)
from (
select r.id, r.reel_title, r.full_name, r.participation, r.team_name,
r.category, r.reel_url, r.reviewed_at
from public.reel_submissions r
join public.reel_settings s on s.id = 1
where s.is_visible and s.show_gallery and r.status = 'approved'
order by r.reviewed_at desc nulls last
limit 60
) x;
$function$
```

### `get_public_registration_config`

```sql
CREATE OR REPLACE FUNCTION public.get_public_registration_config()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
v_settings public.registration_settings%ROWTYPE;
v_season record;
v_sports jsonb;
v_reason text;
v_is_open boolean := false;
BEGIN
SELECT * INTO v_settings
FROM public.registration_settings
WHERE id = 1;
SELECT id, name INTO v_season
FROM public.seasons
WHERE is_active = true
AND COALESCE(is_rehearsal, false) = false
ORDER BY created_at DESC
LIMIT 1;
SELECT COALESCE(
jsonb_agg(
jsonb_build_object(
'id', sp.id,
'name', sp.name,
'roles', to_jsonb(sp.roles)
)
ORDER BY CASE lower(sp.id)
WHEN 'cricket' THEN 1
WHEN 'futsal' THEN 2
WHEN 'volleyball' THEN 3
ELSE 99
END, sp.name
),
'[]'::jsonb
)
INTO v_sports
FROM public.sports sp
WHERE v_settings.accepted_sports IS NOT NULL
AND (
lower(sp.id) = ANY (SELECT lower(x) FROM unnest(v_settings.accepted_sports) AS x)
OR lower(sp.name) = ANY (SELECT lower(x) FROM unnest(v_settings.accepted_sports) AS x)
);
IF v_season.id IS NULL THEN
v_reason := 'no_season';
ELSIF NOT COALESCE(v_settings.is_open, false)
OR COALESCE(trim(v_settings.registration_code), '') = ''
OR jsonb_array_length(v_sports) = 0 THEN
v_reason := 'closed';
ELSIF v_settings.opens_at IS NOT NULL AND now() < v_settings.opens_at THEN
v_reason := 'before_open';
ELSIF v_settings.closes_at IS NOT NULL AND now() > v_settings.closes_at THEN
v_reason := 'after_close';
ELSE
v_reason := 'open';
v_is_open := true;
END IF;
RETURN jsonb_build_object(
'is_open', v_is_open,
'reason', v_reason,
'season_id', v_season.id,
'season_name', v_season.name,
'opens_at', v_settings.opens_at,
'closes_at', v_settings.closes_at,
'accepted_sports', CASE WHEN v_is_open THEN v_sports ELSE '[]'::jsonb END,
'instructions_md', COALESCE(v_settings.instructions_md, ''),
'confirmation_message', COALESCE(
NULLIF(trim(v_settings.confirmation_message), ''),
'Submitted. An admin will review your entry.'
)
);
END;
$function$
```

### `get_public_results_version`

```sql
CREATE OR REPLACE FUNCTION public.get_public_results_version()
RETURNS text
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
v_season_id uuid;
v_total_count bigint := 0;
v_sold_count bigint := 0;
v_unsold_count bigint := 0;
v_price_sum numeric := 0;
v_sales_count bigint := 0;
v_reversed_count bigint := 0;
v_latest_event timestamptz;
begin
select s.id
into v_season_id
from public.seasons s
where s.is_active = true
and coalesce(s.is_rehearsal, false) = false
and s.name !~* '\brehearsal\b'
order by s.created_at desc
limit 1;
if v_season_id is null then
return 'none';
end if;
select
count(*),
count(*) filter (where p.status = 'sold'),
count(*) filter (where p.status = 'unsold'),
coalesce(sum(p.purchase_price) filter (where p.status = 'sold'), 0)
into v_total_count, v_sold_count, v_unsold_count, v_price_sum
from public.players p
where p.season_id = v_season_id;
select
count(*) filter (where sale.reversed_at is null),
count(*) filter (where sale.reversed_at is not null),
greatest(max(sale.created_at), max(sale.reversed_at))
into v_sales_count, v_reversed_count, v_latest_event
from public.auction_sales sale
join public.players p on p.id = sale.player_id
where p.season_id = v_season_id;
return concat_ws(
':',
v_season_id::text,
v_total_count::text,
v_sold_count::text,
v_unsold_count::text,
v_sales_count::text,
v_reversed_count::text,
coalesce(extract(epoch from v_latest_event)::bigint::text, '0'),
coalesce(v_price_sum::text, '0')
);
end;
$function$
```

### `handbook_is_admin`

```sql
CREATE OR REPLACE FUNCTION public.handbook_is_admin()
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
select exists (
select 1 from public.profiles
where id = auth.uid() and role = 'admin'
);
$function$
```

### `handbook_list`

```sql
CREATE OR REPLACE FUNCTION public.handbook_list(p_code text)
RETURNS TABLE(id uuid, title text, file_path text, created_at timestamp with time zone)
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
select h.id, h.title, h.file_path, h.created_at
from public.handbooks h
join public.handbook_settings s on s.id = 1
where s.access_code <> ''
and lower(trim(p_code)) = lower(trim(s.access_code))
order by h.created_at desc;
$function$
```

### `is_admin`

```sql
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
select exists (
select 1 from public.profiles
where id = auth.uid() and role = 'admin'
);
$function$
```

### `is_authenticated`

```sql
CREATE OR REPLACE FUNCTION public.is_authenticated()
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
select auth.uid() is not null;
$function$
```

### `is_owner_in_season`

```sql
CREATE OR REPLACE FUNCTION public.is_owner_in_season(p_season_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
select exists (
select 1
from public.profiles pr
join public.teams t on t.owner_user_id = pr.id
where pr.id = auth.uid()
and pr.role = 'owner'
and t.season_id = p_season_id
);
$function$
```

### `keepalive`

```sql
CREATE OR REPLACE FUNCTION public.keepalive()
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$ select count(*)::integer from public.seasons; $function$
```

### `list_admin_registrations`

```sql
CREATE OR REPLACE FUNCTION public.list_admin_registrations()
RETURNS TABLE(id uuid, season_id uuid, season_name text, full_name text, roll_no text, academic_year text, sport_entries jsonb, consent_given boolean, pending_photo_path text, pending_thumb_path text, photo_uploaded boolean, status text, rejection_reason text, approved_athlete_id uuid, reviewed_at timestamp with time zone, created_at timestamp with time zone, existing_athlete_id uuid, existing_athlete_code integer, existing_athlete_name text, existing_athlete_photo_thumb_url text, existing_athlete_photo_url text)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
IF NOT EXISTS (
SELECT 1 FROM public.profiles p
WHERE p.id = auth.uid() AND p.role = 'admin'
) THEN
RAISE EXCEPTION 'Admin access required.';
END IF;
RETURN QUERY
SELECT
r.id,
r.season_id,
s.name AS season_name,
r.full_name,
r.roll_no,
r.academic_year,
r.sport_entries,
r.consent_given,
r.pending_photo_path,
r.pending_thumb_path,
r.photo_uploaded,
r.status,
r.rejection_reason,
r.approved_athlete_id,
r.reviewed_at,
r.created_at,
matched.id AS existing_athlete_id,
matched.athlete_code::integer AS existing_athlete_code,
matched.name AS existing_athlete_name,
matched.photo_thumb_url AS existing_athlete_photo_thumb_url,
matched.photo_url AS existing_athlete_photo_url
FROM public.registrations r
LEFT JOIN public.seasons s ON s.id = r.season_id
LEFT JOIN LATERAL (
SELECT
a.id,
a.athlete_code,
a.name,
a.photo_thumb_url,
a.photo_url
FROM public.athletes a
WHERE (
r.approved_athlete_id IS NOT NULL AND a.id = r.approved_athlete_id
) OR (
r.approved_athlete_id IS NULL
AND a.roll_no IS NOT NULL
AND lower(regexp_replace(trim(a.roll_no), '\s+', '', 'g')) = r.roll_no_norm
)
ORDER BY (a.id = r.approved_athlete_id) DESC NULLS LAST, a.created_at ASC
LIMIT 1
) matched ON true
WHERE r.status <> 'pending'
OR r.photo_uploaded = true
OR r.created_at > now() - interval '1 hour'
ORDER BY
CASE WHEN r.status = 'pending' THEN 0 ELSE 1 END,
r.created_at DESC;
END;
$function$
```

### `owner_team_overview`

```sql
CREATE OR REPLACE FUNCTION public.owner_team_overview()
RETURNS jsonb
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
select coalesce(jsonb_agg(team_row order by team_created desc), '[]'::jsonb)
from (
select
t.created_at as team_created,
jsonb_build_object(
'team_id', t.id,
'name', t.name,
'sport', t.sport,
'short_code', t.short_code,
'starting_purse', t.starting_purse,
'current_purse', t.current_purse,
'spent_on_players', coalesce((select sum(p.purchase_price) from public.players p where p.team_id = t.id), 0),
'roster_count', (select count(*) from public.players p where p.team_id = t.id),
'players', coalesce((
select jsonb_agg(jsonb_build_object(
'name', p.name,
'athlete_code', a.athlete_code,
'playing_role', p.playing_role,
'purchase_price', p.purchase_price,
'photo_thumb_url', p.photo_thumb_url
) order by p.purchase_price desc nulls last)
from public.players p
left join public.athletes a on a.id = p.athlete_id
where p.team_id = t.id
), '[]'::jsonb)
) as team_row
from public.teams t
where t.owner_user_id = auth.uid()
) s;
$function$
```

### `prevent_athlete_code_update`

```sql
CREATE OR REPLACE FUNCTION public.prevent_athlete_code_update()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
begin
if new.athlete_code is distinct from old.athlete_code then
raise exception 'athlete_code is immutable and cannot be updated';
end if;
return new;
end;
$function$
```

### `purge_registrations`

```sql
CREATE OR REPLACE FUNCTION public.purge_registrations()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
v_paths text[];
v_deleted integer;
BEGIN
IF NOT EXISTS (
SELECT 1 FROM public.profiles
WHERE id = auth.uid() AND role = 'admin'
) THEN
RAISE EXCEPTION 'Admin access required.';
END IF;
WITH doomed AS (
DELETE FROM public.registrations r
WHERE r.status = 'rejected'
OR (
r.status = 'pending'
AND r.photo_uploaded = false
AND r.created_at <= now() - interval '1 hour'
)
RETURNING r.id, r.pending_photo_path, r.pending_thumb_path
),
collected_paths AS (
SELECT pending_photo_path AS path FROM doomed WHERE pending_photo_path IS NOT NULL
UNION
SELECT pending_thumb_path AS path FROM doomed WHERE pending_thumb_path IS NOT NULL
UNION
SELECT (id::text || '/photo.jpg') AS path FROM doomed
UNION
SELECT (id::text || '/thumb.jpg') AS path FROM doomed
)
SELECT
(SELECT count(*)::integer FROM doomed),
COALESCE((SELECT array_agg(path) FROM collected_paths), ARRAY[]::text[])
INTO v_deleted, v_paths;
-- Clean up expired rate-limit entries older than 24 hours
DELETE FROM public.registration_attempts
WHERE attempted_at < now() - interval '24 hours';
RETURN jsonb_build_object(
'deleted_count', COALESCE(v_deleted, 0),
'storage_paths', to_jsonb(COALESCE(v_paths, ARRAY[]::text[]))
);
END;
$function$
```

### `queue_add_by_codes`

```sql
CREATE OR REPLACE FUNCTION public.queue_add_by_codes(p_season_id uuid, p_sport text, p_codes jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
rec record; v_player public.players; v_added int := 0; v_pos int; v_num text;
v_dup text[] := '{}'; v_nf text[] := '{}'; v_na text[] := '{}';
begin
if not public.handbook_is_admin() then raise exception 'Not authorised'; end if;
select coalesce(max(sort_order),0) into v_pos from public.auction_queue
where season_id = p_season_id and lower(sport) = lower(trim(p_sport));
for rec in
select regexp_replace(trim(x), '^#', '') as code, ord
from jsonb_array_elements_text(
case when jsonb_typeof(p_codes) = 'array' then p_codes
else to_jsonb(string_to_array(p_codes #>> '{}', ',')) end
) with ordinality as t(x, ord)
where trim(x) <> '' order by ord
loop
v_num := coalesce(nullif(ltrim(rec.code, '0'), ''), '0');
select p.* into v_player
from public.players p
join public.athletes a on a.id = p.athlete_id
where p.season_id = p_season_id
and lower(p.sport) = lower(trim(p_sport))
and coalesce(nullif(ltrim(a.athlete_code::text, '0'), ''), '0') = v_num
limit 1;
if not found then v_nf := v_nf || rec.code;
elsif v_player.status not in ('available','unsold') then v_na := v_na || rec.code;
elsif exists (select 1 from public.auction_queue where season_id = p_season_id and player_id = v_player.id)
then v_dup := v_dup || rec.code;
else
v_pos := v_pos + 1;
insert into public.auction_queue (season_id, sport, player_id, sort_order)
values (p_season_id, v_player.sport, v_player.id, v_pos);
v_added := v_added + 1;
end if;
end loop;
return jsonb_build_object('added', v_added, 'duplicates', v_dup, 'not_found', v_nf, 'not_available', v_na);
end $function$
```

### `queue_add_player`

```sql
CREATE OR REPLACE FUNCTION public.queue_add_player(p_player_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare v_player public.players; v_pos int;
begin
if not public.handbook_is_admin() then raise exception 'Not authorised'; end if;
select * into v_player from public.players where id = p_player_id;
if not found then return jsonb_build_object('added', 0, 'reason', 'not_found'); end if;
if v_player.status not in ('available','unsold') then
return jsonb_build_object('added', 0, 'reason', 'not_available'); end if;
if exists (select 1 from public.auction_queue where season_id = v_player.season_id and player_id = v_player.id) then
return jsonb_build_object('added', 0, 'reason', 'duplicate'); end if;
select coalesce(max(sort_order),0) + 1 into v_pos from public.auction_queue
where season_id = v_player.season_id and sport = v_player.sport;
insert into public.auction_queue (season_id, sport, player_id, sort_order)
values (v_player.season_id, v_player.sport, v_player.id, v_pos);
return jsonb_build_object('added', 1);
end $function$
```

### `queue_clear`

```sql
CREATE OR REPLACE FUNCTION public.queue_clear(p_season_id uuid, p_sport text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
begin
if not public.handbook_is_admin() then raise exception 'Not authorised'; end if;
delete from public.auction_queue where season_id = p_season_id and sport = p_sport;
end $function$
```

### `queue_move`

```sql
CREATE OR REPLACE FUNCTION public.queue_move(p_player_id uuid, p_direction text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare a public.auction_queue; b public.auction_queue;
begin
if not public.handbook_is_admin() then raise exception 'Not authorised'; end if;
select * into a from public.auction_queue where player_id = p_player_id;
if not found then return; end if;
if p_direction = 'up' then
select * into b from public.auction_queue
where season_id = a.season_id and sport = a.sport and sort_order < a.sort_order
order by sort_order desc limit 1;
else
select * into b from public.auction_queue
where season_id = a.season_id and sport = a.sport and sort_order > a.sort_order
order by sort_order asc limit 1;
end if;
if not found then return; end if;
update public.auction_queue set sort_order = b.sort_order where id = a.id;
update public.auction_queue set sort_order = a.sort_order where id = b.id;
end $function$
```

### `queue_remove`

```sql
CREATE OR REPLACE FUNCTION public.queue_remove(p_player_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
begin
if not public.handbook_is_admin() then raise exception 'Not authorised'; end if;
delete from public.auction_queue where player_id = p_player_id;
end $function$
```

### `reject_athlete_registration`

```sql
CREATE OR REPLACE FUNCTION public.reject_athlete_registration(p_registration_id uuid, p_reason text DEFAULT NULL::text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
v_updated integer;
BEGIN
IF NOT EXISTS (
SELECT 1 FROM public.profiles
WHERE id = auth.uid() AND role = 'admin'
) THEN
RAISE EXCEPTION 'Admin access required.';
END IF;
UPDATE public.registrations
SET
status = 'rejected',
rejection_reason = NULLIF(left(trim(COALESCE(p_reason, '')), 240), ''),
reviewed_at = now(),
reviewed_by = auth.uid()
WHERE id = p_registration_id
AND status = 'pending';
GET DIAGNOSTICS v_updated = ROW_COUNT;
IF v_updated = 0 THEN
RAISE EXCEPTION 'Pending registration not found.';
END IF;
END;
$function$
```

### `rename_season`

```sql
CREATE OR REPLACE FUNCTION public.rename_season(p_season_id uuid, p_name text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
v_name text := btrim(coalesce(p_name, ''));
begin
if not public.is_admin() then
raise exception 'Not authorized';
end if;
if v_name = '' or length(v_name) > 60 then
raise exception 'Season name must be 1 to 60 characters';
end if;
if exists (
select 1 from public.seasons
where lower(name) = lower(v_name) and id <> p_season_id
) then
raise exception 'Another season already has this name';
end if;
update public.seasons set name = v_name where id = p_season_id;
if not found then
raise exception 'Season not found';
end if;
end;
$function$
```

### `rename_sport_role`

```sql
CREATE OR REPLACE FUNCTION public.rename_sport_role(p_sport_id text, p_old_role text, p_new_role text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
v_sport_name text;
v_roles text[];
v_updated_roles text[] := '{}';
v_r text;
v_found boolean := false;
v_new text := btrim(p_new_role);
v_count integer := 0;
begin
if not public.is_admin() then
raise exception 'Unauthorized: Admin access required.';
end if;
if v_new = '' then
raise exception 'Role name cannot be empty.';
end if;
select name, coalesce(roles, '{}') into v_sport_name, v_roles
from public.sports
where id = p_sport_id
for update;
if not found then
raise exception 'Sport "%" not found.', p_sport_id;
end if;
foreach v_r in array v_roles loop
if v_r = p_old_role then
v_updated_roles := array_append(v_updated_roles, v_new);
v_found := true;
else
if lower(btrim(v_r)) = lower(v_new) then
raise exception 'Role "%" already exists in %.', v_new, v_sport_name;
end if;
v_updated_roles := array_append(v_updated_roles, v_r);
end if;
end loop;
if not v_found then
raise exception 'Role "%" does not exist in %.', p_old_role, v_sport_name;
end if;
update public.sports set roles = v_updated_roles where id = p_sport_id;
update public.players
set playing_role = v_new
where (lower(sport) = lower(v_sport_name) or lower(sport) = lower(p_sport_id))
and playing_role = p_old_role;
get diagnostics v_count = row_count;
return v_count;
end;
$function$
```

### `reset_all_purses`

```sql
CREATE OR REPLACE FUNCTION public.reset_all_purses(p_season_id uuid, p_starting_amount numeric, p_reason text DEFAULT 'Global purse reset'::text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
t record;
begin
if not public.is_admin() then
raise exception 'Admin only';
end if;
for t in select id from public.teams where season_id = p_season_id loop
perform public.execute_purse_transaction(
t.id, p_season_id, 'set', p_starting_amount, p_reason, 'admin'
);
update public.teams
set starting_purse = p_starting_amount
where id = t.id;
end loop;
end;
$function$
```

### `restore_season_backup`

```sql
CREATE OR REPLACE FUNCTION public.restore_season_backup(p_backup jsonb)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
v_schema_version int;
v_season jsonb;
v_counts jsonb;
v_settings jsonb;
v_teams jsonb;
v_athletes jsonb;
v_players jsonb;
v_purse_txs jsonb;
v_queue jsonb;
v_bids jsonb;
v_sales jsonb;
v_base_name text;
v_new_season_name text;
v_new_season_id uuid;
v_row jsonb;
v_old_id text;
v_new_id uuid;
v_mapped_team_id uuid;
v_mapped_athlete_id uuid;
v_mapped_player_id uuid;
v_athlete_code int;
v_existing_athlete_id uuid;
v_bid_inc_type text;
v_bid_increments_arr int[];
v_bids_has_season boolean;
v_sales_has_season boolean;
v_settings_count int := 0;
v_teams_count int := 0;
v_athletes_matched int := 0;
v_athletes_created int := 0;
v_players_count int := 0;
v_purse_tx_count int := 0;
v_queue_count int := 0;
v_bids_count int := 0;
v_sales_count int := 0;
begin
if not public.is_admin() then
raise exception 'Admin access required' using errcode = '42501';
end if;
if p_backup is null or jsonb_typeof(p_backup) <> 'object' then
raise exception 'Backup payload must be a JSON object';
end if;
begin
v_schema_version := (p_backup->>'schema_version')::int;
exception when others then
raise exception 'Invalid or missing schema_version';
end;
if v_schema_version <> 1 then
raise exception 'Unsupported backup schema_version: %', v_schema_version;
end if;
v_season := p_backup->'season';
v_counts := p_backup->'counts';
v_settings := p_backup->'auction_settings';
v_teams := p_backup->'teams';
v_athletes := p_backup->'athletes';
v_players := p_backup->'players';
v_purse_txs := p_backup->'purse_transactions';
v_queue := p_backup->'auction_queue';
v_bids := p_backup->'auction_bids';
v_sales := p_backup->'auction_sales';
if v_season is null or jsonb_typeof(v_season) <> 'object' then
raise exception 'Backup is missing season metadata';
end if;
v_base_name := trim(coalesce(v_season->>'name', ''));
if v_base_name = '' then
raise exception 'Backup season name cannot be empty';
end if;
if v_counts is null or jsonb_typeof(v_counts) <> 'object' then
raise exception 'Backup is missing counts object';
end if;
if jsonb_typeof(v_teams) <> 'array'
or jsonb_typeof(v_athletes) <> 'array'
or jsonb_typeof(v_players) <> 'array'
or jsonb_typeof(v_purse_txs) <> 'array'
or jsonb_typeof(v_queue) <> 'array'
or jsonb_typeof(v_bids) <> 'array'
or jsonb_typeof(v_sales) <> 'array' then
raise exception 'All backup table collections must be JSON arrays';
end if;
if (v_counts->>'teams')::int <> jsonb_array_length(v_teams)
or (v_counts->>'athletes')::int <> jsonb_array_length(v_athletes)
or (v_counts->>'players')::int <> jsonb_array_length(v_players)
or (v_counts->>'purse_transactions')::int <> jsonb_array_length(v_purse_txs)
or (v_counts->>'auction_queue')::int <> jsonb_array_length(v_queue)
or (v_counts->>'auction_bids')::int <> jsonb_array_length(v_bids)
or (v_counts->>'auction_sales')::int <> jsonb_array_length(v_sales) then
raise exception 'Backup counts do not match payload row counts';
end if;
if v_counts ? 'auction_settings' then
if (v_counts->>'auction_settings')::int <> (case when jsonb_typeof(v_settings) = 'object' then 1 else 0 end) then
raise exception 'Backup auction_settings count mismatch';
end if;
end if;
drop table if exists pg_temp._bk_team_map, pg_temp._bk_athlete_map, pg_temp._bk_player_map;
create temporary table _bk_team_map (
old_id text primary key,
new_id uuid not null
) on commit drop;
create temporary table _bk_athlete_map (
old_id text primary key,
new_id uuid not null
) on commit drop;
create temporary table _bk_player_map (
old_id text primary key,
new_id uuid not null
) on commit drop;
-- 1. Always create a NEW inactive season
v_new_season_name := v_base_name || ' (restored)';
insert into public.seasons (
name,
is_active,
start_date,
end_date,
description
)
values (
v_new_season_name,
false,
nullif(v_season->>'start_date', '')::date,
nullif(v_season->>'end_date', '')::date,
nullif(v_season->>'description', '')
)
returning id into v_new_season_id;
-- 2. Auction settings (optional)
if jsonb_typeof(v_settings) = 'object' then
select data_type
into v_bid_inc_type
from information_schema.columns
where table_schema = 'public'
and table_name = 'auction_settings'
and column_name = 'bid_increments';
if v_bid_inc_type = 'jsonb' then
execute $sql$
insert into public.auction_settings (
season_id,
bid_increments,
max_squad_size,
secured_enabled,
secured_duration_seconds,
price_countup_seconds,
bid_update_ms,
catchup_window_seconds
)
values ($1, $2, $3, $4, $5, $6, $7, $8)
$sql$
using
v_new_season_id,
coalesce(v_settings->'bid_increments', '[10, 25, 50, 100]'::jsonb),
nullif(v_settings->>'max_squad_size', '')::int,
coalesce((v_settings->>'secured_enabled')::boolean, false),
coalesce((v_settings->>'secured_duration_seconds')::numeric, 10),
coalesce((v_settings->>'price_countup_seconds')::numeric, 2),
coalesce((v_settings->>'bid_update_ms')::int, 500),
coalesce((v_settings->>'catchup_window_seconds')::int, 5);
else
select coalesce(array_agg(val::int), array[10, 25, 50, 100])
into v_bid_increments_arr
from jsonb_array_elements_text(coalesce(v_settings->'bid_increments', '[]'::jsonb)) as val
where val ~ '^\d+$' and val::int > 0;
insert into public.auction_settings (
season_id,
bid_increments,
max_squad_size,
secured_enabled,
secured_duration_seconds,
price_countup_seconds,
bid_update_ms,
catchup_window_seconds
)
values (
v_new_season_id,
v_bid_increments_arr,
nullif(v_settings->>'max_squad_size', '')::int,
coalesce((v_settings->>'secured_enabled')::boolean, false),
coalesce((v_settings->>'secured_duration_seconds')::numeric, 10),
coalesce((v_settings->>'price_countup_seconds')::numeric, 2),
coalesce((v_settings->>'bid_update_ms')::int, 500),
coalesce((v_settings->>'catchup_window_seconds')::int, 5)
);
end if;
v_settings_count := 1;
end if;
-- 3. Teams (never restores owner_user_id)
for v_row in select value from jsonb_array_elements(v_teams)
loop
v_old_id := trim(coalesce(v_row->>'id', ''));
if v_old_id = '' then
raise exception 'Team record is missing id';
end if;
insert into public.teams (
season_id,
sport,
name,
short_code,
color,
logo_url,
owner_display_name,
owner_photo_url,
owner_user_id,
starting_purse,
current_purse,
created_at
)
values (
v_new_season_id,
trim(coalesce(v_row->>'sport', '')),
trim(coalesce(v_row->>'name', '')),
nullif(trim(coalesce(v_row->>'short_code', '')), ''),
coalesce(nullif(trim(coalesce(v_row->>'color', '')), ''), '#6366F1'),
nullif(v_row->>'logo_url', ''),
nullif(v_row->>'owner_display_name', ''),
nullif(v_row->>'owner_photo_url', ''),
null,
coalesce((v_row->>'starting_purse')::numeric, 0),
coalesce((v_row->>'current_purse')::numeric, 0),
coalesce(nullif(v_row->>'created_at', '')::timestamptz, now())
)
returning id into v_new_id;
insert into _bk_team_map (old_id, new_id) values (v_old_id, v_new_id);
v_teams_count := v_teams_count + 1;
end loop;
-- 4. Athletes (match by athlete_code; create only missing ones)
for v_row in select value from jsonb_array_elements(v_athletes)
loop
v_old_id := trim(coalesce(v_row->>'id', ''));
v_athlete_code := (v_row->>'athlete_code')::int;
if v_old_id = '' or v_athlete_code is null or v_athlete_code <= 0 then
raise exception 'Athlete record is missing valid id or athlete_code';
end if;
select id
into v_existing_athlete_id
from public.athletes
where athlete_code = v_athlete_code
limit 1;
if v_existing_athlete_id is not null then
v_new_id := v_existing_athlete_id;
v_athletes_matched := v_athletes_matched + 1;
else
insert into public.athletes (
athlete_code,
name,
academic_year,
photo_url,
photo_thumb_url,
roll_no,
notes,
created_at
)
values (
v_athlete_code,
trim(coalesce(v_row->>'name', '')),
coalesce(nullif(trim(coalesce(v_row->>'academic_year', '')), ''), '1st'),
nullif(v_row->>'photo_url', ''),
nullif(v_row->>'photo_thumb_url', ''),
nullif(v_row->>'roll_no', ''),
nullif(v_row->>'notes', ''),
coalesce(nullif(v_row->>'created_at', '')::timestamptz, now())
)
returning id into v_new_id;
v_athletes_created := v_athletes_created + 1;
end if;
insert into _bk_athlete_map (old_id, new_id) values (v_old_id, v_new_id);
end loop;
if to_regclass('public.athlete_code_seq') is not null then
perform setval(
'public.athlete_code_seq',
greatest(coalesce((select max(athlete_code) from public.athletes), 1000), 1000),
true
);
end if;
-- 5. Players (remapped season_id, athlete_id, team_id)
for v_row in select value from jsonb_array_elements(v_players)
loop
v_old_id := trim(coalesce(v_row->>'id', ''));
if v_old_id = '' then
raise exception 'Player record is missing id';
end if;
select new_id into v_mapped_athlete_id
from _bk_athlete_map
where old_id = trim(coalesce(v_row->>'athlete_id', ''));
if v_mapped_athlete_id is null then
raise exception 'Player % references missing athlete %', v_old_id, coalesce(v_row->>'athlete_id', '');
end if;
v_mapped_team_id := null;
if nullif(trim(coalesce(v_row->>'team_id', '')), '') is not null then
select new_id into v_mapped_team_id
from _bk_team_map
where old_id = trim(v_row->>'team_id');
if v_mapped_team_id is null then
raise exception 'Player % references missing team %', v_old_id, v_row->>'team_id';
end if;
end if;
insert into public.players (
season_id,
athlete_id,
sport,
playing_role,
academic_year,
base_points,
status,
team_id,
purchase_price,
created_at
)
values (
v_new_season_id,
v_mapped_athlete_id,
trim(coalesce(v_row->>'sport', '')),
coalesce(v_row->>'playing_role', ''),
coalesce(nullif(trim(coalesce(v_row->>'academic_year', '')), ''), '1st'),
coalesce((v_row->>'base_points')::numeric, 0),
coalesce(nullif(trim(coalesce(v_row->>'status', '')), ''), 'available'),
v_mapped_team_id,
nullif(v_row->>'purchase_price', '')::numeric,
coalesce(nullif(v_row->>'created_at', '')::timestamptz, now())
)
returning id into v_new_id;
insert into _bk_player_map (old_id, new_id) values (v_old_id, v_new_id);
v_players_count := v_players_count + 1;
end loop;
-- 6. Purse transactions (remapped season_id, team_id)
for v_row in select value from jsonb_array_elements(v_purse_txs)
loop
select new_id into v_mapped_team_id
from _bk_team_map
where old_id = trim(coalesce(v_row->>'team_id', ''));
if v_mapped_team_id is null then
raise exception 'Purse transaction references missing team %', coalesce(v_row->>'team_id', '');
end if;
insert into public.purse_transactions (
season_id,
team_id,
type,
amount,
balance_after,
reason,
created_at,
created_by
)
values (
v_new_season_id,
v_mapped_team_id,
trim(coalesce(v_row->>'type', '')),
coalesce((v_row->>'amount')::numeric, 0),
coalesce((v_row->>'balance_after')::numeric, 0),
nullif(v_row->>'reason', ''),
coalesce(nullif(v_row->>'created_at', '')::timestamptz, now()),
'admin'
);
v_purse_tx_count := v_purse_tx_count + 1;
end loop;
-- 7. Auction queue (remapped season_id, player_id)
for v_row in select value from jsonb_array_elements(v_queue)
loop
select new_id into v_mapped_player_id
from _bk_player_map
where old_id = trim(coalesce(v_row->>'player_id', ''));
if v_mapped_player_id is null then
raise exception 'Auction queue row references missing player %', coalesce(v_row->>'player_id', '');
end if;
insert into public.auction_queue (
season_id,
sport,
player_id,
sort_order
)
values (
v_new_season_id,
trim(coalesce(v_row->>'sport', '')),
v_mapped_player_id,
coalesce((v_row->>'sort_order')::int, 0)
);
v_queue_count := v_queue_count + 1;
end loop;
-- 8. Auction bids (handles optional season_id column)
select exists (
select 1
from information_schema.columns
where table_schema = 'public'
and table_name = 'auction_bids'
and column_name = 'season_id'
) into v_bids_has_season;
for v_row in select value from jsonb_array_elements(v_bids)
loop
select new_id into v_mapped_player_id
from _bk_player_map
where old_id = trim(coalesce(v_row->>'player_id', ''));
select new_id into v_mapped_team_id
from _bk_team_map
where old_id = trim(coalesce(v_row->>'team_id', ''));
if v_mapped_player_id is null or v_mapped_team_id is null then
raise exception 'Auction bid references missing player or team';
end if;
if v_bids_has_season then
execute $sql$
insert into public.auction_bids (season_id, player_id, team_id, amount, voided, created_at)
values ($1, $2, $3, $4, $5, $6)
$sql$
using
v_new_season_id,
v_mapped_player_id,
v_mapped_team_id,
coalesce((v_row->>'amount')::numeric, 0),
coalesce((v_row->>'voided')::boolean, false),
coalesce(nullif(v_row->>'created_at', '')::timestamptz, now());
else
insert into public.auction_bids (player_id, team_id, amount, voided, created_at)
values (
v_mapped_player_id,
v_mapped_team_id,
coalesce((v_row->>'amount')::numeric, 0),
coalesce((v_row->>'voided')::boolean, false),
coalesce(nullif(v_row->>'created_at', '')::timestamptz, now())
);
end if;
v_bids_count := v_bids_count + 1;
end loop;
-- 9. Auction sales (handles optional season_id column)
select exists (
select 1
from information_schema.columns
where table_schema = 'public'
and table_name = 'auction_sales'
and column_name = 'season_id'
) into v_sales_has_season;
for v_row in select value from jsonb_array_elements(v_sales)
loop
select new_id into v_mapped_player_id
from _bk_player_map
where old_id = trim(coalesce(v_row->>'player_id', ''));
select new_id into v_mapped_team_id
from _bk_team_map
where old_id = trim(coalesce(v_row->>'team_id', ''));
if v_mapped_player_id is null or v_mapped_team_id is null then
raise exception 'Auction sale references missing player or team';
end if;
if v_sales_has_season then
execute $sql$
insert into public.auction_sales (season_id, player_id, team_id, price, reversed_at, created_at)
values ($1, $2, $3, $4, $5, $6)
$sql$
using
v_new_season_id,
v_mapped_player_id,
v_mapped_team_id,
coalesce((v_row->>'price')::numeric, 0),
nullif(v_row->>'reversed_at', '')::timestamptz,
coalesce(nullif(v_row->>'created_at', '')::timestamptz, now());
else
insert into public.auction_sales (player_id, team_id, price, reversed_at, created_at)
values (
v_mapped_player_id,
v_mapped_team_id,
coalesce((v_row->>'price')::numeric, 0),
nullif(v_row->>'reversed_at', '')::timestamptz,
coalesce(nullif(v_row->>'created_at', '')::timestamptz, now())
);
end if;
v_sales_count := v_sales_count + 1;
end loop;
return jsonb_build_object(
'season_id', v_new_season_id,
'season_name', v_new_season_name,
'counts', jsonb_build_object(
'auction_settings', v_settings_count,
'teams', v_teams_count,
'athletes_matched', v_athletes_matched,
'athletes_created', v_athletes_created,
'players', v_players_count,
'purse_transactions', v_purse_tx_count,
'auction_queue', v_queue_count,
'auction_bids', v_bids_count,
'auction_sales', v_sales_count
)
);
end;
$function$
```

### `set_broadcast_message`

```sql
CREATE OR REPLACE FUNCTION public.set_broadcast_message(p_season_id uuid, p_message text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
v text := nullif(btrim(coalesce(p_message, '')), '');
begin
if not public.is_admin() then
raise exception 'not authorized';
end if;
if v is not null and char_length(v) > 200 then
raise exception 'message too long';
end if;
update public.projector_state
set broadcast_message = v
where season_id = p_season_id;
if not found then
insert into public.projector_state (season_id, broadcast_message)
values (p_season_id, v);
end if;
end;
$function$
```

### `set_player_code`

```sql
CREATE OR REPLACE FUNCTION public.set_player_code()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
begin
return new;
end;
$function$
```

### `submit_athlete_registration`

```sql
CREATE OR REPLACE FUNCTION public.submit_athlete_registration(p_full_name text, p_roll_no text, p_academic_year text, p_sport_entries jsonb, p_consent boolean, p_registration_code text, p_honeypot text DEFAULT ''::text, p_elapsed_ms integer DEFAULT 0)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
DECLARE
v_settings public.registration_settings%ROWTYPE;
v_season_id uuid;
v_name text := trim(COALESCE(p_full_name, ''));
v_roll text := trim(COALESCE(p_roll_no, ''));
v_roll_norm text := lower(regexp_replace(trim(COALESCE(p_roll_no, '')), '\s+', '', 'g'));
v_year text := trim(COALESCE(p_academic_year, ''));
v_code text := trim(COALESCE(p_registration_code, ''));
v_recent_attempts integer;
v_entry jsonb;
v_sport_in text;
v_role_in text;
v_sport_row record;
v_matched_role text;
v_seen_sports text[] := ARRAY[]::text[];
v_clean_entries jsonb := '[]'::jsonb;
v_reg_id uuid;
BEGIN
-- Anti-spam honeypot & minimum elapsed time (4 seconds)
IF COALESCE(trim(p_honeypot), '') <> '' THEN
RETURN jsonb_build_object('ok', false, 'error', 'Registration could not be submitted.');
END IF;
IF COALESCE(p_elapsed_ms, 0) < 4000 THEN
RETURN jsonb_build_object('ok', false, 'error', 'Please review your details before submitting.');
END IF;
IF char_length(v_name) < 2 OR char_length(v_name) > 100 THEN
RETURN jsonb_build_object('ok', false, 'error', 'Full name must be between 2 and 100 characters.');
END IF;
IF v_roll !~ '^[0-9]{1,5}$' THEN
RETURN jsonb_build_object('ok', false, 'error', 'Roll number must contain digits only, up to 5 digits (for example 23131).');
END IF;
IF v_year NOT IN ('1st', '2nd', '3rd', 'Final') THEN
RETURN jsonb_build_object('ok', false, 'error', 'Invalid academic year selected.');
END IF;
IF p_consent IS DISTINCT FROM true THEN
RETURN jsonb_build_object('ok', false, 'error', 'Consent is required before submitting.');
END IF;
-- Rate limit: at most 3 attempts per roll number per hour
SELECT count(*) INTO v_recent_attempts
FROM public.registration_attempts
WHERE roll_no_norm = v_roll_norm
AND attempted_at > now() - interval '1 hour';
IF v_recent_attempts >= 3 THEN
RETURN jsonb_build_object(
'ok', false,
'error', 'Too many attempts for this roll number. Please try again in an hour.'
);
END IF;
-- Log attempt (commits even when we return ok=false below)
INSERT INTO public.registration_attempts (roll_no_norm)
VALUES (v_roll_norm);
-- Check settings, window, active non-rehearsal season, and code
SELECT * INTO v_settings
FROM public.registration_settings
WHERE id = 1;
SELECT id INTO v_season_id
FROM public.seasons
WHERE is_active = true
AND COALESCE(is_rehearsal, false) = false
ORDER BY created_at DESC
LIMIT 1;
IF v_season_id IS NULL OR NOT COALESCE(v_settings.is_open, false) THEN
RETURN jsonb_build_object('ok', false, 'error', 'Registration is closed.');
END IF;
IF v_settings.opens_at IS NOT NULL AND now() < v_settings.opens_at THEN
RETURN jsonb_build_object('ok', false, 'error', 'Registration is not open yet.');
END IF;
IF v_settings.closes_at IS NOT NULL AND now() > v_settings.closes_at THEN
RETURN jsonb_build_object('ok', false, 'error', 'Registration has closed.');
END IF;
IF COALESCE(trim(v_settings.registration_code), '') = ''
OR v_code <> trim(v_settings.registration_code) THEN
RETURN jsonb_build_object('ok', false, 'error', 'Invalid registration code.');
END IF;
-- Validate sport entries against accepted sports and configured roles
IF p_sport_entries IS NULL
OR jsonb_typeof(p_sport_entries) <> 'array'
OR jsonb_array_length(p_sport_entries) < 1
OR jsonb_array_length(p_sport_entries) > 10 THEN
RETURN jsonb_build_object('ok', false, 'error', 'Select at least one sport and playing role.');
END IF;
FOR v_entry IN SELECT * FROM jsonb_array_elements(p_sport_entries)
LOOP
v_sport_in := trim(COALESCE(v_entry->>'sport', ''));
v_role_in := trim(COALESCE(v_entry->>'playing_role', ''));
IF v_sport_in = '' OR v_role_in = '' THEN
RETURN jsonb_build_object('ok', false, 'error', 'Each sport entry requires a sport and playing role.');
END IF;
SELECT sp.id, sp.name, to_jsonb(sp.roles) AS roles_json
INTO v_sport_row
FROM public.sports sp
WHERE (lower(sp.name) = lower(v_sport_in) OR lower(sp.id) = lower(v_sport_in))
AND (
lower(sp.id) = ANY (SELECT lower(x) FROM unnest(v_settings.accepted_sports) AS x)
OR lower(sp.name) = ANY (SELECT lower(x) FROM unnest(v_settings.accepted_sports) AS x)
)
LIMIT 1;
IF v_sport_row.id IS NULL THEN
RETURN jsonb_build_object('ok', false, 'error', format('Sport "%s" is not accepting registrations.', v_sport_in));
END IF;
IF lower(v_sport_row.name) = ANY (v_seen_sports) THEN
RETURN jsonb_build_object('ok', false, 'error', 'Duplicate sport entries are not allowed.');
END IF;
SELECT r_txt INTO v_matched_role
FROM jsonb_array_elements_text(v_sport_row.roles_json) AS r_txt
WHERE lower(r_txt) = lower(v_role_in)
LIMIT 1;
IF v_matched_role IS NULL THEN
RETURN jsonb_build_object('ok', false, 'error', format('Invalid playing role "%s" for %s.', v_role_in, v_sport_row.name));
END IF;
v_seen_sports := array_append(v_seen_sports, lower(v_sport_row.name));
v_clean_entries := v_clean_entries || jsonb_build_array(
jsonb_build_object('sport', v_sport_row.name, 'playing_role', v_matched_role)
);
END LOOP;
-- Enforce one registration per roll number per season (ignoring incomplete > 1h)
IF EXISTS (
-- a pending submission for this roll number (ignoring incomplete ones older than 1 hour)
SELECT 1
FROM public.registrations r
WHERE r.season_id = v_season_id
AND r.roll_no_norm = v_roll_norm
AND r.status = 'pending'
AND (r.photo_uploaded = true OR r.created_at > now() - interval '1 hour')
) OR EXISTS (
-- or this roll number is already registered in this season (self-registered or added by an admin)
SELECT 1
FROM public.players pl
JOIN public.athletes a ON a.id = pl.athlete_id
WHERE pl.season_id = v_season_id
AND a.roll_no IS NOT NULL
AND lower(regexp_replace(trim(a.roll_no), '\s+', '', 'g')) = v_roll_norm
) THEN
RETURN jsonb_build_object(
'ok', false,
'error', 'A registration for this roll number already exists for this season.'
);
END IF;
INSERT INTO public.registrations (
season_id,
full_name,
roll_no,
roll_no_norm,
academic_year,
sport_entries,
consent_given,
status
)
VALUES (
v_season_id,
v_name,
v_roll,
v_roll_norm,
v_year,
v_clean_entries,
true,
'pending'
)
RETURNING id INTO v_reg_id;
RETURN jsonb_build_object(
'ok', true,
'registration_id', v_reg_id
);
END;
$function$
```

### `submit_reel_entry`

```sql
CREATE OR REPLACE FUNCTION public.submit_reel_entry(p_full_name text, p_roll_no text, p_academic_year text, p_whatsapp text, p_participation text, p_team_name text, p_team_members jsonb, p_reel_title text, p_reel_url text, p_category text, p_description text, p_music_credit text, p_consent_original boolean, p_consent_rules boolean, p_consent_share boolean, p_honeypot text, p_elapsed_ms integer)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
s public.reel_settings%rowtype;
v_name text := btrim(coalesce(p_full_name, ''));
v_roll text := btrim(coalesce(p_roll_no, ''));
v_phone text := regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g');
v_title text := btrim(coalesce(p_reel_title, ''));
v_url text := btrim(coalesce(p_reel_url, ''));
v_cat text := btrim(coalesce(p_category, ''));
v_team text := btrim(coalesce(p_team_name, ''));
v_desc text := btrim(coalesce(p_description, ''));
v_music text := btrim(coalesce(p_music_credit, ''));
v_members jsonb := '[]'::jsonb;
v_member jsonb;
v_host text;
v_ok_host boolean := false;
v_h text;
v_id uuid;
v_count int;
begin
select * into s from public.reel_settings where id = 1;
if not found or not s.is_visible or not s.is_open
or (s.opens_at is not null and now() < s.opens_at)
or (s.closes_at is not null and now() > s.closes_at) then
return jsonb_build_object('ok', false, 'error', coalesce(nullif(s.closed_message, ''), 'Reel submissions are not open right now.'));
end if;
if btrim(coalesce(p_honeypot, '')) <> '' then
return jsonb_build_object('ok', false, 'error', 'Submission could not be completed.');
end if;
if coalesce(p_elapsed_ms, 0) < 4000 then
return jsonb_build_object('ok', false, 'error', 'Please review your details before submitting.');
end if;
if char_length(v_name) < 2 or char_length(v_name) > 100 then
return jsonb_build_object('ok', false, 'error', 'Enter your full name (2 to 100 characters).');
end if;
if v_roll !~ '^\d{1,5}$' then
return jsonb_build_object('ok', false, 'error', 'Roll number must be digits only, up to 5 digits.');
end if;
if p_academic_year not in ('1st','2nd','3rd','Final') then
return jsonb_build_object('ok', false, 'error', 'Choose your academic year.');
end if;
if char_length(v_phone) = 12 and left(v_phone, 2) = '91' then
v_phone := right(v_phone, 10);
end if;
if v_phone !~ '^[6-9]\d{9}$' then
return jsonb_build_object('ok', false, 'error', 'Enter a valid 10 digit WhatsApp number.');
end if;
if char_length(v_title) < 2 or char_length(v_title) > 100 then
return jsonb_build_object('ok', false, 'error', 'Enter a reel title (2 to 100 characters).');
end if;
if char_length(v_desc) > 300 or char_length(v_music) > 150 then
return jsonb_build_object('ok', false, 'error', 'Description or credit is too long.');
end if;
if not (s.categories ? v_cat) then
return jsonb_build_object('ok', false, 'error', 'Choose a valid category.');
end if;
if not (coalesce(p_consent_original, false) and coalesce(p_consent_rules, false) and coalesce(p_consent_share, false)) then
return jsonb_build_object('ok', false, 'error', 'Tick all three confirmations to submit.');
end if;
-- Reel link: https only, host must match an allowed host (or a subdomain of it)
if char_length(v_url) > 300 or v_url !~* '^https://[^/?#:@\s]+' then
return jsonb_build_object('ok', false, 'error', 'Enter a valid https reel link.');
end if;
v_host := lower(substring(v_url from '^https://([^/?#:@\s]+)'));
for v_h in select lower(jsonb_array_elements_text(s.allowed_hosts)) loop
if v_host = v_h or v_host like '%.' || v_h then
v_ok_host := true;
end if;
end loop;
if not v_ok_host then
return jsonb_build_object('ok', false, 'error', 'That link is not from an accepted site. Check the accepted sites listed on the form.');
end if;
if p_participation = 'team' then
if char_length(v_team) < 2 or char_length(v_team) > 60 then
return jsonb_build_object('ok', false, 'error', 'Enter a team name (2 to 60 characters).');
end if;
if jsonb_typeof(coalesce(p_team_members, '[]'::jsonb)) <> 'array'
or jsonb_array_length(coalesce(p_team_members, '[]'::jsonb)) > s.max_team_size - 1 then
return jsonb_build_object('ok', false, 'error', 'Too many team members.');
end if;
for v_member in select * from jsonb_array_elements(coalesce(p_team_members, '[]'::jsonb)) loop
if char_length(btrim(coalesce(v_member->>'name', ''))) < 2
or char_length(btrim(coalesce(v_member->>'name', ''))) > 100
or btrim(coalesce(v_member->>'roll_no', '')) !~ '^\d{1,5}$' then
return jsonb_build_object('ok', false, 'error', 'Each team member needs a name and a roll number (digits only).');
end if;
v_members := v_members || jsonb_build_array(jsonb_build_object(
'name', btrim(v_member->>'name'), 'roll_no', btrim(v_member->>'roll_no')));
end loop;
elsif p_participation = 'solo' then
v_team := '';
else
return jsonb_build_object('ok', false, 'error', 'Choose solo or team.');
end if;
-- Duplicate and rate rules
select count(*) into v_count from public.reel_submissions
where roll_no = v_roll and status <> 'rejected';
if v_count >= s.max_per_roll then
return jsonb_build_object('ok', false, 'error',
case when s.max_per_roll = 1 then 'This roll number has already submitted a reel.'
else 'This roll number has reached the limit of ' || s.max_per_roll || ' reels.' end);
end if;
if exists (select 1 from public.reel_submissions
where lower(reel_url) = lower(v_url) and status <> 'rejected') then
return jsonb_build_object('ok', false, 'error', 'This reel link has already been submitted.');
end if;
select count(*) into v_count from public.reel_submissions
where created_at > now() - interval '1 minute';
if v_count >= 60 then
return jsonb_build_object('ok', false, 'error', 'Too many submissions right now. Try again in a minute.');
end if;
insert into public.reel_submissions (
full_name, roll_no, academic_year, whatsapp, participation, team_name, team_members,
reel_title, reel_url, category, description, music_credit,
consent_original, consent_rules, consent_share
) values (
v_name, v_roll, p_academic_year, v_phone, p_participation, v_team, v_members,
v_title, v_url, v_cat, v_desc, v_music, true, true, true
) returning id into v_id;
return jsonb_build_object('ok', true, 'id', v_id);
end;
$function$
```

### `sync_athlete_name_to_players`

```sql
CREATE OR REPLACE FUNCTION public.sync_athlete_name_to_players()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
begin
if new.name is distinct from old.name then
update public.players set name = new.name where athlete_id = new.id;
end if;
return new;
end;
$function$
```

### `sync_player_name`

```sql
CREATE OR REPLACE FUNCTION public.sync_player_name()
RETURNS trigger
LANGUAGE plpgsql
SET search_path TO 'public'
AS $function$
begin
if new.athlete_id is not null then
select a.name into new.name from public.athletes a where a.id = new.athlete_id;
end if;
return new;
end;
$function$
```

### `sync_year_batch`

```sql
CREATE OR REPLACE FUNCTION public.sync_year_batch()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
begin
if new.year_batch is null then
new.year_batch := new.academic_year;
end if;
return new;
end $function$
```

### `trigger_confetti`

```sql
CREATE OR REPLACE FUNCTION public.trigger_confetti(p_season_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
begin
if not public.is_admin() then
raise exception 'not authorized';
end if;
update public.projector_state
set confetti_at = now()
where season_id = p_season_id;
if not found then
insert into public.projector_state (season_id, confetti_at)
values (p_season_id, now());
end if;
end;
$function$
```

### `unassign_player_from_team`

```sql
CREATE OR REPLACE FUNCTION public.unassign_player_from_team(p_player_id uuid, p_refund boolean DEFAULT true)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
declare
v_player public.players%rowtype;
v_team public.teams%rowtype;
v_price numeric;
v_balance numeric;
v_refunded numeric := 0;
begin
if not public.is_admin() then
raise exception 'Unauthorized: administrator access required';
end if;
select * into v_player from public.players
where id = p_player_id for update;
if not found then
raise exception 'Player not found';
end if;
if v_player.team_id is null then
raise exception 'Player is not assigned to a team';
end if;
select * into v_team from public.teams
where id = v_player.team_id for update;
v_price := coalesce(v_player.purchase_price, 0);
update public.players
set status = 'available', team_id = null, purchase_price = null
where id = p_player_id;
if p_refund and v_price > 0 and v_team.id is not null then
v_balance := v_team.current_purse + v_price;
v_refunded := v_price;
update public.teams set current_purse = v_balance where id = v_team.id;
insert into public.purse_transactions
(season_id, team_id, type, amount, balance_after, reason, created_by)
values
(v_player.season_id, v_team.id, 'refund', v_price, v_balance,
'Unassigned: ' || coalesce(v_player.name, 'player'), auth.uid()::text);
else
v_balance := v_team.current_purse;
end if;
update public.auction_sales set reversed_at = now()
where player_id = p_player_id and reversed_at is null;
update public.projector_state
set mode = 'idle', player_id = null, team_id = null,
current_bid = null, updated_at = now()
where season_id = v_player.season_id
and player_id = p_player_id and mode = 'sold';
return jsonb_build_object(
'player_id', p_player_id,
'team_id', v_team.id,
'refunded', v_refunded,
'balance_after', v_balance
);
end;
$function$
```
