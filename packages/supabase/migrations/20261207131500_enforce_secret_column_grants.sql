-- Default table grants can bypass the existing column-level SELECT grants.
REVOKE SELECT ON TABLE public.api_keys, public.workspace_invitations, public.workspaces
  FROM authenticated;
