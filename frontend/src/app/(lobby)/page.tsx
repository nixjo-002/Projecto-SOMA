"use client";

import Image from 'next/image';
import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { ArrowRight, Menu, X, MessageCircle, LogIn } from 'lucide-react';
import { FeatureCard } from '@/components/lobby/FeatureCard';
import { HeroShowcase } from '@/components/lobby/HeroShowcase';
import {
  IconGoal, IconJar, IconLoan, IconMembers, IconPhone, IconPlan, IconReceipt, IconReminder, IconShare, IconShield, IconWallet,
} from '@/components/lobby/SomaIcons';

import { LegalModal } from '@/components/lobby/LegalModal';

// Lo que SOMA hace, dicho para quien nunca ha estado en un grupo de ahorro.
const HERO_POINTS = [
  { Icon: IconReminder, title: 'Recuerda por WhatsApp', text: 'Avisa a cada socio antes de que venza su cuota.' },
  { Icon: IconReceipt, title: 'Registra los pagos', text: 'El socio envía la foto del comprobante y queda anotado.' },
  { Icon: IconMembers, title: 'Cuentas claras', text: 'Cada socio ve su ahorro, sus cuotas y lo que le falta.' },
  { Icon: IconWallet, title: 'Tus finanzas', text: 'Ingresos, gastos y metas de tu propio dinero.' },
];

const GROUP_FEATURES = [
  { Icon: IconJar, title: 'Cuotas y aportes', text: 'Crea los valores del año y mira, mes a mes, quién ya pagó y quién no.' },
  { Icon: IconReminder, title: 'Recordatorios automáticos', text: 'Cada socio recibe por WhatsApp lo que debe y cuándo vence, sin que nadie tenga que escribirle.' },
  { Icon: IconReceipt, title: 'Comprobantes por WhatsApp', text: 'El socio envía la foto de su transferencia; SOMA la lee, la registra y le confirma.' },
  { Icon: IconLoan, title: 'Préstamos entre socios', text: 'Anota cada préstamo que el grupo acuerda, con su calendario de cuotas.' },
  { Icon: IconMembers, title: 'Panel para cada socio', text: 'Cada uno entra desde su celular y ve su ahorro, sus pagos y sus préstamos.' },
  { Icon: IconShare, title: 'Cierre del año', text: 'Calcula cuánto le toca a cada socio al final del ciclo y deja registro de cada entrega.' },
];

const PERSONAL_FEATURES = [
  { Icon: IconWallet, title: 'Ingresos y gastos', text: 'Registra lo que recibes y lo que gastas, y mira cuánto tienes disponible.' },
  { Icon: IconGoal, title: 'Metas de ahorro', text: 'Define cuánto necesitas para cada meta y sigue cuánto llevas apartado.' },
  { Icon: IconPlan, title: 'Planificación', text: 'Organiza tus próximos pagos y lleva la cuenta de lo que te deben.' },
];

export default function SomaLanding() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // State for Legal Modals
  const [legalModal, setLegalModal] = useState<{ open: boolean; type: 'privacy' | 'terms' | null }>({
    open: false,
    type: null
  });

  const openLegal = (type: 'privacy' | 'terms') => setLegalModal({ open: true, type });
  const closeLegal = () => setLegalModal({ open: false, type: null });

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 20);
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 overflow-x-hidden font-sans">

      {/* --- MODALS --- */}
      <LegalModal isOpen={legalModal.open} type={legalModal.type} onClose={closeLegal} />

      <motion.header
        className={`fixed top-0 w-full z-50 transition-all duration-300 ${scrolled ? 'bg-white/90 backdrop-blur-md shadow-sm py-3' : 'bg-transparent py-5'
          }`}
      >
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Image unoptimized width={318} height={100} src="/brand/soma-logo.svg" alt="SOMA" className="h-9 w-auto" />
          </div>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-50/50 p-1 rounded-full border border-slate-200/50 backdrop-blur-sm">
            <a href="#como-funciona" className="px-5 py-2 text-sm font-medium text-slate-600 hover:text-emerald-700 hover:bg-white rounded-full transition-all">Grupos de ahorro</a>
            <a href="#caracteristicas" className="px-5 py-2 text-sm font-medium text-slate-600 hover:text-emerald-700 hover:bg-white rounded-full transition-all">Mis finanzas</a>
            <a href="#faq" className="px-5 py-2 text-sm font-medium text-slate-600 hover:text-emerald-700 hover:bg-white rounded-full transition-all">FAQ</a>
          </nav>

          <div className="flex items-center gap-2 md:gap-3">
            <Link
              href="/registro"
              className="hidden md:inline-flex bg-slate-900 text-white px-6 py-2.5 rounded-full text-sm font-bold hover:bg-slate-800 transition-all shadow-lg hover:shadow-slate-900/20 items-center gap-2"
            >
              Crear cuenta <ArrowRight className="w-4 h-4" />
            </Link>
            <button
              className="md:hidden p-2 text-slate-700"
              aria-label={mobileMenuOpen ? 'Cerrar menú' : 'Abrir menú'}
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            >
              {mobileMenuOpen ? <X /> : <Menu />}
            </button>
          </div>
        </div>
      </motion.header>

      {/* Mobile Menu Panel */}
      {mobileMenuOpen && (
        <motion.div
          initial={{ opacity: 0, y: -20 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -20 }}
          className="fixed top-16 left-0 right-0 z-40 md:hidden bg-white shadow-xl border-b border-slate-100 p-6"
        >
          <nav className="flex flex-col gap-4 mb-6">
            <a href="#como-funciona" onClick={() => setMobileMenuOpen(false)} className="text-slate-700 font-medium hover:text-emerald-600 transition-colors py-2">Grupos de ahorro</a>
            <a href="#caracteristicas" onClick={() => setMobileMenuOpen(false)} className="text-slate-700 font-medium hover:text-emerald-600 transition-colors py-2">Mis finanzas</a>
            <a href="#faq" onClick={() => setMobileMenuOpen(false)} className="text-slate-700 font-medium hover:text-emerald-600 transition-colors py-2">FAQ</a>
          </nav>
          <div className="flex flex-col gap-3 pt-4 border-t border-slate-100">
            <a href="/login" className="w-full py-3 text-center font-bold text-white bg-emerald-600 rounded-xl hover:bg-emerald-700 transition-colors flex items-center justify-center gap-2">
              <LogIn className="w-4 h-4" /> Ingresar a mi cuenta
            </a>
            <a href="/registro" className="w-full py-3 text-center font-bold text-slate-700 border border-slate-200 rounded-xl hover:bg-slate-50 transition-colors flex items-center justify-center gap-2">
              Crear cuenta <ArrowRight className="w-4 h-4" />
            </a>
          </div>
        </motion.div>
      )}



      <section className="relative overflow-hidden bg-[#f8f8ee] pb-16 pt-24 lg:pb-28 lg:pt-36">
        <div aria-hidden="true" className="absolute -left-40 top-10 h-96 w-96 rounded-full bg-[#e3efd9] blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-6 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
          <div className="mx-auto max-w-xl text-[#143c2b] lg:mx-0">
            <p className="inline-flex items-center gap-2 rounded-full border border-[#1e4d2b]/15 bg-white/70 py-1.5 pl-1.5 pr-4 text-sm font-semibold text-[#1e4d2b]">
              <Image unoptimized width={28} height={28} src="/brand/soma-iso.svg" alt="" className="h-7 w-7 rounded-full bg-[#faf1d7] p-0.5" />
              Grupos de ahorro y finanzas personales
            </p>
            <h1 className="mt-5 font-display text-[clamp(2.4rem,5.2vw,4rem)] font-extrabold leading-[1.02] tracking-[-0.045em]">
              Ahorrar en grupo, <span className="block text-[#347450]">ahora sin cuadernos.</span>
            </h1>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-[#40594b]">
              SOMA lleva las cuentas de tu caja de ahorro: le recuerda a cada socio cuándo pagar, registra sus comprobantes y le muestra cuánto lleva ahorrado. Y también te ayuda a ordenar tu propio dinero.
            </p>

            <div className="mt-7 flex flex-wrap gap-3 font-semibold">
              <Link href="/login" className="press flex min-h-12 items-center gap-2 rounded-full bg-[#1e4d2b] px-6 py-3.5 text-white shadow-lg shadow-green-900/20 hover:bg-[#12371f]">
                Ingresar a mi cuenta <ArrowRight size={18} />
              </Link>
              <Link href="/descargar" className="press flex min-h-12 items-center gap-2 rounded-full border border-green-900/25 bg-white/60 px-5 py-3.5 hover:bg-white">
                <IconPhone size={22} /> Instalar SOMA
              </Link>
            </div>
            <p className="mt-5 text-sm text-[#40594b]">
              ¿Primera vez? <Link href="/registro" className="font-bold underline underline-offset-4">Crea tu cuenta</Link> o{' '}
              <a className="font-bold underline underline-offset-4" href="https://wa.me/593979400335?text=Hola,%20me%20interesa%20m%C3%A1s%20informaci%C3%B3n%20sobre%20SOMA">escríbenos por WhatsApp</a>.
            </p>
            <ul className="mt-8 grid gap-3 sm:grid-cols-2" aria-label="Lo que hace SOMA">
              {HERO_POINTS.map(({ Icon, title, text }) => (
                <li key={title} className="flex gap-3 rounded-2xl bg-white/80 p-3.5 ring-1 ring-[#1e4d2b]/10">
                  <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#faf1d7] text-[#1e4d2b]"><Icon size={32} /></span>
                  <span className="min-w-0">
                    <span className="block font-bold leading-snug">{title}</span>
                    <span className="mt-0.5 block text-sm leading-snug text-[#40594b]">{text}</span>
                  </span>
                </li>
              ))}
            </ul>

            <p className="mt-6 flex items-start gap-2.5 border-t border-[#1e4d2b]/10 pt-5 text-sm text-[#40594b]">
              <IconShield size={22} className="mt-0.5 shrink-0 text-[#1e4d2b]" />
              <span><b className="text-[#143c2b]">SOMA no guarda tu dinero ni presta.</b> Lleva el registro: el dinero sigue en la cuenta de tu grupo o en la tuya.</span>
            </p>
          </div>
          <HeroShowcase />
        </div>
      </section>

      <section id="como-funciona" className="bg-white py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-6">
          <p className="text-center text-sm font-bold uppercase tracking-[0.14em] text-[#9a7a2c]">Para tu grupo de ahorro</p>
          <h2 className="mx-auto mt-3 max-w-2xl text-center font-display text-4xl font-extrabold tracking-tight text-[#143c2b]">Todo el año del grupo, en un solo lugar</h2>
          <p className="mx-auto mt-4 max-w-2xl text-center text-lg text-[#40594b]">Desde la primera cuota hasta el reparto de diciembre: la administración trabaja tranquila y cada socio sabe cómo va.</p>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {GROUP_FEATURES.map(({ Icon, title, text }, i) => (
              <FeatureCard key={title} icon={<Icon size={38} />} delay={i * 0.06} title={title} description={text} />
            ))}
          </div>
        </div>
      </section>

      <section id="caracteristicas" className="bg-[#f8f8ee] py-20 lg:py-24">
        <div className="mx-auto max-w-7xl px-6">
          <p className="text-center text-sm font-bold uppercase tracking-[0.14em] text-[#9a7a2c]">Para ti</p>
          <h2 className="mx-auto mt-3 max-w-2xl text-center font-display text-4xl font-extrabold tracking-tight text-[#143c2b]">Tus finanzas personales, claras</h2>
          <p className="mx-auto mt-4 max-w-2xl text-center text-lg text-[#40594b]">Con «Mis finanzas» ves tu dinero propio junto a lo que ahorras en grupo.</p>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            {PERSONAL_FEATURES.map(({ Icon, title, text }, i) => (
              <FeatureCard key={title} icon={<Icon size={38} />} delay={i * 0.06} title={title} description={text} />
            ))}
          </div>
        </div>
      </section>

      {/* --- FAQ SECTION --- */}
      <section id="faq" className="py-24 bg-white">
        <div className="max-w-3xl mx-auto px-6">
          <h2 className="text-3xl font-bold text-slate-900 text-center mb-12">Preguntas Frecuentes</h2>
          <div className="space-y-4">
            {[
              { q: "¿Qué es un grupo de ahorro?", a: "Un grupo de personas —familia, amigos o compañeros— que aporta una cuota cada mes durante el año. El grupo puede acordar préstamos entre sus socios y, al final del año, cada uno recibe lo que ahorró más lo que ganó el grupo. SOMA lleva todas esas cuentas." },
              { q: "¿Dónde encuentro Mis finanzas?", a: "Cuando tengas la función habilitada, verás Mis finanzas al ingresar a tu cuenta. Si aún no aparece, escríbenos por WhatsApp." },
              { q: "¿SOMA guarda el dinero?", a: "No. SOMA registra movimientos y saldos. Tú administras tu dinero y cada grupo administra sus fondos." },
              { q: "¿Necesito instalar la aplicación?", a: "Puedes usar SOMA desde el navegador o instalarla en tu celular." },
              { q: "¿Se pueden registrar pagos manualmente?", a: "Sí. La administración puede registrar pagos y sus comprobantes." }
            ].map((faq, i) => (
              <div key={i} className="border border-slate-200 rounded-xl p-6 hover:border-emerald-500 transition-colors">
                <h4 className="font-bold text-slate-900 mb-2">{faq.q}</h4>
                <p className="text-slate-600 text-sm">{faq.a}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* --- CTA FINAL --- */}
      <section className="py-20 px-6">
        <div className="max-w-5xl mx-auto bg-slate-900 rounded-[2.5rem] p-12 md:p-24 text-center relative overflow-hidden">
          <div className="absolute top-0 left-0 w-full h-full bg-[url('https://www.transparenttextures.com/patterns/cubes.png')] opacity-10"></div>
          <div className="relative z-10">
            <h2 className="text-4xl md:text-5xl font-bold text-white mb-6">¿Necesitas ayuda para empezar?</h2>
            <p className="text-xl text-slate-400 mb-10 max-w-2xl mx-auto">
              Escríbenos para activar Mis finanzas o configurar tu grupo de ahorro.
            </p>
            <a
              href="https://wa.me/593979400335?text=Hola,%20quiero%20solicitar%20acceso%20a%20SOMA"
              target="_blank"
              rel="noopener noreferrer"
              className="bg-emerald-500 text-slate-900 px-10 py-5 rounded-full text-lg font-bold hover:bg-emerald-400 transition-all shadow-xl hover:scale-105 inline-flex items-center gap-2"
            >
              Escribir por WhatsApp
              <MessageCircle className="w-5 h-5" />
            </a>
          </div>
        </div>
      </section>

      {/* --- FOOTER --- */}
      <footer className="bg-white border-t border-slate-100 py-12">
        <div className="max-w-7xl mx-auto px-6 flex flex-col md:flex-row justify-between items-center gap-6">
          <Image unoptimized width={318} height={100} src="/brand/soma-logo.svg" alt="SOMA" className="h-7 w-auto opacity-80" />
          <p className="text-slate-400 text-sm">© 2026 SOMA Technologies. Todos los derechos reservados.</p>
          <div className="flex gap-6">
            <a href="/privacidad" className="text-slate-400 hover:text-emerald-600 transition-colors">Privacidad</a>
            <button onClick={() => openLegal('terms')} className="text-slate-400 hover:text-emerald-600 transition-colors">Términos</button>
          </div>
        </div>
      </footer>
    </div>
  );
}
