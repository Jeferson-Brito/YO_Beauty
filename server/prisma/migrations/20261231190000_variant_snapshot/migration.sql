ALTER TABLE "OrderItem" ADD COLUMN "variantImageUrl" TEXT;

-- Recover only exact option labels from orders placed before the snapshot.
WITH matches AS (
  SELECT DISTINCT ON (i.id) i.id, opt->>'imageUrl' AS url
  FROM "OrderItem" i JOIN "Product" p ON p.id = i."productId"
  CROSS JOIN LATERAL jsonb_array_elements(p.variants) WITH ORDINALITY AS g(grp, pos)
  CROSS JOIN LATERAL jsonb_array_elements(grp->'options') AS opt
  WHERE opt->>'imageUrl' IS NOT NULL
    AND (grp->>'name') || ': ' || (opt->>'name') =
        ANY(string_to_array(substr(i."productNameSnapshot", length(p.name) + 4), ' · '))
    AND starts_with(i."productNameSnapshot", p.name || ' — ')
  ORDER BY i.id, pos
)
UPDATE "OrderItem" i SET "variantImageUrl" = m.url FROM matches m WHERE i.id = m.id;
