-- Applied migration: autojualan_kulwa_optional_preserve_last_coupon.
-- KULWA is optional for AUTOJUALAN checkout. Do not reject differing lead
-- contact details or overwrite the gateway's validated final coupon attribution.
-- Keep the existing identity lock and exact-contact conversion trigger unchanged.
CREATE OR REPLACE FUNCTION hajji_ticket_private.kulwa_apply_attribution()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
AS $function$
DECLARE mail text; pn text;
BEGIN
 mail=lower(trim(coalesce(new.email,'')));
 pn=hajji_ticket_private.normalize_phone(new.phone);
 IF mail<>'' AND pn<>'' THEN
  PERFORM hajji_ticket_private.kulwa_identity_lock(mail,pn);
 END IF;
 RETURN new;
END $function$;
