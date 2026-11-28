-- Migration: update_savings_pocket_metadata_secure RPC
-- Description: Securely updates savings pocket metadata for the authenticated user without modifying saved_amount.
-- Ensures exactly one affected row is updated, causing failure and rollback otherwise.

CREATE OR REPLACE FUNCTION public.update_savings_pocket_metadata_secure(
    p_id text,
    p_title text,
    p_target_amount numeric,
    p_category text,
    p_target_date date,
    p_icon_name text
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id uuid;
    v_rows_affected int;
BEGIN
    -- 1. Explicitly verify authentication
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required: auth.uid() is null.';
    END IF;

    -- 2. Validate inputs (raw input preservation; btrim for non-empty checks)
    IF p_id IS NULL OR btrim(p_id) = '' THEN
        RAISE EXCEPTION 'Invalid savings pocket ID: cannot be empty.';
    END IF;

    IF p_title IS NULL OR btrim(p_title) = '' THEN
        RAISE EXCEPTION 'Invalid savings pocket title: cannot be empty.';
    END IF;

    -- 3. Validate target amount (reject NULL, zero, negative values, and special numeric values NaN / Infinity / -Infinity)
    IF p_target_amount IS NULL
       OR p_target_amount <= 0
       OR lower(p_target_amount::text) IN
          ('nan', 'infinity', '-infinity') THEN
        RAISE EXCEPTION
          'Invalid target amount: must be a positive finite number greater than zero.';
    END IF;

    IF p_category IS NULL OR btrim(p_category) = '' THEN
        RAISE EXCEPTION 'Invalid category: cannot be empty.';
    END IF;

    IF p_target_date IS NULL THEN
        RAISE EXCEPTION 'Invalid target date: cannot be null.';
    END IF;

    IF p_icon_name IS NULL OR btrim(p_icon_name) = '' THEN
        RAISE EXCEPTION 'Invalid icon name: cannot be empty.';
    END IF;

    -- 4. Update savings pocket metadata for matching id and authenticated user_id
    -- saved_amount is explicitly excluded from modification.
    UPDATE public.savings_pockets
    SET 
        title = p_title,
        target_amount = p_target_amount,
        category = p_category,
        target_date = p_target_date,
        icon_name = p_icon_name
    WHERE id = p_id 
      AND user_id = v_user_id;

    GET DIAGNOSTICS v_rows_affected = ROW_COUNT;

    -- 5. Exactly-one-row guarantee: anything other than 1 affected row causes failure and rollback.
    IF v_rows_affected <> 1 THEN
        RAISE EXCEPTION 'Expected exactly 1 row to be updated, but affected % rows for pocket ID %.', v_rows_affected, p_id;
    END IF;

END;
$$;

-- 6. Security Grants and Revocations
REVOKE EXECUTE ON FUNCTION public.update_savings_pocket_metadata_secure(text, text, numeric, text, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.update_savings_pocket_metadata_secure(text, text, numeric, text, date, text) TO authenticated;
