-- M2 security review: app_config is readable by every signed-in user, so
-- `updated_by` exposed the user ids of staff who changed configuration.
-- Who changed what is recorded in the append-only moderation audit log from
-- M18 (moderation_actions, action `change_config`), not in this table.

alter table public.app_config drop column updated_by;
