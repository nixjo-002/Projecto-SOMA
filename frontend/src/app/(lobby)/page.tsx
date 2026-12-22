"use client";

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import {
  Wallet, CalendarDays, Target,
  Smartphone, ArrowRight, Menu, X, Users, MessageCircle, LogIn
} from 'lucide-react';
import { FeatureCard } from '@/components/lobby/FeatureCard';
import { ContextualDashboard } from '@/components/lobby/ContextualDashboard';

import { LegalModal } from '@/components/lobby/LegalModal';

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
            <img src="/brand/soma-logo.svg" alt="SOMA" className="h-9 w-auto" />
          </div>

          {/* Desktop Nav */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-50/50 p-1 rounded-full border border-slate-200/50 backdrop-blur-sm">
            <a href="#caracteristicas" className="px-5 py-2 text-sm font-medium text-slate-600 hover:text-emerald-700 hover:bg-white rounded-full transition-all">Ahorro personal</a>
            <a href="#como-funciona" className="px-5 py-2 text-sm font-medium text-slate-600 hover:text-emerald-700 hover:bg-white rounded-full transition-all">Grupos</a>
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
            <a href="#caracteristicas" onClick={() => setMobileMenuOpen(false)} className="text-slate-700 font-medium hover:text-emerald-600 transition-colors py-2">Ahorro personal</a>
            <a href="#como-funciona" onClick={() => setMobileMenuOpen(false)} className="text-slate-700 font-medium hover:text-emerald-600 transition-colors py-2">Grupos</a>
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



      <section className="bg-[#f8f8ee] pb-14 pt-24 lg:py-36">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-5 sm:px-6 lg:grid-cols-2 lg:gap-14">
          <div className="mx-auto max-w-xl text-[#143c2b]">
            <h1 className="font-display text-[clamp(2.6rem,6vw,5.1rem)] leading-[1.02] font-extrabold tracking-[-0.05em]">
              Tu ahorro personal <span className="block text-[#347450]">y en grupo.</span>
            </h1>
            <p className="mt-5 max-w-lg text-lg leading-relaxed text-[#40594b]">
              Registra tus ingresos y gastos. Sigue el avance de tus metas. Si ahorras en grupo, consulta tus aportes, cuotas y préstamos en el mismo lugar.
            </p>
            <div className="mt-7 flex flex-wrap gap-3 font-semibold">
              <Link href="/login" className="flex items-center gap-2 rounded-full bg-[#1e4d2b] px-6 py-4 text-white hover:bg-[#12371f]">
                Ingresar a mi cuenta <ArrowRight size={18} />
              </Link>
              <Link href="/descargar" className="flex items-center gap-2 rounded-full border border-green-900/30 px-5 py-4 hover:bg-white">
                <Smartphone size={18} /> Instalar SOMA
              </Link>
            </div>
            <p className="mt-5 text-sm text-[#40594b]">
              ¿Primera vez? <Link href="/registro" className="font-bold underline underline-offset-4">Crea tu cuenta</Link> o{' '}
              <a className="font-bold underline underline-offset-4" href="https://wa.me/593979400335?text=Hola,%20me%20interesa%20m%C3%A1s%20informaci%C3%B3n%20sobre%20SOMA">escríbenos por WhatsApp</a>.
            </p>
          </div>
          <ContextualDashboard />
        </div>
      </section>

      <section id="caracteristicas" className="bg-white py-20">
        <div className="mx-auto max-w-7xl px-6">
          <h2 className="mb-10 text-center font-display text-4xl font-bold text-[#143c2b]">Tu ahorro personal</h2>
          <div className="grid gap-6 md:grid-cols-3">
            <FeatureCard icon={<Wallet />} delay={0} title="Ingresos y gastos" description="Registra lo que recibes y lo que gastas para saber cuánto tienes disponible." />
            <FeatureCard icon={<Target />} delay={0.1} title="Metas de ahorro" description="Define cuánto necesitas para cada meta y consulta cuánto llevas apartado." />
            <FeatureCard icon={<CalendarDays />} delay={0.2} title="Planificación" description="Organiza tus próximos gastos y lleva la cuenta de lo que tienes por cobrar." />
          </div>
        </div>
      </section>

      <section id="como-funciona" className="bg-slate-50 py-20">
        <div className="mx-auto max-w-7xl px-6">
          <h2 className="mb-10 text-center font-display text-4xl font-bold text-[#143c2b]">Tu grupo de ahorro</h2>
          <div className="grid gap-6 md:grid-cols-3">
            <FeatureCard icon={<Users />} delay={0} title="Aportes y cuotas" description="Consulta tus pagos, las cuotas pendientes y los vencimientos del grupo." />
            <FeatureCard icon={<MessageCircle />} delay={0.1} title="Comprobantes por WhatsApp" description="Envía tu comprobante para que la administración pueda revisar y registrar el pago." />
            <FeatureCard icon={<CalendarDays />} delay={0.2} title="Préstamos y reportes" description="Si administras el grupo, gestiona préstamos y revisa los saldos de cada socio." />
          </div>
        </div>
      </section>

      {/* --- FAQ SECTION --- */}
      <section id="faq" className="py-24 bg-white">
        <div className="max-w-3xl mx-auto px-6">
          <h2 className="text-3xl font-bold text-slate-900 text-center mb-12">Preguntas Frecuentes</h2>
          <div className="space-y-4">
            {[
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
          <img src="/brand/soma-logo.svg" alt="SOMA" className="h-7 w-auto opacity-80" />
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
