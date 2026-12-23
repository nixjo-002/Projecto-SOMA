'use client';

import { motion } from 'framer-motion';
import { IconChat, IconGoal, IconReceipt } from './SomaIcons';

// Misma forma que la vasija del panel del socio (components/capital/visuals.tsx).
const JAR_PATH = 'M52 36h56v14c0 6 4 10 10 14c22 14 34 38 34 66c0 40-32 62-72 62s-72-22-72-62c0-28 12-52 34-66c6-4 10-8 10-14z';

// Un grupo de ejemplo: quién ya pagó la cuota de este mes.
const MEMBERS = [
    { initials: 'AM', paid: true, color: '#2E7D4F' },
    { initials: 'LC', paid: true, color: '#2F5FA8' },
    { initials: 'RP', paid: true, color: '#9A6FC0' },
    { initials: 'JV', paid: true, color: '#A3466E' },
    { initials: 'MT', paid: true, color: '#0F8FA6' },
    { initials: 'DS', paid: false, color: '#B8892B' },
    { initials: 'GQ', paid: true, color: '#C2412D' },
    { initials: 'PN', paid: false, color: '#2E7D4F' },
];

const card = 'rounded-2xl bg-white text-[#143c2b] shadow-[0_18px_40px_-18px_rgba(7,40,25,0.55)] ring-1 ring-black/5';

function enter(delay: number) {
    return {
        initial: { opacity: 0, y: 14 },
        animate: { opacity: 1, y: 0 },
        transition: { delay, duration: 0.5, ease: [0.22, 1, 0.36, 1] as const },
    };
}

function GroupJar() {
    const top = 92; // nivel del ahorro dentro de la vasija (de 50 a 192)
    return (
        <svg viewBox="0 0 160 200" className="h-36 w-auto shrink-0 sm:h-44" aria-hidden="true">
            <defs><clipPath id="hero-jar"><path d={JAR_PATH} /></clipPath></defs>
            <g clipPath="url(#hero-jar)">
                <rect x="0" y="36" width="160" height="160" fill="#16402A" />
                <g className="jar-fill" style={{ transformOrigin: '80px 192px' }}>
                    <rect x="0" y={top} width="160" height={200 - top} fill="#5DBB85" />
                    <rect x="0" y={top} width="160" height="26" fill="#C9A24A" />
                    <path d={`M0 ${top} Q40 ${top - 7} 80 ${top} T160 ${top} V${top + 6} H0Z`} fill="#F6F5F0" opacity="0.3" />
                </g>
            </g>
            <path d={JAR_PATH} fill="none" stroke="#F6F5F0" strokeWidth="4" />
            <rect x="46" y="27" width="68" height="11" rx="5.5" fill="#F6F5F0" />
            <circle className="hero-coin" cx="80" cy="12" r="10" fill="#C9A24A" stroke="#F6F5F0" strokeWidth="2.5" />
        </svg>
    );
}

/**
 * Lado visual del hero: un grupo de ahorro funcionando. La vasija con lo ahorrado entre
 * todos, quién ya pagó este mes, y lo que SOMA hace por el grupo (recordar por WhatsApp,
 * registrar el comprobante) más una meta personal. En el celular las tarjetas van en
 * columna debajo de la vasija; en pantallas grandes flotan alrededor.
 */
export function HeroShowcase() {
    const paid = MEMBERS.filter((m) => m.paid).length;
    return (
        <div className="relative mx-auto w-full max-w-xl lg:py-10">
            <div className="relative rounded-[2rem] bg-[#1E4D2B] p-5 text-[#F6F5F0] shadow-2xl shadow-green-950/25 sm:p-7 lg:min-h-[31rem] lg:pt-9">
                {/* Fondo recortado aparte: las tarjetas que flotan en escritorio salen del panel. */}
                <div aria-hidden="true" className="absolute inset-0 overflow-hidden rounded-[2rem]">
                    <div className="absolute inset-0 opacity-[0.18] [background-image:radial-gradient(#C9A24A_1.2px,transparent_1.2px)] [background-size:18px_18px]" />
                    <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-[#2c6b3f] opacity-60 blur-2xl" />
                </div>

                <div className="relative">
                    <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#C9A24A]">Ejemplo · Caja de ahorro El Roble</p>
                    <div className="mt-4 flex items-end gap-4 sm:gap-6">
                        <GroupJar />
                        <div className="min-w-0 pb-2">
                            <p className="font-display text-[2.6rem] font-extrabold leading-none tracking-tight sm:text-5xl">
                                $4.820<span className="text-2xl text-[#CFE0D2]">,00</span>
                            </p>
                            <p className="mt-2 text-sm text-[#CFE0D2]">ahorrados entre los 8 socios</p>
                            <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#F3E6C4]">
                                <span className="h-2 w-2 rounded-full bg-[#C9A24A]" /> Cuota del mes: {paid} de {MEMBERS.length} ya pagaron
                            </p>
                        </div>
                    </div>

                    <ul className="mt-5 flex flex-wrap gap-1.5 sm:gap-2" aria-label="Socios del grupo de ejemplo">
                        {MEMBERS.map((m, i) => (
                            <motion.li key={m.initials} {...enter(0.15 + i * 0.04)}
                                className="relative grid h-8 w-8 place-items-center rounded-full text-[11px] font-bold text-white ring-2 ring-[#1E4D2B] sm:h-10 sm:w-10 sm:text-xs"
                                style={{ backgroundColor: m.color }}>
                                {m.initials}
                                <span className={`absolute -bottom-1 -right-1 grid h-4.5 w-4.5 place-items-center rounded-full ring-2 ring-[#1E4D2B] ${m.paid ? 'bg-[#C9A24A]' : 'bg-white/25'}`}>
                                    {m.paid
                                        ? <svg viewBox="0 0 12 12" className="h-2.5 w-2.5" aria-hidden="true"><path d="m2.5 6.2 2.2 2.2 4.8-5" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
                                        : <span className="h-1.5 w-1.5 rounded-full bg-white" />}
                                </span>
                                <span className="sr-only">{m.paid ? 'ya pagó' : 'aún no paga'}</span>
                            </motion.li>
                        ))}
                    </ul>
                </div>

                {/* Lo que SOMA hace: en el celular, en columna; en escritorio, flotando. */}
                <div className="relative mt-6 grid gap-3 lg:contents">
                    <motion.div {...enter(0.35)} className={`${card} hero-float p-3.5 lg:absolute lg:-right-5 lg:-top-8 lg:w-64`}>
                        <p className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wide text-[#2E7D4F]">
                            <IconChat size={16} /> WhatsApp · SOMA
                        </p>
                        <p className="mt-2 rounded-xl rounded-tl-sm bg-[#E9F6EC] px-3 py-2 text-sm leading-snug">
                            Hola, Diana. Tu cuota de <b>$20,00</b> vence este viernes.
                        </p>
                    </motion.div>

                    <motion.div {...enter(0.5)} className={`${card} hero-float-slow flex items-center gap-3 p-3.5 lg:absolute lg:-left-8 lg:bottom-12 lg:w-72`}>
                        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#FBF7EC] text-[#1E4D2B]"><IconReceipt size={26} /></span>
                        <div className="min-w-0 flex-1">
                            <p className="text-xs text-slate-500">Comprobante de Luis</p>
                            <p className="font-display text-base font-bold">Pago registrado</p>
                        </div>
                        <p className="font-display text-base font-extrabold text-[#2E7D4F]">$20,00</p>
                    </motion.div>

                    <motion.div {...enter(0.65)} className={`${card} p-3.5 lg:absolute lg:-right-6 lg:-bottom-7 lg:w-56`}>
                        <div className="flex items-center gap-2.5">
                            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-[#E9F6EC] text-[#1E4D2B]"><IconGoal size={22} /></span>
                            <div className="min-w-0">
                                <p className="text-xs text-slate-500">Mis finanzas · Meta</p>
                                <p className="text-sm font-bold">Viaje familiar</p>
                            </div>
                        </div>
                        <div className="mt-2.5 h-2 rounded-full bg-[#E9F6EC]">
                            <div className="grow-in h-full w-3/4 rounded-full bg-[#C9A24A]" />
                        </div>
                        <p className="mt-1.5 text-xs text-slate-500"><b className="text-[#143c2b]">$450</b> de $600</p>
                    </motion.div>
                </div>
            </div>
        </div>
    );
}
