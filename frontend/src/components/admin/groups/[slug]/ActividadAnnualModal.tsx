import type { GroupConfig, Member } from '@/app/admin/groups/[slug]/types';
import { toast } from 'sonner';
import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { PartyPopper, Plus, History as HistoryIcon } from 'lucide-react';
import { Fee } from '@/app/admin/groups/[slug]/types';
import ConceptModalShell from './annual/ConceptModalShell';
import AnnualMatrix from './annual/AnnualMatrix';
import CreateActivityModal from './CreateActivityModal';
import ActivityHistoryModal from './ActivityHistoryModal';
import ConfirmationModal from '@/components/ui/ConfirmationModal';
import { ActivityAssignment, ExtraActivity } from './annual/activityTypes';
import { useNow } from '@/context/TimeContext';

interface ActivityResponse {
    id: string;
    name: string;
    unit_label: string;
    term_months: number;
    payment_deadline_day: number;
    investment_cost: string;
    assignments?: { memberId: string; quantity: string; pricePerUnit: string }[];
    created_at: string;
    status: ExtraActivity['status'];
}

interface ActividadAnnualModalProps {
    cycleYear?: number;
    capitalBooks?: boolean;
    isOpen: boolean;
    onClose: () => void;
    groupId: string;
    slug: string;
    members: Member[];
    fees: Fee[];
    groupConfig: GroupConfig;
    currentTime: Date;
    getAvatarColor: (first: string, last: string) => string;
    onSelectMember: (memberId: string) => void;
    /** Refresca los datos del padre (fees) tras crear/editar/eliminar una actividad. */
    onDataChanged: () => void;
}

const ACTIVIDAD_TYPES = ['extra_activity'];

export default function ActividadAnnualModal({
    isOpen, onClose, groupId, members, fees, groupConfig, currentTime, cycleYear, capitalBooks, getAvatarColor, onSelectMember, onDataChanged,
}: ActividadAnnualModalProps) {
    const now = useNow();
    const [activityState, setActivityState] = useState<"loading" | "ready" | "error">("loading");
    const [activities, setActivities] = useState<ExtraActivity[]>([]);
    const [capitalDisponible, setCapitalDisponible] = useState<number | null>(null);
    const [capitalFailed, setCapitalFailed] = useState(false);
    const [showCreate, setShowCreate] = useState(false);
    const [showHistory, setShowHistory] = useState(false);
    const [editingActivity, setEditingActivity] = useState<ExtraActivity | null>(null);
    const [activityToDelete, setActivityToDelete] = useState<{ id: string; name: string } | null>(null);
    const [saving, setSaving] = useState(false);

    const currentMonthKey = useMemo(() => {
        const now = currentTime || new Date();
        return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    }, [currentTime]);

    const fetchCapital = useCallback(async () => {
        if (!groupId) return;
        setCapitalFailed(false);
        setCapitalDisponible(null);
        try {
            const url = capitalBooks ? `/api/admin/capital/group/${groupId}` : `/api/admin/charges/group/${groupId}/metrics/${currentMonthKey}`;
            const res = await fetch(url, { cache: 'no-store' });
            if (!res.ok) throw Error();
            const data = await res.json();
            const balance = capitalBooks ? data?.cash : data?.global?.physicalCash;
            if (typeof balance !== 'number' || !Number.isFinite(balance)) throw Error();
            setCapitalDisponible(Math.max(0, balance));
        } catch { setCapitalFailed(true); }
    }, [groupId, currentMonthKey, capitalBooks]);

    const fetchActivities = useCallback(async () => {
        if (!groupId) return;
        try {
            setActivityState("loading");
            const res = await fetch(`/api/admin/extra-activities/group/${groupId}`);
            if (res.ok) {
                const data: ActivityResponse[] = await res.json();
                setActivities(data.map((a) => ({
                    id: a.id,
                    name: a.name,
                    unitLabel: a.unit_label,
                    termMonths: a.term_months || 1,
                    paymentDeadlineDay: a.payment_deadline_day,
                    investmentCost: parseFloat(a.investment_cost) || 0,
                    assignments: (a.assignments || []).filter((x) => x.memberId).map((x) => ({
                        memberId: x.memberId,
                        quantity: parseFloat(x.quantity) || 0,
                        pricePerUnit: parseFloat(x.pricePerUnit) || 0,
                    })),
                    createdAt: new Date(a.created_at),
                    status: a.status || 'active',
                })));
                setActivityState("ready");
            } else setActivityState("error");
        } catch { setActivityState("error"); }
    }, [groupId]);

    // Solo carga data de gestión cuando el modal está abierto.
    useEffect(() => {
        if (isOpen) { fetchActivities(); fetchCapital(); }
    }, [isOpen, fetchActivities, fetchCapital]);

    const refreshAll = async () => {
        await fetchActivities();
        await fetchCapital();
        onDataChanged();
    };

    const handleCreateActivity = async (data: { name: string; unitLabel: string; termMonths: number; paymentDeadlineDay: number; investmentCost: number; assignments: ActivityAssignment[] }) => {
        setSaving(true);
        try {
            const res = await fetch('/api/admin/extra-activities', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ groupId, ...data, simulatedDate: now().toISOString() }),
            });
            if (res.ok) { await refreshAll(); setShowCreate(false); }
            else { const error = await res.json(); toast.error(error.error || error.message || 'No se pudo crear la actividad'); }
        } catch { toast.error('No se pudo confirmar la creación. Revisa el historial antes de repetirla.'); }
        finally { setSaving(false); }
    };

    const handleUpdateActivity = async (data: { name: string; unitLabel: string; termMonths: number; paymentDeadlineDay: number; investmentCost: number; assignments: ActivityAssignment[] }) => {
        if (!editingActivity) return;
        setSaving(true);
        try {
            const res = await fetch(`/api/admin/extra-activities/${editingActivity.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ groupId, ...data, simulatedDate: now().toISOString() }),
            });
            if (res.ok) { await refreshAll(); setEditingActivity(null); }
            else { const error = await res.json(); toast.error(error.error || error.message || 'No se pudo actualizar la actividad'); }
        } catch { toast.error('No se pudieron confirmar los cambios. Revisa el historial.'); }
        finally { setSaving(false); }
    };

    const handleDeleteActivity = async (activityId: string) => {
        try {
            const res = await fetch(`/api/admin/extra-activities/${activityId}`, { method: 'DELETE' });
            if (res.ok) { await refreshAll(); setActivityToDelete(null); }
        } catch (e) { console.error('Error deleting activity:', e); }
    };

    const actions = (
        <>
            <button
                onClick={() => setShowHistory(true)}
                className="flex items-center gap-2 bg-white text-slate-700 border border-slate-200 px-4 py-2 rounded-xl font-bold text-sm hover:bg-slate-50 transition-all active:scale-95"
            >
                <HistoryIcon className="w-4 h-4 text-slate-400" /> Historial
            </button>
            <button
                disabled={!groupConfig.extraActivity?.enabled || capitalDisponible === null}
                onClick={() => setShowCreate(true)}
                className="flex items-center gap-2 bg-slate-900 hover:bg-black text-white px-4 py-2 rounded-xl font-bold text-sm shadow-sm transition-all active:scale-95"
            >
                <Plus className="w-4 h-4" /> Crear actividad
            </button>
        </>
    );

    return (
        <>
            <ConceptModalShell
                isOpen={isOpen}
                onClose={onClose}
                title="Actividades del grupo"
                subtitle="Ventas, rifas y cobros por socio"
                icon={<PartyPopper className="w-6 h-6" />}
                actions={actions}
            >
                {capitalFailed && <button type="button" className="mb-3 min-h-12 w-full rounded-xl bg-amber-50 p-3 text-sm font-semibold text-amber-900" onClick={() => void fetchCapital()}>No se pudo consultar el capital. Reintentar</button>}
                {activityState === "error" && <button className="min-h-11 text-sm font-semibold text-[#9B2C2C]" onClick={() => void fetchActivities()}>No se pudo cargar el historial. Reintentar</button>}
                {activityState === "loading" && !activities.length ? <p role="status">Consultando actividades…</p> :
                    activityState === "ready" && !fees.some(fee => ACTIVIDAD_TYPES.includes(fee.type)) && activities.length === 0 ?
                    <div className="rounded-2xl bg-[#F6F5F0] px-5 py-8 text-center text-[#344C3A]">
                        <PartyPopper className="mx-auto mb-3 text-[#1E4D2B]" />
                        <p className="font-bold">Sin cobros de actividades</p>
                        <p className="mt-1 text-sm">Crea una actividad para asignar cantidades y precios a cada socio.</p>
                    </div> : <AnnualMatrix
                    cycleYear={cycleYear}
                    members={members}
                    fees={fees}
                    chargeTypes={ACTIVIDAD_TYPES}
                    conceptLabel="Actividad Extra"
                    groupConfig={groupConfig}
                    currentTime={currentTime}
                    getAvatarColor={getAvatarColor}
                    onSelectMember={onSelectMember}
                />}
            </ConceptModalShell>

            {(showCreate || editingActivity) && (
                <CreateActivityModal
                    members={members}
                    currentTime={currentTime}
                    cycleYear={cycleYear}
                    capitalDisponible={capitalDisponible ?? 0}
                    getAvatarColor={getAvatarColor}
                    onClose={() => { setShowCreate(false); setEditingActivity(null); }}
                    onCreate={editingActivity ? handleUpdateActivity : handleCreateActivity}
                    saving={saving}
                    editingActivity={editingActivity}
                    groupId={groupId}
                />
            )}

            <ActivityHistoryModal
                isOpen={showHistory}
                onClose={() => setShowHistory(false)}
                activities={activities}
                onEdit={(activity) => setEditingActivity(activity)}
                onDelete={(target) => setActivityToDelete(target)}
            />

            {activityToDelete && (
                <ConfirmationModal
                    isOpen={true}
                    onClose={() => setActivityToDelete(null)}
                    onConfirm={() => handleDeleteActivity(activityToDelete.id)}
                    title="Archivar actividad"
                    message={`¿Archivar "${activityToDelete.name}"? Sus cargos, pagos e historial se conservarán.`}
                    confirmText="Archivar"
                    cancelText="Cancelar"
                    type="danger"
                />
            )}
        </>
    );
}
