"use client";

import PhoneOrDesktop from '@/components/user/PhoneOrDesktop';
import MembersPageDesktop from '@/components/user/classic/MembersPage';
import { useState } from 'react';
import { useParams } from 'next/navigation';
import { BookOpen, ChevronDown, ListTree, Search, Users } from 'lucide-react';
import { formatMemberName } from '@/lib/memberName';
import MemberStatusBadge from '@/components/groups/MemberStatusBadge';
import GroupRules, { FineCurveCard } from '@/components/user/panel/GroupRules';
import { BigMoney, Card, Eyebrow, PanelLoading, Segmented, textOn } from '@/components/user/panel/ui';
import { GroupHeading } from '@/components/user/panel/HomeCards';
import { useMemberFinance } from '../useMemberFinance';
import { useMemberCapital } from '../useMemberCapital';
import { useMemberCloseout } from '../useMemberCloseout';
import { useMemberClosing } from '../useMemberClosing';
import { useCachedResource } from '@/lib/memoryCache';
import GroupResultsCard from '@/components/user/panel/GroupResultsCard';
import MemberCapitalCard from '@/components/user/panel/MemberCapitalCard';
import MemberCloseoutCard from '@/components/user/panel/MemberCloseoutCard';
import MemberClosingCard from '@/components/user/panel/MemberClosingCard';
import MoneyHistorySheet from '@/components/user/panel/MoneyHistorySheet';
import { buildGroupRules, type SavingsGoal } from '@/lib/memberPanel';
import { fmtMoney2 } from '@/lib/memberFinance';
import type { GroupResults } from '@/lib/groupResults';

interface Member {
    id: string;
    first_name: string;
    middle_name?: string;
    last_name: string;
    second_last_name?: string;
    is_active?: boolean;
    status?: string;
    created_at: string;
}

interface GroupDetails {
    id: string;
    name: string;
    member_count: number;
    members: Member[];
    cycle_year?: number;
    failed_months_limit?: number;
    modules_config?: unknown;
}

type Page = 'results' | 'participation' | 'projection' | 'info';

// Avatares con la paleta de conceptos (determinista por persona).
const AVATAR = ['#2E7D4F', '#9A6FC0', '#2F5FA8', '#B8892B', '#0F8FA6', '#A3466E'];
const avatarColor = (firstName: string, lastName: string) => {
    const name = `${firstName || ''}${lastName || ''}`;
    let hash = 0;
    for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
    return AVATAR[Math.abs(hash) % AVATAR.length];
};
const initials = (m: Member) => `${m.last_name?.[0] ?? ''}${m.first_name?.[0] ?? ''}`.toUpperCase();
const DATE = new Intl.DateTimeFormat('es-EC', { timeZone: 'America/Guayaquil', day: 'numeric', month: 'short', year: 'numeric' });
const normalize = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Grupo, como en la app (mobile/src/app/socio/[slug]/grupo.tsx): «Resumen» del ciclo, «Mi dinero»
// (su ahorro y sus movimientos), «Mi cierre» (lo que recibiría en diciembre) y la «Ficha» con las
// reglas en palabras simples y los integrantes (sin datos personales).
function UserGroupMembersPagePhone() {
    const params = useParams();
    const [page, setPage] = useState<Page>('results');
    // Caché en memoria (lib/memoryCache.ts): volver a Grupo no vuelve a mostrar la carga.
    const view = useCachedResource<GroupDetails | null>(params.slug ? `member-view:${params.slug}` : null, async () => {
        const res = await fetch(`/api/user/groups/${params.slug}/member-view`, { cache: 'no-store' });
        return res.ok ? ((await res.json()) as GroupDetails) : null;
    });
    // La marca «hoy» de la curva de multa y el ahorro salen de los cargos del socio (misma caché que Inicio).
    const finance = useMemberFinance();
    const group = view.data ?? null;
    const account = finance.extraAccount?.id ?? null;
    const groupId = group?.id ?? null;
    // Resultados del ciclo (entradas, préstamos, actividades). Si fallan, se dice sin romper la pantalla.
    const results = useCachedResource<GroupResults | null>(groupId ? `group-results:${groupId}` : null, async () => {
        const res = await fetch(`/api/user/groups/${groupId}/results`, { cache: 'no-store' });
        return res.ok ? ((await res.json()) as GroupResults) : null;
    });
    // Grupos con bolsas de capital y ahorro extra (docs/ahorro-extra.md).
    const capital = useMemberCapital(finance.group?.capital_books ? finance.slug : undefined, account);
    const closeout = useMemberCloseout(finance.slug, account);
    const frozen = closeout?.status === 'frozen' && (closeout.member?.entitlement ?? 0) > 0.004;
    // Cierre estimado: de la cuenta propia y mientras el cierre no esté aprobado.
    const closing = useMemberClosing(!account && !frozen ? groupId : null);

    if (view.loading) return <PanelLoading label="Cargando el grupo…" />;
    if (!group) return <div className="flex min-h-screen items-center justify-center text-[#4B5A50]">Grupo no encontrado</div>;

    const count = `${group.member_count} ${group.member_count === 1 ? 'socio' : 'socios'}`;

    return (
        <div className="screen-enter mx-auto max-w-3xl space-y-3.5 p-4 md:p-8">
            <GroupHeading
                eyebrow={`${group.cycle_year ?? ''} · ${count}`}
                title={group.name}
                action={(
                    <button type="button" onClick={() => setPage(page === 'info' ? 'results' : 'info')} className="press min-h-11 shrink-0 rounded-xl px-3 text-base font-semibold text-[#13251A]">
                        {page === 'info' ? 'Volver' : 'Ficha'}
                    </button>
                )}
            />

            {page === 'info' ? (
                <GroupInfo group={group} config={group.modules_config} overdueDays={finance.charges
                    .filter((c) => c.type === 'fee' && c.liveStatus === 'overdue')
                    .sort((a, b) => b.daysOverdue - a.daysOverdue)[0]?.daysOverdue} />
            ) : (
                <>
                    <Segmented<Page>
                        label="Vistas del grupo"
                        value={page}
                        onChange={setPage}
                        options={[
                            { value: 'results', label: 'Resumen' },
                            { value: 'participation', label: 'Mi dinero' },
                            { value: 'projection', label: 'Mi cierre' },
                        ]}
                    />
                    <div key={page} className="tab-enter space-y-3.5">
                        {page === 'results' && (
                            results.data ? <GroupResultsCard data={results.data} />
                                : results.loading ? <div aria-hidden="true" className="skeleton h-60 rounded-[26px]" />
                                    : <Empty title="Sin resumen por ahora" text="No pudimos cargar los resultados del ciclo. Intenta más tarde." />
                        )}

                        {page === 'participation' && (
                            <>
                                <SavedCard goal={finance.goal} />
                                {!account && <HistoryButton groupId={group.id} />}
                                {capital.data?.books?.enabled ? (
                                    <MemberCapitalCard data={capital.data} readOnly={!!account} onRequestWithdrawal={capital.requestWithdrawal} onCancelWithdrawal={capital.cancelWithdrawal} />
                                ) : (
                                    <Empty title="Sin registro histórico" text="Este grupo no registra qué aportes financiaron cada operación." />
                                )}
                            </>
                        )}

                        {page === 'projection' && (
                            frozen && closeout ? <MemberCloseoutCard data={closeout} /> : (
                                <>
                                    <SavedCard goal={finance.goal} progress />
                                    {closing
                                        ? <MemberClosingCard data={closing} year={Number(group.cycle_year) || new Date().getFullYear()} hasAgasajo={finance.groupConfig?.agasajo?.enabled !== false} />
                                        : <Empty title="Aún no hay una estimación" text="Cuando se apruebe el cierre verás aquí el valor de tu entrega." />}
                                </>
                            )
                        )}
                    </div>
                </>
            )}
        </div>
    );
}

function Empty({ title, text }: { title: string; text: string }) {
    return (
        <Card tone="soft" className="text-center">
            <p className="font-display text-xl font-extrabold text-[#1E4D2B]">{title}</p>
            <p className="mt-1.5 text-sm text-[#4B5A50]">{text}</p>
        </Card>
    );
}

/** «Mi ahorro · cuotas y agasajo»: el número en Mi dinero y, con su barra, en Mi cierre. */
function SavedCard({ goal, progress = false }: { goal: SavingsGoal; progress?: boolean }) {
    return (
        <Card className="space-y-2">
            <Eyebrow>Mi ahorro · Cuotas y agasajo</Eyebrow>
            <div className="flex items-baseline justify-between gap-2 text-[#13251A]">
                <BigMoney value={goal.saved} className="text-[30px]" />
                {progress && goal.target > 0 && <span className="text-[15px] text-[#4B5A50]">de {fmtMoney2(goal.target)}</span>}
            </div>
            {progress && goal.target > 0 && (
                <span className="block h-2 overflow-hidden rounded-full bg-[#E4E1D6]" aria-hidden="true">
                    <span className="grow-in block h-full rounded-full bg-[#1E4D2B]" style={{ width: `${Math.max(0, Math.min(100, goal.pct))}%` }} />
                </span>
            )}
        </Card>
    );
}

function HistoryButton({ groupId }: { groupId: string }) {
    const [open, setOpen] = useState(false);
    return (
        <>
            <button type="button" onClick={() => setOpen(true)} className="press flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl text-base font-semibold text-[#1E4D2B]">
                <ListTree className="h-5 w-5" aria-hidden="true" /> Ver todos mis movimientos
            </button>
            {open && <MoneyHistorySheet groupId={groupId} onClose={() => setOpen(false)} />}
        </>
    );
}

/** Fila que abre una sección de la Ficha (reglas, integrantes), como en la app. */
function Section({ icon, title, open, onToggle, children }: { icon: React.ReactNode; title: string; open: boolean; onToggle: () => void; children: React.ReactNode }) {
    return (
        <Card className="!py-2 sm:!py-3">
            <button type="button" aria-expanded={open} onClick={onToggle} className="press flex min-h-12 w-full items-center gap-3 text-left">
                {icon}
                <span className="flex-1 text-base font-semibold text-[#13251A]">{title}</span>
                <ChevronDown className={`h-5 w-5 text-[#13251A] transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
            {open && <div className="animate-in fade-in pb-2 pt-1">{children}</div>}
        </Card>
    );
}

function GroupInfo({ group, config, overdueDays }: { group: GroupDetails; config: unknown; overdueDays?: number }) {
    const [section, setSection] = useState('');
    const [search, setSearch] = useState('');
    const rules = buildGroupRules(config, Number(group.failed_months_limit ?? 0));
    const query = normalize(search.trim());
    const members = group.members.filter((m) => normalize(formatMemberName(m)).includes(query));
    const toggle = (key: string) => setSection(section === key ? '' : key);
    return (
        <>
            {rules.length > 0 && (
                <div className="flex flex-wrap gap-2.5">
                    {rules.map((rule) => (
                        <button
                            key={rule.key}
                            type="button"
                            onClick={() => setSection('rules')}
                            className="press min-w-[calc(50%-0.625rem)] flex-1 basis-[46%] rounded-[18px] bg-white p-4 text-left shadow-[0_1px_0_rgba(19,37,26,0.06),0_8px_20px_-12px_rgba(19,37,26,0.25)]"
                        >
                            <span className="block text-[15px] text-[#4B5A50]">{rule.title}</span>
                            <span className="mt-1 block font-display text-[22px] font-extrabold text-[#1E4D2B]">{rule.badge}</span>
                        </button>
                    ))}
                </div>
            )}

            {rules.length > 0 && (
                <Section icon={<BookOpen className="h-[23px] w-[23px] text-[#1E4D2B]" aria-hidden="true" />} title="Reglas del grupo" open={section === 'rules'} onToggle={() => toggle('rules')}>
                    <GroupRules config={config} cycleYear={group.cycle_year} failedMonthsLimit={Number(group.failed_months_limit ?? 0)} bare />
                </Section>
            )}

            {/* Cómo crece la multa de una cuota con los días: lo que explica cada multa en Pagos. */}
            <FineCurveCard config={config} todayDays={overdueDays} />

            <Section icon={<Users className="h-[23px] w-[23px] text-[#1E4D2B]" aria-hidden="true" />} title={`Integrantes (${group.members.length})`} open={section === 'members'} onToggle={() => toggle('members')}>
                <label className="relative block">
                    <span className="sr-only">Buscar integrante</span>
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-[#4B5A50]" aria-hidden="true" />
                    <input
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="Buscar por nombre o apellido"
                        className="h-12 w-full rounded-[14px] bg-[#F6F5F0] pl-10 pr-3 text-base text-[#13251A] outline-none placeholder:text-[#7C877F] focus:ring-2 focus:ring-[#1E4D2B]/20"
                    />
                </label>
                {members.length === 0 && <p className="mt-3 text-[15px] text-[#4B5A50]">Sin coincidencias</p>}
                <ul className="mt-1 divide-y divide-[#EFEDE6]">
                    {members.map((m) => {
                        const color = avatarColor(m.first_name, m.last_name);
                        return (
                            <li key={m.id} className="flex items-center gap-3 py-3">
                                <span aria-hidden="true" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-extrabold" style={{ background: color, color: textOn(color) }}>{initials(m)}</span>
                                <div className="min-w-0 flex-1">
                                    <p className="text-base font-semibold capitalize text-[#13251A]">{formatMemberName(m).toLowerCase()}</p>
                                    <p className="text-xs text-[#4B5A50]">Desde el {DATE.format(new Date(m.created_at))}</p>
                                </div>
                                {(m.status === 'suspended' || m.status === 'settled' || m.is_active === false) && <MemberStatusBadge status={m.status} isActive={m.is_active} />}
                            </li>
                        );
                    })}
                </ul>
            </Section>
        </>
    );
}

/** En el celular, como la app; en la PC, el diseño de escritorio de siempre. */
export default function UserGroupMembersPage() {
    return <PhoneOrDesktop phone={<UserGroupMembersPagePhone />} desktop={<MembersPageDesktop />} />;
}
