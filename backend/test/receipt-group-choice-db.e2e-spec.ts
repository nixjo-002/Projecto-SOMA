import { parseReceiptText } from '../src/charges/receipt-parser';
import { randomUUID } from 'crypto';
import { DatabaseService } from '../src/database.service';
import { AllocationService } from '../src/charges/allocation.service';
import { GroupsService } from '../src/groups/groups.service';
import { ShadowModeService } from '../src/receipts/shadow-mode.service';
import { PhoneResolutionService } from '../src/receipts/phone-resolution.service';
import { ReceiptGroupChoiceService } from '../src/receipts/receipt-group-choice.service';
import { ReceiptsTextWebhookService } from '../src/receipts/receipts-text-webhook.service';
import { rowsOf } from '../src/capital/group-cash';
import type { NotificationQueueService } from '../src/notifications/notification-queue.service';
import type { HumanizationService } from '../src/humanization/humanization.service';
import type { TimeService } from '../src/time/time.service';
import type { ChargesService } from '../src/charges/charges.service';
import type { OcrService } from '../src/charges/ocr.service';
import type { AutoApplyService } from '../src/receipts/auto-apply.service';
import type { ReceiptReviewService } from '../src/receipts/receipt-review.service';
import type { AdminCommandsService } from '../src/notifications/admin-commands.service';

// Un teléfono en dos grupos (docs/comprobantes-varios-grupos.md): Rosa es socia del grupo
// personal y responsable de SOMA en otro. Su comprobante se asigna al grupo que diga su
// respuesta, el grupo de WhatsApp vinculado o lo que escribió; nunca se adivina.
const describeDb = process.env.TEST_DATABASE_URL ? describe : describe.skip;

const RECEIPT = (tx: string, year: number) => `
BANCO PICHINCHA
¡Transferencia exitosa!
$ 20,00
A Caja Comunitaria Prueba
El 04 de diciembre de ${year}
De Mendoza Rosa
N. de comprobante
${tx}
`;

describeDb('Comprobantes de un teléfono en dos grupos (Postgres real)', () => {
    const db = new DatabaseService();
    const enqueue = jest.fn().mockResolvedValue(true);
    const queue = { enqueue, enqueueMedia: jest.fn().mockResolvedValue(true) } as unknown as NotificationQueueService;
    const groups = new GroupsService(db, {} as unknown as TimeService, {} as unknown as ChargesService);
    const groupChoice = new ReceiptGroupChoiceService(db, queue);
    const tryApply = jest.fn().mockResolvedValue({ applied: false, reason: 'test' });
    const autoApply = {
        tryApply, isVerifiedGroupDestination: jest.fn().mockResolvedValue(false),
        requestReview: jest.fn().mockResolvedValue({ applied: false, reason: 'review' }),
        tryApplyExtraSavings: jest.fn(),
    } as unknown as AutoApplyService;
    let receiptText = '';
    const ocr = { extractReceipt: jest.fn(() => Promise.resolve({ text: receiptText, amountCheck: parseReceiptText(receiptText).amount ?? null })) } as unknown as OcrService;
    const shadow = new ShadowModeService(db, ocr, new PhoneResolutionService(db), new AllocationService(db), queue,
        {} as unknown as HumanizationService, autoApply, { getGroupAdminPhones: () => Promise.resolve([]) } as unknown as GroupsService, groupChoice);
    const texts = new ReceiptsTextWebhookService(db, {} as unknown as ReceiptReviewService,
        { tryHandle: () => Promise.resolve(false) } as unknown as AdminCommandsService, groupChoice, shadow);

    let year: number;
    let suffix: string;
    let rosaLocal: string;
    let rosaWa: string;
    const adminLocal = `096${String(Math.floor(1e6 + Math.random() * 9e6))}`;
    let personalGroup: string;
    let somaGroup: string;
    let rosa: string;
    let somaId: string;

    const group = async (label: 'A' | 'B', year: number) => rowsOf<{ id: string }>(await db.query(
        `INSERT INTO savings_groups (name, slug, cycle_year, modules_config) VALUES ($1, $2, $3, $4) RETURNING id`,
        [`Grupo ${suffix} ${label} ${year}`, `g-${suffix}-${label}`, year, JSON.stringify({ fees: { enabled: true, amount: 20, paymentDayOfMonth: 15, fineType: 'none' } })],
    ))[0].id;
    const fee = (groupId: string, userId: string, period = `${year}-12`) => db.query(
        `INSERT INTO charges (group_id, user_id, type, amount, due_date, period, status) VALUES ($1, $2, 'fee', 20, $3, $4, 'pending')`,
        [groupId, userId, `${period}-15T23:59:59.999-05:00`, period]);
    const receipt = async (caption = '', chatJid: string | null = null) => {
        receiptText = RECEIPT(String(Math.floor(1e7 + Math.random() * 9e7)), year);
        const id = rowsOf<{ id: string }>(await db.query(
            `INSERT INTO whatsapp_receipt_intakes (message_id, phone, caption, image_path, received_at, chat_jid)
             VALUES ($1, $2, $3, '/tmp/x.jpg', $5, $4) RETURNING id`,
            [randomUUID(), rosaWa, caption, chatJid, `${year}-12-04T12:00:00-05:00`]))[0].id;
        await shadow.processIntake(id);
        return id;
    };
    const decision = async (intakeId: string) => rowsOf<{ phone_match_count: number; matched_group_id: string | null; matched_user_id: string | null }>(
        await db.query('SELECT phone_match_count, matched_group_id, matched_user_id FROM shadow_voucher_decisions WHERE intake_id = $1', [intakeId]))[0];
    const sentTo = (phone: string) => (enqueue.mock.calls as unknown[][]).filter((c) => c[0] === phone).map((c) => String(c[1]));

    beforeAll(async () => {
        await db.onModuleInit();
        process.env.ADMIN_WHATSAPP_PHONE = adminLocal;
        somaId = rowsOf<{ id: string }>(await db.query('SELECT id FROM users WHERE is_soma'))[0].id;
        // El cierre se evalúa con el reloj de PostgreSQL en Ecuador. Simulamos diciembre
        // de ese mismo ciclo sin alterar la regla que descarta grupos cerrados.
        year = rowsOf<{ year: number }>(await db.query(
            "SELECT EXTRACT(YEAR FROM NOW() AT TIME ZONE 'America/Guayaquil')::int AS year"))[0].year;
    });
    afterAll(async () => { await db.getPool().end(); });

    const prepare = async (scenario: 'equal' | 'future' | 'personalOnly' | 'futureOnly' | 'closed') => {
        suffix = randomUUID().slice(0, 6);
        rosaLocal = `097${String(Math.floor(1e6 + Math.random() * 9e6))}`;
        rosaWa = `593${rosaLocal.slice(1)}`;
        enqueue.mockClear();
        tryApply.mockClear();
        const personalYear = scenario === 'closed' ? year - 1 : year;
        const somaYear = scenario === 'equal' ? personalYear : personalYear + 1;
        personalGroup = await group('A', personalYear);
        somaGroup = await group('B', somaYear);
        rosa = rowsOf<{ id: string }>(await db.query(
            `INSERT INTO users (first_name, second_name, cedula, email, password, is_active, telefono)
             VALUES ('Rosa', 'Mendoza', $1, $2, 'x', true, $3) RETURNING id`,
            [String(Math.floor(1e9 + Math.random() * 9e9)), `rosa-${suffix}@test.local`, rosaLocal]))[0].id;
        await groups.addMembers(personalGroup, [rosa]);
        await groups.setSomaMember(somaGroup, rosa);
        if (scenario !== 'futureOnly') await fee(personalGroup, rosa, `${personalYear}-12`);
        if (scenario !== 'personalOnly') {
            await fee(somaGroup, somaId, scenario === 'equal' ? `${year}-12` : `${somaYear}-01`);
        }
    };

    it('sin pistas no adivina: queda sin socio y le pregunta a Rosa una sola vez', async () => {
        await prepare('equal');
        const id = await receipt();
        expect(await decision(id)).toMatchObject({ phone_match_count: 2, matched_group_id: null });
        expect(tryApply).not.toHaveBeenCalled();
        const asked = sentTo(rosaWa);
        expect(asked).toHaveLength(1);
        expect(asked[0]).toContain('¿Para qué grupo es este pago?');
        expect(asked[0]).toContain('Hola, Rosa.');
        expect(asked[0]).toContain(`*1* · Grupo ${suffix} A ${year}`);
        expect(asked[0]).toContain(`*2* · Grupo ${suffix} B ${year} (a nombre de SOMA)`);

        await shadow.processIntake(id, true); // reprocesar no repite la pregunta
        expect(sentTo(rosaWa)).toHaveLength(1);
    });

    it('su respuesta «2» reprocesa el comprobante y lo asigna a SOMA en el segundo grupo', async () => {
        await prepare('equal');
        const intakeId = await receipt();
        expect(tryApply).not.toHaveBeenCalled();
        const result = await texts.ingest({ messageId: randomUUID(), phone: rosaWa, text: '2' });
        expect(result.linkedIntakeId).toBe(intakeId);
        for (let i = 0; i < 50 && !tryApply.mock.calls.length; i++) await new Promise((r) => setTimeout(r, 100));
        expect(await decision(intakeId)).toMatchObject({ phone_match_count: 1, matched_group_id: somaGroup, matched_user_id: somaId });
        expect(tryApply).toHaveBeenCalledWith(expect.objectContaining({ groupId: somaGroup, userId: somaId }));
    });

    it('si escribió el año junto al comprobante, va a ese grupo sin preguntar', async () => {
        await prepare('future');
        const id = await receipt(`cuota de diciembre ${year}`);
        expect(await decision(id)).toMatchObject({ phone_match_count: 1, matched_group_id: personalGroup, matched_user_id: rosa });
        expect(sentTo(rosaWa)).toHaveLength(0);
        const [row] = rowsOf<{ group_choice_source: string }>(await db.query('SELECT group_choice_source FROM whatsapp_receipt_intakes WHERE id = $1', [id]));
        expect(row.group_choice_source).toBe('text');
    });

    const codeOf = async (groupId: string) =>
        rowsOf<{ link_code: string }>(await db.query('SELECT link_code FROM savings_groups WHERE id = $1', [groupId]))[0].link_code;

    it('cada grupo nace con un código único SOMA-XXXX', async () => {
        await prepare('equal');
        const [a, b] = [await codeOf(personalGroup), await codeOf(somaGroup)];
        expect(a).toMatch(/^SOMA-[A-HJKMNP-Z2-9]{4}$/);
        expect(b).toMatch(/^SOMA-[A-HJKMNP-Z2-9]{4}$/);
        expect(a).not.toBe(b);
        expect(await groups.getWhatsappChat(somaGroup)).toMatchObject({ linked: false, linkCode: b });
    });

    it('el código enviado en un grupo de WhatsApp desde el número de SOMA lo vincula, y lo de ese chat va al grupo vinculado', async () => {
        await prepare('equal');
        const chat = `120363${suffix}@g.us`;

        const code = await codeOf(somaGroup);
        await texts.ingest({ messageId: randomUUID(), phone: chat.replace(/@.*/, ''), text: code.toLowerCase(), chatJid: chat, fromMe: true });
        expect(rowsOf<{ whatsapp_chat_jid: string }>(await db.query('SELECT whatsapp_chat_jid FROM savings_groups WHERE id = $1', [somaGroup]))[0].whatsapp_chat_jid).toBe(chat);
        expect(sentTo(adminLocal).at(-1)).toContain('Grupo de WhatsApp vinculado');
        expect(sentTo(adminLocal).at(-1)).toContain(`Grupo ${suffix} B ${year}`);

        enqueue.mockClear();
        const id = await receipt('', chat);
        expect(await decision(id)).toMatchObject({ phone_match_count: 1, matched_group_id: somaGroup, matched_user_id: somaId });
        expect(sentTo(rosaWa)).toHaveLength(0);
        expect(await groups.getWhatsappChat(somaGroup)).toMatchObject({ linked: true, receipts: 1 });
        await groups.unlinkWhatsappChat(somaGroup);
        expect(await groups.getWhatsappChat(somaGroup)).toMatchObject({ linked: false });
    });

    it('un socio que envía el código no vincula, y un mensaje propio que no es código se ignora', async () => {
        await prepare('equal');
        const chat = `120364${suffix}@g.us`;
        await texts.ingest({ messageId: randomUUID(), phone: rosaWa, text: await codeOf(personalGroup), chatJid: chat });
        expect(rowsOf<{ n: string }>(await db.query('SELECT count(*) AS n FROM savings_groups WHERE whatsapp_chat_jid = $1', [chat]))[0].n).toBe('0');

        const own = randomUUID();
        const ignored = await texts.ingest({ messageId: own, phone: chat.replace(/@.*/, ''), text: 'Hola a todos', chatJid: chat, fromMe: true });
        expect(ignored.linkedIntakeId).toBeNull();
        expect(rowsOf<{ n: string }>(await db.query('SELECT count(*) AS n FROM whatsapp_text_messages WHERE message_id = $1', [own]))[0].n).toBe('0');
    });

    it('un código que no existe no vincula nada y se le avisa al administrador', async () => {
        await prepare('equal');
        await texts.ingest({ messageId: randomUUID(), phone: '120365', text: 'SOMA-ZZZZ', chatJid: `120365${suffix}@g.us`, fromMe: true });
        expect(sentTo(adminLocal).at(-1)).toContain('No se vinculó el grupo');
    });

    it('cuando acaba un ciclo, sin indicaciones elige el único grupo abierto', async () => {
        await prepare('closed');
        const id = await receipt();
        expect(await decision(id)).toMatchObject({ phone_match_count: 1, matched_group_id: somaGroup, matched_user_id: somaId });
        const [row] = rowsOf<{ group_choice_source: string }>(await db.query('SELECT group_choice_source FROM whatsapp_receipt_intakes WHERE id = $1', [id]));
        expect(row.group_choice_source).toBe('open');
        expect(sentTo(rosaWa)).toHaveLength(0);
    });

    it('un grupo que todavía no empieza no le gana al que hoy tiene una deuda', async () => {
        await prepare('future');
        const id = await receipt();
        expect(await decision(id)).toMatchObject({ phone_match_count: 1, matched_group_id: personalGroup, matched_user_id: rosa });
        expect(sentTo(rosaWa)).toHaveLength(0);
        const [row] = rowsOf<{ group_choice_source: string }>(await db.query('SELECT group_choice_source FROM whatsapp_receipt_intakes WHERE id = $1', [id]));
        expect(row.group_choice_source).toBe('pending');
    });

    it('si solo un grupo tiene algo por pagar, el comprobante va ahí sin preguntar', async () => {
        await prepare('personalOnly');
        const id = await receipt();
        expect(await decision(id)).toMatchObject({ phone_match_count: 1, matched_group_id: personalGroup, matched_user_id: rosa });
        expect(sentTo(rosaWa)).toHaveLength(0);
        const [row] = rowsOf<{ group_choice_source: string }>(await db.query('SELECT group_choice_source FROM whatsapp_receipt_intakes WHERE id = $1', [id]));
        expect(row.group_choice_source).toBe('pending');
    });

    it('«Reintentar» vuelve a calcular un grupo deducido: la deuda que apareció después decide', async () => {
        await prepare('futureOnly');
        const id = await receipt();
        expect(await decision(id)).toMatchObject({ phone_match_count: 1, matched_group_id: somaGroup });

        await fee(personalGroup, rosa);
        await shadow.processIntake(id, true);
        expect(await decision(id)).toMatchObject({ phone_match_count: 1, matched_group_id: personalGroup, matched_user_id: rosa });
    });

    it('la respuesta del socio sí se respeta al reprocesar', async () => {
        await prepare('future');
        const id = await receipt();
        await db.query("UPDATE whatsapp_receipt_intakes SET chosen_group_id = $2, group_choice_source = 'answer' WHERE id = $1", [id, somaGroup]);
        await shadow.processIntake(id, true);
        expect(await decision(id)).toMatchObject({ phone_match_count: 1, matched_group_id: somaGroup, matched_user_id: somaId });
    });
});
