/**
 * Dibuja el estado de cuenta del socio en PDF (docs/estado-de-cuenta.md). Solo dibuja: cada número
 * viene ya calculado por `buildMemberStatement`. Colores de marca (bosque y dorado), Helvetica (el
 * PDF no necesita archivos de fuente) y nada de emojis: la fuente estándar no los tiene.
 */
import PDFDocument from 'pdfkit';
import { ecDate, money } from '../messaging/message-catalog';
import type { MemberStatement } from './member-statement';

const FOREST = '#1E4D2B';
const GOLD = '#C9A24A';
const INK = '#1F2937';
const MUTED = '#6B7280';
const LINE = '#E5E7EB';
const LATE = '#B42318';
const PAPER = '#F6F5F0';

export interface StatementHeader {
    memberName: string;
    groupName: string;
    cycleYear: number;
    generatedAt: Date;
    suspended: boolean;
}

interface Column {
    label: string;
    width: number;
    align?: 'left' | 'right';
}

export function renderMemberStatementPdf(header: StatementHeader, statement: MemberStatement): Promise<Buffer> {
    const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 40, bottom: 50, left: 40, right: 40 },
        info: {
            Title: `Estado de cuenta ${header.cycleYear} - ${header.memberName}`,
            Author: 'SOMA',
            Subject: header.groupName,
        },
        bufferPages: true,
    });
    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    const done = new Promise<Buffer>((resolve, reject) => {
        doc.on('end', () => resolve(Buffer.concat(chunks)));
        doc.on('error', reject);
    });

    const left = doc.page.margins.left;
    const width = doc.page.width - left - doc.page.margins.right;
    const bottomLimit = () => doc.page.height - doc.page.margins.bottom - 20;
    const ensure = (height: number) => {
        if (doc.y + height > bottomLimit()) doc.addPage();
    };

    // Encabezado: banda bosque con el nombre completo y el grupo.
    doc.rect(0, 0, doc.page.width, 118).fill(FOREST);
    doc.fillColor(GOLD).font('Helvetica-Bold').fontSize(10).text('SOMA · ESTADO DE CUENTA', left, 30, { characterSpacing: 1 });
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(18).text(header.memberName, left, 48, { width });
    doc.font('Helvetica').fontSize(10).fillColor('#D9E4DC')
        .text(`${header.groupName} · Ciclo ${header.cycleYear} · Generado el ${ecDate(header.generatedAt)}`, left, doc.y + 4, { width });
    doc.y = 138;

    // Tres cifras: pagado en el ciclo, atrasado, próximo pago.
    const balance = statement.balance;
    const tiles: Array<{ label: string; value: string; note: string; tone: string }> = [
        { label: 'Pagado en el ciclo', value: money(statement.totals.paid), note: statement.totals.finesPaid > 0 ? `Incluye ${money(statement.totals.finesPaid)} de multas` : 'Sin multas pagadas', tone: FOREST },
        balance.suspendedTotal !== null
            ? { label: 'Te falta pagar', value: money(balance.suspendedTotal), note: 'Socio suspendido', tone: LATE }
            : { label: 'Atrasado hoy', value: money(balance.overdue), note: balance.overdueFine > 0 ? `Incluye ${money(balance.overdueFine)} de multa` : balance.overdue > 0 ? 'Sin multa' : 'Estás al día', tone: balance.overdue > 0 ? LATE : FOREST },
        { label: 'Próximo pago', value: balance.next ? money(balance.next.amount) : '-', note: balance.next ? `Vence el ${ecDate(balance.next.dueDate)}` : 'Nada por vencer', tone: INK },
    ];
    const gap = 10;
    const tileWidth = (width - gap * 2) / 3;
    const tileTop = doc.y;
    tiles.forEach((tile, index) => {
        const x = left + index * (tileWidth + gap);
        doc.roundedRect(x, tileTop, tileWidth, 64, 8).fill(PAPER);
        doc.fillColor(MUTED).font('Helvetica-Bold').fontSize(8).text(tile.label.toUpperCase(), x + 10, tileTop + 10, { width: tileWidth - 20, characterSpacing: 0.5 });
        doc.fillColor(tile.tone).font('Helvetica-Bold').fontSize(17).text(tile.value, x + 10, tileTop + 23, { width: tileWidth - 20 });
        doc.fillColor(MUTED).font('Helvetica').fontSize(8).text(tile.note, x + 10, tileTop + 46, { width: tileWidth - 20 });
    });
    doc.y = tileTop + 84;

    const section = (title: string, subtitle?: string) => {
        ensure(70);
        doc.y += 16;
        doc.fillColor(FOREST).font('Helvetica-Bold').fontSize(13).text(title, left, doc.y, { width });
        if (subtitle) doc.fillColor(MUTED).font('Helvetica').fontSize(9).text(subtitle, left, doc.y + 1, { width });
        doc.moveDown(0.5);
    };

    const table = (columns: Column[], rows: Array<{ cells: string[]; tone?: string; sub?: string; strong?: boolean }>) => {
        const drawHead = () => {
            const y = doc.y;
            let x = left;
            doc.font('Helvetica-Bold').fontSize(8).fillColor(MUTED);
            for (const col of columns) {
                doc.text(col.label.toUpperCase(), x + 4, y, { width: col.width - 8, align: col.align ?? 'left' });
                x += col.width;
            }
            doc.y = y + 13;
            doc.moveTo(left, doc.y).lineTo(left + width, doc.y).lineWidth(0.8).strokeColor(GOLD).stroke();
            doc.y += 4;
        };
        drawHead();
        for (const row of rows) {
            doc.font('Helvetica').fontSize(9);
            const heights = row.cells.map((cell, i) => doc.heightOfString(cell, { width: columns[i].width - 8 }));
            const subHeight = row.sub ? doc.fontSize(8).heightOfString(row.sub, { width: width - 8 }) + 2 : 0;
            const rowHeight = Math.max(...heights) + subHeight + 8;
            if (doc.y + rowHeight > bottomLimit()) {
                doc.addPage();
                drawHead();
            }
            const y = doc.y;
            let x = left;
            row.cells.forEach((cell, i) => {
                const last = i === row.cells.length - 1;
                doc.font(last || row.strong ? 'Helvetica-Bold' : 'Helvetica').fontSize(9).fillColor(last && row.tone ? row.tone : INK)
                    .text(cell, x + 4, y + 3, { width: columns[i].width - 8, align: columns[i].align ?? 'left' });
                x += columns[i].width;
            });
            if (row.sub) {
                doc.font('Helvetica').fontSize(8).fillColor(MUTED).text(row.sub, left + 4, y + 3 + Math.max(...heights) + 1, { width: width - 8 });
            }
            doc.y = y + rowHeight;
            doc.moveTo(left, doc.y - 2).lineTo(left + width, doc.y - 2).lineWidth(0.5).strokeColor(LINE).stroke();
        }
    };

    // Lo pagado por concepto.
    if (statement.totals.byConcept.length > 0 || statement.totals.finesPaid > 0) {
        section('Lo que pagaste, por concepto');
        const rows: Array<{ cells: string[]; strong?: boolean }> = statement.totals.byConcept.map((c) => ({ cells: [c.concept, money(c.amount)] }));
        if (statement.totals.finesPaid > 0) rows.push({ cells: ['Multas', money(statement.totals.finesPaid)] });
        rows.push({ cells: ['Total', money(statement.totals.paid)], strong: true });
        table([{ label: 'Concepto', width: width - 120 }, { label: 'Pagado', width: 120, align: 'right' }], rows);
    }

    // Por pagar.
    section('Lo que tienes por pagar', statement.pending.length ? 'Las multas son las de hoy y suben cada día que pasa.' : undefined);
    if (statement.pending.length === 0) {
        doc.fillColor(FOREST).font('Helvetica-Bold').fontSize(10).text('No tienes nada por pagar en este grupo.', left, doc.y, { width });
        doc.moveDown(0.6);
    } else {
        const now = header.generatedAt.getTime();
        table(
            [
                { label: 'Concepto', width: width - 300 },
                { label: 'Vence', width: 80 },
                { label: 'Valor', width: 70, align: 'right' },
                { label: 'Multa', width: 70, align: 'right' },
                { label: 'Total', width: 80, align: 'right' },
            ],
            statement.pending.map((p) => ({
                cells: [
                    `${p.concept}${p.month ? ` · ${p.month}` : ''}`,
                    p.dueDate ? ecDate(p.dueDate) : '-',
                    money(p.amount),
                    p.fine > 0 ? money(p.fine) : '-',
                    money(p.amount + p.fine),
                ],
                tone: p.dueDate && p.dueDate.getTime() < now ? LATE : INK,
            })),
        );
    }

    // Préstamos.
    if (statement.loans.length > 0) {
        section('Tus préstamos');
        table(
            [
                { label: 'Fecha', width: 75 },
                { label: 'Monto', width: 75, align: 'right' },
                { label: 'Capital devuelto', width: (width - 150) / 2, align: 'right' },
                { label: 'Capital por pagar', width: (width - 150) / 2, align: 'right' },
            ],
            statement.loans.map((loan) => ({
                cells: [ecDate(loan.date), money(loan.amount), money(loan.capitalPaid), money(loan.capitalPending)],
                sub: `${loan.termMonths ? `${loan.termMonths} ${loan.termMonths === 1 ? 'mes' : 'meses'}` : ''}${loan.rate !== null ? ` · interés ${loan.rate}% mensual` : ''} · interés pagado ${money(loan.interestPaid)}${loan.interestPending > 0 ? `, por pagar ${money(loan.interestPending)}` : ''}`.replace(/^ · /, ''),
            })),
        );
    }

    // Pagos, uno por comprobante.
    section('Tus pagos', statement.payments.length ? 'Cada comprobante con lo que se aplicó a tu cuenta.' : undefined);
    if (statement.payments.length === 0) {
        doc.fillColor(MUTED).font('Helvetica').fontSize(10).text('Todavía no hay pagos registrados en este ciclo.', left, doc.y, { width });
    } else {
        table(
            [
                { label: 'Fecha', width: 70 },
                { label: 'Comprobante', width: 130 },
                { label: 'Se aplicó a', width: width - 280 },
                { label: 'Monto', width: 80, align: 'right' },
            ],
            statement.payments.map((p) => ({
                cells: [
                    ecDate(p.date),
                    p.withSavings ? 'Pagado con ahorro' : [p.bank, p.reference ? `N.º\u00A0${p.reference}` : null].filter(Boolean).join('\n') || 'Pago registrado',
                    p.concepts.join(', '),
                    money(p.amount),
                ],
                sub: [p.fine > 0 ? `Incluye ${money(p.fine)} de multa` : null, p.shared ? 'El comprobante también pagó valores de otras personas' : null].filter(Boolean).join(' · ') || undefined,
            })),
        );
    }

    // Pie en cada página.
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        // Escribir bajo el margen inferior haría que pdfkit abra otra página: se quita el margen.
        const bottomMargin = doc.page.margins.bottom;
        doc.page.margins.bottom = 0;
        const y = doc.page.height - bottomMargin + 10;
        doc.font('Helvetica').fontSize(7.5).fillColor(MUTED)
            .text(`Resumen de lo registrado en SOMA al ${ecDate(header.generatedAt)}. Si algo no coincide con tus comprobantes, escríbenos por WhatsApp.`, left, y, { width: width - 60, lineBreak: false })
            .text(`${i - range.start + 1} / ${range.count}`, left + width - 50, y, { width: 50, align: 'right', lineBreak: false });
        doc.page.margins.bottom = bottomMargin;
    }

    doc.end();
    return done;
}
