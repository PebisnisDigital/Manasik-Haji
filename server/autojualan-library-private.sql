-- Private, verified PDF copies. Google Drive originals stay private.
CREATE TABLE IF NOT EXISTS hajji_ticket_private.library_pdf_assets (
 book_id text PRIMARY KEY CHECK (book_id IN ('passive-income','ref-10')),
 bytes bytea NOT NULL DEFAULT '\x',
 expected_size integer NOT NULL CHECK (expected_size BETWEEN 1 AND 4194304),
 ready boolean NOT NULL DEFAULT false,
 CHECK (octet_length(bytes)<=expected_size),
 CHECK (NOT ready OR (octet_length(bytes)=expected_size AND substring(bytes from 1 for 5)=decode('255044462d','hex')))
);
ALTER TABLE hajji_ticket_private.library_pdf_assets ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON hajji_ticket_private.library_pdf_assets FROM PUBLIC, anon, authenticated;
CREATE OR REPLACE FUNCTION public.autojualan_library_pdf(k text, secret text, ip text, book text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $fn$
DECLARE session jsonb; pdf hajji_ticket_private.library_pdf_assets;
BEGIN
 IF book IS NULL OR book NOT IN ('passive-income','ref-10') THEN RETURN NULL; END IF;
 IF secret IS NULL OR secret !~ '^[a-f0-9]{64}$' THEN RETURN NULL; END IF;
 -- The existing registration gateway validates capability, current role, revocation and payment.
 session:=hajji_ticket_private.gateway(k,'get',secret,ip,'{}'::jsonb);
 IF session->>'memberAreaAccess' IS DISTINCT FROM 'paid'
  OR session#>>'{registration,status}' IS DISTINCT FROM 'approved'
  OR session#>>'{registration,access_suspended}' IS DISTINCT FROM 'false'
  OR COALESCE(session#>>'{registration,program}','') NOT IN ('hajj','umrah') THEN RETURN NULL; END IF;
 SELECT * INTO pdf FROM hajji_ticket_private.library_pdf_assets WHERE book_id=book AND ready;
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN jsonb_build_object('data',encode(pdf.bytes,'base64'),'size',pdf.expected_size);
END;
$fn$;
REVOKE ALL ON FUNCTION public.autojualan_library_pdf(text,text,text,text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.autojualan_library_pdf(text,text,text,text) TO anon, authenticated;
