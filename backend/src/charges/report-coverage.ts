// Estado actual del cargo, incluso si se cubrió antes o después del mes.
// La caja sigue usando la fecha del comprobante. Como en la matriz anual,
// una multa adjunta no es abono al principal y una multa propia sí es cargo.
export const CHARGE_COVERAGE_QUERY = `
    WITH coverage AS (
        SELECT LEFT(c.period, 7) AS period, c.type, c.amount AS billed,
            CASE WHEN c.status = 'paid' THEN c.amount
                ELSE LEAST(c.amount, GREATEST(0, COALESCE(c.paid_amount, 0)
                    - CASE WHEN c.type = 'fine' THEN 0 ELSE COALESCE(c.fine_amount, 0) END))
            END AS paid
        FROM charges c
        WHERE c.group_id = $1 AND LEFT(c.period, 7) BETWEEN $2 AND $3
    )
    SELECT period, type, SUM(billed)::text AS billed, SUM(paid)::text AS paid
    FROM coverage GROUP BY period, type ORDER BY period, type
`;
