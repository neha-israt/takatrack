-- Migration: create_savings_pocket_secure RPC
-- Description: Securely creates a savings pocket for the authenticated user with saved_amount = 0.

CREATE OR REPLACE FUNCTION public.create_savings_pocket_secure(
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
BEGIN
    -- 1. Explicitly verify authentication
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required: auth.uid() is null.';
    END IF;

    -- 2. Validate inputs (use btrim only for non-empty/whitespace checks; insert original values unchanged)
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

    -- 4. Insert savings pocket with saved_amount strictly initialized to 0 and user_id derived from auth.uid()
    -- Plain INSERT without UPSERT. Original input values inserted unchanged.
    INSERT INTO public.savings_pockets (
        id,
        user_id,
        title,
        target_amount,
        saved_amount,
        category,
        target_date,
        icon_name
    ) VALUES (
        p_id,
        v_user_id,
        p_title,
        p_target_amount,
        0, -- saved_amount always initialized to 0
        p_category,
        p_target_date,
        p_icon_name
    );

END;
$$;

-- 5. Security Grants and Revocations
REVOKE EXECUTE ON FUNCTION public.create_savings_pocket_secure(text, text, numeric, text, date, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_savings_pocket_secure(text, text, numeric, text, date, text) TO authenticated;
