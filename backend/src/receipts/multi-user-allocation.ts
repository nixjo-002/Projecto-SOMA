import { AllocationService, AllocationResult, MultiUserAllocationResult, isUnambiguousMatch } from '../charges/allocation.service';
import type { PoolClient } from 'pg';
import { roundCents } from '../charges/charges.service';
import { DependentMatch } from './phone-resolution.service';
import { findMentionedDependents } from './dependent-mention';
import { mentionsSelf, parsePaymentTextHints } from './payment-text-hints';

export interface MultiUserAllocationOutcome {
    allocationResult: AllocationResult;
    candidateUserIds: string[];
    typeFilterByUser?: Record<string, string[]>;
    familyResidualDependentIds?: string[];
}

// Prioridad familiar explícita: primero se cubren TODOS los cargos vigentes del
// remitente (nunca sus meses futuros); solo el excedente se intenta encajar en
// cargos vigentes de dependientes formalmente vinculados. Si la porción familiar
// admite varias distribuciones, no autoriza autoaplicación.
/**
 * Las lecturas posibles de un pago de familia (docs/revisar-pagos-lecturas.md): primero lo del
 * remitente y el resto a sus familiares, con y sin la cuota de diciembre adelantada del remitente.
 * Solo las que calzan exacto y sin dudas, sin repetir. Con dos, el comprobante va a revisión y la
 * administración elige una con un toque; nunca se aplica sola.
 */
export async function familyReadings(
    allocation: AllocationService,
    senderUserId: string,
    dependentUserIds: string[],
    groupId: string,
    amount: number,
    now: Date = new Date(),
): Promise<MultiUserAllocationResult[]> {
    if (dependentUserIds.length === 0) return [];
    const readings: MultiUserAllocationResult[] = [];
    const seen = new Set<string>();
    for (const skipAdvanceFee of [false, true]) {
        const own = await allocation.buildAllocation(senderUserId, groupId, amount, now, undefined, { skipAdvanceFee });
        if (own.leftoverAmount <= 0.005 || own.partiallyCoveredChargeId) continue;
        const family = await allocation.buildAllocationForCandidates(dependentUserIds, groupId, own.leftoverAmount, now);
        if (family.strategy !== 'exact_match' || family.ambiguousExactMatch) continue;
        const reading: MultiUserAllocationResult = {
            allocations: [...own.allocations.map((item) => ({ ...item, userId: senderUserId })), ...family.allocations],
            leftoverAmount: 0,
            fullyCoveredChargeIds: [...own.fullyCoveredChargeIds, ...family.fullyCoveredChargeIds],
            partiallyCoveredChargeId: null,
            strategy: 'exact_match',
            ambiguousExactMatch: false,
        };
        const key = reading.allocations.map((a) => `${a.chargeId}:${a.amount}`).sort().join('|');
        if (seen.has(key)) continue;
        seen.add(key);
        readings.push(reading);
    }
    return readings;
}

export async function buildFamilyResidualAllocation(
    allocation: AllocationService,
    senderUserId: string,
    dependentUserIds: string[],
    groupId: string,
    amount: number,
    now: Date = new Date(),
    client?: PoolClient,
): Promise<MultiUserAllocationResult> {
    const none = (): MultiUserAllocationResult => ({
        allocations: [], leftoverAmount: roundCents(amount), fullyCoveredChargeIds: [],
        partiallyCoveredChargeId: null, strategy: 'none',
    });
    if (dependentUserIds.length === 0) return none();
    const own = await allocation.buildAllocation(senderUserId, groupId, amount, now, client);
    if (own.leftoverAmount <= 0.005 || own.partiallyCoveredChargeId) return none();
    const family = await allocation.buildAllocationForCandidates(
        dependentUserIds, groupId, own.leftoverAmount, now, client,
    );
    if (family.strategy !== 'exact_match' || family.ambiguousExactMatch) return none();
    // Enero: la cuota de diciembre del remitente todavía no vence. Si sin ella el resto también
    // calza exacto en la familia, hay dos repartos posibles ($41 = $40.50 del remitente + $0.50
    // de gestión de un familiar, o $20.50 cada uno): no se adivina, va a revisión.
    const ownWithoutAdvance = await allocation.buildAllocation(senderUserId, groupId, amount, now, client, { skipAdvanceFee: true });
    if (ownWithoutAdvance.leftoverAmount - own.leftoverAmount > 0.005 && !ownWithoutAdvance.partiallyCoveredChargeId) {
        const other = await allocation.buildAllocationForCandidates(
            dependentUserIds, groupId, ownWithoutAdvance.leftoverAmount, now, client,
        );
        if (other.strategy === 'exact_match') return none();
    }
    return {
        allocations: [
            ...own.allocations.map((item) => ({ ...item, userId: senderUserId })),
            ...family.allocations,
        ],
        leftoverAmount: 0,
        fullyCoveredChargeIds: [...own.fullyCoveredChargeIds, ...family.fullyCoveredChargeIds],
        partiallyCoveredChargeId: null,
        strategy: 'exact_match',
        ambiguousExactMatch: false,
    };
}

/**
 * El texto nombra a un familiar y nada del remitente («pago de Lucía»). Si esa persona no
 * calza, el comprobante va a revisión: nunca se aplica al remitente, por más que su propio
 * pago calce exacto o (en enero) deje parcial solo su cuota de diciembre.
 */
export function namesOnlyOthers(contextText: string, dependents: DependentMatch[]): boolean {
    return findMentionedDependents(contextText, dependents).length > 0 && !mentionsSelf(contextText);
}

/** Resultado que manda el comprobante a revisión (ninguna asignación). */
export const reviewOnly = (amount: number): AllocationResult => ({
    allocations: [], leftoverAmount: roundCents(amount), fullyCoveredChargeIds: [], partiallyCoveredChargeId: null, strategy: 'none',
});

// Se llama cuando el pago propio del remitente NO calzó exacto y tiene dependientes a
// su cargo (group_members.family_head_id) -- prueba, en orden de confianza
// decreciente, hasta que una capa produzca una combinación EXACTA; la primera que
// funcione gana. Ninguna capa mueve dinero sin una suma exacta verificada -- el texto
// solo acota qué combinación probar, nunca decide solo (ver
// AllocationService.buildAllocationForCandidates/buildAllocationFromExplicitAmounts).
//
//   1. Split explícito por monto: "20.50 son míos, 20.50 de Ismael".
//   2. Filtro por tipo de cargo mencionado: "el préstamo es de Ismael".
//   3. Nombre de dependiente mencionado (o, si el texto no menciona a nadie, TODOS
//      los dependientes a la vez -- comportamiento ya existente antes de este texto).
//
// Usado tanto por ShadowModeService.processIntake (flujo automático) como por
// ReceiptReviewService.retryAutoApply (reprocesamiento manual/disparado por un
// mensaje de texto de seguimiento) -- mismo criterio en los dos lugares.
export async function resolveMultiUserAllocation(
    allocation: AllocationService,
    senderUserId: string,
    groupId: string,
    amount: number,
    dependents: DependentMatch[],
    contextText: string,
    formalDependentUserIds: string[] = [],
    ownAllocation?: AllocationResult,
    now:Date=new Date(),
): Promise<MultiUserAllocationOutcome> {
    const hints = parsePaymentTextHints(contextText, senderUserId, dependents);

    const amountHints = hints.filter((h) => h.amount !== undefined);
    if (amountHints.length > 0) {
        const amountByOwner = new Map<string, number>();
        for (const h of amountHints) {
            amountByOwner.set(h.ownerUserId, roundCents((amountByOwner.get(h.ownerUserId) || 0) + h.amount!));
        }
        // Solo confía en el split si los montos declarados suman EXACTO el total del
        // comprobante -- si alguien mencionó un monto pero se olvidó de otra parte, o
        // el texto es contradictorio, no vale la pena intentarlo con datos incompletos.
        const sum = roundCents([...amountByOwner.values()].reduce((s, v) => s + v, 0));
        if (Math.abs(sum - roundCents(amount)) < 0.005) {
            const explicitHints = [...amountByOwner.entries()].map(([userId, hintAmount]) => ({ userId, amount: hintAmount }));
            const explicitResult = await allocation.buildAllocationFromExplicitAmounts(explicitHints, groupId,now);
            if (explicitResult.strategy === 'exact_match') {
                return { allocationResult: explicitResult, candidateUserIds: [...amountByOwner.keys()] };
            }
        }
    }

    const typeHints = hints.filter((h) => h.amount === undefined && h.chargeTypes.length > 0);
    if (typeHints.length > 0) {
        const typeFilterByUser: Record<string, string[]> = {};
        for (const h of typeHints) {
            typeFilterByUser[h.ownerUserId] = [...(typeFilterByUser[h.ownerUserId] || []), ...h.chargeTypes];
        }
        const dependentIdsWithTypeHint = Object.keys(typeFilterByUser).filter((id) => id !== senderUserId);
        if (dependentIdsWithTypeHint.length > 0) {
            const candidateUserIds = [senderUserId, ...dependentIdsWithTypeHint];
            const typeResult = await allocation.buildAllocationForCandidates(
                candidateUserIds, groupId, amount, now, undefined, typeFilterByUser,
            );
            if (typeResult.strategy === 'exact_match') {
                return { allocationResult: typeResult, candidateUserIds, typeFilterByUser };
            }
        }
    }

    const mentioned = findMentionedDependents(contextText, dependents);
    // Sin una mención de otra persona y con un sobrante propio, la inferencia
    // natural es saldo familiar actual, no anticipo personal. Solo vínculos
    // formales; los teléfonos compartidos por sí solos no bastan.
    if (mentioned.length === 0) {
        if (formalDependentUserIds.length > 0) {
            const familyResidual = await buildFamilyResidualAllocation(
                allocation, senderUserId, formalDependentUserIds, groupId, amount,now,
            );
            if (familyResidual.strategy === 'exact_match') {
                return {
                    allocationResult: familyResidual,
                    candidateUserIds: [senderUserId, ...formalDependentUserIds],
                    familyResidualDependentIds: formalDependentUserIds,
                };
            }
        }
        // Si el excedente no encaja de forma única, o solo comparten teléfono,
        // NO escoger otra combinación que sacrifique cargos vigentes del líder.
        return {
            allocationResult: ownAllocation ?? await allocation.buildAllocation(senderUserId, groupId, amount,now),
            candidateUserIds: [senderUserId],
        };
    }
    // «Pago de Lucía» sin nada sobre el remitente: el dinero es de quien se nombra. Si lo
    // nombrado calza exacto y sin dudas, se aplica solo a esa persona; si no, sigue la
    // búsqueda conjunta (que con remitente y familiar debiendo lo mismo queda ambigua y va a
    // revisión, nunca al remitente: antes ganaba el pago propio exacto del remitente).
    // Con UNA persona nombrada vale lo mismo que si ella pagara sola: también un pago parcial
    // que solo deja a medias su cuota de diciembre adelantada («pago de Mateo» $30 en enero).
    if (!mentionsSelf(contextText)) {
        const namedIds = mentioned.map((d) => d.userId);
        const named = namedIds.length === 1
            ? await allocation.buildAllocation(namedIds[0], groupId, amount, now)
            : await allocation.buildAllocationForCandidates(namedIds, groupId, amount, now);
        if (isUnambiguousMatch(named)) {
            return { allocationResult: named, candidateUserIds: namedIds };
        }
    }
    const dependentUserIds = (mentioned.length > 0 ? mentioned : dependents).map((d) => d.userId);
    const candidateUserIds = [senderUserId, ...dependentUserIds];
    const fallbackResult = await allocation.buildAllocationForCandidates(candidateUserIds, groupId, amount,now);
    return { allocationResult: fallbackResult, candidateUserIds };
}
