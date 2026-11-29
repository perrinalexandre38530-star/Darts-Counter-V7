-- V279: explicit operator enrollment, no client-side admin flag, no service key in app.
BEGIN;
ALTER TABLE public.mss_sport_identity_audit ADD COLUMN proof_method text CHECK (proof_method IN ('official_account','official_contact','authorized_club'));
CREATE TABLE public.mss_sport_identity_operators (
 account_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 enabled boolean NOT NULL DEFAULT true,
 created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.mss_sport_identity_operators ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.mss_sport_identity_operators FROM PUBLIC,anon,authenticated,service_role;
CREATE FUNCTION public.mss_sport_identity_operator(p_expected_account uuid) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
 SELECT auth.uid() IS NOT NULL AND auth.uid()=p_expected_account AND EXISTS(SELECT 1 FROM public.mss_sport_identity_operators o WHERE o.account_id=auth.uid() AND o.enabled);
$$;
CREATE FUNCTION public.mss_sport_identity_queue(p_expected_account uuid,p_status text DEFAULT 'pending',p_offset integer DEFAULT 0)
RETURNS TABLE(id uuid,account_id uuid,sport text,provider text,external_id text,player_name text,status text,created_at timestamptz,changed_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NOT coalesce(public.mss_sport_identity_operator(p_expected_account),false) THEN RAISE EXCEPTION 'operator_required' USING ERRCODE='42501'; END IF;
 IF p_status IS NULL OR p_status NOT IN ('pending','verified','rejected','revoked') THEN RAISE EXCEPTION 'invalid_status'; END IF;
 RETURN QUERY SELECT c.id,c.account_id,c.sport,c.provider,c.external_id,c.player_name,c.status,c.created_at,c.changed_at FROM public.mss_sport_identity_claims c WHERE c.status=p_status ORDER BY c.created_at,c.id LIMIT 50 OFFSET greatest(0,least(coalesce(p_offset,0),100000));
END $$;
CREATE FUNCTION public.mss_sport_identity_operator_review(p_expected_account uuid,p_claim_id uuid,p_decision text,p_review_ref text,p_canonical_id text DEFAULT NULL,p_confirmed_name text DEFAULT NULL,p_proof_method text DEFAULT NULL) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE u uuid:=auth.uid(); target uuid;
BEGIN
 IF u IS NULL OR u IS DISTINCT FROM p_expected_account THEN RAISE EXCEPTION 'operator_required' USING ERRCODE='42501'; END IF;
 PERFORM 1 FROM public.mss_sport_identity_operators WHERE account_id=u AND enabled FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'operator_required' USING ERRCODE='42501'; END IF;
 SELECT account_id INTO target FROM public.mss_sport_identity_claims WHERE id=p_claim_id FOR UPDATE;
 IF NOT FOUND OR target=u THEN RAISE EXCEPTION 'self_review_forbidden' USING ERRCODE='42501'; END IF;
 IF p_decision='verified' AND (p_proof_method IS NULL OR p_proof_method NOT IN ('official_account','official_contact','authorized_club')) THEN RAISE EXCEPTION 'independent_proof_required'; END IF;
 -- The method is an operator attestation, not an automatic verification.
 PERFORM public.mss_sport_identity_review(p_claim_id,p_decision,p_review_ref,p_canonical_id,p_confirmed_name);
 IF p_decision='verified' THEN UPDATE public.mss_sport_identity_audit SET proof_method=p_proof_method WHERE id=(SELECT max(a.id) FROM public.mss_sport_identity_audit a WHERE a.claim_id=p_claim_id); END IF;
END $$;
REVOKE ALL ON FUNCTION public.mss_sport_identity_operator(uuid),public.mss_sport_identity_queue(uuid,text,integer),public.mss_sport_identity_operator_review(uuid,uuid,text,text,text,text,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.mss_sport_identity_operator(uuid),public.mss_sport_identity_queue(uuid,text,integer),public.mss_sport_identity_operator_review(uuid,uuid,text,text,text,text,text) TO authenticated;
NOTIFY pgrst,'reload schema';
COMMIT;
