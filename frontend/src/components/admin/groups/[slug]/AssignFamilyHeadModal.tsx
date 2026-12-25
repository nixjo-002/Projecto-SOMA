import { GroupAvatar } from '@/components/user/profile/MemberAvatar';
import React, { useState, useMemo } from 'react';
import { Member } from '@/app/admin/groups/[slug]/types';
import { X, Search, UserCheck, Users, UserPlus, ArrowRight, Trash2 } from 'lucide-react';
import ConfirmationModal from '@/components/ui/ConfirmationModal';
import { formatMemberName } from '@/lib/memberName';

interface FamilyManagerModalProps {
    isOpen: boolean;
    onClose: () => void;
    currentMember: Member | null;
    allMembers: Member[];
    onUpdateRelationship: (childId: string, parentId: string | null) => Promise<any>;
}

export default function FamilyManagerModal({
    isOpen,
    onClose,
    currentMember,
    allMembers,
    onUpdateRelationship
}: FamilyManagerModalProps) {
    const [isAddingDependent, setIsAddingDependent] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);

    // Confirmation Modal State
    const [dependentToUnlink, setDependentToUnlink] = useState<string | null>(null);
    const [showUnlinkConfirm, setShowUnlinkConfirm] = useState(false);

    if (!isOpen || !currentMember) return null;

    // Derived Data
    const head = currentMember.family_head_id
        ? allMembers.find(m => m.id === currentMember.family_head_id)
        : null;

    const dependents = allMembers.filter(m => m.family_head_id === currentMember.id);

    // Candidates for Head: Anyone who is NOT the current member and NOT one of their dependents (to avoid cycles)
    // Also excluding self.
    const potentialHeads = allMembers.filter(m =>
        m.id !== currentMember.id &&
        m.family_head_id !== currentMember.id && // Cannot be head if they are already my dependent
        m.is_active
    );

    // Candidates for Dependents: Anyone who is NOT the current member, NOT their current head, and NOT an existing dependent
    const potentialDependents = allMembers.filter(m =>
        m.id !== currentMember.id &&
        m.id !== head?.id &&
        m.family_head_id !== currentMember.id && // Not already my dependent
        !m.family_head_id // Only free agents? Or can we steal dependents? Let's say only those without head for now, or allow stealing.
    );

    const filteredCandidates = (isAddingDependent ? potentialDependents : potentialHeads).filter(m => {
        const fullName = `${m.first_name} ${m.last_name} ${m.cedula}`.toLowerCase();
        return fullName.includes(searchQuery.toLowerCase());
    });

    const handleSetHead = async (newHeadId: string | null) => {
        setIsProcessing(true);
        try {
            await onUpdateRelationship(currentMember.id, newHeadId);
            setIsAddingDependent(false);
        } finally {
            setIsProcessing(false);
        }
    };

    const handleAddDependent = async (dependentId: string) => {
        setIsProcessing(true);
        try {
            await onUpdateRelationship(dependentId, currentMember.id);
            // Don't close modal, maybe user wants to add more
            setSearchQuery('');
        } finally {
            setIsProcessing(false);
        }
    };

    const handleRemoveDependent = (dependentId: string) => {
        setDependentToUnlink(dependentId);
        setShowUnlinkConfirm(true);
    };

    const confirmUnlinkDependent = async () => {
        if (!dependentToUnlink) return;
        setIsProcessing(true);
        try {
            await onUpdateRelationship(dependentToUnlink, null);
        } finally {
            setIsProcessing(false);
            setShowUnlinkConfirm(false);
            setDependentToUnlink(null);
        }
    };

    return (
        <div className="soma-sheet fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 backdrop-blur-sm p-4">
            <div className="bg-white rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden animate-in fade-in zoom-in-95 duration-200 flex flex-col max-h-[90vh]">

                {/* Header */}
                <div className="p-5 border-b border-slate-100 flex justify-between items-center bg-slate-50/50 shrink-0">
                    <div className="flex items-center gap-3">
                        <GroupAvatar member={currentMember} size={48} />
                        <div>
                            <h3 className="text-xl font-black text-slate-900 tracking-tighter">Familia de {currentMember.first_name.toLowerCase().replace(/\b\w/g, s => s.toUpperCase())}</h3>

                        </div>
                    </div>
                    <button onClick={onClose} className="text-slate-400 hover:text-slate-600 transition-colors p-1.5 rounded-full hover:bg-slate-100">
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-5 space-y-6">

                    {/* Section 1: Representante / Head */}
                    <div className="space-y-2">
                        <h4 className="font-black uppercase tracking-widest text-[10px] text-slate-400 flex items-center gap-2">
                            <Users className="w-3.5 h-3.5" />
                            Cabeza de Familia
                        </h4>

                        <div className="bg-slate-50 rounded-xl p-3 border border-slate-200">
                            {head ? (
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-3">
                                        <GroupAvatar member={head} size={40} />
                                        <div>
                                            <div className="font-bold text-slate-800 text-sm">{formatMemberName(head)}</div>
                                            <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Representante</div>
                                        </div>
                                    </div>
                                    <button
                                        onClick={() => handleSetHead(null)}
                                        disabled={isProcessing}
                                        className="bg-white border border-slate-200 text-slate-600 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all hover:bg-slate-50 hover:border-slate-300 active:scale-95 shadow-sm"
                                    >
                                        Independizar
                                    </button>
                                </div>
                            ) : (
                                <>
                                    {!isAddingDependent && searchQuery !== '' ? (
                                        <div className="space-y-3">
                                            <div className="flex items-center justify-between">
                                                <span className="text-xs font-medium text-slate-500">Buscar nuevo representante:</span>
                                                <button onClick={() => setSearchQuery('')} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
                                            </div>
                                            <input
                                                type="text"
                                                autoFocus
                                                placeholder="Ej: Juan Perez"
                                                className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-4 outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 transition-all text-sm font-bold text-slate-900"
                                                value={searchQuery === ' ' ? '' : searchQuery}
                                                onChange={(e) => setSearchQuery(e.target.value)}
                                            />
                                            <div className="max-h-40 overflow-y-auto space-y-1">
                                                {filteredCandidates.map(c => (
                                                    <button key={c.id} onClick={() => handleSetHead(c.id)} className="w-full flex items-center gap-2 p-2 hover:bg-white rounded-lg transition-colors text-left text-sm group">
                                                        <GroupAvatar member={c} size={24} />
                                                        <span className="truncate flex-1 font-medium text-slate-700">{formatMemberName(c)}</span>
                                                    </button>
                                                ))}
                                                {filteredCandidates.length === 0 && <div className="text-xs text-center text-slate-400 py-2">Sin resultados</div>}
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="flex items-center justify-between">
                                            <div className="flex items-center gap-2">
                                                <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center">
                                                    <UserCheck className="w-4 h-4" />
                                                </div>
                                                <div>
                                                    <div className="text-xs font-bold text-slate-700">Usuario Independiente</div>
                                                    <div className="text-[10px] text-slate-500">Es su propia cabeza de familia.</div>
                                                </div>
                                            </div>
                                            <button
                                                onClick={() => { setIsAddingDependent(false); setSearchQuery(' '); }}
                                                className="text-slate-400 hover:text-emerald-600 px-2 py-1.5 rounded-lg text-[10px] font-medium transition-colors hover:bg-slate-100"
                                            >
                                                Asignar a otro...
                                            </button>
                                        </div>
                                    )}
                                </>
                            )}
                        </div>
                    </div>

                    {/* Section 2: Dependents */}
                    <div className="space-y-2">
                        <div className="flex items-center justify-between">
                            <h4 className="font-black uppercase tracking-widest text-[10px] text-slate-400 flex items-center gap-2">
                                <UserPlus className="w-3.5 h-3.5" />
                                Familiares Dependientes
                            </h4>
                            <span className="bg-slate-100 text-slate-600 px-3 py-1 rounded-xl text-[10px] font-black uppercase tracking-widest shadow-sm">
                                {dependents.length}
                            </span>
                        </div>

                        <div className="space-y-2">
                            {dependents.map(dep => (
                                <div key={dep.id} className="flex items-center justify-between p-2.5 rounded-xl border border-slate-150 hover:border-slate-300 transition-colors group">
                                    <div className="flex items-center gap-3">
                                        <GroupAvatar member={dep} size={36} />
                                        <div>
                                            <div className="font-bold text-slate-700 text-sm">{formatMemberName(dep)}</div>

                                        </div>
                                    </div>
                                    <button
                                        onClick={() => handleRemoveDependent(dep.id)}
                                        disabled={isProcessing}
                                        className="text-slate-300 hover:text-red-500 p-1.5 rounded-lg transition-colors"
                                        title="Desvincular"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            ))}

                            {isAddingDependent ? (
                                <div className="bg-slate-50 rounded-xl p-3 border border-slate-200 space-y-3 animate-in fade-in zoom-in-95 duration-200">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-medium text-slate-500">Añadir dependiente:</span>
                                        <button onClick={() => { setIsAddingDependent(false); setSearchQuery(''); }} className="text-slate-400 hover:text-slate-600"><X className="w-4 h-4" /></button>
                                    </div>
                                    <input
                                        type="text"
                                        autoFocus
                                        placeholder="Buscar familiar..."
                                        className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-5 py-4 outline-none focus:ring-4 focus:ring-emerald-500/10 focus:border-emerald-500 transition-all text-sm font-bold text-slate-900"
                                        value={searchQuery === ' ' ? '' : searchQuery} // Handle the ' ' sentinel value
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                    />
                                    <div className="max-h-40 overflow-y-auto space-y-1">
                                        {filteredCandidates.map(c => (
                                            <button key={c.id} onClick={() => handleAddDependent(c.id)} className="w-full flex items-center gap-2 p-2 hover:bg-white rounded-lg transition-colors text-left text-sm group">
                                                <GroupAvatar member={c} size={24} />
                                                <span className="truncate flex-1 font-medium text-slate-700">{formatMemberName(c)}</span>
                                                <UserPlus className="w-3.5 h-3.5 text-slate-300 group-hover:text-emerald-500" />
                                            </button>
                                        ))}
                                        {filteredCandidates.length === 0 && <div className="text-xs text-center text-slate-400 py-2">Sin resultados</div>}
                                    </div>
                                </div>
                            ) : (
                                <button
                                    onClick={() => { setIsAddingDependent(true); setSearchQuery(''); }}
                                    className="w-full py-4 rounded-2xl border-2 border-dashed border-slate-200 text-slate-400 hover:border-emerald-500 hover:text-emerald-500 font-black uppercase tracking-widest text-[10px] transition-all flex items-center justify-center gap-2 hover:bg-emerald-50/50"
                                >
                                    <UserPlus className="w-3.5 h-3.5" />
                                    Añadir Familiar
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                <ConfirmationModal
                    isOpen={showUnlinkConfirm}
                    onClose={() => setShowUnlinkConfirm(false)}
                    onConfirm={confirmUnlinkDependent}
                    title="Desvincular Familiar"
                    message="¿Estás seguro de que deseas desvincular a este familiar? Dejará de aparecer bajo tu responsabilidad."
                    type="danger"
                    confirmText="Desvincular"
                    loading={isProcessing}
                />
            </div>
        </div>
    );
}
