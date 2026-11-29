-- MSS LIVE P8 — claims belong to the authenticated account, never a local profile.
BEGIN;
CREATE TABLE public.mss_sport_identity_claims (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  account_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  sport text NOT NULL,
  provider text NOT NULL,
  external_id text NOT NULL CHECK (external_id ~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$'),
  player_name text NOT NULL CHECK (char_length(player_name) BETWEEN 1 AND 120),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','rejected','revoked')),
  created_at timestamptz NOT NULL DEFAULT now(),
  changed_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((sport,provider) IN (('darts','dartconnect'),('darts','dartup'),('darts','dartsapi'),('darts','ffd'),('darts','wdf'),('petanque','ffpjp'),('pingpong','fftt'),('pingpong','ittf'),('babyfoot','itsf'),('babyfoot','ffft'),('foot','fff'),('tennis','fft'),('rugby','ffr'),('basket','ffbb'),('volleyball','ffvolley'),('badminton','ffbad'),('archery','ffta'),('billiards','ffb'),('chess','fide'),('molkky','imo')))
);
CREATE UNIQUE INDEX mss_sport_identity_one_owner ON public.mss_sport_identity_claims(sport,provider,external_id) WHERE status='verified';
CREATE UNIQUE INDEX mss_sport_identity_one_request ON public.mss_sport_identity_claims(account_id,sport,provider,external_id) WHERE status IN ('pending','verified');
CREATE INDEX mss_sport_identity_account_time ON public.mss_sport_identity_claims(account_id,created_at DESC);
CREATE TABLE public.mss_sport_identity_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  claim_id uuid NOT NULL REFERENCES public.mss_sport_identity_claims(id) ON DELETE CASCADE,
  action text NOT NULL CHECK (action IN ('requested','verified','rejected','revoked')),
  actor text NOT NULL,
  review_ref text,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.mss_sport_identity_claims ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mss_sport_identity_audit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mss_sport_identity_claims,public.mss_sport_identity_audit FROM PUBLIC,anon,authenticated,service_role;
-- Service-role read only for an independently authorized operator. All mutations use RPC.
GRANT SELECT ON public.mss_sport_identity_claims,public.mss_sport_identity_audit TO service_role;

CREATE FUNCTION public.mss_sport_identity_list() RETURNS TABLE(id uuid,sport text,provider text,external_id text,player_name text,status text,created_at timestamptz,changed_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'authentication_required' USING ERRCODE='42501'; END IF;
  RETURN QUERY SELECT c.id,c.sport,c.provider,c.external_id,c.player_name,c.status,c.created_at,c.changed_at FROM public.mss_sport_identity_claims c WHERE c.account_id=auth.uid() ORDER BY c.created_at DESC LIMIT 100;
END $$;

CREATE FUNCTION public.mss_sport_identity_request(p_sport text,p_provider text,p_external_id text,p_player_name text,p_expected_account uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE u uuid:=auth.uid(); cid uuid; n text:=btrim(p_player_name); x text:=btrim(p_external_id);
BEGIN
  IF u IS NULL OR u IS DISTINCT FROM p_expected_account THEN RAISE EXCEPTION 'authentication_required' USING ERRCODE='42501'; END IF;
  IF n IS NULL OR char_length(n) NOT BETWEEN 1 AND 120 OR n ~ '[[:cntrl:]]' OR x IS NULL OR x !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{0,119}$' THEN RAISE EXCEPTION 'invalid_identity'; END IF;
  -- Serialize per account, including concurrent attempts. Rejected/revoked count too.
  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,278));
  IF (SELECT count(*) FROM public.mss_sport_identity_claims WHERE account_id=u AND created_at>now()-interval '24 hours')>=5 THEN RAISE EXCEPTION 'request_rate_limit'; END IF;
  IF (SELECT count(*) FROM public.mss_sport_identity_claims WHERE account_id=u AND status='pending')>=10 THEN RAISE EXCEPTION 'pending_limit'; END IF;
  IF (SELECT count(*) FROM public.mss_sport_identity_claims WHERE account_id=u AND status='verified')>=20 THEN RAISE EXCEPTION 'identity_limit'; END IF;
  INSERT INTO public.mss_sport_identity_claims(account_id,sport,provider,external_id,player_name) VALUES(u,p_sport,p_provider,x,n) RETURNING id INTO cid;
  INSERT INTO public.mss_sport_identity_audit(claim_id,action,actor) VALUES(cid,'requested',u::text);
  RETURN cid;
END $$;

CREATE FUNCTION public.mss_sport_identity_revoke(p_claim_id uuid,p_expected_account uuid) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE u uuid:=auth.uid();
BEGIN
  IF u IS NULL OR u IS DISTINCT FROM p_expected_account THEN RAISE EXCEPTION 'authentication_required' USING ERRCODE='42501'; END IF;
  UPDATE public.mss_sport_identity_claims SET status='revoked',changed_at=now() WHERE id=p_claim_id AND account_id=u AND status IN ('pending','verified');
  IF NOT FOUND THEN RAISE EXCEPTION 'claim_not_available'; END IF;
  INSERT INTO public.mss_sport_identity_audit(claim_id,action,actor) VALUES(p_claim_id,'revoked',u::text);
END $$;

-- NOT granted to authenticated/anon, including accounts with client-side admin flags.
-- Operator must verify control of the exact canonical provider identity and MSS account out of band.
-- Review reference = opaque internal ticket ID, no documents, passwords or contact details.
CREATE FUNCTION public.mss_sport_identity_review(p_claim_id uuid,p_decision text,p_review_ref text,p_canonical_id text DEFAULT NULL,p_confirmed_name text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE c public.mss_sport_identity_claims%ROWTYPE;
BEGIN
  IF p_decision IS NULL OR p_decision NOT IN ('verified','rejected','revoked') OR p_review_ref IS NULL OR p_review_ref !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{5,99}$' THEN RAISE EXCEPTION 'invalid_review'; END IF;
  SELECT * INTO c FROM public.mss_sport_identity_claims WHERE id=p_claim_id FOR UPDATE;
  IF NOT FOUND OR (p_decision IN ('verified','rejected') AND c.status<>'pending') OR (p_decision='revoked' AND c.status NOT IN ('pending','verified')) THEN RAISE EXCEPTION 'invalid_transition'; END IF;
  IF p_decision='verified' AND (p_canonical_id IS DISTINCT FROM c.external_id OR p_confirmed_name IS NULL OR char_length(btrim(p_confirmed_name)) NOT BETWEEN 1 AND 120 OR p_confirmed_name ~ '[[:cntrl:]]') THEN RAISE EXCEPTION 'canonical_identity_required'; END IF;
  UPDATE public.mss_sport_identity_claims SET status=p_decision,changed_at=now(),player_name=CASE WHEN p_decision='verified' THEN btrim(p_confirmed_name) ELSE player_name END WHERE id=p_claim_id;
  -- Unique verified-owner index makes competing approvals fail atomically.
  INSERT INTO public.mss_sport_identity_audit(claim_id,action,actor,review_ref) VALUES(p_claim_id,p_decision,coalesce(auth.uid()::text,'privileged-operator'),p_review_ref);
END $$;

REVOKE ALL ON FUNCTION public.mss_sport_identity_list(),public.mss_sport_identity_request(text,text,text,text,uuid),public.mss_sport_identity_revoke(uuid,uuid),public.mss_sport_identity_review(uuid,text,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mss_sport_identity_list(),public.mss_sport_identity_request(text,text,text,text,uuid),public.mss_sport_identity_revoke(uuid,uuid) TO authenticated;
GRANT EXECUTE ON FUNCTION public.mss_sport_identity_review(uuid,text,text,text,text) TO service_role;
NOTIFY pgrst, 'reload schema';
COMMIT;
