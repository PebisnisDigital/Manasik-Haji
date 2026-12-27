-- After the frontend is deployed, retire unauthenticated invite lookup.
REVOKE EXECUTE ON FUNCTION public.autojualan_contest_group() FROM PUBLIC,anon,authenticated;
