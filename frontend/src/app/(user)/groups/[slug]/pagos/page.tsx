"use client";

import { phoneOrDesktop } from '@/components/user/PhoneOrDesktop';

// Cada vista se descarga aparte: el celular no baja la de la PC ni al revés.
const View = phoneOrDesktop(() => import('@/components/user/phone/PaymentsPage'), () => import('@/components/user/classic/PaymentsPage'));

/** En el celular, como la app; en la PC, el diseño de escritorio de siempre. */
export default function MemberPaymentsPage() {
    return <View />;
}
