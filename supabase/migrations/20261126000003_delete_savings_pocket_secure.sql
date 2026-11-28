-- Migration: delete_savings_pocket_secure RPC
-- Description: Securely deletes a savings pocket for the authenticated user only if saved_amount = 0.
-- Uses FOR UPDATE row locking during existence and balance checks.

CREATE OR REPLACE FUNCTION public.delete_savings_pocket_secure(
    p_id text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id uuid;
    v_pocket RECORD;
    v_rows_affected int;
BEGIN
    -- 1. Explicitly verify authentication
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required: auth.uid() is null.';
    END IF;

    -- 2. Validate input ID
    IF p_id IS NULL OR btrim(p_id) = '' THEN
        RAISE EXCEPTION 'Invalid savings pocket ID: cannot be empty.';
    END IF;

    -- 3. Check existence and ownership with FOR UPDATE row locking to prevent concurrent modifications
    SELECT id, saved_amount INTO v_pocket
    FROM public.savings_pockets
    WHERE id = p_id AND user_id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Savings pocket with ID % not found or access denied.', p_id;
    END IF;

    -- 4. Enforce zero-balance constraint: saved_amount must be 0
    IF v_pocket.saved_amount > 0 THEN
        RAISE EXCEPTION 'Savings pocket with ID % still contains savings that must be withdrawn first.', p_id;
    END IF;

    -- 5. Delete matching record securely
    DELETE FROM public.savings_pockets
    WHERE id = p_id 
      AND user_id = v_user_id 
      AND saved_amount = 0;

    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;

    IF v_rows_affected <> 1 THEN
        RAISE EXCEPTION 'Failed to delete savings pocket with ID %. Expected 1 deleted row, affected %.', p_id, v_rows_affected;
    END IF;

END;
$$;

-- 6. Security Grants and Revocations
REVOKE EXECUTE ON FUNCTION public.delete_savings_pocket_secure(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.delete_savings_pocket_secure(text) TO authenticated;
