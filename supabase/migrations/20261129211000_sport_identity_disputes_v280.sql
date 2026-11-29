-- V280: disputes are private, never transfer or invalidate an identity automatically.
BEGIN;
CREATE TABLE public.mss_sport_identity_disputes (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 claim_id uuid NOT NULL REFERENCES public.mss_sport_identity_claims(id) ON DELETE CASCADE,
 reason text NOT NULL CHECK(reason IN ('suspected_usurpation','review_error')),
 status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','closed','dismissed')),
 created_at timestamptz NOT NULL DEFAULT now(),
 changed_at timestamptz NOT NULL DEFAULT now(),
 operator_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
 review_ref text
);
CREATE UNIQUE INDEX mss_sport_dispute_one_open ON public.mss_sport_identity_disputes(claim_id) WHERE status='pending';
CREATE INDEX mss_sport_dispute_queue ON public.mss_sport_identity_disputes(status,created_at,id);
ALTER TABLE public.mss_sport_identity_disputes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mss_sport_identity_disputes FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.mss_sport_dispute_request(p_expected_account uuid,p_claim_id uuid,p_reason text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); did uuid;
BEGIN
 IF u IS NULL OR u IS DISTINCT FROM p_expected_account THEN RAISE EXCEPTION 'authentication_required' USING ERRCODE='42501'; END IF;
 IF p_reason IS NULL OR p_reason NOT IN ('suspected_usurpation','review_error') THEN RAISE EXCEPTION 'invalid_reason'; END IF;
 PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(u::text,280));
 PERFORM 1 FROM public.mss_sport_identity_claims c WHERE c.id=p_claim_id AND c.account_id=u AND c.status IN ('pending','rejected','revoked') FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'claim_not_available'; END IF;
 IF (SELECT count(*) FROM public.mss_sport_identity_disputes d JOIN public.mss_sport_identity_claims c ON c.id=d.claim_id WHERE c.account_id=u AND d.created_at>now()-interval '24 hours')>=3 THEN RAISE EXCEPTION 'dispute_rate_limit'; END IF;
 IF (SELECT count(*) FROM public.mss_sport_identity_disputes d JOIN public.mss_sport_identity_claims c ON c.id=d.claim_id WHERE c.account_id=u AND d.status='pending')>=5 THEN RAISE EXCEPTION 'dispute_pending_limit'; END IF;
 INSERT INTO public.mss_sport_identity_disputes(claim_id,reason) VALUES(p_claim_id,p_reason) RETURNING id INTO did;
 RETURN did;
END $$;
CREATE FUNCTION public.mss_sport_dispute_list(p_expected_account uuid)
RETURNS TABLE(id uuid,claim_id uuid,reason text,status text,created_at timestamptz,changed_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF auth.uid() IS NULL OR auth.uid() IS DISTINCT FROM p_expected_account THEN RAISE EXCEPTION 'authentication_required' USING ERRCODE='42501'; END IF;
 RETURN QUERY SELECT d.id,d.claim_id,d.reason,d.status,d.created_at,d.changed_at FROM public.mss_sport_identity_disputes d JOIN public.mss_sport_identity_claims c ON c.id=d.claim_id WHERE c.account_id=auth.uid() ORDER BY d.created_at DESC,d.id LIMIT 100;
END $$;
CREATE FUNCTION public.mss_sport_dispute_queue(p_expected_account uuid,p_status text,p_offset integer DEFAULT 0)
RETURNS TABLE(id uuid,claim_id uuid,reason text,status text,created_at timestamptz,changed_at timestamptz,account_id uuid,sport text,provider text,external_id text,player_name text,claim_status text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT coalesce(public.mss_sport_identity_operator(p_expected_account),false) THEN RAISE EXCEPTION 'operator_required' USING ERRCODE='42501'; END IF;
 IF p_status IS NULL OR p_status NOT IN ('pending','closed','dismissed') THEN RAISE EXCEPTION 'invalid_status'; END IF;
 RETURN QUERY SELECT d.id,d.claim_id,d.reason,d.status,d.created_at,d.changed_at,c.account_id,c.sport,c.provider,c.external_id,c.player_name,c.status FROM public.mss_sport_identity_disputes d JOIN public.mss_sport_identity_claims c ON c.id=d.claim_id WHERE d.status=p_status ORDER BY d.created_at,d.id LIMIT 50 OFFSET greatest(0,least(coalesce(p_offset,0),100000));
END $$;
CREATE FUNCTION public.mss_sport_dispute_close(p_expected_account uuid,p_dispute_id uuid,p_decision text,p_review_ref text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); target uuid; target_sport text; target_provider text; target_external text;
BEGIN
 IF u IS NULL OR u IS DISTINCT FROM p_expected_account THEN RAISE EXCEPTION 'operator_required' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.mss_sport_identity_operators WHERE account_id=u AND enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'operator_required' USING ERRCODE='42501'; END IF;
 IF p_decision IS NULL OR p_decision NOT IN ('closed','dismissed') OR p_review_ref IS NULL OR p_review_ref !~ '^[A-Za-z0-9][A-Za-z0-9_.:-]{5,99}$' THEN RAISE EXCEPTION 'invalid_review'; END IF;
 SELECT c.account_id,c.sport,c.provider,c.external_id INTO target,target_sport,target_provider,target_external FROM public.mss_sport_identity_disputes d JOIN public.mss_sport_identity_claims c ON c.id=d.claim_id WHERE d.id=p_dispute_id AND d.status='pending' FOR UPDATE OF d;
 IF NOT FOUND OR target=u THEN RAISE EXCEPTION 'self_review_forbidden' USING ERRCODE='42501'; END IF;
 -- Also prohibit the operator from adjudicating a dispute about their own claimed identity.
 IF EXISTS(SELECT 1 FROM public.mss_sport_identity_claims c WHERE c.account_id=u AND c.sport=target_sport AND c.provider=target_provider AND c.external_id=target_external) THEN RAISE EXCEPTION 'conflict_of_interest' USING ERRCODE='42501'; END IF;
 UPDATE public.mss_sport_identity_disputes SET status=p_decision,changed_at=now(),operator_id=u,review_ref=p_review_ref WHERE id=p_dispute_id;
 -- No claim status change here. An independent review/revocation is a separate action.
END $$;
REVOKE ALL ON FUNCTION public.mss_sport_dispute_request(uuid,uuid,text),public.mss_sport_dispute_list(uuid),public.mss_sport_dispute_queue(uuid,text,integer),public.mss_sport_dispute_close(uuid,uuid,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mss_sport_dispute_request(uuid,uuid,text),public.mss_sport_dispute_list(uuid),public.mss_sport_dispute_queue(uuid,text,integer),public.mss_sport_dispute_close(uuid,uuid,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
