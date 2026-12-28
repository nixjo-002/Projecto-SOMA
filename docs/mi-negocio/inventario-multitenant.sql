-- Solo metadatos de las tablas de Mi Negocio. No consulta filas de clientes.
WITH tablas AS (
  SELECT c.oid, c.relname, c.relrowsecurity, a.attnum, a.attnotnull
  FROM pg_class c
  LEFT JOIN pg_attribute a ON a.attrelid=c.oid AND a.attname='business_id' AND NOT a.attisdropped
  WHERE c.relnamespace='public'::regnamespace AND c.relkind IN ('r','p')
    AND (c.relname='businesses' OR starts_with(c.relname,'business_'))
)
SELECT t.relname AS tabla, t.attnotnull AS negocio_obligatorio,
       t.relrowsecurity AS rls,
       max(pg_get_constraintdef(k.oid)) FILTER (WHERE k.contype='p') AS clave_primaria,
       count(*) FILTER (WHERE k.contype='f') AS referencias,
       count(*) FILTER (WHERE k.contype='f' AND k.conkey[1]=t.attnum) AS referencias_por_negocio,
       count(*) FILTER (WHERE k.contype='f' AND cardinality(k.conkey)>1) AS referencias_compuestas
FROM tablas t LEFT JOIN pg_constraint k ON k.conrelid=t.oid
GROUP BY t.oid,t.relname,t.attnotnull,t.relrowsecurity
ORDER BY t.relname;
