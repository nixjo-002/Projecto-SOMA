"use client";

import { lazyComponent } from '@/components/ui/lazyComponent';
import { usePhoneView } from '@/components/user/PhoneOrDesktop';

// El ingreso de la PC se descarga solo en la PC (presupuesto de JavaScript de /login), y se pide
// apenas se evalúa la página.
const LoginDesktop = lazyComponent(() => import('@/components/user/classic/LoginPage'));
if (typeof window !== 'undefined' && window.matchMedia?.('(min-width: 1024px)').matches) LoginDesktop.preload().catch(() => {});
import React, { useState, useEffect } from 'react';
import { ArrowRight, AlertCircle, Loader2, Eye, EyeOff, KeyRound, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { storedUserFrom } from '@/lib/loginResponse';
import { claimCopies } from '@/lib/savedCopy';
import { CreatePasswordForm } from '@/components/auth/CreatePasswordForm';

/** Textura de puntos dorados de la marca (como `DotTexture` de capital/visuals, que aquí no se
 *  importa: arrastra el cálculo de las bolsas de capital al JavaScript del ingreso). */
function Dots() {
    return (
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" style={{ opacity: 0.55 }}>
            <defs><pattern id="login-dots" width="14" height="14" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.3" fill="#C9A24A" /></pattern></defs>
            <rect width="100%" height="100%" fill="url(#login-dots)" />
        </svg>
    );
}

const SESSION_END_MESSAGES: Record<string, string> = {
    timeout: 'Tu sesión se cerró por inactividad. Vuelve a ingresar.',
    replaced: 'Tu sesión se cerró porque se inició sesión en otro dispositivo.',
    expired: 'Tu sesión expiró. Vuelve a ingresar para continuar.',
    session: 'Tu sesión no es válida. Vuelve a ingresar.',
    invalid: 'Tu sesión no es válida. Vuelve a ingresar.',
};

// La página se genera completa en el build y se pinta sin esperar al JavaScript. Antes leía
// la URL con useSearchParams dentro de <Suspense fallback={null}>: eso deja el HTML estático
// vacío y en un celular lento el formulario aparecía recién al hidratar (~1 s más tarde).
// Los parámetros (`cedula`, `reason`) se leen al montar.
function LoginPhone() {
    const router = useRouter();
    const [formData, setFormData] = useState({ identifier: '', password: '' });
    const [error, setError] = useState('');

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        // Al volver de /activar la cédula llega prellenada.
        const cedula = (params.get('cedula') || '').replace(/\D/g, '').slice(0, 10);
        if (cedula) setFormData((current) => (current.identifier ? current : { ...current, identifier: cedula }));
        const reason = params.get('reason');
        if (reason && SESSION_END_MESSAGES[reason]) {
            setError(SESSION_END_MESSAGES[reason]);
        }
    }, []);
    const [loading, setLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    // Entró con la contraseña provisional (su cédula): crea la suya aquí mismo, sin códigos.
    const [mustCreate, setMustCreate] = useState(false);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        await signIn(formData);
    };

    const signIn = async (credentials: { identifier: string; password: string }) => {
        setError('');
        setLoading(true);

        try {
            const res = await fetch('/api/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(credentials)
            });

            const data = await res.json();

            if (data.success) {
                // Save user info for dashboard usage
                const stored = storedUserFrom(data.user);
                // Otra cuenta en este navegador: las copias guardadas de la anterior se borran.
                claimCopies(stored?.id ?? null);
                if (stored) localStorage.setItem('soma_user', JSON.stringify(stored));
                else localStorage.removeItem('soma_user');

                if (data.role === 'admin') {
                    router.push('/admin');
                } else {
                    router.push('/dashboard');
                }
            } else if (data.code === 'ACTIVATION_REQUIRED') {
                // Entró con la contraseña provisional (su cédula): crea la suya antes de seguir.
                setMustCreate(true);
            } else {
                setError(data.message || 'Error al iniciar sesión');
            }
        } catch {
            setError('Error de conexión con el servidor');
        } finally {
            setLoading(false);
        }
    };

    return (
        // Igual que el ingreso de la app (mobile/src/components/access/kit.tsx): encabezado verde
        // con el logo y una tarjeta blanca que lo monta. Una sola columna también en computadora.
        <div className="min-h-dvh bg-[#F6F5F0] pb-6 font-sans text-[#13251A]">
            <header className="relative overflow-hidden rounded-b-[34px] bg-[#1E4D2B] px-7 pb-16 pt-[calc(2.25rem+env(safe-area-inset-top))] text-center">
                <span className="absolute left-2 top-10 h-16 w-24"><Dots /></span>
                <span className="absolute right-2 top-10 h-16 w-24"><Dots /></span>
                <Link href="/" aria-label="SOMA, ir a la página principal" className="relative inline-block">
                    <span role="img" aria-label="SOMA" className="mx-auto block h-[69px] w-[220px] bg-[url(/brand/soma-logo-oscuro.svg)] bg-contain bg-center bg-no-repeat" />
                </Link>
                <p className="relative mt-1 text-base text-[#E9D9AE]">Tus finanzas y las de tu grupo.</p>
            </header>

            <main className="relative mx-auto -mt-[38px] w-[92%] max-w-[480px] rounded-[26px] bg-white p-[22px] shadow-[0_10px_18px_-4px_rgba(19,37,26,0.18)]">
                <h1 className="font-display text-[26px] font-extrabold leading-tight tracking-tight">{mustCreate ? 'Crea tu contraseña' : 'Entra a SOMA'}</h1>
                <p className="mt-1.5 text-[15px] leading-snug text-[#4B5A50]">{mustCreate
                    ? 'Entraste con tu cédula. Por seguridad, elige ahora una contraseña que solo tú sepas.'
                    : 'Con tu cédula y tu contraseña.'}</p>

                {mustCreate ? (
                    <div className="mt-5">
                        <CreatePasswordForm
                            cedula={formData.identifier}
                            currentPassword={formData.password}
                            onDone={async (_cedula, newPassword) => {
                                const next = { identifier: formData.identifier, password: newPassword };
                                setFormData(next);
                                setMustCreate(false);
                                await signIn(next);
                            }}
                        />
                    </div>
                ) : (
                    <form onSubmit={handleSubmit} className="mt-5 space-y-4">
                        <label className="block">
                            <span className="mb-2 block text-[15px] font-bold">Cédula</span>
                            <input
                                type="text"
                                inputMode="text"
                                autoComplete="username"
                                required
                                value={formData.identifier}
                                onChange={(e) => {
                                    // Cédula (dígitos) o usuario de administración: solo letras y
                                    // números. Antes solo aceptaba dígitos o un prefijo del usuario
                                    // del admin, que quedaba escrito en el código del navegador.
                                    setFormData({ ...formData, identifier: e.target.value.replace(/[^A-Za-z0-9]/g, '') });
                                }}
                                className="h-[52px] w-full rounded-2xl border border-[#E4E1D6] bg-[#F6F5F0] px-4 text-base outline-none transition placeholder:text-[#7C877F] focus:border-[#1E4D2B] focus:bg-white focus:ring-2 focus:ring-[#1E4D2B]/15"
                                placeholder="Tu número de cédula"
                            />
                        </label>

                        <label className="block">
                            <span className="mb-2 block text-[15px] font-bold">Contraseña</span>
                            <span className="relative block">
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete="current-password"
                                    required
                                    value={formData.password}
                                    onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                                    className="h-[52px] w-full rounded-2xl border border-[#E4E1D6] bg-[#F6F5F0] pl-4 pr-14 text-base outline-none transition placeholder:text-[#7C877F] focus:border-[#1E4D2B] focus:bg-white focus:ring-2 focus:ring-[#1E4D2B]/15"
                                    placeholder="Tu contraseña"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                                    className="absolute right-1 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-[#4B5A50] hover:text-[#13251A]"
                                >
                                    {showPassword ? <EyeOff className="h-[22px] w-[22px]" /> : <Eye className="h-[22px] w-[22px]" />}
                                </button>
                            </span>
                        </label>

                        {error && (
                            <p role="alert" className="animate-in fade-in flex items-start gap-2 rounded-[14px] bg-[#FBEAE6] p-3 text-sm leading-5 text-[#8E2A1A]">
                                <AlertCircle className="mt-px h-[18px] w-[18px] shrink-0 fill-[#B4321F] text-white" aria-hidden="true" />
                                {error}
                            </p>
                        )}

                        <button
                            type="submit"
                            disabled={loading}
                            className="press mt-2 flex min-h-[54px] w-full items-center justify-center gap-2.5 rounded-[18px] bg-[#1E4D2B] px-4 font-display text-lg font-extrabold text-[#F6F5F0] transition disabled:opacity-60"
                        >
                            {loading ? <Loader2 className="h-6 w-6 animate-spin" aria-label="Entrando" /> : (
                                <>Entrar <ArrowRight className="h-5 w-5 text-[#C9A24A]" aria-hidden="true" /></>
                            )}
                        </button>
                    </form>
                )}

                <p className="mt-4 text-center text-[15px] leading-snug text-[#4B5A50]">
                    ¿Primera vez en SOMA? Usa tu <b className="text-[#1E4D2B]">cédula</b> como usuario y como contraseña.
                </p>
                <Link
                    href={`/recuperar${/^\d{10}$/.test(formData.identifier) ? `?cedula=${formData.identifier}` : ''}`}
                    className="mt-2 flex min-h-11 items-center justify-center gap-1.5 text-[15px] font-bold text-[#1E4D2B]"
                >
                    <KeyRound className="h-[18px] w-[18px]" aria-hidden="true" /> ¿Olvidaste tu contraseña?
                </Link>
                <Link href="/registro" className="flex min-h-11 items-center justify-center gap-1.5 text-[15px] font-bold text-[#1E4D2B]">
                    <UserPlus className="h-[18px] w-[18px]" aria-hidden="true" /> Crear una cuenta
                </Link>
            </main>

            <footer className="mt-4 flex flex-col items-center gap-1 text-[13px] text-[#4B5A50]">
                <Link href="/descargar" className="flex min-h-11 items-center px-3 font-semibold">Instalar SOMA en tu celular</Link>
                <Link href="/" className="flex min-h-11 items-center px-3">Conoce SOMA</Link>
            </footer>
        </div>
    );
}

/**
 * En el celular, como la app; en la PC, el ingreso de escritorio de siempre. El HTML estático
 * trae la versión del celular (un celular lento la pinta sin esperar al JavaScript); la de la PC
 * llega a pedido.
 */
export default function LoginPage() {
    const phone = usePhoneView();
    return (
        <>
            <div className="lg:hidden"><LoginPhone /></div>
            {phone === false && <div className="hidden lg:block"><LoginDesktop /></div>}
        </>
    );
}
