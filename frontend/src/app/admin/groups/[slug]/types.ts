import type { LoanLike } from '@/utils/financialUtils';

export type MemberUpdate = Record<
    'first_name' | 'middle_name' | 'last_name' | 'second_last_name' | 'cedula' | 'email' | 'telefono' | 'fecha_nacimiento',
    string
>;

export interface Member {
    avatar?: string | null;
    login_times?: string[] | null;
    id: string; // Add back id
    user_id: string;
    first_name: string;
    last_name: string;
    document_number: string;
    cedula: string;
    middle_name?: string;
    second_last_name?: string;
    telefono?: string;
    phone?: string;
    pendingAmount: number;
    monthlyPending?: number; // Added for monthly view total
    status: 'active' | 'suspended' | string;
    due_date?: string;
    paid_at?: string;
    is_admin?: boolean;
    family_head_id?: string;
    family_head_name?: string;
    // SOMA como socio ahorrador: su family_head_* es su responsable (puede no ser socio).
    is_soma?: boolean;
    /** Cuenta adicional de otro socio (docs/cuenta-adicional.md): sus avisos van a su dueño. */
    is_extra_account?: boolean;
    family_head_phone?: string | null;
    notification_mode?: 'own' | 'head_only' | 'both';
    // Recibe por WhatsApp las alertas de casos dudosos que el sistema automático de
    // pagos no puede resolver solo (Fase 8C) -- distinto del admin global de la app.
    is_group_admin?: boolean;
    suspended_at?: string;
    suspended_reason?: string;

    // Additional properties used in OverviewTab
    fecha_nacimiento?: string;
    created_at: string;
    joined_at?: string;
    whatsapp_verified?: boolean;
    is_active?: boolean;
    email: string;


    charges: {
        [key: string]: {
            id: string;
            amount: number;
            paid_amount: number;
            status: string;
            due_date: string;
            fine: number;
            loan_id?: string;
            fine_type?: string;
            fine_amount?: string | number;
            part?: string | number;
            type: string;
            period?: string; // Added period
            voucher_url?: string;
            paid_at?: string;
            notes?: string;
            daysOverdue?: number;
            vouchers?: ChargeVoucher[];
        };
    };
}

export interface GroupDetails {
    id: string;
    cycle_year: number;
    /** Bolsas de capital (opción del grupo; fija desde su primer préstamo, actividad o depósito extra). */
    capital_books?: boolean;
    capital_books_locked_since?: string | null;
    /** Meses fallados que llevan a "para suspender" (0 = sin control; docs/meses-fallados.md). */
    failed_months_limit?: number;
    name: string;
    icon?: string;
    slug: string;
    created_at: string;
    member_count: number;
    members: Member[];
    modules_config?: GroupConfig;
}

export interface Fee {
    rules_config?: import('@/utils/financialUtils').FineRules;
    id: string;
    user_id: string;
    amount: string | number;
    paid_amount: string | number;
    regularizationMinimum?: number;
    type: string;
    status: string;
    period: string;
    due_date: string;
    paid_at?: string;
    voucher_url?: string;
    notes?: string;
    loan_id?: string;
    vouchers?: ChargeVoucher[];
    loan_collections?: Record<string, number> | null;
    fine_amount?: string;
    /** 0 salvo la cuota de diciembre adelantada en enero (lib/advanceFee.ts). */
    part?: number | string;
    interest_waived?: boolean;
    transferred_out?: string;
    first_name?: string;
    second_name?: string;
    last_name?: string;
    second_last_name?: string;
    telefono?: string;
}

export interface GroupSummaryCategory {
    amount: number;
    count: number;
}

export interface GroupGlobalSummary {
    paid: {
        total: number;
        fees: GroupSummaryCategory;
        agasajo: GroupSummaryCategory;
        fines: GroupSummaryCategory;
        admin: GroupSummaryCategory;
    };
    pending: {
        total: number;
        fees: GroupSummaryCategory;
        agasajo: GroupSummaryCategory;
        fines: GroupSummaryCategory;
        admin: GroupSummaryCategory;
    };
}

export type GroupConfig = Record<string, {
    enabled?: boolean;
    fineType?: 'none' | 'fixed' | 'percentage_fixed' | 'daily_simple' | 'step_cumulative';
    [key: string]: string | number | boolean | undefined;
}>;

export interface LoanRequestInput {
    userId: string;
    amount: number;
    termMonths: number;
    interestRate: number;
    simulatedDate: string;
}

export type LoanDeletion = { id: string; memberName: string; amount: number };

export interface LoanRecord extends LoanLike {
    original_amount: number | string;
    term_months: number;
    created_at: string;
    member_name?: string;
    id: string;
    user_id: string;
    status: string;
}

export interface ChargeVoucher {
    allocation_id?: string;
    date?: string;
    fine_amount?: string | number;
    id?: string;
    voucher_url?: string;
    url?: string;
    image_url?: string;
    transaction_id?: string;
    bank_name?: string;
    origin_name?: string;
    destination_name?: string;
    amount?: number | string;
}
