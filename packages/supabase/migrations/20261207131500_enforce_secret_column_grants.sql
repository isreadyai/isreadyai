-- Default table grants can bypass the existing column-level SELECT grants.
REVOKE SELECT ON TABLE public.api_keys, public.workspace_invitations, public.workspaces
  FROM authenticated;

GRANT SELECT (
  id, label, user_id, plan, created_at, revoked_at, badge_domains, workspace_id,
  created_by, prefix, scopes, expires_at, last_used_at
) ON public.api_keys TO authenticated;

GRANT SELECT (
  id, workspace_id, email, role, invited_by, expires_at, accepted_at, revoked_at, created_at
) ON public.workspace_invitations TO authenticated;

GRANT SELECT (id, name, slug, created_by, plan, seat_limit, created_at)
  ON public.workspaces TO authenticated;
